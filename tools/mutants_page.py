#!/usr/bin/env python3
"""Mutation check for the browser helper: break docs/core.mjs one way at a time on a temp copy; the node tests
(docs/core.test.mjs) must fail for every mutant. Exit 0 = all red, 1 = a survivor, 2 = a mutant did not apply."""
import os
import shutil
import subprocess
import sys
import tempfile

DOCS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")

MUTANTS = [
    ("box 6 = 3x2", "if (n === 6) return [2, 3];", "if (n === 6) return [3, 2];"),
    ("no box peers", "for (let y = r0; y < r0 + br; y++)", "for (let y = r0; y < r0; y++)"),
    ("no column peers", "out.add(k * n + c);", "out.add(r * n + k);"),
    ("canonical without '/'", 'return rows.join("/");', 'return rows.join("");'),
    ("digest fields swapped", '"|" + player + "|" + answer + "|"', '"|" + answer + "|" + player + "|"'),
    ("givens not enforced", "givens.some((g, i) => g !== 0 && cells[i] !== g)", "false"),
    ("blanks accepted", 'if (cells.some((v) => v === 0)) return "answer has blank cells";', ""),
    ("table rows parsed", "fence[1].split", "md.split"),
    ("givens count unchecked", 'if (givens.filter((v) => v > 0).length !== Number(meta[3]))', "if (false)"),
    ("salt cap 65", ".length > 64)", ".length > 65)"),
    ("address alphabet loose", "/^g1[02-9ac-hj-np-z]{38}$/", "/^g1[0-9a-z]{38}$/"),
    ("commit param renamed", '"$help&func=Commit&hash="', '"$help&func=Commit&h="'),
    ("reveal answer unencoded", '"$help&func=Reveal&answer=" + encodeURIComponent(answer)', '"$help&func=Reveal&answer=" + answer'),
    ("epoch off by a day", "export const EPOCH = 1796688000;", "export const EPOCH = 1796601600;"),
    ("qeval sign dropped", r"/^\((-?\d+) int\)/", r"/^\((\d+) int\)/"),
    ("open round practisable", "if (k >= current) return", "if (k > current) return"),
    ("practice flag lost", "return { round: k, practice: true };", "return { round: k, practice: false };"),
    ("leaderboard columns swapped", "solved: +m[3], streak: +m[4]", "solved: +m[4], streak: +m[3]"),
    ("leaderboard runs past footer", 'if (line.startsWith("## ") || line.startsWith("---")) break;', 'if (line.startsWith("## ")) break;'),
    ("gas back to 20M", 'export const GAS_WANTED = "50000000";', 'export const GAS_WANTED = "20000000";'),
    ("reveal gas 20M only", '''salt + "' -gas-fee 1000000ugnot -gas-wanted " + GAS_WANTED''', '''salt + "' -gas-fee 1000000ugnot -gas-wanted 20000000" + ""'''),
    ("rpc: no timeout race", "return Promise.race([work, timeout])", "return work"),
    ("rpc: stalled request not aborted", "      ctl.abort();\n", ""),
    ("rpc: no abort signal", "fetchImpl(url, { signal: ctl.signal })", "fetchImpl(url, {})"),
    ("rpc: HTTP status ignored", 'if (!res.ok) throw new Error("RPC answered HTTP " + res.status);', ""),
    ("rpc: timeout 10 min", "export const RPC_TIMEOUT_MS = 20000;", "export const RPC_TIMEOUT_MS = 600000;"),
    ("commit fee too low", '''" -func Commit -args " + hash +\n    " -gas-fee 1000000ugnot''', '''" -func Commit -args " + hash +\n    " -gas-fee 10000ugnot'''),
    ("net: mainnet chain id is onyx's", 'chainId: "gnoland-1"', 'chainId: "onyx-1"'),
    ("net: mainnet rpc is onyx's", 'mainnet: { rpc: "https://rpc.gno.land"', 'mainnet: { rpc: "https://rpc.onyx.testnets.gno.land"'),
    ("net: unknown ?net= passed through", "return m && hasNet(m[1]) ? m[1] : DEFAULT_NET;", "return m ? m[1] : DEFAULT_NET;"),
    ("net: useNet keeps the RPC", "  RPC = NETS[name].rpc;\n", ""),
    ("net: useNet keeps the chain id", "  CHAIN_ID = NETS[name].chainId;\n", ""),
    ("net: useNet accepts any name", 'if (!hasNet(name)) throw new Error("unknown network " + name);', ""),
    ("net: mainnet shares onyx storage", 'store: "mainnet:"', 'store: ""'),
    ("net: round link drops the network", 'return "?round=" + k + (net ? "&" + net : "");', 'return "?round=" + k;'),
    ("net: default is mainnet", 'export const DEFAULT_NET = "onyx";', 'export const DEFAULT_NET = "mainnet";'),
    ("net: commit chain id fixed", '''GAS_WANTED + " -broadcast -chainid " + CHAIN_ID + " -remote " + RPC + ":443 " + key;\n}\n\nexport function gnokeyReveal''',
     '''GAS_WANTED + " -broadcast -chainid onyx-1 -remote " + RPC + ":443 " + key;\n}\n\nexport function gnokeyReveal'''),
    ("net: reveal chain id fixed", '''salt + "' -gas-fee 1000000ugnot -gas-wanted " + GAS_WANTED + " -broadcast -chainid " + CHAIN_ID''',
     '''salt + "' -gas-fee 1000000ugnot -gas-wanted " + GAS_WANTED + " -broadcast -chainid onyx-1"'''),
]


def run(dirpath):
    p = subprocess.run(["node", "--test", dirpath], capture_output=True, text=True, timeout=120)
    return p.returncode


def main():
    src = open(os.path.join(DOCS, "core.mjs")).read()
    base = tempfile.mkdtemp(prefix="dg-mut-")
    try:
        for f in ("core.mjs", "core.test.mjs"):
            shutil.copy(os.path.join(DOCS, f), base)
        if run(base) != 0:
            print("baseline tests fail; fix them first")
            return 1
        survivors, red = [], 0
        for name, old, new in MUTANTS:
            if src.count(old) != 1:
                print(f"NOT APPLIED ({src.count(old)} matches): {name}")
                return 2
            open(os.path.join(base, "core.mjs"), "w").write(src.replace(old, new))
            if run(base) == 0:
                survivors.append(name)
                print("SURVIVED:", name)
            else:
                red += 1
        print(f"{red}/{len(MUTANTS)} mutants red")
        return 1 if survivors else 0
    finally:
        shutil.rmtree(base, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
