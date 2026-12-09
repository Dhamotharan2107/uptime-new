"""Vercel entry point.

Vercel's Python runtime imports this module and looks for an ASGI ``app``.
The real application lives one directory up (``manager/main.py``), so we put
that directory on ``sys.path`` and make it the working directory — several
modules open files with relative paths (``static/login.html``,
``Design System Overview/dist``).
"""

import os
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
os.chdir(BASE_DIR)

# Vercel has no writable disk and no long-lived process.
os.environ.setdefault("RUN_WORKERS", "0")
os.environ.setdefault("DB_DRIVER", os.environ.get("DB_DRIVER", "postgres"))

from main import app  # noqa: E402,F401  (Vercel looks for `app`)
