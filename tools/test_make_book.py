#!/usr/bin/env python3
"""Offline tests for tools/make_book.py (no network): python3 tools/test_make_book.py"""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_book as mb  # noqa: E402

fails = []


def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        fails.append(name)


PES = {n: mb.peers(n) for n in mb.BOX}
SEED = mb.read_book()
P6 = SEED[0]  # a real 6x6 puzzle from book.gno, proven unique
P9 = SEED[1]

# A page drawn exactly like render.gno's drawGrid (6x6, 2x3 boxes).
PAGE6 = """# Daily Grid · round 0

Opened 2026-12-08 00:00 UTC · 6x6 · 13 givens

```
+-------+-------+
| 4 5 . | . 3 . |
| . . 2 | . 1 . |
+-------+-------+
| 1 4 . | 6 5 . |
| . . 6 | . . . |
+-------+-------+
| . . 4 | . . . |
| . 6 . | . . 4 |
+-------+-------+
```

Finished.
"""

check("parse_drawn 6x6", mb.parse_drawn(PAGE6) == (6, "45..3./..2.1./14.65./..6.../..4.../.6...4"))
check("parse_drawn matches book round 0", mb.parse_drawn(PAGE6) == P6)
check("no grid -> None", mb.parse_drawn("# Not found\n\n[Back](/r/x)\n") is None)
check("ragged grid -> None", mb.parse_drawn("```\n| 1 2 |\n| 3 |\n```\n") is None)
big = "```\n" + "".join("| " + " ".join(row) + " |\n" for row in P9[1].split("/")) + "```\n"
check("parse_drawn 9x9", mb.parse_drawn(big) == P9)

# parse_added
txt = "# header\n\n24 6 " + P6[1] + "\n25 9 " + P9[1] + "\n"
check("parse_added reads rows", mb.parse_added(txt, 24) == [P6, P9])
for name, bad in [("gap in rounds", "24 6 " + P6[1] + "\n26 9 " + P9[1] + "\n"),
                  ("wrong start", "23 6 " + P6[1] + "\n"),
                  ("bad size", "24 7 " + P6[1] + "\n")]:
    try:
        mb.parse_added(bad, 24)
        check("parse_added rejects " + name, False)
    except ValueError:
        check("parse_added rejects " + name, True)

# prove
check("prove: seed book is fine", mb.prove(SEED[:4], PES) is None)
two = (6, "45..3./..2.1./14.65./..6.../..4.../.6...." )  # last given removed: still consistent, maybe not unique
r = mb.prove([two], PES)
check("prove: one given fewer is caught (not unique or below floor)", r is not None and "puzzle 0" in r)
check("prove: inconsistent caught", "inconsistent" in (mb.prove([(6, "44..3./..2.1./14.65./..6.../..4.../.6...4")], PES) or ""))
sparse = (6, "4...../....../....../....../....../.....4")
check("prove: below the realm floor caught", "fewer givens" in (mb.prove([sparse], PES) or ""))
check("prove: names the bad index", (mb.prove([P6, P9, sparse], PES) or "").startswith("puzzle 2"))

# extend
new = mb.extend(SEED, 4, random.Random(7), PES)
check("extend: count", len(new) == 4)
check("extend: sizes alternate by round (24 even -> 6x6)", [n for n, _ in new] == [6, 9, 6, 9])
check("extend: every new puzzle is proven", mb.prove(new, PES) is None)
check("extend: new puzzles are new", not set(g for _, g in new) & set(g for _, g in SEED))
odd = mb.extend(SEED[:3], 2, random.Random(7), PES)
check("extend: start parity follows len(entries)", [n for n, _ in odd] == [9, 6])

# compare
rec = [P6, P9, P6]
check("compare: match", mb.compare(rec, [P6, P9, P6])[0] == 0)
check("compare: missing on chain = 4", mb.compare(rec, [P6, P9])[0] == 4)
check("compare: extra on chain = 3", mb.compare(rec[:2], [P6, P9, P6])[0] == 3)
changed = (9, ("1" if P9[1][0] != "1" else "2") + P9[1][1:])
check("compare: different givens = 3", changed != P9 and mb.compare(rec, [P6, changed, P6])[0] == 3)
check("compare: different size = 3", mb.compare(rec, [P6, (6, P9[1]), P6])[0] == 3)
check("compare: empty chain vs record = 4", mb.compare(rec, [])[0] == 4)

print(f"{'FAILED' if fails else 'OK'} {len(fails)} failures")
sys.exit(1 if fails else 0)
