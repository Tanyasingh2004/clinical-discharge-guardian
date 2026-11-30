"""
CareGuardian Root Python Application Entrypoint
Exports the ASGI `app` callable from index.py
"""

from index import app

__all__ = ["app"]
