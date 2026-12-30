from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (
    CurrentAffairsEntry,
    CurrentAffairsState,
    Note,
    QuestionHistory,
    RevisionItem,
    StudySession,
    Subject,
    Topic,
    User,
    UserTopicProgress,
)
from app.schemas import (
    ArticleCreate,
    ArticleStateUpdate,
    ArticleUpdate,
    NoteCreate,
    NoteUpdate,
    RevisionCreate,
    StudySessionStart,
    StudySessionStop,
    StudySessionUpdate,
    SubjectCreate,
    SubjectUpdate,
    TopicCreate,
    TopicProgressUpdate,
    TopicUpdate,
)
from app.security import get_current_user
from app.services.timezone import add_days, user_today, utc_now, utc_now_iso

router = APIRouter(prefix="/api/learn", tags=["learn"])

SPACED_INTERVALS = [1, 3, 7, 14, 30]


def _ensure_subject_visible(db: Session, subject_id: str, user_id: str) -> Subject:
    subj = (
        db.query(Subject)
        .filter(
            Subject.id == subject_id,
            (Subject.is_system.is_(True)) | (Subject.user_id == user_id),
        )
        .first()
    )
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")
    return subj


def _ensure_topic_visible(db: Session, topic_id: str, user_id: str) -> Topic:
    topic = (
        db.query(Topic)
        .filter(
            Topic.id == topic_id,
            (Topic.is_system.is_(True)) | (Topic.user_id == user_id),
        )
        .first()
    )
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    return topic


