import os
import json
import tempfile
import logging
from pathlib import Path

beat_title = ""
beat_code = ""
status_path = os.getenv("STATE_FILE", "status.json")


def persist_status() -> None:
    """Persist the latest beat data as JSON so it can be served without a fresh fetch."""
    path = Path(status_path)
    payload = {"title": beat_title, "code": beat_code}

    json_data = json.dumps(payload, indent=2)

    try:
        # Write to a temp file in the same directory, then swap it in with
        # os.replace so the file watcher never reads a half-written file.
        fd, tmp_name = tempfile.mkstemp(
            dir=path.resolve().parent, prefix=f".{path.name}.", suffix=".tmp"
        )

        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
                tmp_file.write(json_data)

            os.replace(tmp_name, path)
        except BaseException:
            Path(tmp_name).unlink(missing_ok=True)
            raise
    except OSError as exc:
        logging.warning("Failed to write status file %s: %s", path, exc)


def read_status_file() -> None:
    global beat_title
    global beat_code
    """Read JSON from disk and update the data object attributes."""
    path = Path(status_path)

    try:
        content = path.read_text(encoding="utf-8")

        # Parse the JSON string into a dictionary
        parsed_json = json.loads(content)
        beat_title = parsed_json.get("title", "")
        beat_code = parsed_json.get("code", "")

    except FileNotFoundError:
        beat_title = ""
        beat_code = ""

    except (json.JSONDecodeError, OSError) as exc:
        logging.warning("Failed to read or parse status file %s: %s", path, exc)
        beat_title = ""
        beat_code = ""
