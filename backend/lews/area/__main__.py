"""python -m lews.area {now,replay,serve} (m17_5).

now     one bulletin from the forecast of the next 7 days
replay  one bulletin for a past week, for the demo: replay --date 2024-09-07 (Open-Meteo archive, 2022 onwards)
serve   a new bulletin every 3 hours (Docker service `area`)
"""
import argparse

from lews.area import feed


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m lews.area")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("now")
    r = sub.add_parser("replay")
    r.add_argument("--date", required=True, help="first day of the week, YYYY-MM-DD (UTC)")
    sub.add_parser("serve")
    a = ap.parse_args(argv)
    if a.cmd == "serve":
        feed.serve()
    b = feed.make(getattr(a, "date", None))
    print(f"{b['kind']}: {b['issued_utc']} -> {b['until_utc']}, {b['n_cells']} cells")
    for x in b["districts"]:
        mm = "-" if x["r72_max_mm"] is None else f"{x['r72_max_mm']:.0f} mm / {b['rain_window_h']} h"
        print(f"  {x['name']}: alert={x['alert']}, {x['alert_km2']:.1f} of {x['high_km2']:.1f} km2 High, {mm}")


if __name__ == "__main__":
    main()
