from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import (
    GeneratedDailyQuiz,
    Goal,
    Habit,
    HabitLog,
    HomeInsightCache,
    LearningPreference,
    Note,
    ProgressAnalysisCache,
    Question,
    QuizAttempt,
    StudySession,
    Subject,
    Task,
    Topic,
    User,
)
from app.services.ai_provider import AIProviderError, GeminiService
from app.services.analytics import build_analytics_report
from app.services.timezone import add_days, user_today, utc_now_iso


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def get_or_create_preferences(db: Session, user: User) -> LearningPreference:
    prefs = db.query(LearningPreference).filter(LearningPreference.user_id == user.id).first()
    if prefs:
        return prefs
    prefs = LearningPreference(
        user_id=user.id,
        preferred_subject_ids=[],
        preferred_difficulty="mixed",
        daily_quiz_count=10,
        auto_generate_daily=True,
    )
    db.add(prefs)
    db.commit()
    db.refresh(prefs)
    return prefs


def serialize_preferences(prefs: LearningPreference) -> dict:
    return {
        "preferred_subject_ids": list(prefs.preferred_subject_ids or []),
        "preferred_difficulty": prefs.preferred_difficulty,
        "daily_quiz_count": prefs.daily_quiz_count,
        "auto_generate_daily": bool(prefs.auto_generate_daily),
        "updated_at": prefs.updated_at,
    }


def _visible_subjects_and_topics(db: Session, user_id: str) -> tuple[list[Subject], dict[str, Subject], dict[str, list[Topic]]]:
    subjects = (
        db.query(Subject)
        .filter((Subject.is_system.is_(True)) | (Subject.user_id == user_id))
        .order_by(Subject.sort_order.asc(), Subject.name.asc())
        .all()
    )
    subj_map = {s.id: s for s in subjects}
    topics = (
        db.query(Topic)
        .filter((Topic.is_system.is_(True)) | (Topic.user_id == user_id))
        .order_by(Topic.name.asc())
        .all()
    )
    topics_by_subject: dict[str, list[Topic]] = {}
    for t in topics:
        topics_by_subject.setdefault(t.subject_id, []).append(t)
    return subjects, subj_map, topics_by_subject


def serialize_generated_quiz(quiz: GeneratedDailyQuiz, subj_map: dict[str, Subject]) -> dict:
    names = [subj_map[sid].short_name or subj_map[sid].name for sid in (quiz.subject_ids or []) if sid in subj_map]
    return {
        "id": quiz.id,
        "quiz_date": quiz.quiz_date,
        "title": quiz.title,
        "subject_ids": list(quiz.subject_ids or []),
        "subject_names": names,
        "difficulty": quiz.difficulty,
        "question_count": len(quiz.question_ids or []),
        "question_ids": list(quiz.question_ids or []),
        "is_auto_daily": bool(quiz.is_auto_daily),
        "source": quiz.source,
        "model": quiz.model,
        "created_at": quiz.created_at,
    }


def serialize_note_out(n: Note) -> dict:
    return {
        "id": n.id,
        "subject_id": n.subject_id,
        "topic_id": n.topic_id,
        "title": n.title,
        "content": n.content,
        "tags": list(n.tags or []),
        "pinned": bool(n.pinned),
        "ai_summary": n.ai_summary,
        "is_ai_generated": bool(getattr(n, "is_ai_generated", False)),
        "structured_content": getattr(n, "structured_content", None),
        "created_at": n.created_at,
        "updated_at": n.updated_at,
    }


def _render_smart_note_markdown(data: dict) -> str:
    sections: list[str] = []
    summary = str(data.get("summary") or "").strip()
    if summary:
        sections.append(summary)

    key_concepts = [str(x).strip() for x in (data.get("key_concepts") or []) if str(x).strip()]
    if key_concepts:
        sections.append("Key Concepts\n" + "\n".join(f"• {c}" for c in key_concepts))

    examples = [str(x).strip() for x in (data.get("examples") or []) if str(x).strip()]
    if examples:
        sections.append("Examples\n" + "\n".join(f"• {e}" for e in examples))

    important = [str(x).strip() for x in (data.get("important_points") or []) if str(x).strip()]
    if important:
        sections.append("Important Points\n" + "\n".join(f"• {p}" for p in important))

    rev = [str(x).strip() for x in (data.get("revision_summary") or []) if str(x).strip()]
    if rev:
        sections.append("Revision Summary\n" + "\n".join(f"• {r}" for r in rev))

    return "\n\n".join(sections).strip()


def _clean_string_list(val: Any, limit: int = 8) -> list[str]:
    if not isinstance(val, list):
        return []
    out: list[str] = []
    for item in val:
        s = str(item or "").strip()
        if s and s not in out:
            out.append(s[:400])
        if len(out) >= limit:
            break
    return out


