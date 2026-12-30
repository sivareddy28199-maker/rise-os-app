from __future__ import annotations

import hashlib
import random
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Question, QuestionHistory, QuizAttempt, Subject, Topic, User
from app.schemas import (
    BulkQuestionsCreate,
    QuestionCreate,
    QuestionUpdate,
    QuizProgressSave,
    QuizStartRequest,
    QuizSubmitRequest,
)
from app.security import get_current_user
from app.services.timezone import user_today, utc_now_iso

router = APIRouter(prefix="/api/quizzes", tags=["quizzes"])

CORE_SLUGS = ["quant", "reasoning", "english", "ga"]


def _scoring_rules(mode: str) -> tuple[float, float, int | None]:
    """Return (correct_marks, wrong_penalty, time_limit_seconds)."""
    if mode == "practice":
        return 1.0, 0.0, None
    if mode == "daily":
        return 2.0, 0.5, 600
    if mode == "mock_25":
        return 2.0, 0.5, 900
    if mode == "mock_50":
        return 2.0, 0.5, 1800
    if mode == "mock_100":
        return 2.0, 0.5, 3600
    return 1.0, 0.0, None


def _ensure_visible_subject(db: Session, subject_id: str, user_id: str) -> Subject:
    subj = (
        db.query(Subject)
        .filter(Subject.id == subject_id, (Subject.is_system.is_(True)) | (Subject.user_id == user_id))
        .first()
    )
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")
    return subj


def _ensure_visible_topic(db: Session, topic_id: str, user_id: str) -> Topic:
    topic = (
        db.query(Topic)
        .filter(Topic.id == topic_id, (Topic.is_system.is_(True)) | (Topic.user_id == user_id))
        .first()
    )
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    return topic


def _question_public(q: Question, subj_map: dict[str, Subject], topic_map: dict[str, Topic], include_answer: bool) -> dict:
    s = subj_map.get(q.subject_id)
    t = topic_map.get(q.topic_id)
    data = {
        "id": q.id,
        "subject_id": q.subject_id,
        "subject_name": s.name if s else "General",
        "subject_short_name": s.short_name if s else "GEN",
        "topic_id": q.topic_id,
        "topic_name": t.name if t else "General",
        "prompt": q.prompt,
        "options": q.options,
        "difficulty": q.difficulty,
        "is_system": q.is_system,
    }
    if include_answer:
        data["correct_index"] = q.correct_index
        data["explanation"] = q.explanation
    return data


def _serialize_attempt_summary(a: QuizAttempt) -> dict:
    return {
        "id": a.id,
        "mode": a.mode,
        "attempt_date": a.attempt_date,
        "subject_id": a.subject_id,
        "topic_id": a.topic_id,
        "difficulty": a.difficulty,
        "total_questions": a.total_questions,
        "time_limit_seconds": a.time_limit_seconds,
        "correct_count": a.correct_count,
        "wrong_count": a.wrong_count,
        "skipped_count": a.skipped_count,
        "score": a.score,
        "max_score": a.max_score,
        "duration_seconds": a.duration_seconds,
        "started_at": a.started_at,
        "completed_at": a.completed_at,
        "section_breakdown": a.section_breakdown or [],
    }


def _build_attempt_detail(db: Session, attempt: QuizAttempt, user_id: str) -> dict:
    subj_map = {
        s.id: s
        for s in db.query(Subject)
        .filter((Subject.is_system.is_(True)) | (Subject.user_id == user_id))
        .all()
    }
    topic_map = {
        t.id: t
        for t in db.query(Topic)
        .filter((Topic.is_system.is_(True)) | (Topic.user_id == user_id))
        .all()
    }
    q_ids = list(attempt.question_ids or [])
    q_map = {
        q.id: q
        for q in db.query(Question)
        .filter(Question.id.in_(q_ids), (Question.is_system.is_(True)) | (Question.user_id == user_id))
        .all()
    } if q_ids else {}

    is_done = attempt.completed_at is not None
    answers = attempt.answers or {}
    questions_out = []
    for qid in q_ids:
        q = q_map.get(qid)
        if q is None:
            # Handle deleted custom questions cleanly during review
            questions_out.append(
                {
                    "id": qid,
                    "subject_id": None,
                    "subject_name": "Removed",
                    "subject_short_name": "N/A",
                    "topic_id": None,
                    "topic_name": "Question removed",
                    "prompt": "[This custom question was deleted after the attempt.]",
                    "options": ["—", "—", "—", "—"],
                    "difficulty": "medium",
                    "is_system": False,
                    "deleted": True,
                    "selected_index": answers.get(qid),
                    "correct_index": None,
                    "explanation": "",
                }
            )
            continue
        item = _question_public(q, subj_map, topic_map, include_answer=is_done)
        item["selected_index"] = answers.get(qid)
        item["deleted"] = False
        questions_out.append(item)

    correct_marks, wrong_penalty, _ = _scoring_rules(attempt.mode)
    return {
        **_serialize_attempt_summary(attempt),
        "correct_marks": correct_marks,
        "wrong_penalty": wrong_penalty,
        "answers": answers,
        "marked_review": list(attempt.marked_review or []),
        "questions": questions_out,
    }


