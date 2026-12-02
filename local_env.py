"""Load KEY=VALUE lines from ./.env into os.environ for local runs.

Variables already set in the environment win, so GitHub Actions secrets (and
anything exported by hand) are never overridden. No dependency on python-dotenv.
"""

from __future__ import annotations

import os
from pathlib import Path


def load(path: Path | None = None) -> None:
    path = path or Path(__file__).with_name(".env")
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.removeprefix("export ").partition("=")
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        if key and key not in os.environ:
            os.environ[key] = value
