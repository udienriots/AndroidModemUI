#!/usr/bin/env python3
import argparse
import http.server
import os
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
WEB_ROOT = ROOT / "AndroidModemUI" / "web"
LOCAL_DATA = Path(tempfile.gettempdir()) / "universal-modem-ui"
LOCAL_DATA.mkdir(mode=0o700, parents=True, exist_ok=True)
os.environ.setdefault("MODEM_UI_DATA_DIR", str(LOCAL_DATA))

MAX_BODY_BYTES = 65536


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_ROOT), **kwargs)

    def do_GET(self):
        self._dispatch()

    def do_POST(self):
        self._dispatch()

    def do_DELETE(self):
        self._dispatch()

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"status":"ok"}')

    def _dispatch(self):
        parsed = urlsplit(self.path)
        if parsed.path.startswith("/cgi-bin/api"):
            self._serve_cgi(parsed)
        elif self.command == "GET":
            super().do_GET()
        else:
            self.send_response(405)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"success": false, "error": "Method not allowed."}')

    def _serve_cgi(self, parsed):
        raw_len = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_len)
        except ValueError:
            self.send_response(400)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"success": false, "error": "Invalid Content-Length."}')
            return

        if length < 0 or length > MAX_BODY_BYTES:
            self.send_response(413)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"success": false, "error": "Request body too large."}')
            return

        body = self.rfile.read(length) if length else b""
        env = os.environ.copy()
        env.update({
            "REQUEST_METHOD": self.command,
            "PATH_INFO": parsed.path[len("/cgi-bin/api"):],
            "QUERY_STRING": parsed.query,
            "CONTENT_LENGTH": str(len(body)),
            "HTTP_HOST": self.headers.get("Host", ""),
            "HTTP_ORIGIN": self.headers.get("Origin", ""),
            "HTTP_COOKIE": self.headers.get("Cookie", ""),
            "HTTP_X_MODEM_CSRF": self.headers.get("X-Modem-CSRF", ""),
        })
        script = WEB_ROOT / "cgi-bin" / "api"
        proc = subprocess.run(
            ["/bin/sh", str(script)],
            input=body,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=15,
        )
        raw = proc.stdout
        normalized = raw.replace(b"\r\n", b"\n")
        if b"\n\n" in normalized:
            headers, payload = normalized.split(b"\n\n", 1)
            lines = headers.decode("latin1").split("\n")
        else:
            lines, payload = [], raw

        status = 200
        response_headers = []
        has_content_type = False
        for line in lines:
            if ":" in line:
                key, value = line.split(":", 1)
                key = key.strip()
                value = value.strip()
                if key.lower() == "status":
                    try:
                        status = int(value.split()[0])
                    except ValueError:
                        status = 500
                else:
                    if key.lower() == "content-type":
                        has_content_type = True
                    response_headers.append((key, value))
        if status == 200 and proc.returncode != 0:
            stripped = payload.lstrip()
            if not (stripped.startswith(b"{") or stripped.startswith(b"[")):
                status = 500

        self.send_response(status)
        for key, value in response_headers:
            self.send_header(key, value)
        if not has_content_type:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    os.chdir(WEB_ROOT)
    http.server.ThreadingHTTPServer((args.host, args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
