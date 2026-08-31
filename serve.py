#!/usr/bin/env python3
"""Локальний статичний сервер із підтримкою Range-запитів.

`python3 -m http.server` не вміє Range і на запит частини файлу віддає весь
файл із кодом 200. Safari у такому разі відмовляється програвати відео — hero
лишається чорним. Chrome це терпить, тому баг видно не одразу.

На реальному хостингу (nginx, Netlify, Vercel, GitHub Pages) Range працює
з коробки — цей файл потрібен тільки для локального перегляду.

    python3 serve.py [порт]
"""

import os
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")


class RangeHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        SimpleHTTPRequestHandler.end_headers(self)

    def send_head(self):
        header = self.headers.get("Range")
        if not header:
            return SimpleHTTPRequestHandler.send_head(self)

        m = RANGE_RE.match(header.strip())
        if not m:
            return SimpleHTTPRequestHandler.send_head(self)

        path = self.translate_path(self.path)
        if os.path.isdir(path):
            return SimpleHTTPRequestHandler.send_head(self)
        try:
            f = open(path, "rb")
        except OSError:
            self.send_error(404, "File not found")
            return None

        size = os.fstat(f.fileno()).st_size
        first, last = m.group(1), m.group(2)

        if first == "":                      # bytes=-500 — останні N байтів
            if last == "":
                f.close()
                self.send_error(400, "Invalid range")
                return None
            length = min(int(last), size)
            start = size - length
            end = size - 1
        else:
            start = int(first)
            end = int(last) if last else size - 1
            end = min(end, size - 1)

        if start >= size or start > end:
            f.close()
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None

        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Last-Modified", self.date_time_string(os.fstat(f.fileno()).st_mtime))
        self.end_headers()
        self._remaining = end - start + 1
        return f

    def copyfile(self, source, outputfile):
        remaining = getattr(self, "_remaining", None)
        try:
            if remaining is None:
                return SimpleHTTPRequestHandler.copyfile(self, source, outputfile)
            self._remaining = None
            while remaining > 0:
                chunk = source.read(min(64 * 1024, remaining))
                if not chunk:
                    break
                outputfile.write(chunk)
                remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            # Плеєр обірвав завантаження — звичайна річ при перемотці відео.
            pass


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
    root = os.path.dirname(os.path.abspath(__file__))
    handler = partial(RangeHandler, directory=root)
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        print(f"ЛІВАДА → http://localhost:{port}  (Range: так)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
