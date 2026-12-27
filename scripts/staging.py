#!/usr/bin/env python3
"""Local staging: serve web copy on :8765, never touches production data
except public reads. Usage: python3 scripts/staging.py"""
import http.server,functools,pathlib
root=pathlib.Path(__file__).resolve().parent.parent
http.server.ThreadingHTTPServer(('127.0.0.1',8765),
 functools.partial(http.server.SimpleHTTPRequestHandler,directory=root)).serve_forever()
