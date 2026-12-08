"""MoM prompt construction and output validation."""

import json
import re
from datetime import datetime
from typing import Any


GENERATOR_NAME = "Smart MoM"
MEETING_TYPES = {
    "product",
    "sales_client",
    "engineering",
    "hr_recruitment",
    "finance_legal",
    "review_retro",
    "internal_sync",
    "other",
}
MEETING_TYPE_LABELS = {
    "product": "Product",
    "sales_client": "Sales / Client",
    "engineering": "Engineering",
    "hr_recruitment": "HR / Recruitment",
    "finance_legal": "Finance / Legal",
    "review_retro": "Review / Retro",
    "internal_sync": "Internal sync",
    "other": "Meeting",
}
FORBIDDEN_LABELS = {"discussion", "note", "point", "update", "misc"}
ROW_PRIORITY = {
    "decision": 6,
    "action": 6,
    "risk": 5,
    "open question": 5,
    "problem": 5,
    "owner": 4,
    "timeline": 4,
    "rule": 4,
    "standard": 4,
    "principle": 3,
    "benefit": 3,
    "today": 2,
    "example": 2,
}

_WORD_PATTERN = re.compile(r"[^\W_]+(?:['’][^\W_]+)*(?:-[^\W_]+)*", re.UNICODE)
_EMOJI_RANGES = (
    (0x2300, 0x23FF),
    (0x2600, 0x27BF),
    (0x2B00, 0x2BFF),
    (0x1F000, 0x1FAFF),
)


class MomOutputValidationError(ValueError):
    """Raised when a generated MoM cannot be safely normalized."""


def resolve_participant_names(
    attendees: list[str] | None,
    segments: list[dict[str, Any]] | None,
) -> list[str]:
    attendee_names = list(
        dict.fromkeys(
            name.strip()
            for name in attendees or []
            if isinstance(name, str) and name.strip()
        )
    )
    speakers: list[str] = []
    names_by_speaker: dict[str, str] = {}

    for segment in segments or []:
        if not isinstance(segment, dict):
            continue
        speaker = segment.get("speaker")
        if not isinstance(speaker, str) or not speaker.strip():
            continue
        speaker = speaker.strip()
        if speaker not in speakers:
            speakers.append(speaker)

        name = segment.get("speaker_name")
        if (
            isinstance(name, str)
            and len(name.strip()) > 1
            and name.strip().casefold() != speaker.casefold()
            and not re.fullmatch(r"speaker_\d+", name.strip(), re.IGNORECASE)
        ):
            names_by_speaker[speaker] = name.strip()

    if speakers and all(speaker in names_by_speaker for speaker in speakers):
        return list(dict.fromkeys(names_by_speaker[speaker] for speaker in speakers))
    return attendee_names