# ---------------------------------------------------------------------------
# Question Bank CRUD
# ---------------------------------------------------------------------------
@router.get("/questions")
def list_questions(
    subject_id: str | None = Query(default=None),
    topic_id: str | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    custom_only: bool = Query(default=False),
    q: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Question).filter((Question.is_system.is_(True)) | (Question.user_id == user.id))
    if custom_only:
        query = query.filter(Question.user_id == user.id, Question.is_system.is_(False))
    if subject_id:
        query = query.filter(Question.subject_id == subject_id)
    if topic_id:
        query = query.filter(Question.topic_id == topic_id)
    if difficulty:
        query = query.filter(Question.difficulty == difficulty)
    if q and q.strip():
        query = query.filter(Question.prompt.ilike(f"%{q.strip()}%"))
    rows = query.order_by(Question.is_system.asc(), Question.created_at.desc()).limit(limit).all()
    subj_map = {
        s.id: s
        for s in db.query(Subject)
        .filter((Subject.is_system.is_(True)) | (Subject.user_id == user.id))
        .all()
    }
    topic_map = {
        t.id: t
        for t in db.query(Topic)
        .filter((Topic.is_system.is_(True)) | (Topic.user_id == user.id))
        .all()
    }
    return {"questions": [_question_public(row, subj_map, topic_map, True) for row in rows]}


