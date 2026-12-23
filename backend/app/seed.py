from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import CurrentAffairsEntry, Question, Subject, Topic
from app.seed_gk import STATIC_GK_ENTRIES
from app.seed_questions import SEED_QUESTIONS, SUBJECT_DEFS


def seed_system_data(db: Session) -> None:
    """Idempotently seed shared SSC CGL Tier-I curriculum, 120 starter MCQs, and 16 Static GK entries.

    Never seeds user tasks, habits, goals, notes, quiz attempts, or fake current affairs news.
    """
    subject_by_slug: dict[str, Subject] = {}
    topic_by_slug: dict[str, Topic] = {}

    for s_def in SUBJECT_DEFS:
        subj = db.query(Subject).filter(Subject.slug == s_def["slug"]).first()
        if not subj:
            subj = Subject(
                user_id=None,
                is_system=True,
                slug=s_def["slug"],
                name=s_def["name"],
                short_name=s_def["short_name"],
                description=s_def["description"],
                color=s_def["color"],
                icon=s_def["icon"],
                sort_order=s_def["sort_order"],
            )
            db.add(subj)
            db.flush()
        subject_by_slug[s_def["slug"]] = subj

        for t_slug, t_name, t_desc in s_def["topics"]:
            topic = db.query(Topic).filter(Topic.slug == t_slug).first()
            if not topic:
                topic = Topic(
                    subject_id=subj.id,
                    user_id=None,
                    is_system=True,
                    slug=t_slug,
                    name=t_name,
                    description=t_desc,
                )
                db.add(topic)
                db.flush()
            topic_by_slug[t_slug] = topic

    existing_q_keys = {
        row[0] for row in db.query(Question.seed_key).filter(Question.seed_key.isnot(None)).all()
    }
    for seed_key, s_slug, t_slug, difficulty, prompt, options, correct_idx, explanation in SEED_QUESTIONS:
        if seed_key in existing_q_keys:
            continue
        db.add(
            Question(
                user_id=None,
                is_system=True,
                seed_key=seed_key,
                subject_id=subject_by_slug[s_slug].id,
                topic_id=topic_by_slug[t_slug].id,
                prompt=prompt,
                options=options,
                correct_index=correct_idx,
                explanation=explanation,
                difficulty=difficulty,
            )
        )

    existing_gk_keys = {
        row[0]
        for row in db.query(CurrentAffairsEntry.seed_key)
        .filter(CurrentAffairsEntry.seed_key.isnot(None))
        .all()
    }
    for entry in STATIC_GK_ENTRIES:
        if entry["seed_key"] in existing_gk_keys:
            continue
        db.add(
            CurrentAffairsEntry(
                user_id=None,
                is_system=True,
                seed_key=entry["seed_key"],
                content_type="static_gk",
                title=entry["title"],
                summary=entry["summary"],
                category=entry["category"],
                published_date=entry["published_date"],
                source_label=entry["source_label"],
                source_url=None,
            )
        )

    db.commit()