# ---------------------------------------------------------------------------
# Subjects & Topics
# ---------------------------------------------------------------------------
@router.get("/subjects")
def list_subjects(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    uid = user.id
    subjects = (
        db.query(Subject)
        .filter((Subject.is_system.is_(True)) | (Subject.user_id == uid))
        .order_by(Subject.sort_order.asc(), Subject.name.asc())
        .all()
    )
    topics = (
        db.query(Topic)
        .filter((Topic.is_system.is_(True)) | (Topic.user_id == uid))
        .order_by(Topic.name.asc())
        .all()
    )
    prog_map = {
        p.topic_id: p
        for p in db.query(UserTopicProgress).filter(UserTopicProgress.user_id == uid).all()
    }

    q_by_topic: dict[str, dict] = defaultdict(lambda: {"attempts": 0, "correct": 0})
    for tid, is_corr in db.query(QuestionHistory.topic_id, QuestionHistory.is_correct).filter(
        QuestionHistory.user_id == uid, QuestionHistory.topic_id.isnot(None)
    ):
        q_by_topic[tid]["attempts"] += 1
        if is_corr:
            q_by_topic[tid]["correct"] += 1

    sec_by_subject: dict[str, int] = defaultdict(int)
    for sid, sec in db.query(StudySession.subject_id, StudySession.duration_seconds).filter(
        StudySession.user_id == uid, StudySession.ended_at.isnot(None), StudySession.subject_id.isnot(None)
    ):
        sec_by_subject[sid] += sec or 0

    topics_by_subject: dict[str, list[dict]] = defaultdict(list)
    for t in topics:
        p = prog_map.get(t.id)
        qs = q_by_topic[t.id]
        topics_by_subject[t.subject_id].append(
            {
                "id": t.id,
                "subject_id": t.subject_id,
                "is_system": t.is_system,
                "name": t.name,
                "description": t.description,
                "mastery_status": p.mastery_status if p else "not_started",
                "confidence": p.confidence if p else 1,
                "last_studied_at": p.last_studied_at if p else None,
                "next_review_date": p.next_review_date if p else None,
                "review_count": p.review_count if p else 0,
                "attempts": qs["attempts"],
                "accuracy": round((qs["correct"] / qs["attempts"]) * 100, 1) if qs["attempts"] else None,
            }
        )

    out = []
    for s in subjects:
        s_topics = topics_by_subject[s.id]
        mastered = sum(1 for t in s_topics if t["mastery_status"] == "mastered")
        out.append(
            {
                "id": s.id,
                "slug": s.slug,
                "is_system": s.is_system,
                "name": s.name,
                "short_name": s.short_name,
                "description": s.description,
                "color": s.color,
                "icon": s.icon,
                "study_hours": round(sec_by_subject[s.id] / 3600.0, 2),
                "mastered_count": mastered,
                "topic_count": len(s_topics),
                "topics": s_topics,
            }
        )
    return {"subjects": out}


@router.post("/subjects", status_code=status.HTTP_201_CREATED)
def create_subject(
    payload: SubjectCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    subj = Subject(
        user_id=user.id,
        is_system=False,
        slug=None,
        name=payload.name.strip(),
        short_name=payload.short_name.strip(),
        description=payload.description.strip(),
        color=payload.color,
        icon=payload.icon,
        sort_order=20,
    )
    db.add(subj)
    db.commit()
    db.refresh(subj)
    return {"id": subj.id, "name": subj.name, "short_name": subj.short_name, "is_system": False}


@router.patch("/subjects/{subject_id}")
def update_subject(
    subject_id: str,
    payload: SubjectUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    subj = (
        db.query(Subject)
        .filter(Subject.id == subject_id, Subject.user_id == user.id, Subject.is_system.is_(False))
        .first()
    )
    if not subj:
        raise HTTPException(status_code=404, detail="Custom subject not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(subj, k, v.strip() if isinstance(v, str) and k in {"name", "short_name", "description"} else v)
    db.commit()
    return {"ok": True, "id": subj.id}


@router.delete("/subjects/{subject_id}")
def delete_subject(
    subject_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    subj = (
        db.query(Subject)
        .filter(Subject.id == subject_id, Subject.user_id == user.id, Subject.is_system.is_(False))
        .first()
    )
    if not subj:
        raise HTTPException(status_code=404, detail="Custom subject not found.")
    db.delete(subj)
    db.commit()
    return {"ok": True}


@router.post("/topics", status_code=status.HTTP_201_CREATED)
def create_topic(
    payload: TopicCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    _ensure_subject_visible(db, payload.subject_id, user.id)
    topic = Topic(
        subject_id=payload.subject_id,
        user_id=user.id,
        is_system=False,
        slug=None,
        name=payload.name.strip(),
        description=payload.description.strip(),
    )
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return {"id": topic.id, "subject_id": topic.subject_id, "name": topic.name, "is_system": False}


@router.patch("/topics/{topic_id}")
def update_topic(
    topic_id: str,
    payload: TopicUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    topic = (
        db.query(Topic)
        .filter(Topic.id == topic_id, Topic.user_id == user.id, Topic.is_system.is_(False))
        .first()
    )
    if not topic:
        raise HTTPException(status_code=404, detail="Custom topic not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(topic, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    return {"ok": True, "id": topic.id}


@router.delete("/topics/{topic_id}")
def delete_topic(
    topic_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    topic = (
        db.query(Topic)
        .filter(Topic.id == topic_id, Topic.user_id == user.id, Topic.is_system.is_(False))
        .first()
    )
    if not topic:
        raise HTTPException(status_code=404, detail="Custom topic not found.")
    db.delete(topic)
    db.commit()
    return {"ok": True}


@router.put("/topics/{topic_id}/progress")
def update_topic_progress(
    topic_id: str,
    payload: TopicProgressUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_topic_visible(db, topic_id, user.id)
    prog = (
        db.query(UserTopicProgress)
        .filter(UserTopicProgress.user_id == user.id, UserTopicProgress.topic_id == topic_id)
        .first()
    )
    if not prog:
        prog = UserTopicProgress(
            user_id=user.id,
            topic_id=topic_id,
            mastery_status=payload.mastery_status,
            confidence=payload.confidence,
            last_studied_at=utc_now_iso(),
            next_review_date=payload.next_review_date,
            review_count=1,
        )
        db.add(prog)
    else:
        prog.mastery_status = payload.mastery_status
        prog.confidence = payload.confidence
        prog.last_studied_at = utc_now_iso()
        if payload.next_review_date is not None:
            prog.next_review_date = payload.next_review_date
        prog.review_count += 1
    db.commit()
    return {
        "topic_id": topic_id,
        "mastery_status": prog.mastery_status,
        "confidence": prog.confidence,
        "next_review_date": prog.next_review_date,
        "review_count": prog.review_count,
    }


# ---------------------------------------------------------------------------
# Notes
# ---------------------------------------------------------------------------
@router.get("/notes")
def list_notes(
    subject_id: str | None = Query(default=None),
    topic_id: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    pinned: bool | None = Query(default=None),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Note).filter(Note.user_id == user.id)
    if subject_id:
        query = query.filter(Note.subject_id == subject_id)
    if topic_id:
        query = query.filter(Note.topic_id == topic_id)
    if pinned is not None:
        query = query.filter(Note.pinned.is_(pinned))
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter((Note.title.ilike(like)) | (Note.content.ilike(like)))
    rows = query.order_by(Note.pinned.desc(), Note.updated_at.desc()).all()
    if tag and tag.strip():
        tag_l = tag.strip().lower()
        rows = [n for n in rows if any(t.lower() == tag_l for t in (n.tags or []))]
    return {
        "notes": [
            {
                "id": n.id,
                "subject_id": n.subject_id,
                "topic_id": n.topic_id,
                "title": n.title,
                "content": n.content,
                "tags": n.tags or [],
                "pinned": n.pinned,
                "ai_summary": n.ai_summary,
                "is_ai_generated": bool(n.is_ai_generated),
                "structured_content": n.structured_content,
                "created_at": n.created_at,
                "updated_at": n.updated_at,
            }
            for n in rows
        ]
    }


@router.post("/notes", status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    if payload.subject_id:
        _ensure_subject_visible(db, payload.subject_id, user.id)
    if payload.topic_id:
        _ensure_topic_visible(db, payload.topic_id, user.id)
    note = Note(
        user_id=user.id,
        subject_id=payload.subject_id,
        topic_id=payload.topic_id,
        title=payload.title.strip(),
        content=payload.content,
        tags=[t.strip() for t in payload.tags if t.strip()],
        pinned=payload.pinned,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {
        "id": note.id,
        "subject_id": note.subject_id,
        "topic_id": note.topic_id,
        "title": note.title,
        "content": note.content,
        "tags": note.tags,
        "pinned": note.pinned,
        "ai_summary": note.ai_summary,
        "is_ai_generated": bool(note.is_ai_generated),
        "structured_content": note.structured_content,
        "created_at": note.created_at,
        "updated_at": note.updated_at,
    }


@router.patch("/notes/{note_id}")
def update_note(
    note_id: str,
    payload: NoteUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    note = db.query(Note).filter(Note.id == note_id, Note.user_id == user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found.")
    data = payload.model_dump(exclude_unset=True)
    if data.get("subject_id"):
        _ensure_subject_visible(db, data["subject_id"], user.id)
    if data.get("topic_id"):
        _ensure_topic_visible(db, data["topic_id"], user.id)
    if "tags" in data and data["tags"] is not None:
        data["tags"] = [t.strip() for t in data["tags"] if t.strip()]
    for k, v in data.items():
        setattr(note, k, v.strip() if k == "title" and isinstance(v, str) else v)
    db.commit()
    db.refresh(note)
    return {
        "id": note.id,
        "subject_id": note.subject_id,
        "topic_id": note.topic_id,
        "title": note.title,
        "content": note.content,
        "tags": note.tags,
        "pinned": note.pinned,
        "ai_summary": note.ai_summary,
        "is_ai_generated": bool(note.is_ai_generated),
        "structured_content": note.structured_content,
        "updated_at": note.updated_at,
    }


@router.delete("/notes/{note_id}")
def delete_note(
    note_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    note = db.query(Note).filter(Note.id == note_id, Note.user_id == user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found.")
    db.delete(note)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Current Affairs & Static GK (strictly separated)
# ---------------------------------------------------------------------------
@router.get("/articles")
def list_articles(
    content_type: str = Query(default="current_affairs"),
    category: str | None = Query(default=None),
    q: str | None = Query(default=None),
    bookmarked: bool | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if content_type not in {"static_gk", "current_affairs"}:
        raise HTTPException(status_code=400, detail="content_type must be 'static_gk' or 'current_affairs'.")
    query = db.query(CurrentAffairsEntry).filter(
        CurrentAffairsEntry.content_type == content_type,
        (CurrentAffairsEntry.is_system.is_(True)) | (CurrentAffairsEntry.user_id == user.id),
    )
    if category and category != "All":
        query = query.filter(CurrentAffairsEntry.category == category)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            (CurrentAffairsEntry.title.ilike(like)) | (CurrentAffairsEntry.summary.ilike(like))
        )
    entries = query.order_by(CurrentAffairsEntry.published_date.desc(), CurrentAffairsEntry.title.asc()).all()
    states = {
        s.article_id: s
        for s in db.query(CurrentAffairsState).filter(CurrentAffairsState.user_id == user.id).all()
    }
    out = []
    for e in entries:
        st = states.get(e.id)
        is_bm = bool(st.is_bookmarked) if st else False
        if bookmarked is True and not is_bm:
            continue
        out.append(
            {
                "id": e.id,
                "is_system": e.is_system,
                "content_type": e.content_type,
                "title": e.title,
                "summary": e.summary,
                "category": e.category,
                "published_date": e.published_date,
                "source_label": e.source_label,
                "source_url": e.source_url,
                "is_read": bool(st.is_read) if st else False,
                "is_bookmarked": is_bm,
            }
        )
    return {"content_type": content_type, "articles": out}


@router.post("/articles", status_code=status.HTTP_201_CREATED)
def create_article(
    payload: ArticleCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    today = user_today(user.timezone)
    entry = CurrentAffairsEntry(
        user_id=user.id,
        is_system=False,
        content_type=payload.content_type,
        title=payload.title.strip(),
        summary=payload.summary.strip(),
        category=payload.category.strip() or "General",
        published_date=payload.published_date or today,
        source_label=payload.source_label.strip() or "Personal Note",
        source_url=payload.source_url.strip() if payload.source_url else None,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {
        "id": entry.id,
        "is_system": False,
        "content_type": entry.content_type,
        "title": entry.title,
        "summary": entry.summary,
        "category": entry.category,
        "published_date": entry.published_date,
        "source_label": entry.source_label,
        "source_url": entry.source_url,
        "is_read": False,
        "is_bookmarked": False,
    }


@router.patch("/articles/{article_id}")
def update_article(
    article_id: str,
    payload: ArticleUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    entry = (
        db.query(CurrentAffairsEntry)
        .filter(
            CurrentAffairsEntry.id == article_id,
            CurrentAffairsEntry.user_id == user.id,
            CurrentAffairsEntry.is_system.is_(False),
        )
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Custom entry not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(entry, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    return {"ok": True, "id": entry.id}


@router.delete("/articles/{article_id}")
def delete_article(
    article_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    entry = (
        db.query(CurrentAffairsEntry)
        .filter(
            CurrentAffairsEntry.id == article_id,
            CurrentAffairsEntry.user_id == user.id,
            CurrentAffairsEntry.is_system.is_(False),
        )
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Custom entry not found.")
    db.delete(entry)
    db.commit()
    return {"ok": True}


@router.put("/articles/{article_id}/state")
def update_article_state(
    article_id: str,
    payload: ArticleStateUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    entry = (
        db.query(CurrentAffairsEntry)
        .filter(
            CurrentAffairsEntry.id == article_id,
            (CurrentAffairsEntry.is_system.is_(True)) | (CurrentAffairsEntry.user_id == user.id),
        )
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found.")
    st = (
        db.query(CurrentAffairsState)
        .filter(CurrentAffairsState.user_id == user.id, CurrentAffairsState.article_id == article_id)
        .first()
    )
    if not st:
        st = CurrentAffairsState(
            user_id=user.id,
            article_id=article_id,
            is_read=bool(payload.is_read) if payload.is_read is not None else False,
            is_bookmarked=bool(payload.is_bookmarked) if payload.is_bookmarked is not None else False,
            read_at=utc_now_iso() if payload.is_read else None,
        )
        db.add(st)
    else:
        if payload.is_read is not None:
            st.is_read = payload.is_read
            st.read_at = utc_now_iso() if payload.is_read else None
        if payload.is_bookmarked is not None:
            st.is_bookmarked = payload.is_bookmarked
    db.commit()
    return {"article_id": article_id, "is_read": st.is_read, "is_bookmarked": st.is_bookmarked}


# ---------------------------------------------------------------------------
# Revision Planner (Spaced Repetition: 1 -> 3 -> 7 -> 14 -> 30 days)
# ---------------------------------------------------------------------------
@router.get("/revisions")
def list_revisions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    today = user_today(user.timezone)
    items = (
        db.query(RevisionItem)
        .filter(RevisionItem.user_id == user.id)
        .order_by(RevisionItem.status.asc(), RevisionItem.scheduled_date.asc())
        .all()
    )
    return {
        "today": today,
        "revisions": [
            {
                "id": r.id,
                "topic_id": r.topic_id,
                "note_id": r.note_id,
                "title": r.title,
                "scheduled_date": r.scheduled_date,
                "interval_days": r.interval_days,
                "ease_step": r.ease_step,
                "status": r.status,
                "completed_at": r.completed_at,
                "is_overdue": r.status == "pending" and r.scheduled_date < today,
                "is_due_today": r.status == "pending" and r.scheduled_date == today,
            }
            for r in items
        ],
    }


@router.post("/revisions", status_code=status.HTTP_201_CREATED)
def create_revision(
    payload: RevisionCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    if payload.topic_id:
        _ensure_topic_visible(db, payload.topic_id, user.id)
    if payload.note_id:
        note = db.query(Note).filter(Note.id == payload.note_id, Note.user_id == user.id).first()
        if not note:
            raise HTTPException(status_code=404, detail="Note not found.")
    today = user_today(user.timezone)
    rev = RevisionItem(
        user_id=user.id,
        topic_id=payload.topic_id,
        note_id=payload.note_id,
        title=payload.title.strip(),
        scheduled_date=payload.scheduled_date or today,
        interval_days=SPACED_INTERVALS[0],
        ease_step=0,
        status="pending",
    )
    db.add(rev)
    db.commit()
    db.refresh(rev)
    return {
        "id": rev.id,
        "title": rev.title,
        "scheduled_date": rev.scheduled_date,
        "interval_days": rev.interval_days,
        "ease_step": rev.ease_step,
        "status": rev.status,
    }


@router.post("/revisions/{revision_id}/complete")
def complete_revision(
    revision_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    rev = db.query(RevisionItem).filter(RevisionItem.id == revision_id, RevisionItem.user_id == user.id).first()
    if not rev:
        raise HTTPException(status_code=404, detail="Revision item not found.")
    today = user_today(user.timezone)
    rev.status = "completed"
    rev.completed_at = utc_now_iso()

    next_step = min(len(SPACED_INTERVALS) - 1, rev.ease_step + 1)
    next_interval = SPACED_INTERVALS[next_step]
    next_date = add_days(today, next_interval)

    next_rev = RevisionItem(
        user_id=user.id,
        topic_id=rev.topic_id,
        note_id=rev.note_id,
        title=rev.title,
        scheduled_date=next_date,
        interval_days=next_interval,
        ease_step=next_step,
        status="pending",
    )
    db.add(next_rev)
    db.commit()
    db.refresh(next_rev)
    return {
        "completed_id": rev.id,
        "next_revision": {
            "id": next_rev.id,
            "title": next_rev.title,
            "scheduled_date": next_rev.scheduled_date,
            "interval_days": next_rev.interval_days,
            "ease_step": next_rev.ease_step,
        },
    }


@router.delete("/revisions/{revision_id}")
def delete_revision(
    revision_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    rev = db.query(RevisionItem).filter(RevisionItem.id == revision_id, RevisionItem.user_id == user.id).first()
    if not rev:
        raise HTTPException(status_code=404, detail="Revision item not found.")
    db.delete(rev)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Study Timer & Session History
# ---------------------------------------------------------------------------
def _session_out(s: StudySession) -> dict:
    return {
        "id": s.id,
        "subject_id": s.subject_id,
        "topic_id": s.topic_id,
        "session_type": s.session_type,
        "started_at": s.started_at,
        "ended_at": s.ended_at,
        "duration_seconds": s.duration_seconds,
        "local_date": s.local_date,
        "notes": s.notes,
    }


@router.get("/sessions/active")
def get_active_session(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    active = (
        db.query(StudySession)
        .filter(StudySession.user_id == user.id, StudySession.ended_at.is_(None))
        .order_by(StudySession.started_at.desc())
        .first()
    )
    return {"session": _session_out(active) if active else None}


@router.get("/sessions")
def list_sessions(
    limit: int = Query(default=40, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = (
        db.query(StudySession)
        .filter(StudySession.user_id == user.id)
        .order_by(StudySession.started_at.desc())
        .limit(limit)
        .all()
    )
    return {"sessions": [_session_out(s) for s in rows]}


@router.post("/sessions/start", status_code=status.HTTP_201_CREATED)
def start_session(
    payload: StudySessionStart, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    existing = (
        db.query(StudySession)
        .filter(StudySession.user_id == user.id, StudySession.ended_at.is_(None))
        .first()
    )
    if existing:
        return _session_out(existing)
    if payload.subject_id:
        _ensure_subject_visible(db, payload.subject_id, user.id)
    if payload.topic_id:
        _ensure_topic_visible(db, payload.topic_id, user.id)

    now = utc_now()
    sess = StudySession(
        user_id=user.id,
        subject_id=payload.subject_id,
        topic_id=payload.topic_id,
        session_type=payload.session_type,
        started_at=now.isoformat().replace("+00:00", "Z"),
        ended_at=None,
        duration_seconds=0,
        local_date=user_today(user.timezone, now),
        notes=payload.notes.strip(),
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return _session_out(sess)


@router.post("/sessions/{session_id}/stop")
def stop_session(
    session_id: str,
    payload: StudySessionStop,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    sess = (
        db.query(StudySession)
        .filter(StudySession.id == session_id, StudySession.user_id == user.id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Study session not found.")
    if sess.ended_at is not None:
        return _session_out(sess)
    now = utc_now()
    started = datetime.fromisoformat(sess.started_at.replace("Z", "+00:00"))
    if started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)
    elapsed = max(0, int((now - started).total_seconds()))
    sess.ended_at = now.isoformat().replace("+00:00", "Z")
    sess.duration_seconds = (
        payload.duration_seconds_override if payload.duration_seconds_override is not None else elapsed
    )
    if payload.notes is not None:
        sess.notes = payload.notes.strip()
    db.commit()
    db.refresh(sess)
    return _session_out(sess)


@router.patch("/sessions/{session_id}")
def update_session(
    session_id: str,
    payload: StudySessionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    sess = db.query(StudySession).filter(StudySession.id == session_id, StudySession.user_id == user.id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Study session not found.")
    data = payload.model_dump(exclude_unset=True)
    if data.get("subject_id"):
        _ensure_subject_visible(db, data["subject_id"], user.id)
    if data.get("topic_id"):
        _ensure_topic_visible(db, data["topic_id"], user.id)
    for k, v in data.items():
        setattr(sess, k, v.strip() if k == "notes" and isinstance(v, str) else v)
    db.commit()
    db.refresh(sess)
    return _session_out(sess)


@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    sess = db.query(StudySession).filter(StudySession.id == session_id, StudySession.user_id == user.id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Study session not found.")
    db.delete(sess)
    db.commit()
    return {"ok": True}
