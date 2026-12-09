"""Score census_ab.ts output files (2026-12-09).

    python3 scripts/rapier_resting_contact/score.py <census.txt> [more.txt ...]

One line per file. Analytic answer 38.475 m (v0 6 m/s, mu 0.05, 10 s of pure
sliding). A run is wrong if it ends more than 1 m from it:

  lost  = ends SHORT: velocity was lost (the resting-contact bug)
  dead  = the subset of lost that has STOPPED (|vx| < 0.01 at 10 s; a clean
          slide is still doing ~1.1 m/s)
  long  = ends LONG: less friction work than a pure slide

Score BOTH directions. The 2026-12-05 dossier counted only "lost", which was
complete on core 0.30 (zero long) but not on core 0.36, where long becomes the
dominant non-clean class. Measured 2026-12-09: the long group rocks and hops
(median dY 3-4.5 cm, |w|max ~0.5 rad/s), so it spends some time out of full
contact. That is plausible at e = 0.8 and is ~4% over 40 m, not a dead stop.
The per-group medians printed below are what made that call.
"""
import re
import statistics as st
import sys

A = 38.475
LINE = re.compile(
    r'^(\S+).*parts=\s*(\d+)\s+x@10s=\s*(-?[\d.]+)\s+vx=\s*(-?[\d.]+)\s+dY=([\d.]+)\s+\|w\|max=([\d.]+)'
)


def score(path: str) -> None:
    rows, errs = [], []
    for line in open(path):
        m = LINE.search(line)
        if m:
            rows.append(dict(name=m[1], x=float(m[3]), vx=float(m[4]), dy=float(m[5]), w=float(m[6])))
        elif line.startswith(('ERR', '??')):
            errs.append(line.split()[1].rstrip(':'))
    n = len(rows)
    if not n:
        print(f'{path}: no rows')
        return
    groups = {
        'clean': [r for r in rows if abs(r['x'] - A) <= 1],
        'lost': [r for r in rows if r['x'] < A - 1],
        'long': [r for r in rows if r['x'] > A + 1],
    }
    dead = [r for r in groups['lost'] if abs(r['vx']) < 0.01]
    pc = lambda k: f'{k:3d} ({100 * k / n:4.1f}%)'
    print(
        f"{path.split('/')[-1]:24s} n={n}  clean {pc(len(groups['clean']))}  lost {pc(len(groups['lost']))}"
        f"  dead {pc(len(dead))}  long {pc(len(groups['long']))}  ERR {errs or '-'}"
    )
    for g, rs in groups.items():
        if rs:
            print(
                f"    {g:5s} median: |w|max {st.median(r['w'] for r in rs):5.2f} rad/s"
                f"  dY {st.median(r['dy'] for r in rs):.3f} m  vx@10s {st.median(r['vx'] for r in rs):5.2f}"
            )


for p in sys.argv[1:]:
    score(p)
