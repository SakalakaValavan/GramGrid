"""Start this version's own server.py so that it can be reached from outside the container."""
import http.server
import os
import sys

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")
sys.path.insert(0, APP)
os.chdir(APP)
import server  # noqa: E402

server.ThreadingHTTPServer = lambda address, handler: http.server.ThreadingHTTPServer(("0.0.0.0", address[1]), handler)
sys.argv = ["server.py", "--no-browser"]
server.main()
