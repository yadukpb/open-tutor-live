"""Score reviewed voice recordings; standard library only. Never infer acoustics from UI events."""
import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

KINDS = {"reply", "interruption", "silence", "noise", "backchannel"}


def quantiles(values):
    values = sorted(values)
    def at(p):
        return values[max(0, math.ceil(len(values) * p) - 1)] if values else None
    return {"n": len(values), "p50_ms": at(.5), "p95_ms": at(.95), "max_ms": max(values) if values else None}


def score(data):
    if data.get("schema_version") != 1:
        raise ValueError("schema_version must be 1")
    metadata = data["metadata"]
    for field in ("commit", "hardware", "browser", "audio_device", "output_route", "models", "measurement_method"):
        if not metadata.get(field):
            raise ValueError(f"metadata.{field} is required")
    if metadata["measurement_method"] not in ("reviewed_recording", "synthetic_fixture"):
        raise ValueError("Use reviewed_recording or synthetic_fixture; callbacks are not acoustic evidence")
    groups = defaultdict(list)
    identities = set()
    for row in data["observations"]:
        key = (row["scenario"], row["run"])
        if key in identities:
            raise ValueError(f"Duplicate scenario/run: {key}")
        identities.add(key)
        if row["kind"] not in KINDS or row["condition"] not in ("warm", "cold"):
            raise ValueError("Invalid kind/condition")
        if row["kind"] == "reply" and not isinstance(row.get("premature_reply"), bool):
            raise ValueError("Reply observations require reviewer premature_reply boolean")
        # All labels reference the same captured recording timeline, in milliseconds.
        for name in ("start_ms", "end_ms", "first_meaningful_audio_ms", "old_audio_stopped_ms"):
            value = row.get(name)
            if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0):
                raise ValueError(f"Invalid {name}")
        if row["end_ms"] <= row["start_ms"]:
            raise ValueError("Observation end must follow start")
        for name in ("first_meaningful_audio_ms", "old_audio_stopped_ms"):
            if row.get(name) is not None and not row["start_ms"] <= row[name] <= row["end_ms"]:
                raise ValueError(f"{name} must fall inside observation window")
        if not isinstance(row.get("unexpected_output"), bool) or not isinstance(row.get("false_stop"), bool):
            raise ValueError("Reviewer must label unexpected_output and false_stop as booleans")
        groups[row["condition"]].append(row)
    if not groups:
        raise ValueError("No observations; do not publish an empty benchmark")
    results = {}
    gates = data.get("gates", {"reply_p95_ms": 1200, "interrupt_p95_ms": 200, "deadline_ms": 10000})
    for name in ("reply_p95_ms", "interrupt_p95_ms", "deadline_ms"):
        if not isinstance(gates.get(name), (int, float)) or not math.isfinite(gates[name]) or gates[name] <= 0:
            raise ValueError(f"Invalid gate: {name}")
    for condition, rows in groups.items():
        replies, stops, missed, premature, ignored = [], [], 0, 0, 0
        reply_count = interrupt_count = 0
        for row in rows:
            start, end = row["start_ms"], row["end_ms"]
            if row["kind"] == "reply":
                reply_count += 1
                # Start is annotated learner speech end; missing/late replies stay in denominator.
                audio = row.get("first_meaningful_audio_ms")
                if row.get("premature_reply") is True:
                    premature += 1
                if audio is None or audio - start > gates["deadline_ms"]:
                    if end - start < gates["deadline_ms"]:
                        raise ValueError("Missing/late reply needs a full deadline observation window")
                    missed += 1
                else:
                    replies.append(audio - start)
            elif row["kind"] == "interruption":
                interrupt_count += 1
                stopped = row.get("old_audio_stopped_ms")
                if stopped is None:
                    ignored += 1
                else:
                    stops.append(stopped - start)
        result = {
            "observations": len(rows), "replies_eligible": reply_count,
            "replies_missed_or_late": missed,
            "response_rate": (reply_count - missed) / reply_count if reply_count else None,
            "reply_latency": quantiles(replies), "premature_replies": premature,
            "interruptions_eligible": interrupt_count, "interruptions_ignored": ignored,
            "interruption_stop_latency": quantiles(stops),
            "unexpected_output": sum(r["unexpected_output"] for r in rows),
            "false_stops": sum(r["false_stop"] for r in rows),
        }
        # Insufficient evidence is neither a pass nor a failure.
        enough = reply_count >= 200 and interrupt_count >= 50 and all(any(r["kind"] == k for r in rows) for k in KINDS)
        violations = missed or ignored or premature or result["unexpected_output"] or result["false_stops"]
        violations = violations or (bool(replies) and max(replies) > gates["deadline_ms"])
        violations = violations or (result["reply_latency"]["p95_ms"] or 0) > gates["reply_p95_ms"]
        violations = violations or (result["interruption_stop_latency"]["p95_ms"] or 0) > gates["interrupt_p95_ms"]
        result["gate"] = "fail" if violations else "pass" if enough else "insufficient_evidence"
        results[condition] = result
    return {"schema_version": 1, "metadata": metadata, "gates": gates,
            "synthetic": metadata["measurement_method"] == "synthetic_fixture", "results": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        report = score(json.loads(args.input.read_text()))
    except (ValueError, KeyError, TypeError) as error:
        parser.error(str(error))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    print(json.dumps(report["results"], indent=2))
    if any(r["gate"] != "pass" for r in report["results"].values()) or report["synthetic"]:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
