"""python -m lews.lsa {serve,check}

serve   the LSA service and its demo page (uvicorn; --host 127.0.0.1 --port 8601; Docker: --host 0.0.0.0)
check   loads the pack, the model and the map, prints the checks (exit 1 when the model is not OK)
"""
import argparse
import json
import sys


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m lews.lsa")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8601)
    c = sub.add_parser("check")
    c.add_argument("--model", default=None, help="model file (default LEWS_LSA_MODEL or backend/results/lsa2_8/models/)")
    a = ap.parse_args(argv)
    if a.cmd == "serve":
        import uvicorn

        from lews.lsa.service import create_app
        uvicorn.run(create_app(), host=a.host, port=a.port, log_level="info")
        return
    from lews.lsa import model
    from lews.lsa.maps import MapLayer
    layer = MapLayer()
    print(json.dumps({"map_sources": layer.sources}, indent=1))
    try:
        b = model.load(a.model)
    except model.ModelError as e:
        print(f"LSA model not OK: {e}")
        sys.exit(1)
    print(json.dumps({"status": b.status, "model_path": b.model_path, "model_sha256": b.model_sha256,
                      "pack": b.pack_sha256}, indent=1))


if __name__ == "__main__":
    main()
