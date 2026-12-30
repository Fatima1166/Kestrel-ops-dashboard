"""WSGI entrypoint for PythonAnywhere (and gunicorn/waitress).

On PythonAnywhere, open Web -> WSGI configuration file and replace its contents with:

    import sys
    project_home = '/home/YOUR_USERNAME/Kestrel-ops-dashboard'
    if project_home not in sys.path:
        sys.path.insert(0, project_home)
    from backend.wsgi import application  # noqa: F401
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# Safe defaults behind PythonAnywhere's HTTPS proxy; can be overridden via .env.
os.environ.setdefault("OPS_TRUST_PROXY", "1")
os.environ.setdefault("OPS_SECURE_COOKIE", "1")

from backend.app import app as application  # noqa: E402, F401
