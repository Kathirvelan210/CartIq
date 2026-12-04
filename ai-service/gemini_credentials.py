"""Credential rotation for the private recipe service."""
import os
from pathlib import Path
import re
import subprocess
import tempfile
from threading import Lock

import httpx
from fastapi import HTTPException

_rotation = Lock()

def _file():
    return Path.home() / ".cartiq" / "gemini.key"

def current_key():
    if os.name != "nt":
        try:
            return _file().read_text(encoding="ascii").strip()
        except FileNotFoundError:
            pass
    return os.getenv("GEMINI_API_KEY", "")

def _persist(key):
    if os.name == "nt":
        launcher = Path(__file__).resolve().parent.parent / "configuration" / "Start-CartIqGemini.ps1"
        subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                        "-File", str(launcher), "-SaveKeyOnly", "-ReadKeyFromStdin"],
                       input=(key + "\n").encode("ascii"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       timeout=12, check=True, creationflags=subprocess.CREATE_NO_WINDOW)
    else:
        dest = _file()
        dest.parent.mkdir(mode=0o700, exist_ok=True, parents=True)
        fd, temp = tempfile.mkstemp(dir=dest.parent)
        try:
            with os.fdopen(fd, "w", encoding="ascii") as out:
                out.write(key)
                out.flush()
                os.fsync(out.fileno())
            os.replace(temp, dest)
        finally:
            Path(temp).unlink(missing_ok=True)

def replace_key(key):
    if not re.fullmatch(r"[!-~]{8,512}", key):
        raise HTTPException(400, "Enter a valid API key.")
    model = os.getenv("GEMINI_MODEL", "")
    if not re.fullmatch(r"gemini-[0-9]+\.[0-9]+-flash(?:-lite)?", model):
        raise HTTPException(503, "Configure the recipe service model first.")
    with _rotation:
        try:
            result = httpx.get(f"https://generativelanguage.googleapis.com/v1beta/models/{model}",
                               headers={"x-goog-api-key": key}, timeout=8, follow_redirects=False)
            if result.status_code in (400, 401, 403, 404):
                raise HTTPException(400, "The key cannot access the configured Gemini model.")
            result.raise_for_status()
            if "generateContent" not in result.json()["supportedGenerationMethods"]:
                raise HTTPException(400, "The model does not support recipe generation.")
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            raise HTTPException(502, "Gemini key verification is temporarily unavailable.") from None
        try:
            _persist(key)
        except (OSError, subprocess.SubprocessError):
            raise HTTPException(503, "The recipe service could not save the new key.") from None
        os.environ["GEMINI_API_KEY"] = key
