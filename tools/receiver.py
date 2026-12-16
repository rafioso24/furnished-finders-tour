"""Tiny local file receiver so a browser page can save renders into the repo.

Usage: python3 tools/receiver.py [port]   (default 8796)
POST /screenshots/<dir>/<name>.png with the PNG bytes as the body. Only paths under
screenshots/, blender/textures/proc/ and blender/export/ are accepted (.png, .glb, .json). Binds to 127.0.0.1 only.
"""
import http.server, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALLOWED = [os.path.join(ROOT, "screenshots"), os.path.join(ROOT, "blender", "textures", "proc"), os.path.join(ROOT, "blender", "export")]


class H(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")

    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()

    def do_POST(self):
        dest = os.path.realpath(os.path.join(ROOT, self.path.lstrip("/")))
        if not any(dest.startswith(a + os.sep) for a in ALLOWED) or not dest.endswith((".png", ".glb", ".json")):
            self.send_response(403); self._cors(); self.end_headers(); return
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        data = self.rfile.read(int(self.headers["Content-Length"]))
        open(dest, "wb").write(data)
        self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(str(len(data)).encode())


http.server.HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8796), H).serve_forever()
