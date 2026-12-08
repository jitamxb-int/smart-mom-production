"""
LLM Generation Task — EXISTING
Generates MoM, Summary, and Key Points from transcript using gpt-4o.
This is the existing task; do not break it.
"""
import asyncio
from datetime import datetime
from celery import shared_task
from app.worker.celery_app import celery_app
from app.core.config import settings
from app.routes.mom_generation import (
    build_mom_prompt,
    format_mom_date,
    generate_validated_mom_output,
    resolve_participant_names,
)
import logging

logger = logging.getLogger(__name__)


def format_ist_for_display(date_time_input):
    """
    Format date_time (stored as IST) for display in MoM.
    No conversion needed - just format the stored IST time.
    Returns: (date_str, time_str in 24-hour format)
    """
    try:
        if isinstance(date_time_input, datetime):
            dt = date_time_input
        elif isinstance(date_time_input, str):
            # Parse the IST string (format: YYYY-MM-DDTHH:mm:ss)
            dt = datetime.fromisoformat(date_time_input)
        else:
            return "N/A", "N/A"

        # Format for display
        date_str = dt.strftime("%B %d, %Y")
        time_str = dt.strftime("%H:%M")  # 24-hour format
        return date_str, time_str
    except Exception as e:
        logger.warning(f"Failed to format date_time '{date_time_input}': {e}")
        return "N/A", "N/A"


def get_sync_db():
    """Get synchronous MongoDB client for Celery tasks."""
    from pymongo import MongoClient
    client = MongoClient(settings.mongo_uri)
    return client[settings.mongo_db_name]


def get_openai_client():
    from openai import OpenAI
    return OpenAI(api_key=settings.openai_api_key)


SUMMARY_PROMPT = """Provide a concise executive summary (3-5 sentences) of the following meeting:

Transcript:
{transcript}

Context: {context}
"""

KEY_POINTS_PROMPT = """Extract the top 5-10 key points from this meeting transcript as a numbered list:

Transcript:
{transcript}

Context: {context}
"""


@celery_app.task(bind=True, name="app.worker.tasks.llm_generate.generate_llm_output", max_retries=3)
def generate_llm_output(self, meeting_id: str, output_type: str):
    """
    Generate LLM output (mom | summary | key_points) for a meeting.
    output_type: 'mom' | 'summary' | 'key_points'
    """
    db = get_sync_db()
    openai_client = get_openai_client()

    try:
        meeting = db.meetings.find_one({"meeting_id": meeting_id})
        if not meeting:
            logger.error(f"Meeting {meeting_id} not found for llm_generate")
            return

        transcript = meeting.get("transcript", {})
        if not transcript:
            logger.warning(f"No transcript for meeting {meeting_id}")
            return

        # Format transcript with speaker names for better LLM context
        segments = transcript.get("segments", [])
        if segments:
            # Build formatted transcript with speaker names
            formatted_lines = []
            for seg in segments:
                speaker_label = seg.get("speaker", "UNKNOWN")
                speaker_name = seg.get("speaker_name", "")
                display_name = speaker_name if speaker_name else speaker_label
                text = seg.get("text", "")
                formatted_lines.append(f"{display_name}: {text}")
            transcript_text = "\n".join(formatted_lines)
        else:
            transcript_text = transcript.get("text", "")

        # Extract additional meeting metadata for MoM
        context = meeting.get("context", "N/A")
        attendees = meeting.get("attendees", [])
        participant_names = resolve_participant_names(attendees, segments)
        attendees_str = ", ".join(participant_names) if participant_names else "N/A"
        date_time = meeting.get("date_time", "")

        # Format date for display (stored as IST, display as-is)
        date_str, time_str = format_ist_for_display(date_time)

        mom_date = format_mom_date(date_str)
        prompts = {
            "mom": build_mom_prompt(
                transcript=transcript_text,
                context=context,
                attendees=attendees_str,
                date=mom_date,
                time=time_str,
            ),
            "summary": SUMMARY_PROMPT.format(transcript=transcript_text, context=context),
            "key_points": KEY_POINTS_PROMPT.format(transcript=transcript_text, context=context),
        }

        if output_type not in prompts:
            logger.error(f"Unknown output_type: {output_type}")
            return

        # Use higher max_tokens for MoM to accommodate detailed format
        max_tokens_val = 4000 if output_type == "mom" else 2000

        if output_type == "mom":
            output_text = generate_validated_mom_output(
                openai_client,
                prompts[output_type],
                model="gpt-4o-mini",
                token_limit=max_tokens_val,
                expected_date=mom_date,
                participants=attendees_str if attendees_str != "N/A" else None,
                time=time_str if time_str != "N/A" else None,
            )
        else:
            response = openai_client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{"role": "user", "content": prompts[output_type]}],
                max_tokens=max_tokens_val,
            )
            output_text = response.choices[0].message.content
        field_map   = {"mom": "mom", "summary": "summary", "key_points": "key_points"}
        field       = field_map[output_type]

        db.meetings.update_one(
            {"meeting_id": meeting_id},
            {"$set": {
                field:       output_text,
                "updated_at": datetime.now(timezone.utc),
            }},
        )
        logger.info(f"Generated {output_type} for meeting {meeting_id}")

    except Exception as exc:
        logger.error(f"LLM generate error for {meeting_id}: {exc}")
        raise self.retry(exc=exc, countdown=5)
