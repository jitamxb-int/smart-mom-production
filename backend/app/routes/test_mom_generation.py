import json
from types import SimpleNamespace

import pytest

from app.routes.mom_generation import (
    MomOutputValidationError,
    format_mom_date,
    generate_validated_mom_output,
    normalize_mom_output,
    resolve_participant_names,
)


def valid_document(rows_per_section=4):
    labels = ["Decision", "Action", "Risk", "Crawler", "Pricing", "Owner"]
    return {
        "meetingType": "product",
        "header": {
            "eyebrow": "Product, 07.12.2026",
            "title": "Product Review",
            "tagline": "Clear priorities for the next release.",
        },
        "meta": {"date": "07.12.2026"},
        "greeting": "Hi All,",
        "summary": {
            "intro": "The main points from our review are:",
            "keyPoints": [
                "Make setup easier",
                "Keep review steps human",
                "Confirm the launch window",
            ],
            "next": "Next, we will confirm the launch window.",
        },
        "sections": [
            {
                "title": f"Topic {section_index}",
                "subtitle": "Decisions and immediate follow through",
                "rows": [
                    {
                        "label": labels[row_index],
                        "text": f"Topic {section_index} has a concrete agreed outcome for the team.",
                    }
                    for row_index in range(rows_per_section)
                ],
            }
            for section_index in range(1, 7)
        ],
        "signoff": {"closing": "Regards,", "generator": "Smart MoM"},
    }


def as_json(document):
    return json.dumps(document)


def test_normalizes_meeting_metadata_and_signoff():
    document = valid_document()
    document["meetingType"] = "unclassified"
    output = json.loads(
        normalize_mom_output(
            as_json(document),
            expected_date="07.12.2026",
            participants="Asha, Farhan",
            time="14:30",
        )
    )

    assert output["meetingType"] == "other"
    assert output["meta"] == {
        "date": "07.12.2026",
        "participants": "Asha, Farhan",
        "time": "14:30",
    }
    assert output["header"]["eyebrow"] == "Meeting, 07.12.2026"
    assert output["greeting"].startswith("Hi All,\n\nPlease find below")
    assert output["signoff"] == {"closing": "Regards,", "generator": "Smart MoM"}


def test_retry_condenses_rows_without_truncating_text():
    oversized_output = as_json(valid_document(rows_per_section=5))

    with pytest.raises(MomOutputValidationError, match="26-row"):
        normalize_mom_output(oversized_output)

    output = json.loads(normalize_mom_output(oversized_output, condense=True))
    assert sum(len(section["rows"]) for section in output["sections"]) == 26
    assert all(
        len(row["text"].split()) <= 28
        for section in output["sections"]
        for row in section["rows"]
    )


def test_condensing_drops_overlong_rows_instead_of_truncating():
    document = valid_document()
    document["sections"][0]["rows"][0]["text"] = "word " * 29

    with pytest.raises(MomOutputValidationError, match="28 words"):
        normalize_mom_output(as_json(document))

    output = json.loads(normalize_mom_output(as_json(document), condense=True))
    assert len(output["sections"][0]["rows"]) == 3
    assert all("word " * 29 != row["text"] for row in output["sections"][0]["rows"])


@pytest.mark.parametrize(
    "label",
    ["Discussion", "Note", "Point", "Update", "Misc"],
)
def test_rejects_forbidden_row_labels(label):
    document = valid_document()
    document["sections"][0]["rows"][0]["label"] = label

    with pytest.raises(MomOutputValidationError, match="forbidden"):
        normalize_mom_output(as_json(document))


def test_rejects_long_key_points_and_emoji():
    document = valid_document()
    document["summary"]["keyPoints"][0] = (
        "This headline contains far too many words for its strict ten word limit now"
    )
    with pytest.raises(MomOutputValidationError, match="10 words"):
        normalize_mom_output(as_json(document))

    document = valid_document()
    document["sections"][0]["rows"][0]["text"] = "The plan is ready 🚀."
    with pytest.raises(MomOutputValidationError, match="emoji"):
        normalize_mom_output(as_json(document))


def test_rejects_section_titles_longer_than_three_words():
    document = valid_document()
    document["sections"][0]["title"] = "Lead Validation Workflow and Routing"

    with pytest.raises(MomOutputValidationError, match="title must contain 1-3 words"):
        normalize_mom_output(as_json(document))


def test_formats_pipeline_dates_without_inventing_missing_dates():
    assert format_mom_date("December 07, 2026") == "07.12.2026"
    assert format_mom_date("N/A") == "Date not provided"


def test_uses_complete_transcript_speaker_names_instead_of_attendee_placeholders():
    segments = [
        {"speaker": "SPEAKER_00", "speaker_name": "Abhishek Rungta"},
        {"speaker": "SPEAKER_01", "speaker_name": "Sudip"},
        {"speaker": "SPEAKER_00", "speaker_name": "Abhishek Rungta"},
        {"speaker": "SPEAKER_02", "speaker_name": "Tarak"},
    ]

    assert resolve_participant_names(["a", "ab", "c"], segments) == [
        "Abhishek Rungta",
        "Sudip",
        "Tarak",
    ]


def test_falls_back_to_attendees_when_speaker_names_are_incomplete():
    segments = [
        {"speaker": "SPEAKER_00", "speaker_name": "Abhishek Rungta"},
        {"speaker": "SPEAKER_01", "speaker_name": ""},
    ]

    assert resolve_participant_names(["Asha", "Farhan"], segments) == [
        "Asha",
        "Farhan",
    ]


def test_model_output_is_retried_once_then_condensed():
    content = as_json(valid_document(rows_per_section=5))
    responses = [
        SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))]),
        SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))]),
    ]
    calls = []

    class FakeClient:
        class chat:
            class completions:
                @staticmethod
                def create(**kwargs):
                    calls.append(kwargs)
                    return responses.pop(0)

    output = json.loads(
        generate_validated_mom_output(
            FakeClient(),
            "prompt",
            model="test-model",
            token_limit=4000,
            expected_date="07.12.2026",
        )
    )

    assert len(calls) == 2
    assert len(calls[1]["messages"]) == 3
    assert sum(len(section["rows"]) for section in output["sections"]) == 26
