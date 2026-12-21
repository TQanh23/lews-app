"""python -m lews.api [--host 127.0.0.1] [--port 8000]: the read-only API (m17_1) under uvicorn."""
import argparse

import uvicorn

from lews.api.app import create_app


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m lews.api", description="LEWS read-only API (m17_1)")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8000)
    a = ap.parse_args(argv)
    uvicorn.run(create_app(), host=a.host, port=a.port)


if __name__ == "__main__":
    main()