# ---------------------------------------------------------------------------
# 1. Daily Quizzes Generation (with de-duplication & saved history)
# ---------------------------------------------------------------------------
async def generate_daily_quiz(
    db: Session,
    user: User,
    service: GeminiService,
    *,
    subject_ids: list[str] | None = None,
    difficulty: str | None = None,
    count: int | None = None,
    force: bool = False,
    is_auto: bool = False,
) -> dict:
    today = user_today(user.timezone)
    prefs = get_or_create_preferences(db, user)
    all_subjects, subj_map, topics_by_subject = _visible_subjects_and_topics(db, user.id)

    if not force:
        existing_today = (
            db.query(GeneratedDailyQuiz)
            .filter(GeneratedDailyQuiz.user_id == user.id, GeneratedDailyQuiz.quiz_date == today)
            .order_by(GeneratedDailyQuiz.created_at.desc())
            .first()
        )
        if existing_today:
            return {
                "quiz": serialize_generated_quiz(existing_today, subj_map),
                "cached": True,
            }

    if is_auto and not prefs.auto_generate_daily:
        return {"quiz": None, "cached": False, "skipped_reason": "auto_disabled"}

    chosen_ids = subject_ids if subject_ids is not None else list(prefs.preferred_subject_ids or [])
    valid_subject_ids = [sid for sid in chosen_ids if sid in subj_map]
    if not valid_subject_ids:
        # Default to core subjects (those that have topics)
        valid_subject_ids = [s.id for s in all_subjects if topics_by_subject.get(s.id)][:4]
    if not valid_subject_ids:
        raise HTTPException(status_code=400, detail="Add at least one subject and topic before generating quizzes.")

    target_difficulty = (difficulty or prefs.preferred_difficulty or "mixed").lower()
    if target_difficulty not in {"mixed", "easy", "medium", "hard"}:
        target_difficulty = "mixed"
    target_count = max(3, min(20, int(count if count is not None else prefs.daily_quiz_count or 10)))

    # Build catalog & recent prompts to avoid duplicates
    catalog_lines: list[str] = []
    allowed_topics: dict[str, tuple[str, str]] = {}  # topic_id -> (subject_id, topic_name)
    fallback_topic_by_subj: dict[str, str] = {}
    for sid in valid_subject_ids:
        subj = subj_map[sid]
        subj_topics = topics_by_subject.get(sid, [])
        if not subj_topics:
            continue
        fallback_topic_by_subj[sid] = subj_topics[0].id
        t_list = ", ".join(f"{t.id}:{t.name}" for t in subj_topics[:10])
        catalog_lines.append(f"- subject_id={sid} | {subj.name} | topics=[{t_list}]")
        for t in subj_topics:
            allowed_topics[t.id] = (sid, t.name)

    if not fallback_topic_by_subj:
        raise HTTPException(status_code=400, detail="Selected subjects need at least one topic to generate questions.")

    existing_prompts_raw = (
        db.query(Question.prompt)
        .filter((Question.is_system.is_(True)) | (Question.user_id == user.id))
        .order_by(Question.created_at.desc())
        .limit(120)
        .all()
    )
    existing_norm = {_normalize_text(p[0]) for p in existing_prompts_raw if p[0]}
    avoid_samples = [p[0].strip()[:120] for p in existing_prompts_raw[:25] if p[0]]

    diff_instruction = (
        "Mix easy, medium, and hard questions evenly."
        if target_difficulty == "mixed"
        else f"Set every question's difficulty to '{target_difficulty}'."
    )

    system_instruction = (
        "You are an expert exam question writer for English-language competitive exams (SSC CGL style) and general study. "
        "Return ONLY valid JSON matching the requested schema. Do not include markdown fences or commentary."
    )
    user_prompt = (
        f"Generate exactly {target_count} fresh, accurate, non-repetitive multiple-choice questions.\n"
        f"Difficulty rule: {diff_instruction}\n"
        f"Date seed: {today} (ensure variety).\n"
        f"Available subjects & topics:\n" + "\n".join(catalog_lines) + "\n\n"
    )
    if avoid_samples:
        user_prompt += (
            "Avoid repeating or paraphrasing these existing questions:\n"
            + "\n".join(f"- {s}" for s in avoid_samples)
            + "\n\n"
        )
    user_prompt += (
        "Return JSON with shape:\n"
        "{\n"
        '  "title": "Concise quiz title (max 50 chars)",\n'
        '  "questions": [\n'
        "    {\n"
        '      "subject_id": "exact subject_id from list",\n'
        '      "topic_id": "exact topic_id from that subject",\n'
        '      "prompt": "clear question text",\n'
        '      "options": ["opt A", "opt B", "opt C", "opt D"],\n'
        '      "correct_index": 0,\n'
        '      "explanation": "brief explanation of correct answer",\n'
        '      "difficulty": "easy|medium|hard"\n'
        "    }\n"
        "  ]\n"
        "}\n"
        "Rules: Exactly 4 distinct options per question. correct_index must be 0, 1, 2, or 3. Keep answers factually verified."
    )

    payload, model_used = await service.complete_json(
        user_prompt,
        system_instruction=system_instruction,
        temperature=0.65,
    )

    raw_items = payload.get("questions") if isinstance(payload, dict) else (payload if isinstance(payload, list) else [])
    if not isinstance(raw_items, list):
        raise AIProviderError("invalid_response", "Gemini did not return a valid question list.", status_code=502)

    valid_subj_set = set(fallback_topic_by_subj.keys())
    seen_batch: set[str] = set()
    created_questions: list[Question] = []
    for item in raw_items:
        if not isinstance(item, dict):
            continue
        prompt_text = str(item.get("prompt") or "").strip()
        norm = _normalize_text(prompt_text)
        if len(prompt_text) < 8 or norm in existing_norm or norm in seen_batch:
            continue

        opts_raw = item.get("options")
        if not isinstance(opts_raw, list) or len(opts_raw) != 4:
            continue
        opts = [str(o or "").strip() for o in opts_raw]
        if any(not o for o in opts) or len({_normalize_text(o) for o in opts}) < 4:
            continue

        try:
            correct_idx = int(item.get("correct_index"))
        except (TypeError, ValueError):
            continue
        if correct_idx not in (0, 1, 2, 3):
            continue

        sid = str(item.get("subject_id") or "").strip()
        tid = str(item.get("topic_id") or "").strip()
        if tid in allowed_topics:
            sid = allowed_topics[tid][0]
        elif sid in valid_subj_set:
            tid = fallback_topic_by_subj[sid]
        else:
            sid = next(iter(valid_subj_set))
            tid = fallback_topic_by_subj[sid]

        diff = str(item.get("difficulty") or "medium").lower().strip()
        if diff not in {"easy", "medium", "hard"}:
            diff = target_difficulty if target_difficulty != "mixed" else "medium"

        explanation = str(item.get("explanation") or "").strip()[:2000]
        seen_batch.add(norm)
        q = Question(
            user_id=user.id,
            is_system=False,
            subject_id=sid,
            topic_id=tid,
            prompt=prompt_text[:2000],
            options=opts,
            correct_index=correct_idx,
            explanation=explanation,
            difficulty=diff,
        )
        db.add(q)
        db.flush()
        created_questions.append(q)
        if len(created_questions) >= target_count:
            break

    if not created_questions:
        raise AIProviderError(
            "invalid_response",
            "Could not extract fresh valid questions from Gemini. Please try again.",
            status_code=502,
        )

    title_raw = str(payload.get("title") or "").strip() if isinstance(payload, dict) else ""
    if not title_raw:
        short_names = [subj_map[sid].short_name or subj_map[sid].name for sid in sorted(valid_subj_set)]
        title_raw = f"Daily Quiz · {', '.join(short_names[:2])}"

    quiz = GeneratedDailyQuiz(
        user_id=user.id,
        quiz_date=today,
        title=title_raw[:200],
        subject_ids=sorted(valid_subj_set),
        difficulty=target_difficulty,
        question_ids=[q.id for q in created_questions],
        is_auto_daily=is_auto,
        source="gemini",
        model=model_used or service.model,
    )
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return {
        "quiz": serialize_generated_quiz(quiz, subj_map),
        "cached": False,
        "questions_created": len(created_questions),
    }


