"""Local audio helpers (no network)."""

import math
import shutil
import subprocess
from pathlib import Path

_FFPROBE = shutil.which("ffprobe")


def probe_duration(path: Path) -> float | None:
    """Audio length in seconds via ffprobe, or None if ffprobe is missing or can't tell."""
    if not _FFPROBE:
        return None
    try:
        out = subprocess.run(
            [_FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
            capture_output=True,
            text=True,
            timeout=15,
        ).stdout.strip()
        return clean_duration(float(out))
    except (ValueError, OSError, subprocess.SubprocessError):
        return None


def clean_duration(value: float | None) -> float | None:
    """Accept only finite, positive durations (browsers report Infinity for some WebM recordings)."""
    if value is None or not math.isfinite(value) or value <= 0:
        return None
    return round(value, 3)
