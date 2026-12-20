"""Resolve the directory containing Fog Mode's JSON data files."""

from __future__ import annotations

import os
from pathlib import Path


def resolve_data_dir() -> Path:
    """Locate ``data/`` in env override, Lambda bundle, or local repo root."""
    env_dir = os.getenv("FOGMODE_DATA_DIR")
    if env_dir:
        candidate = Path(env_dir)
        if candidate.is_dir():
            return candidate

    app_dir = Path(__file__).resolve().parent
    # Bundled layout (e.g. AWS Lambda /var/task/app + /var/task/data)
    bundled = app_dir.parent / "data"
    if bundled.is_dir():
        return bundled

    # Local repository layout (backend/app + repo-root/data)
    return app_dir.parents[1] / "data"
