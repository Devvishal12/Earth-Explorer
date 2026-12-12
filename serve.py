"""Serve Earth Explorer locally, including the NIST timestamp route."""

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from time import time_ns
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

NIST_TIMESTAMP = "https://www.time.gov/zzz__a488368fede6a4f6af987757331e9d095b79c293.cgi"


class EarthExplorerHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path != "/api/atomic-time":
            return super().do_GET()

        try:
            url = f"{NIST_TIMESTAMP}?disablecache={time_ns() // 1_000_000}"
            request = Request(url, headers={"User-Agent": "EarthExplorer-Time/1.0"})
            with urlopen(request, timeout=5) as response:
                timestamp = response.read(1024)
        except (URLError, OSError):
            self.send_error(503, "NIST timestamp temporarily unavailable")
            return

        self.send_response(200)
        self.send_header("Content-Type", "application/xml")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(timestamp)))
        self.end_headers()
        self.wfile.write(timestamp)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3001)
    args = parser.parse_args()
    root = Path(__file__).resolve().parent

    def handler(*request):
        return EarthExplorerHandler(*request, directory=root)

    with ThreadingHTTPServer((args.bind, args.port), handler) as server:
        print(f"Serving Earth Explorer at http://{args.bind}:{args.port}", flush=True)
        server.serve_forever()