def start_generated_quiz_attempt(db: Session, user: User, quiz_id: str) -> QuizAttempt:
    quiz = (
        db.query(GeneratedDailyQuiz)
        .filter(GeneratedDailyQuiz.id == quiz_id, GeneratedDailyQuiz.user_id == user.id)
        .first()
    )
    if not quiz:
        raise HTTPException(status_code=404, detail="Generated quiz not found.")

    q_ids = list(quiz.question_ids or [])
    existing_ids = {
        row[0] for row in db.query(Question.id).filter(Question.id.in_(q_ids)).all()
    } if q_ids else set()
    valid_ids = [qid for qid in q_ids if qid in existing_ids]
    if not valid_ids:
        raise HTTPException(status_code=400, detail="Questions for this quiz are no longer available.")

    today = user_today(user.timezone)
    attempt = QuizAttempt(
        user_id=user.id,
        mode="practice",
        attempt_date=today,
        subject_id=quiz.subject_ids[0] if len(quiz.subject_ids or []) == 1 else None,
        topic_id=None,
        difficulty=None if quiz.difficulty == "mixed" else quiz.difficulty,
        total_questions=len(valid_ids),
        time_limit_seconds=len(valid_ids) * 60,
        correct_count=0,
        wrong_count=0,
        skipped_count=len(valid_ids),
        score=0.0,
        max_score=float(len(valid_ids)),
        duration_seconds=0,
        started_at=utc_now_iso(),
        completed_at=None,
        question_ids=valid_ids,
        answers={},
        marked_review=[],
        section_breakdown=[],
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return attempt


# ---------------------------------------------------------------------------
# 2. Smart Notes Generation (structured, cached, saved in notes table)
# ---------------------------------------------------------------------------
async def generate_smart_note(
    db: Session,
    user: User,
    service: GeminiService,
    *,
    subject_id: str | None = None,
    topic_id: str | None = None,
    custom_topic: str | None = None,
    force: bool = False,
) -> dict:
    _, subj_map, _ = _visible_subjects_and_topics(db, user.id)
    subj: Subject | None = None
    topic: Topic | None = None

    if subject_id:
        subj = subj_map.get(subject_id)
        if not subj:
            raise HTTPException(status_code=404, detail="Subject not found.")
    if topic_id:
        topic = (
            db.query(Topic)
            .filter(Topic.id == topic_id, (Topic.is_system.is_(True)) | (Topic.user_id == user.id))
            .first()
        )
        if not topic:
            raise HTTPException(status_code=404, detail="Topic not found.")
        if not subj:
            subj = subj_map.get(topic.subject_id)

    topic_label = (topic.name if topic else (custom_topic or "").strip())
    if not topic_label:
        raise HTTPException(status_code=400, detail="Select a topic or enter a custom topic name.")

    if not force:
        existing_q = db.query(Note).filter(Note.user_id == user.id, Note.is_ai_generated.is_(True))
        if topic:
            existing = existing_q.filter(Note.topic_id == topic.id).order_by(Note.updated_at.desc()).first()
        else:
            existing = (
                existing_q.filter(Note.title.ilike(f"%{topic_label}%"))
                .order_by(Note.updated_at.desc())
                .first()
            )
        if existing:
            return {"note": serialize_note_out(existing), "cached": True}

    subject_context = subj.name if subj else "General Study"
    system_instruction = (
        "You create concise, high-retention structured study notes for exams and self-learning. "
        "Return ONLY valid JSON with no markdown fences or extra commentary."
    )
    user_prompt = (
        f"Subject: {subject_context}\n"
        f"Topic: {topic_label}\n"
        "Create concise, accurate, structured study notes with this exact JSON shape:\n"
        "{\n"
        '  "title": "Short clear note title",\n'
        '  "summary": "2-sentence crisp overview",\n'
        '  "key_concepts": ["3 to 6 concise core ideas"],\n'
        '  "examples": ["2 to 4 practical or exam-style examples/formulas"],\n'
        '  "important_points": ["3 to 5 exam tips, traps, or must-remember facts"],\n'
        '  "revision_summary": ["3 to 5 rapid-fire recall bullets"],\n'
        '  "tags": ["2 to 4 short lowercase tags"]\n'
        "}\n"
        "Be accurate, direct, and concise."
    )

    payload, model_used = await service.complete_json(
        user_prompt,
        system_instruction=system_instruction,
        temperature=0.35,
    )
    if not isinstance(payload, dict):
        raise AIProviderError("invalid_response", "Gemini returned invalid note data. Please try again.", status_code=502)

    structured = {
        "summary": str(payload.get("summary") or "").strip()[:1000],
        "key_concepts": _clean_string_list(payload.get("key_concepts"), 8),
        "examples": _clean_string_list(payload.get("examples"), 6),
        "important_points": _clean_string_list(payload.get("important_points"), 8),
        "revision_summary": _clean_string_list(payload.get("revision_summary"), 8),
        "model": model_used or service.model,
    }
    title = str(payload.get("title") or topic_label).strip()[:200]
    tags_raw = _clean_string_list(payload.get("tags"), 5)
    tags = [re.sub(r"[^a-z0-9\-]", "", t.lower()) for t in tags_raw]
    tags = [t for t in tags if t]
    if "smart-note" not in tags:
        tags.append("smart-note")

    note = Note(
        user_id=user.id,
        subject_id=subj.id if subj else None,
        topic_id=topic.id if topic else None,
        title=title,
        content=_render_smart_note_markdown(structured),
        tags=tags[:6],
        pinned=False,
        ai_summary=structured["summary"] or None,
        is_ai_generated=True,
        structured_content=structured,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"note": serialize_note_out(note), "cached": False}


async def summarize_existing_note(
    db: Session,
    user: User,
    service: GeminiService,
    note_id: str,
) -> dict:
    note = db.query(Note).filter(Note.id == note_id, Note.user_id == user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found.")
    if not (note.content or "").strip():
        raise HTTPException(status_code=400, detail="This note has no content to summarize.")

    summary_text, model_used = await service.complete_text(
        f"Title: {note.title}\n\nContent:\n{note.content[:6000]}\n\n"
        "Write a crisp 3-5 bullet revision summary covering key formulas, facts, and takeaways.",
        system_instruction="You summarize study notes concisely for rapid exam revision. Plain text bullets only.",
        temperature=0.2,
    )
    return {
        "note_id": note.id,
        "summary_preview": summary_text.strip(),
        "model": model_used or service.model,
    }


# ---------------------------------------------------------------------------
# 3. Progress Analysis (cached per user + range + data fingerprint)
# ---------------------------------------------------------------------------
def _compute_analytics_fingerprint(report: dict) -> str:
    stable = {
        "range": report.get("range"),
        "kpis": report.get("kpis"),
        "subjects": [
            (s.get("subject_id"), s.get("attempts"), s.get("accuracy"), s.get("study_hours"))
            for s in report.get("subject_breakdown", [])
        ],
        "weak": [(t.get("topic_id"), t.get("attempts"), t.get("accuracy")) for t in report.get("weak_topics", [])],
        "strong": [(t.get("topic_id"), t.get("attempts"), t.get("accuracy")) for t in report.get("strong_topics", [])],
    }
    raw = json.dumps(stable, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _serialize_analysis_cache(row: ProgressAnalysisCache, cached: bool) -> dict:
    return {
        "range": row.range_key,
        "analysis_date": row.analysis_date,
        "summary": row.summary,
        "strengths": list(row.strengths or []),
        "weak_areas": list(row.weak_areas or []),
        "actionable_improvements": list(row.actionable_improvements or []),
        "focus_next": row.focus_next,
        "model": row.model,
        "created_at": row.created_at,
        "cached": cached,
    }


def _clean_pair_list(val: Any, include_action: bool = False, limit: int = 4) -> list[dict]:
    if not isinstance(val, list):
        return []
    out: list[dict] = []
    for item in val:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()[:120]
        detail = str(item.get("detail") or "").strip()[:300]
        if not title:
            continue
        entry: dict[str, str] = {"title": title, "detail": detail}
        if include_action:
            entry["action"] = str(item.get("action") or "").strip()[:240]
        out.append(entry)
        if len(out) >= limit:
            break
    return out


async def analyze_progress(
    db: Session,
    user: User,
    service: GeminiService,
    *,
    range_key: str = "weekly",
    force: bool = False,
    auto: bool = False,
) -> dict:
    if range_key not in {"daily", "weekly", "monthly"}:
        range_key = "weekly"

    today = user_today(user.timezone)
    report = build_analytics_report(db, user, range_key)
    fingerprint = _compute_analytics_fingerprint(report)

    existing = (
        db.query(ProgressAnalysisCache)
        .filter(ProgressAnalysisCache.user_id == user.id, ProgressAnalysisCache.range_key == range_key)
        .first()
    )
    if existing and not force and existing.analysis_date == today and existing.data_fingerprint == fingerprint:
        return {
            "configured": service.is_configured,
            "analysis": _serialize_analysis_cache(existing, cached=True),
        }

    # Check if there is any meaningful activity before spending an API call
    kpis = report.get("kpis", {})
    has_activity = any(
        (
            kpis.get("tasks_total", 0) > 0,
            kpis.get("study_hours", 0) > 0,
            kpis.get("quiz_attempts_count", 0) > 0,
            kpis.get("current_streak", 0) > 0,
            kpis.get("goals_total", 0) > 0,
        )
    )
    if not has_activity:
        return {
            "configured": service.is_configured,
            "analysis": _serialize_analysis_cache(existing, cached=True) if existing else None,
            "needs_data": True,
            "message": "Log a task, habit, study session, or quiz to unlock progress analysis.",
        }

    if not service.is_configured:
        return {
            "configured": False,
            "analysis": _serialize_analysis_cache(existing, cached=True) if existing else None,
            "message": service.status_info()["message"],
        }

    if auto and existing and not force:
        # Keep existing cached report fresh-enough when only browsing unless user explicitly refreshes
        if existing.analysis_date == today:
            return {
                "configured": True,
                "analysis": _serialize_analysis_cache(existing, cached=True),
            }

    compact_metrics = {
        "range": range_key,
        "days": report.get("days"),
        "kpis": kpis,
        "subjects": [
            {
                "name": s.get("name"),
                "attempts": s.get("attempts"),
                "accuracy": s.get("accuracy"),
                "study_hours": s.get("study_hours"),
            }
            for s in report.get("subject_breakdown", [])[:8]
        ],
        "weak_topics": [
            {"topic": t.get("topic_name"), "subject": t.get("subject_name"), "accuracy": t.get("accuracy"), "attempts": t.get("attempts")}
            for t in report.get("weak_topics", [])[:5]
        ],
        "strong_topics": [
            {"topic": t.get("topic_name"), "subject": t.get("subject_name"), "accuracy": t.get("accuracy"), "attempts": t.get("attempts")}
            for t in report.get("strong_topics", [])[:5]
        ],
        "focus_by_type": report.get("focus_by_type", []),
        "recent_mocks": [
            {"mode": m.get("mode"), "percentage": m.get("percentage"), "date": m.get("date")}
            for m in report.get("mock_history", [])[-5:]
        ],
    }

    system_instruction = (
        "You are an objective personal productivity and study analyst. "
        "Base every statement strictly on the numbers provided—do not invent facts or scores. "
        "Return ONLY valid JSON with no markdown fences or commentary."
    )
    user_prompt = (
        "Analyze this user's productivity and study metrics:\n"
        f"{json.dumps(compact_metrics, ensure_ascii=True)}\n\n"
        "Return JSON with exact shape:\n"
        "{\n"
        '  "summary": "2 concise sentences summarizing overall trend and consistency",\n'
        '  "strengths": [{"title": "short title", "detail": "specific observation"}],\n'
        '  "weak_areas": [{"title": "short title", "detail": "specific gap", "action": "concrete next step"}],\n'
        '  "actionable_improvements": ["3 concise, measurable steps for the next 7 days"],\n'
        '  "focus_next": "Single top priority for tomorrow"\n'
        "}\n"
        "Limit strengths to 2-3, weak_areas to 2-3, actionable_improvements to 3."
    )

    payload, model_used = await service.complete_json(
        user_prompt,
        system_instruction=system_instruction,
        temperature=0.25,
    )
    if not isinstance(payload, dict):
        raise AIProviderError("invalid_response", "Gemini returned invalid analysis data. Please try again.", status_code=502)

    summary = str(payload.get("summary") or "").strip()[:1000]
    strengths = _clean_pair_list(payload.get("strengths"), include_action=False, limit=4)
    weak_areas = _clean_pair_list(payload.get("weak_areas"), include_action=True, limit=4)
    improvements = _clean_string_list(payload.get("actionable_improvements"), 5)
    focus_next = str(payload.get("focus_next") or "").strip()[:300]

    if existing:
        existing.analysis_date = today
        existing.data_fingerprint = fingerprint
        existing.summary = summary
        existing.strengths = strengths
        existing.weak_areas = weak_areas
        existing.actionable_improvements = improvements
        existing.focus_next = focus_next
        existing.model = model_used or service.model
        existing.created_at = utc_now_iso()
        row = existing
    else:
        row = ProgressAnalysisCache(
            user_id=user.id,
            range_key=range_key,
            analysis_date=today,
            data_fingerprint=fingerprint,
            summary=summary,
            strengths=strengths,
            weak_areas=weak_areas,
            actionable_improvements=improvements,
            focus_next=focus_next,
            model=model_used or service.model,
        )
        db.add(row)

    db.commit()
    db.refresh(row)
    return {
        "configured": True,
        "analysis": _serialize_analysis_cache(row, cached=False),
    }


# ---------------------------------------------------------------------------
# 4. Proactive Home AI Insights (cached periodically, real data comparison)
# ---------------------------------------------------------------------------
_HOME_INSIGHT_TTL_SECONDS = 4 * 3600
_VALID_INSIGHT_CATEGORIES = {
    "Performance",
    "Study",
    "Consistency",
    "Recommendation",
    "Focus",
    "Goals",
}
_VALID_INSIGHT_TONES = {"positive", "attention", "neutral"}


def _parse_iso_utc(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _build_home_insights_snapshot(db: Session, user: User, today: str) -> tuple[dict, bool]:
    """Build a strictly factual, PII-free multi-period snapshot from SQLite."""
    report_monthly = build_analytics_report(db, user, "monthly")
    daily_trend = list(report_monthly.get("daily_trend") or [])
    kpis = report_monthly.get("kpis") or {}

    last_7 = daily_trend[-7:]
    prev_7 = daily_trend[-14:-7]
    last_3 = daily_trend[-3:]
    prev_3 = daily_trend[-6:-3]

    def _avg_score(rows: list[dict]) -> float | None:
        return round(sum(float(r.get("score", 0)) for r in rows) / len(rows), 1) if rows else None

    def _sum_key(rows: list[dict], key: str) -> float:
        return round(sum(float(r.get(key, 0)) for r in rows), 1)

    d7_start = add_days(today, -6)
    d14_start = add_days(today, -13)
    d7_end_prev = add_days(today, -7)

    tasks_today = db.query(Task).filter(Task.user_id == user.id, Task.scheduled_date == today).all()
    tasks_7d = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.scheduled_date >= d7_start, Task.scheduled_date <= today)
        .all()
    )
    tasks_prev_7d = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.scheduled_date >= d14_start, Task.scheduled_date <= d7_end_prev)
        .all()
    )
    overdue_count = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.status != "completed", Task.scheduled_date < today)
        .count()
    )
    unfinished_high = sum(1 for t in tasks_today if t.status != "completed" and t.priority == "high")

    t7_total = len(tasks_7d)
    t7_done = sum(1 for t in tasks_7d if t.status == "completed")
    t7_unfinished = t7_total - t7_done
    tp7_total = len(tasks_prev_7d)
    tp7_done = sum(1 for t in tasks_prev_7d if t.status == "completed")

    # Focus & study sessions (last 7d vs prior 7d)
    sess_7d = (
        db.query(StudySession)
        .filter(
            StudySession.user_id == user.id,
            StudySession.ended_at.isnot(None),
            StudySession.local_date >= d7_start,
            StudySession.local_date <= today,
        )
        .all()
    )
    sess_prev_7d = (
        db.query(StudySession)
        .filter(
            StudySession.user_id == user.id,
            StudySession.ended_at.isnot(None),
            StudySession.local_date >= d14_start,
            StudySession.local_date <= d7_end_prev,
        )
        .all()
    )
    focus_7d = [s for s in sess_7d if s.session_type == "focus"]
    focus_prev_7d = [s for s in sess_prev_7d if s.session_type == "focus"]

    avg_focus_min_7d = (
        round((sum(s.duration_seconds or 0 for s in focus_7d) / 60.0) / len(focus_7d), 1)
        if focus_7d
        else 0.0
    )
    avg_focus_min_prev_7d = (
        round((sum(s.duration_seconds or 0 for s in focus_prev_7d) / 60.0) / len(focus_prev_7d), 1)
        if focus_prev_7d
        else 0.0
    )

    # Habits today & 7d
    habits = db.query(Habit).filter(Habit.user_id == user.id, Habit.active.is_(True)).all()
    habits_done_today = (
        db.query(HabitLog)
        .filter(HabitLog.user_id == user.id, HabitLog.log_date == today, HabitLog.completed.is_(True))
        .count()
    )
    habits_done_7d = (
        db.query(HabitLog)
        .filter(
            HabitLog.user_id == user.id,
            HabitLog.log_date >= d7_start,
            HabitLog.log_date <= today,
            HabitLog.completed.is_(True),
        )
        .count()
    )

    # Goals
    goals = db.query(Goal).filter(Goal.user_id == user.id, Goal.status != "archived").all()
    active_goals = [g for g in goals if g.status == "active"]
    soon_deadline = add_days(today, 14)
    upcoming_goal_deadlines = sum(
        1 for g in active_goals if g.deadline and today <= g.deadline <= soon_deadline
    )

    # Quizzes & recent mocks
    recent_mocks = [
        {"mode": m.get("mode"), "percentage": m.get("percentage"), "date": m.get("date")}
        for m in (report_monthly.get("mock_history") or [])[-4:]
    ]
    days_with_activity = sum(
        1
        for r in daily_trend
        if (
            r.get("score", 0) > 0
            or r.get("study_minutes", 0) > 0
            or r.get("tasks_completed", 0) > 0
            or r.get("habits_completed", 0) > 0
            or r.get("quiz_answered", 0) > 0
        )
    )

    today_row = daily_trend[-1] if daily_trend else {}
    yesterday_row = daily_trend[-2] if len(daily_trend) >= 2 else {}

    target_minutes = int(user.targets.daily_study_minutes) if user.targets else 120

    snapshot = {
        "today": today,
        "days_with_activity_last_30d": days_with_activity,
        "productivity_score": {
            "today": today_row.get("score", 0),
            "yesterday": yesterday_row.get("score", 0),
            "avg_last_7d": _avg_score(last_7),
            "avg_prev_7d": _avg_score(prev_7),
        },
        "tasks": {
            "today_total": len(tasks_today),
            "today_completed": sum(1 for t in tasks_today if t.status == "completed"),
            "today_unfinished_high_priority": unfinished_high,
            "overdue_count": overdue_count,
            "last_7d_created_or_scheduled": t7_total,
            "last_7d_completed": t7_done,
            "last_7d_unfinished": t7_unfinished,
            "last_7d_completion_pct": round((t7_done / t7_total) * 100, 1) if t7_total else None,
            "prev_7d_completion_pct": round((tp7_done / tp7_total) * 100, 1) if tp7_total else None,
        },
        "study": {
            "today_minutes": round(float(today_row.get("study_minutes", 0)), 1),
            "daily_target_minutes": target_minutes,
            "last_3d_minutes": _sum_key(last_3, "study_minutes"),
            "prev_3d_minutes": _sum_key(prev_3, "study_minutes"),
            "last_7d_hours": round(_sum_key(last_7, "study_minutes") / 60.0, 2),
            "prev_7d_hours": round(_sum_key(prev_7, "study_minutes") / 60.0, 2),
            "last_3d_daily_minutes": [
                {"date": r.get("date"), "minutes": round(float(r.get("study_minutes", 0)), 1)}
                for r in last_3
            ],
        },
        "focus_sessions": {
            "last_7d_count": len(focus_7d),
            "prev_7d_count": len(focus_prev_7d),
            "avg_minutes_last_7d": avg_focus_min_7d,
            "avg_minutes_prev_7d": avg_focus_min_prev_7d,
            "total_sessions_last_7d": len(sess_7d),
        },
        "habits": {
            "active_count": len(habits),
            "completed_today": habits_done_today,
            "completed_last_7d": habits_done_7d,
            "consistency_30d_pct": kpis.get("habit_consistency_rate", 0),
            "current_streak_days": kpis.get("current_streak", 0),
            "longest_streak_days": kpis.get("longest_streak", 0),
        },
        "quizzes": {
            "questions_answered_30d": kpis.get("quiz_attempts_count", 0),
            "accuracy_30d_pct": kpis.get("quiz_accuracy", 0),
            "recent_mocks": recent_mocks,
            "weak_topics": [
                {"topic": t.get("topic_name"), "accuracy": t.get("accuracy"), "attempts": t.get("attempts")}
                for t in (report_monthly.get("weak_topics") or [])[:3]
            ],
            "strong_topics": [
                {"topic": t.get("topic_name"), "accuracy": t.get("accuracy"), "attempts": t.get("attempts")}
                for t in (report_monthly.get("strong_topics") or [])[:3]
            ],
        },
        "goals": {
            "active_count": len(active_goals),
            "completed_count": kpis.get("goals_completed", 0),
            "avg_progress_pct": kpis.get("goals_avg_progress", 0),
            "due_within_14_days": upcoming_goal_deadlines,
        },
    }

    has_activity = any(
        (
            days_with_activity > 0,
            len(tasks_today) > 0,
            t7_total > 0,
            overdue_count > 0,
            len(habits) > 0 and habits_done_7d > 0,
            len(active_goals) > 0,
            len(sess_7d) > 0,
            kpis.get("quiz_attempts_count", 0) > 0,
        )
    )
    return snapshot, has_activity