def format_mom_date(date_text: str) -> str:
    """Format the meeting date as DD.MM.YYYY without inventing a date."""
    for date_format in ("%B %d, %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(date_text, date_format).strftime("%d.%m.%Y")
        except ValueError:
            pass
    return date_text if date_text and date_text != "N/A" else "Date not provided"


def build_mom_prompt(
    transcript: str,
    context: str,
    attendees: str,
    date: str,
    time: str,
) -> str:
    return f"""You are an experienced meeting editor. Turn the transcript into concise, human, board-ready Minutes of Meeting. Group related ideas by topic; merge overlap; omit chit-chat; report insights rather than a transcript. Never invent facts. Respect anything participants explicitly excluded. Attribute only where ownership or a named client matters, using the real speaker names. Wrap people, clients, companies, products, and systems in _underscores_.

Return ONLY one JSON object with this shape:
{{
  "meetingType": "product | sales_client | engineering | hr_recruitment | finance_legal | review_retro | internal_sync | other",
  "header": {{"eyebrow": "Meeting type, DD.MM.YYYY", "title": "2-5 word subject", "tagline": "12 words maximum"}},
  "meta": {{"date": "DD.MM.YYYY", "participants": "optional", "time": "optional"}},
  "greeting": "Hi All,\\n\\nPlease find below the MoM of our subject held on DD.MM.YYYY.",
  "summary": {{"intro": "The main points from our review are:", "keyPoints": ["3-4 active-voice headlines, at most 10 words each"], "next": "Next, we will ..."}},
  "sections": [{{"title": "concise 1-3 word heading suitable for sidebar navigation", "subtitle": "3-6 words", "rows": [{{"label": "1-3 words", "text": "At most 28 words."}}]}}],
  "signoff": {{"closing": "Regards,", "generator": "Smart MoM"}}
}}

Content rules:
- Use 4-6 topic-driven sections. Each section has 3-6 concise rows; use at most 26 rows total and 750 words total. Omit empty topics; never pad.
- Summary has 3-4 headlines, at most 40 words combined, followed by one most important next move beginning exactly "Next, we will".
- Each row has a concrete label and 1-2 short sentences, at most 28 words. Prefer labels Problem, Today, Decision, Rule, Action, Benefit, Risk, Example, Principle, Owner, Timeline, Standard, Open question, or a short domain label. Never use Discussion, Note, Point, Update, or Misc.
- Fold decisions, actions, owners, deadlines, and unresolved matters into their relevant topic rows. Put the owner's real name inline. Do not add a separate follow-up section, table, priority, or status.
- Do not output Agenda, Decisions Made, Action Items, Open Issues, Next Steps, Mood, Out of Scope, a note/footnote, markdown tables, or commentary about tone.
- The subject is inferred from the meeting, not copied from a filename. Keep titles complete. No emoji, HTML, or markdown except _Name_ italics.
- meetingType must be one of the listed values; use other if unclear. Include participants/time only when supplied.

Meeting context: {context}
Meeting date: {date}
Meeting time: {time}
Participants: {attendees}

Transcript:
{transcript}
"""


def _word_count(text: str) -> int:
    return len(_WORD_PATTERN.findall(text))


def _contains_emoji(text: str) -> bool:
    return any(
        any(start <= ord(character) <= end for start, end in _EMOJI_RANGES)
        or ord(character) == 0xFE0F
        for character in text
    )


def _read_json(raw_output: str) -> dict[str, Any]:
    if not isinstance(raw_output, str) or not raw_output.strip():
        raise MomOutputValidationError("The model returned an empty MoM.")

    start = raw_output.find("{")
    if start < 0:
        raise MomOutputValidationError("The model output did not contain a JSON object.")

    try:
        value, _ = json.JSONDecoder().raw_decode(raw_output[start:])
    except json.JSONDecodeError as error:
        raise MomOutputValidationError(f"Invalid MoM JSON: {error.msg}.") from error
    if not isinstance(value, dict):
        raise MomOutputValidationError("The MoM JSON root must be an object.")
    return value


def _required_text(data: Any, key: str, path: str) -> str:
    if not isinstance(data, dict):
        raise MomOutputValidationError(f"{path} must be an object.")
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        raise MomOutputValidationError(f"{path}.{key} must be a non-empty string.")
    value = value.strip()
    if _contains_emoji(value):
        raise MomOutputValidationError(f"{path}.{key} must not contain emoji.")
    return value


def _row_priority(row: dict[str, Any]) -> int:
    label = str(row.get("label", "")).strip().lower()
    return ROW_PRIORITY.get(label, 1)


def _drop_lowest_priority_rows(sections: list[dict[str, Any]]) -> bool:
    candidates = []
    for section_index, section in enumerate(sections):
        rows = section["rows"]
        if len(rows) > 3:
            for row_index, row in enumerate(rows):
                candidates.append(
                    (_row_priority(row), -section_index, -row_index, section_index, row_index)
                )
    if not candidates:
        return False
    _, _, _, section_index, row_index = min(candidates)
    sections[section_index]["rows"].pop(row_index)
    return True


def _total_words(document: dict[str, Any]) -> int:
    def strings(value: Any):
        if isinstance(value, str):
            yield value
        elif isinstance(value, dict):
            for child in value.values():
                yield from strings(child)
        elif isinstance(value, list):
            for child in value:
                yield from strings(child)

    return sum(_word_count(value) for value in strings(document))


def normalize_mom_output(
    raw_output: str,
    *,
    expected_date: str | None = None,
    participants: str | None = None,
    time: str | None = None,
    condense: bool = False,
) -> str:
    document = _read_json(raw_output)
    errors = []

    meeting_type = document.get("meetingType")
    if not isinstance(meeting_type, str) or meeting_type not in MEETING_TYPES:
        document["meetingType"] = "other"

    header = document.get("header")
    title = _required_text(header, "title", "header")
    tagline = _required_text(header, "tagline", "header")
    if not 2 <= _word_count(title) <= 5:
        errors.append("header.title must contain 2-5 words")
    if _word_count(tagline) > 12:
        errors.append("header.tagline must contain at most 12 words")

    meta = document.get("meta")
    date = expected_date or _required_text(meta, "date", "meta")
    if not isinstance(meta, dict):
        raise MomOutputValidationError("meta must be an object.")
    if not date:
        raise MomOutputValidationError("meta.date must be provided.")
    meta["date"] = date
    if participants and participants != "N/A":
        meta["participants"] = participants
    else:
        meta.pop("participants", None)
    if time and time != "N/A":
        meta["time"] = time
    else:
        meta.pop("time", None)
    for optional_field in ("participants", "time"):
        if optional_field in meta:
            _required_text(meta, optional_field, "meta")

    summary = document.get("summary")
    intro = _required_text(summary, "intro", "summary")
    next_move = _required_text(summary, "next", "summary")
    if not next_move.startswith("Next, we will "):
        errors.append('summary.next must begin with "Next, we will"')
    key_points = summary.get("keyPoints") if isinstance(summary, dict) else None
    if not isinstance(key_points, list):
        raise MomOutputValidationError("summary.keyPoints must be an array.")
    if condense and len(key_points) > 4:
        key_points = key_points[:4]
    valid_key_points = []
    for point in key_points:
        if not isinstance(point, str) or not point.strip() or _contains_emoji(point):
            if not condense:
                errors.append("summary.keyPoints must contain non-empty, emoji-free strings")
            continue
        valid_key_points.append(point.strip())
    key_points = valid_key_points
    if len(key_points) < 3 or len(key_points) > 4:
        errors.append("summary.keyPoints must contain 3-4 headlines")
    if any(_word_count(point) > 10 for point in key_points):
        if condense and len(key_points) > 3:
            key_points = [point for point in key_points if _word_count(point) <= 10][:4]
        if any(_word_count(point) > 10 for point in key_points):
            errors.append("each summary key point must contain at most 10 words")
    while condense and len(key_points) > 3 and sum(map(_word_count, key_points)) > 40:
        key_points.pop()
    if sum(map(_word_count, key_points)) > 40:
        errors.append("summary key points must contain at most 40 words combined")
    summary["intro"] = intro
    summary["keyPoints"] = key_points
    summary["next"] = next_move

    sections = document.get("sections")
    if not isinstance(sections, list):
        raise MomOutputValidationError("sections must be an array.")
    if condense and len(sections) > 6:
        if any(not isinstance(section, dict) for section in sections):
            raise MomOutputValidationError("Every section must be an object.")
        ranked_sections = sorted(
            enumerate(sections),
            key=lambda item: (
                sum(_row_priority(row) for row in item[1].get("rows", []) if isinstance(row, dict)),
                -item[0],
            ),
            reverse=True,
        )
        kept_indices = {index for index, _ in ranked_sections[:6]}
        sections = [section for index, section in enumerate(sections) if index in kept_indices]
    if len(sections) < 4 or len(sections) > 6:
        errors.append("sections must contain 4-6 topics")

    normalized_sections = []
    for section_index, section in enumerate(sections):
        section_path = f"sections[{section_index}]"
        section_title = _required_text(section, "title", section_path)
        subtitle = _required_text(section, "subtitle", section_path)
        if not 1 <= _word_count(section_title) <= 3:
            errors.append(f"{section_path}.title must contain 1-3 words")
        if not 3 <= _word_count(subtitle) <= 6:
            errors.append(f"{section_path}.subtitle must contain 3-6 words")
        rows = section.get("rows") if isinstance(section, dict) else None
        if not isinstance(rows, list):
            raise MomOutputValidationError(f"{section_path}.rows must be an array.")
        clean_rows = []
        for row_index, row in enumerate(rows):
            row_path = f"{section_path}.rows[{row_index}]"
            try:
                label = _required_text(row, "label", row_path)
                text = _required_text(row, "text", row_path)
            except MomOutputValidationError as error:
                if condense:
                    continue
                errors.append(str(error))
                continue
            row_errors = []
            if not 1 <= _word_count(label) <= 3:
                row_errors.append(f"{row_path}.label must contain 1-3 words")
            if label.casefold() in FORBIDDEN_LABELS:
                row_errors.append(f"{row_path}.label is forbidden")
            if _word_count(text) > 28:
                row_errors.append(f"{row_path}.text must contain at most 28 words")
            if row_errors:
                if condense:
                    continue
                errors.extend(row_errors)
                continue
            clean_rows.append({"label": label, "text": text})

        if condense and len(clean_rows) > 6:
            ranked_rows = sorted(
                enumerate(clean_rows),
                key=lambda item: (_row_priority(item[1]), -item[0]),
                reverse=True,
            )
            kept_indices = {index for index, _ in ranked_rows[:6]}
            clean_rows = [row for index, row in enumerate(clean_rows) if index in kept_indices]

        label_counts: dict[str, int] = {}
        filtered_rows = []
        for row in clean_rows:
            label_key = row["label"].casefold()
            label_counts[label_key] = label_counts.get(label_key, 0) + 1
            if label_counts[label_key] > 2:
                if condense:
                    continue
                errors.append(f"{section_path} repeats label {row['label']!r} more than twice")
                continue
            filtered_rows.append(row)
        clean_rows = filtered_rows
        if len(clean_rows) < 3:
            errors.append(f"{section_path}.rows must contain at least 3 valid rows")
        section["title"] = section_title
        section["subtitle"] = subtitle
        section["rows"] = clean_rows
        normalized_sections.append(section)

    if errors:
        raise MomOutputValidationError("; ".join(errors))

    document["sections"] = normalized_sections
    document["summary"] = summary
    document["meetingType"] = (
        document["meetingType"]
        if document["meetingType"] in MEETING_TYPES
        else "other"
    )
    header["eyebrow"] = (
        f"{MEETING_TYPE_LABELS[document['meetingType']]}, {date}"
    )
    document["header"] = header
    document["greeting"] = (
        f"Hi All,\n\nPlease find below the MoM of our {title} held on {date}."
    )
    document["signoff"] = {"closing": "Regards,", "generator": GENERATOR_NAME}

    if not condense and sum(len(section["rows"]) for section in normalized_sections) > 26:
        raise MomOutputValidationError("MoM exceeds the 26-row limit.")
    if not condense and _total_words(document) > 750:
        raise MomOutputValidationError("MoM exceeds the 750-word limit.")
    while condense and sum(len(section["rows"]) for section in normalized_sections) > 26:
        if not _drop_lowest_priority_rows(normalized_sections):
            raise MomOutputValidationError("MoM cannot meet the 26-row limit without emptying a topic.")
    while condense and _total_words(document) > 750:
        if not _drop_lowest_priority_rows(normalized_sections):
            raise MomOutputValidationError("MoM cannot meet the 750-word limit without truncating content.")

    final_row_count = sum(len(section["rows"]) for section in normalized_sections)
    if final_row_count > 26 or _total_words(document) > 750:
        raise MomOutputValidationError("MoM exceeds the document-wide content limits.")

    return json.dumps(document, ensure_ascii=False)


def generate_validated_mom_output(
    client: Any,
    prompt: str,
    *,
    model: str,
    token_limit: int,
    token_parameter: str = "max_tokens",
    expected_date: str | None = None,
    participants: str | None = None,
    time: str | None = None,
) -> str:
    def request(messages: list[dict[str, str]]) -> str:
        response = client.chat.completions.create(
            model=model,
            messages=messages,
            **{token_parameter: token_limit},
        )
        choices = getattr(response, "choices", None)
        if not choices:
            raise MomOutputValidationError("The model returned no MoM response.")
        message = getattr(choices[0], "message", None)
        content = getattr(message, "content", None)
        if not isinstance(content, str) or not content.strip():
            raise MomOutputValidationError("The model returned an empty MoM response.")
        return content

    initial_output = request([{"role": "user", "content": prompt}])
    try:
        return normalize_mom_output(
            initial_output,
            expected_date=expected_date,
            participants=participants,
            time=time,
        )
    except MomOutputValidationError as first_error:
        retry_output = request(
            [
                {"role": "user", "content": prompt},
                {"role": "assistant", "content": initial_output},
                {
                    "role": "user",
                    "content": (
                        "Repair the JSON MoM to satisfy every stated content limit. "
                        "Condense to the limits and merge related rows. Do not truncate "
                        "sentences or add facts. Validation feedback: "
                        f"{first_error}"
                    ),
                },
            ]
        )
    return normalize_mom_output(
        retry_output,
        expected_date=expected_date,
        participants=participants,
        time=time,
        condense=True,
    )
