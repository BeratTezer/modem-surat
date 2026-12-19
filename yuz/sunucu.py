"""Gelistirme sunucusu: yuz/ klasorunu onbelleksiz sunar (telefon her zaman son halini alir).
Kullanim: python sunucu.py   ->  telefonda: adb reverse tcp:8765 tcp:8765, sonra http://localhost:8765/
"""
import http.server
import os
import socketserver

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Onbelleksiz(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", 8765), Onbelleksiz) as s:
    print("Sunucu: http://127.0.0.1:8765/")
    s.serve_forever()
