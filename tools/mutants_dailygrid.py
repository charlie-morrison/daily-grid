#!/usr/bin/env python3
"""Mutation check for r/dailygrid: each mutant must make `gno test ./r/dailygrid/` fail.

    python3 tools/mutants_dailygrid.py [--only M3]

Copies src/ into a scratch dir inside this folder (removed afterwards), applies one textual mutation at a time,
runs the tests and prints RED (caught) or SURVIVED. Exit 0 only when every mutant is red and the unmutated copy
is green; exit 4 otherwise. A mutation whose anchor text is missing is reported as STALE and counts as a failure,
so the list cannot silently rot when the code changes.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
GNO = Path(os.environ.get("GNO") or shutil.which("gno") or Path.home() / "go" / "bin" / "gno")
F = "r/dailygrid/dailygrid.gno"
R = "r/dailygrid/render.gno"

MUTANTS = [
    ("M1 author may play", F, "if caller == author {", "if false && caller == author {"),
    ("M2 reveal while open", F, "if t < roundEnd(round) {", "if t < roundStart(round) {"),
    ("M3 reveal window off by one", F, "if t >= roundEnd(round)+revealWindow {", "if t > roundEnd(round)+revealWindow {"),
    ("M4 digest ignores player", F, '"|" + player + "|" + g.String()', '"|" + g.String()'),
    ("M5 wrong grid counted", F, "if err := gridcheck.Check(p, g); err != nil {\n\t\tr.wrong++", "if err := gridcheck.Check(p, g); err != nil && false {\n\t\tr.wrong++"),
    ("M17 Verify says correct to anything", F, "if err := gridcheck.Check(p, g); err != nil {\n\t\treturn err.Error()", "if err := gridcheck.Check(p, g); err != nil && false {\n\t\treturn err.Error()"),
    ("M6 rank reversed", R, "out[i-1].At > s.At ||", "out[i-1].At < s.At ||"),
    ("M7 streak stays alive too long", F, "if prev < roundAt(now())-2 {", "if prev < roundAt(now())-3 {"),
    ("M8 uppercase hash accepted", F, "r >= 'a' && r <= 'f')", "r >= 'a' && r <= 'f' || r >= 'A' && r <= 'F')"),
    ("M9 anyone adds puzzles", F, "if cur.Previous().Address() != author {", "if false {"),
    ("M10 double reveal", F, "\tc.Revealed = true\n", "\n"),
    ("M11 hash not checked", F, "salt) != c.Hash {", "salt) == \"-\" {"),
    ("M12 salt too long accepted", F, "len(salt) > maxSalt {", "len(salt) > maxSalt+1 {"),
    ("M13 leaderboard by fewest solves", R, "return a.solved > b.solved", "return a.solved < b.solved"),
    ("M14 commit time not moved on re-commit", F,
     "r.commits.Set(caller.String(), &commitRec{Hash: hash, At: t, Height: runtime.ChainHeight()})",
     "if old := r.commits.Get(caller.String()); old != nil { old.(*commitRec).Hash = hash } else { r.commits.Set(caller.String(), &commitRec{Hash: hash, At: t, Height: runtime.ChainHeight()}) }"),
    ("M15 inconsistent puzzle accepted", F, "if err := gridcheck.Consistent(g); err != nil {", "if err := gridcheck.Consistent(g); err != nil && false {"),
    ("M16 no-puzzle round commit", F, "if _, ok := puzzleFor(k); !ok {\n\t\tpanic(\"dailygrid: no puzzle is open right now\")",
     "if _, ok := puzzleFor(k); !ok && k < 0 {\n\t\tpanic(\"dailygrid: no puzzle is open right now\")"),
]


def run_tests(root):
    p = subprocess.run([str(GNO), "test", "./r/dailygrid/"], cwd=root, capture_output=True, text=True, timeout=900)
    return p.returncode == 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    a = ap.parse_args()
    bad = 0
    with tempfile.TemporaryDirectory(prefix=".mut-", dir=HERE) as td:
        root = Path(td) / "src"
        shutil.copytree(HERE / "src", root)
        if not a.only:
            ok = run_tests(root)
            print("CONTROL", "GREEN" if ok else "RED (unmutated copy fails!)", flush=True)
            if not ok:
                return 4
        for name, rel, old, new in MUTANTS:
            if a.only and not name.startswith(a.only + " "):
                continue
            path = root / rel
            orig = path.read_text()
            if orig.count(old) != 1:
                print("STALE", name, f"(anchor found {orig.count(old)}x)", flush=True)
                bad += 1
                continue
            path.write_text(orig.replace(old, new))
            green = run_tests(root)
            path.write_text(orig)
            print("SURVIVED" if green else "RED", name, flush=True)
            bad += 1 if green else 0
    print(f"{len(MUTANTS) - bad}/{len(MUTANTS)} red" if not a.only else "done")
    return 4 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