def _clean_home_insights(val: Any, limit: int = 5) -> list[dict]:
    if not isinstance(val, list):
        return []
    out: list[dict] = []
    seen: set[str] = set()
    for item in val:
        if not isinstance(item, dict):
            continue
        raw_cat = str(item.get("category") or "Recommendation").strip().title()
        if raw_cat not in _VALID_INSIGHT_CATEGORIES:
            raw_cat = "Recommendation"
        message = re.sub(r"\s+", " ", str(item.get("message") or "").strip())
        if len(message) < 12:
            continue
        key = message.lower()
        if key in seen:
            continue
        seen.add(key)
        raw_tone = str(item.get("tone") or "neutral").strip().lower()
        tone = raw_tone if raw_tone in _VALID_INSIGHT_TONES else "neutral"
        highlights = _clean_string_list(item.get("highlights"), 3)
        improvements = _clean_string_list(item.get("improvements"), 2)
        out.append(
            {
                "category": raw_cat,
                "message": message[:240],
                "tone": tone,
                "highlights": highlights,
                "improvements": improvements,
            }
        )
        if len(out) >= limit:
            break
    return out


async def get_home_insights(
    db: Session,
    user: User,
    service: GeminiService,
    *,
    force: bool = False,
    auto: bool = True,
) -> dict:
    today = user_today(user.timezone)
    snapshot, has_activity = _build_home_insights_snapshot(db, user, today)

    raw_fp = ("v2:" + json.dumps(snapshot, sort_keys=True, separators=(",", ":"))).encode("utf-8")
    fingerprint = hashlib.sha256(raw_fp).hexdigest()

    existing = db.query(HomeInsightCache).filter(HomeInsightCache.user_id == user.id).first()

    if not has_activity:
        return {
            "configured": service.is_configured,
            "needs_data": True,
            "insights": [],
            "cached": False,
            "generated_at": None,
            "message": "Log a task, habit, study session, or quiz to unlock personalized AI insights.",
        }

    # Serve cache cleanly without calling Gemini on every Home screen open.
    # Require fingerprint schema match (v2) so upgraded insight format refreshes once automatically.
    if existing and not force and existing.insights:
        gen_dt = _parse_iso_utc(existing.generated_at)
        age_seconds = (
            (datetime.now(timezone.utc) - gen_dt).total_seconds()
            if gen_dt is not None
            else _HOME_INSIGHT_TTL_SECONDS + 1
        )
        same_day = existing.insight_date == today
        same_data = existing.data_fingerprint == fingerprint
        has_rich_format = any(
            isinstance(i, dict) and ("highlights" in i or "improvements" in i)
            for i in existing.insights
        )
        if same_day and has_rich_format and (same_data or (auto and age_seconds < _HOME_INSIGHT_TTL_SECONDS)):
            return {
                "configured": service.is_configured,
                "insights": list(existing.insights or []),
                "cached": True,
                "model": existing.model,
                "generated_at": existing.generated_at,
            }

    if not service.is_configured:
        return {
            "configured": False,
            "insights": list(existing.insights or []) if existing else [],
            "cached": bool(existing and existing.insights),
            "generated_at": existing.generated_at if existing else None,
            "message": service.status_info()["message"],
        }

    system_instruction = (
        "You are a warm, sharp, human personal productivity coach inside Rise OS. "
        "You look closely at the user's real activity data and speak to them naturally—"
        "like a thoughtful mentor who notices both their effort and their blind spots. "
        "Use natural human phrasing such as 'Congratulations!', 'Nice work!', 'Great progress!', "
        "'You're building momentum—', and 'One thing you're overlooking...'. "
        "Never invent numbers, achievements, or trends that aren't in the data. "
        "Avoid generic motivational quotes or robotic wording. "
        "Return ONLY valid JSON with no markdown fences or commentary."
    )
    user_prompt = (
        "Analyze this user's real productivity, study, habit, focus, quiz, and goal snapshot:\n"
        f"{json.dumps(snapshot, ensure_ascii=True)}\n\n"
        "Generate 3 distinct, emotionally engaging, performance-oriented insights.\n"
        "For EACH insight:\n"
        "- 'message': 1 warm, natural headline sentence grounded in real data "
        "(e.g., 'Nice work—you completed 80% of your priorities this week!' or "
        "'Great progress on your streak, though study time dipped slightly.').\n"
        "- 'highlights': 2 to 3 genuine, concise positive observations strictly supported by the numbers. "
        "If the user only has limited activity so far, honestly acknowledge what they DID start or complete "
        "(e.g., planning tasks, setting goals, logging a session) without fabricating wins.\n"
        "- 'improvements': 1 to 2 constructive, actionable areas needing improvement using natural phrasing "
        "like 'One thing you're overlooking...' or 'A small shift to try...'.\n"
        "- 'category': one of Performance, Study, Consistency, Recommendation, Focus, Goals.\n"
        "- 'tone': positive, attention, or neutral.\n\n"
        "Strict honesty rules:\n"
        "- Every number must match the snapshot exactly.\n"
        "- If days_with_activity_last_30d < 3, do NOT claim multi-week trends.\n"
        "- Only cite quiz/mock/goal figures when their counts are non-zero.\n"
        "- Keep every bullet short (under 110 characters), direct, and human.\n"
        "- Never mention JSON, fields, or databases.\n\n"
        "Return JSON with exact shape:\n"
        "{\n"
        '  "insights": [\n'
        "    {\n"
        '      "category": "Performance|Study|Consistency|Recommendation|Focus|Goals",\n'
        '      "message": "warm, data-backed headline sentence",\n'
        '      "tone": "positive|attention|neutral",\n'
        '      "highlights": ["positive observation 1", "positive observation 2"],\n'
        '      "improvements": ["One thing you\'re overlooking..."]\n'
        "    }\n"
        "  ]\n"
        "}"
    )

    payload, model_used = await service.complete_json(
        user_prompt,
        system_instruction=system_instruction,
        temperature=0.4,
    )
    raw_list = payload.get("insights") if isinstance(payload, dict) else (payload if isinstance(payload, list) else [])
    cleaned = _clean_home_insights(raw_list, limit=5)
    if not cleaned:
        raise AIProviderError(
            "invalid_response",
            "Could not extract valid insights from Gemini. Please try again.",
            status_code=502,
        )

    now_iso = utc_now_iso()
    if existing:
        existing.insight_date = today
        existing.data_fingerprint = fingerprint
        existing.insights = cleaned
        existing.model = model_used or service.model
        existing.generated_at = now_iso
        row = existing
    else:
        row = HomeInsightCache(
            user_id=user.id,
            insight_date=today,
            data_fingerprint=fingerprint,
            insights=cleaned,
            model=model_used or service.model,
            generated_at=now_iso,
        )
        db.add(row)

    db.commit()
    db.refresh(row)
    return {
        "configured": True,
        "insights": list(row.insights or []),
        "cached": False,
        "model": row.model,
        "generated_at": row.generated_at,
    }