@router.post("/questions", status_code=status.HTTP_201_CREATED)
def create_question(
    payload: QuestionCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    _ensure_visible_subject(db, payload.subject_id, user.id)
    topic = _ensure_visible_topic(db, payload.topic_id, user.id)
    if topic.subject_id != payload.subject_id:
        raise HTTPException(status_code=400, detail="Topic does not belong to the selected subject.")
    q = Question(
        user_id=user.id,
        is_system=False,
        subject_id=payload.subject_id,
        topic_id=payload.topic_id,
        prompt=payload.prompt.strip(),
        options=[o.strip() for o in payload.options],
        correct_index=payload.correct_index,
        explanation=payload.explanation.strip(),
        difficulty=payload.difficulty,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return {"id": q.id, "prompt": q.prompt}


@router.post("/questions/bulk", status_code=status.HTTP_201_CREATED)
def create_questions_bulk(
    payload: BulkQuestionsCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    created_ids = []
    for item in payload.questions:
        _ensure_visible_subject(db, item.subject_id, user.id)
        topic = _ensure_visible_topic(db, item.topic_id, user.id)
        if topic.subject_id != item.subject_id:
            raise HTTPException(status_code=400, detail="Topic does not belong to the selected subject.")
        q = Question(
            user_id=user.id,
            is_system=False,
            subject_id=item.subject_id,
            topic_id=item.topic_id,
            prompt=item.prompt.strip(),
            options=[o.strip() for o in item.options],
            correct_index=item.correct_index,
            explanation=item.explanation.strip(),
            difficulty=item.difficulty,
        )
        db.add(q)
        db.flush()
        created_ids.append(q.id)
    db.commit()
    return {"ok": True, "created_count": len(created_ids), "ids": created_ids}


@router.patch("/questions/{question_id}")
def update_question(
    question_id: str,
    payload: QuestionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = (
        db.query(Question)
        .filter(Question.id == question_id, Question.user_id == user.id, Question.is_system.is_(False))
        .first()
    )
    if not q:
        raise HTTPException(status_code=404, detail="Custom question not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        if k == "options" and v is not None:
            q.options = [o.strip() for o in v]
        elif isinstance(v, str):
            setattr(q, k, v.strip())
        else:
            setattr(q, k, v)
    db.commit()
    return {"ok": True, "id": q.id}


@router.delete("/questions/{question_id}")
def delete_question(
    question_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    q = (
        db.query(Question)
        .filter(Question.id == question_id, Question.user_id == user.id, Question.is_system.is_(False))
        .first()
    )
    if not q:
        raise HTTPException(status_code=404, detail="Custom question not found.")
    db.delete(q)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Quiz & SSC CGL Tier-I Mock Engine
# ---------------------------------------------------------------------------
@router.get("/daily-status")
def daily_quiz_status(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    today = user_today(user.timezone)
    existing = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user.id, QuizAttempt.mode == "daily", QuizAttempt.attempt_date == today)
        .order_by(QuizAttempt.started_at.desc())
        .first()
    )
    return {
        "today": today,
        "completed": bool(existing and existing.completed_at),
        "attempt": _serialize_attempt_summary(existing) if existing else None,
    }


@router.post("/start", status_code=status.HTTP_201_CREATED)
def start_quiz(
    payload: QuizStartRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    today = user_today(user.timezone)
    mode = payload.mode
    correct_marks, wrong_penalty, time_limit = _scoring_rules(mode)

    # Daily Quiz: locked to 1 scored attempt per user-local calendar day
    if mode == "daily":
        existing_daily = (
            db.query(QuizAttempt)
            .filter(
                QuizAttempt.user_id == user.id,
                QuizAttempt.mode == "daily",
                QuizAttempt.attempt_date == today,
            )
            .order_by(QuizAttempt.started_at.desc())
            .first()
        )
        if existing_daily:
            return _build_attempt_detail(db, existing_daily, user.id)

    visible_q = db.query(Question).filter((Question.is_system.is_(True)) | (Question.user_id == user.id))

    selected: list[Question] = []
    if mode == "mock_100":
        # Exact SSC CGL Tier-I structure: 25 unique Q from each of the 4 core subjects
        core_subjects = db.query(Subject).filter(Subject.slug.in_(CORE_SLUGS)).all()
        subj_by_slug = {s.slug: s for s in core_subjects}
        rng = random.Random()
        for slug in CORE_SLUGS:
            subj = subj_by_slug.get(slug)
            if not subj:
                raise HTTPException(status_code=500, detail=f"Core subject '{slug}' missing.")
            pool = (
                visible_q.filter(Question.subject_id == subj.id).all()
            )
            if len(pool) < 25:
                raise HTTPException(
                    status_code=400,
                    detail=f"Need at least 25 questions in {subj.name} for the 100-Q mock.",
                )
            rng.shuffle(pool)
            selected.extend(pool[:25])
    elif mode in {"mock_25", "mock_50"}:
        target = 25 if mode == "mock_25" else 50
        pool = visible_q.all()
        if not pool:
            raise HTTPException(status_code=400, detail="No questions available.")
        rng = random.Random()
        # Distribute evenly across core subjects first
        by_subj: dict[str, list[Question]] = defaultdict(list)
        for item in pool:
            by_subj[item.subject_id].append(item)
        for lst in by_subj.values():
            rng.shuffle(lst)
        round_idx = 0
        while len(selected) < min(target, len(pool)):
            added = False
            for sid in sorted(by_subj.keys()):
                if round_idx < len(by_subj[sid]) and len(selected) < target:
                    selected.append(by_subj[sid][round_idx])
                    added = True
            if not added:
                break
            round_idx += 1
    elif mode == "daily":
        pool = visible_q.all()
        if not pool:
            raise HTTPException(status_code=400, detail="No questions available.")
        seed_int = int(hashlib.sha256(f"rise-daily:{today}".encode()).hexdigest()[:12], 16)
        rng = random.Random(seed_int)
        pool_sorted = sorted(pool, key=lambda x: x.id)
        rng.shuffle(pool_sorted)
        selected = pool_sorted[:10]
    else:
        # Practice mode
        if payload.subject_id:
            _ensure_visible_subject(db, payload.subject_id, user.id)
            visible_q = visible_q.filter(Question.subject_id == payload.subject_id)
        if payload.topic_id:
            _ensure_visible_topic(db, payload.topic_id, user.id)
            visible_q = visible_q.filter(Question.topic_id == payload.topic_id)
        if payload.difficulty:
            visible_q = visible_q.filter(Question.difficulty == payload.difficulty)
        pool = visible_q.all()
        if not pool:
            raise HTTPException(status_code=400, detail="No questions match those filters.")
        rng = random.Random()
        rng.shuffle(pool)
        selected = pool[: max(1, min(30, payload.count))]

    attempt = QuizAttempt(
        user_id=user.id,
        mode=mode,
        attempt_date=today,
        subject_id=payload.subject_id,
        topic_id=payload.topic_id,
        difficulty=payload.difficulty,
        total_questions=len(selected),
        time_limit_seconds=time_limit,
        correct_count=0,
        wrong_count=0,
        skipped_count=len(selected),
        score=0.0,
        max_score=round(len(selected) * correct_marks, 2),
        duration_seconds=0,
        started_at=utc_now_iso(),
        completed_at=None,
        question_ids=[q.id for q in selected],
        answers={},
        marked_review=[],
        section_breakdown=[],
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _build_attempt_detail(db, attempt, user.id)


@router.get("/attempts")
def list_attempts(
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user.id)
        .order_by(QuizAttempt.started_at.desc())
        .limit(limit)
        .all()
    )
    return {"attempts": [_serialize_attempt_summary(r) for r in rows]}


@router.get("/attempts/{attempt_id}")
def get_attempt(attempt_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    attempt = db.query(QuizAttempt).filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == user.id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Quiz attempt not found.")
    return _build_attempt_detail(db, attempt, user.id)


@router.post("/attempts/{attempt_id}/save-progress")
def save_progress(
    attempt_id: str,
    payload: QuizProgressSave,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    attempt = db.query(QuizAttempt).filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == user.id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Quiz attempt not found.")
    if attempt.completed_at is not None:
        raise HTTPException(status_code=409, detail="Attempt has already been submitted.")
    allowed = set(attempt.question_ids or [])
    clean_answers = {
        k: v for k, v in payload.answers.items() if k in allowed and (v is None or 0 <= v <= 3)
    }
    attempt.answers = clean_answers
    attempt.marked_review = [qid for qid in payload.marked_review if qid in allowed]
    attempt.duration_seconds = max(attempt.duration_seconds, payload.duration_seconds)
    db.commit()
    return {"ok": True}


@router.post("/attempts/{attempt_id}/submit")
def submit_attempt(
    attempt_id: str,
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    attempt = db.query(QuizAttempt).filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == user.id).first()
    if not attempt:
        raise HTTPException(status_code=404, detail="Quiz attempt not found.")
    if attempt.completed_at is not None:
        return _build_attempt_detail(db, attempt, user.id)

    correct_marks, wrong_penalty, _ = _scoring_rules(attempt.mode)
    q_ids = list(attempt.question_ids or [])
    q_map = {
        q.id: q
        for q in db.query(Question)
        .filter(Question.id.in_(q_ids), (Question.is_system.is_(True)) | (Question.user_id == user.id))
        .all()
    } if q_ids else {}
    subj_map = {
        s.id: s
        for s in db.query(Subject)
        .filter((Subject.is_system.is_(True)) | (Subject.user_id == user.id))
        .all()
    }

    clean_answers = {
        k: v for k, v in payload.answers.items() if k in set(q_ids) and (v is None or 0 <= v <= 3)
    }

    correct = 0
    wrong = 0
    skipped = 0
    sec_stats: dict[str, dict] = {}
    today = attempt.attempt_date or user_today(user.timezone)
    now_iso = utc_now_iso()

    for qid in q_ids:
        q = q_map.get(qid)
        sel = clean_answers.get(qid)
        sid = q.subject_id if q else "unknown"
        sname = subj_map[sid].name if sid in subj_map else "Removed"
        if sid not in sec_stats:
            sec_stats[sid] = {
                "subject_id": sid,
                "subject_name": sname,
                "total": 0,
                "correct": 0,
                "wrong": 0,
                "skipped": 0,
                "score": 0.0,
                "max_score": 0.0,
            }
        sec_stats[sid]["total"] += 1
        sec_stats[sid]["max_score"] += correct_marks

        if sel is None:
            skipped += 1
            sec_stats[sid]["skipped"] += 1
            continue

        is_corr = bool(q is not None and sel == q.correct_index)
        if is_corr:
            correct += 1
            sec_stats[sid]["correct"] += 1
            sec_stats[sid]["score"] += correct_marks
        else:
            wrong += 1
            sec_stats[sid]["wrong"] += 1
            sec_stats[sid]["score"] -= wrong_penalty

        db.add(
            QuestionHistory(
                user_id=user.id,
                attempt_id=attempt.id,
                question_id=q.id if q else None,
                subject_id=q.subject_id if q else None,
                topic_id=q.topic_id if q else None,
                selected_index=sel,
                is_correct=is_corr,
                answered_at=now_iso,
                local_date=today,
            )
        )

    attempt.answers = clean_answers
    attempt.marked_review = [qid for qid in payload.marked_review if qid in set(q_ids)]
    attempt.correct_count = correct
    attempt.wrong_count = wrong
    attempt.skipped_count = skipped
    attempt.score = round(correct * correct_marks - wrong * wrong_penalty, 2)
    attempt.max_score = round(len(q_ids) * correct_marks, 2)
    attempt.duration_seconds = payload.duration_seconds
    attempt.completed_at = now_iso
    attempt.section_breakdown = [
        {**v, "score": round(v["score"], 2), "max_score": round(v["max_score"], 2)}
        for v in sec_stats.values()
    ]

    db.commit()
    db.refresh(attempt)
    return _build_attempt_detail(db, attempt, user.id)
