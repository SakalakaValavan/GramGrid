"""
Open any GramGrid version from one page.

Run:  python open_all_versions.py        then pick a version in the browser

Each version runs with its own server and its own database, in versions/<name>/,
so it behaves as it did on the day it was made. Python standard library only.
v0 is a Streamlit app and also needs:  pip install streamlit
"""
import importlib.util
import os
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
VERSIONS = os.path.join(ROOT, "versions")
PORT = int(os.environ.get("GRAMGRID_MENU_PORT", "8090"))
running = {}          # name -> (process, port)
lock = threading.Lock()


def names():
    return [n for n in os.listdir(VERSIONS) if os.path.isdir(os.path.join(VERSIONS, n)) and n != "pictures"]


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def answers(port):
    try:
        socket.create_connection(("127.0.0.1", port), 0.3).close()
        return True
    except OSError:
        return False


def start(name):
    """Start one version if it is not running yet, and return its address."""
    with lock:
        proc, port = running.get(name, (None, 0))
        if proc is None or proc.poll() is not None:
            folder, port, env = os.path.join(VERSIONS, name), free_port(), dict(os.environ)
            if os.path.exists(os.path.join(folder, "server.py")):
                env["GRAMGRID_PORT"] = str(port)
                cmd = [sys.executable, "server.py", "--no-browser"]
            else:
                if importlib.util.find_spec("streamlit") is None:
                    raise RuntimeError("streamlit")
                cmd = [sys.executable, "-m", "streamlit", "run", "app.py", "--server.port", str(port), "--server.address",
                       "127.0.0.1", "--server.headless", "true", "--browser.gatherUsageStats", "false"]
            proc = subprocess.Popen(cmd, cwd=folder, env=env)
            running[name] = (proc, port)
    for _ in range(150):
        if answers(port):
            return f"http://127.0.0.1:{port}/"
        if proc.poll() is not None:
            break
        time.sleep(0.2)
    raise RuntimeError(f"{name} did not start. The window you ran this from shows why.")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=VERSIONS, **kwargs)

    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        path = self.path.split("?")[0]
        if not path.startswith("/open/"):
            return super().do_GET()
        name = path[len("/open/"):]
        if name not in names():
            return self.send_error(404)
        try:
            address = start(name)
        except RuntimeError as e:
            address = f"/index.html#{'streamlit' if str(e) == 'streamlit' else 'failed'}"
            if address.endswith("failed"):
                print(e)
        self.send_response(302)
        self.send_header("Location", address)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()


def main():
    port = PORT if not answers(PORT) else free_port()
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{port}/"
    print(f"All GramGrid versions: {url}\nKeep this window open. Press Ctrl+C to stop.")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        for proc, _ in running.values():
            proc.terminate()


if __name__ == "__main__":
    main()
