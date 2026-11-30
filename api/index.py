"""
CareGuardian Vercel Serverless Function Entrypoint
Exports the ASGI `app` callable
"""

import sys
from pathlib import Path

# Ensure root directory is in sys.path
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from index import app

__all__ = ["app"]
