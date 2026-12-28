"""python -m lews.lab {serve,bridge,replay,ai2} (m17_2, m17_6).

serve   the lab service (uvicorn, 127.0.0.1:8700; Docker: --host 0.0.0.0)
bridge  copies new packets from Anh Nhat's server.js: --source http://<machine>:5000 (or LEWS_LAB_SOURCE)
replay  plays a measured CSV again: replay results/lab/run3_2212.csv --speed 10
ai2     AI2 of Anh Nhat in shadow (127.0.0.1:8701); needs scikit-learn and results/lab/ai2/best_landslide_classifier.joblib
"""
import argparse
import os

from lews.lab import clients


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m lews.lab")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8700)
    m = sub.add_parser("ai2")
    m.add_argument("--host", default="127.0.0.1")
    m.add_argument("--port", type=int, default=8701)
    b = sub.add_parser("bridge")
    b.add_argument("--source", default=os.environ.get("LEWS_LAB_SOURCE"))
    b.add_argument("--every", type=float, default=2.0)
    r = sub.add_parser("replay")
    r.add_argument("file")
    r.add_argument("--speed", type=float, default=10.0)
    for x in (b, r):
        x.add_argument("--service", default=clients.SERVICE)
    a = ap.parse_args(argv)
    if a.cmd == "serve":
        import uvicorn

        from lews.lab.service import create_app
        uvicorn.run(create_app(), host=a.host, port=a.port, log_level="info")
    elif a.cmd == "ai2":
        import uvicorn

        from lews.lab import ai2
        uvicorn.run(ai2.create_app(), host=a.host, port=a.port, log_level="info")
    elif a.cmd == "bridge":
        if not a.source:
            ap.error("bridge needs the address of server.js: --source http://<machine>:5000, or LEWS_LAB_SOURCE in .env "
                     "(same machine as Docker: http://host.docker.internal:5000)")
        clients.bridge(a.source, a.service, a.every)
    else:
        if a.speed <= 0:
            ap.error("--speed must be > 0")
        print(clients.replay(a.file, a.service, a.speed))


if __name__ == "__main__":
    main()
