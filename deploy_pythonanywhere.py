"""Deploy the public Shuttle client and initialize its private evaluation data."""

import base64
import io
import json
import mimetypes
import os
from pathlib import Path, PurePosixPath
import secrets
import subprocess
import sys
from zipfile import ZipFile

account = "rishavsinghania01"
host = f"{account}.pythonanywhere.com"
root = Path.home() / "shuttle-demo"
private = root / "private"
assets = root / "public-ui"
api = root / "api"

if Path.home().name != account or not (api / "manage.py").is_file():
    raise SystemExit("Run this in the intended PythonAnywhere account with the API checked out.")

private.mkdir(mode=0o700, exist_ok=True)
assets.mkdir(exist_ok=True)


def read_or_create(name, defaults):
    path = private / name
    if not path.exists():
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w") as stream:
            json.dump(defaults, stream)
    return json.loads(path.read_text())


production = read_or_create("production.json", {
    "DJANGO_SECRET_KEY": secrets.token_urlsafe(64),
    "DJANGO_ENV": "production",
    "DJANGO_ALLOWED_HOSTS": host,
    "CORS_ALLOWED_ORIGINS": f"https://{host}",
    "SQLITE_PATH": str(private / "warehouse.sqlite3"),
})
demo_defaults = {}
for role in ("ADMIN", "TECHNICIAN", "AUDITOR"):
    demo_defaults[f"EVAL_{role}_USERNAME"] = f"demo_{role.lower()}"
    demo_defaults[f"EVAL_{role}_PASSWORD"] = secrets.token_urlsafe(24)
demo = read_or_create("demo-accounts.json", demo_defaults)

blob = Path(__file__).with_name("pythonanywhere-ui-build.zip").read_bytes()
if not blob.startswith(b"PK"):
    blob = base64.b64decode(blob, validate=True)
with ZipFile(io.BytesIO(blob)) as archive:
    names = [PurePosixPath(name) for name in archive.namelist()]
    if PurePosixPath("index.html") not in names or any(
        name != PurePosixPath("index.html") and (
            len(name.parts) != 2 or name.parts[0] != "assets" or ".." in name.parts
        ) for name in names
    ):
        raise SystemExit("Unexpected paths in the compiled UI.")
    archive.extractall(assets)

for command in (("migrate", "--noinput"), ("seed_demo",), ("check",)):
    subprocess.run([sys.executable, str(api / "manage.py"), *command], check=True,
                   env={**os.environ, **production, **demo}, cwd=api)

shim = '''
import json
import mimetypes
import os
from pathlib import Path
import sys

root = Path.home() / "shuttle-demo"
sys.path.insert(0, str(root / "api"))
os.environ.update(json.loads((root / "private" / "production.json").read_text()))
from config.wsgi import application as django_app

ui = root / "public-ui"
public_files = {"/app/": ui / "index.html"}
public_files.update({"/app/assets/" + asset.name: asset
                     for asset in (ui / "assets").iterdir() if asset.is_file()})


def application(environ, start_response):
    path = environ.get("PATH_INFO")
    method = environ.get("REQUEST_METHOD")
    if path == "/app" and method in {"GET", "HEAD"}:
        start_response("308 Permanent Redirect", [("Location", "/app/")])
        return [b""]
    if path in public_files and method in {"GET", "HEAD"}:
        file = public_files[path]
        data = file.read_bytes()
        content_type = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        cache = "no-cache" if path == "/app/" else "public, max-age=31536000, immutable"
        start_response("200 OK", [
            ("Content-Type", content_type),
            ("Content-Length", str(len(data))),
            ("Cache-Control", cache),
            ("X-Content-Type-Options", "nosniff"),
        ])
        return [data if method == "GET" else b""]
    return django_app(environ, start_response)
'''.lstrip()
wsgi = Path("/var/www") / f"{account}_pythonanywhere_com_wsgi.py"
if not wsgi.is_file():
    raise SystemExit("Create the PythonAnywhere web app before deploying.")
wsgi.write_text(shim)
print("SHUTTLE_DEPLOY_READY")
