// node --test docs/  — offline tests for the browser helper (no network, no wallet).
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto; // node 18 has no global WebCrypto; browsers do
import * as c from "./core.mjs";

// Round page exactly as the realm rendered ":round/0" on onyx-1 (2026-12-09). The table under the grid also
// starts with "|", so the parser must read the fenced block only.
const ROUND0 = `# Daily Grid · round 0

Opened 2026-12-08 00:00 UTC · 6x6 · 13 givens

\`\`\`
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
\`\`\`

Closed for commits; reveals accepted until 2026-12-16 00:00 UTC.

Commits: 1 · correct reveals: 1 · wrong reveals: 0

| # | player | committed after |
|---|---|---|
| 1 | [g1q3c7kh…ke0v](/r/x:player/g1q3c7khympcu9ududzgvc685hgst2yq4arxke0v) | 13h 35m |
`;

// Synthetic full grids (not from the puzzle book).
const G4 = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
const G6 = "123456456123231564564231312645645312".split("").map(Number);
const G9 = Array.from({ length: 81 }, (_, i) => {
  const r = Math.floor(i / 9), col = i % 9;
  return ((r * 3 + Math.floor(r / 3) + col) % 9) + 1;
});
const ADDR = "g1q3c7khympcu9ududzgvc685hgst2yq4arxke0v";

test("parseRound reads round, size and givens from the fenced grid only", () => {
  const p = c.parseRound(ROUND0);
  assert.equal(p.round, 0);
  assert.equal(p.n, 6);
  assert.equal(p.givens.length, 36);
  assert.deepEqual(p.givens.slice(0, 6), [4, 5, 0, 0, 3, 0]);
  assert.deepEqual(p.givens.slice(30), [0, 6, 0, 0, 0, 4]);
  assert.equal(p.givens.filter((v) => v > 0).length, 13);
});

test("parseRound rejects pages that are not a round page or are damaged", () => {
  assert.throws(() => c.parseRound("# Daily Grid\n\nno round here"), /not a Daily Grid round page/);
  assert.throws(() => c.parseRound(ROUND0.replace("| . 6 . | . . 4 |\n", "")), /rows/);
  assert.throws(() => c.parseRound(ROUND0.replace("| 4 5 . | . 3 . |", "| 4 5 . | . 3 |")), /cells/);
  assert.throws(() => c.parseRound(ROUND0.replace("| 4 5 . | . 3 . |", "| 4 5 . | . 7 . |")), /unexpected character/);
  assert.throws(() => c.parseRound(ROUND0.replace("13 givens", "14 givens")), /givens count/);
});

test("boxDims matches gridcheck", () => {
  assert.deepEqual(c.boxDims(4), [2, 2]);
  assert.deepEqual(c.boxDims(6), [2, 3]);
  assert.deepEqual(c.boxDims(9), [3, 3]);
  assert.throws(() => c.boxDims(5));
});

test("check accepts full valid grids of every size", () => {
  for (const [g, n] of [[G4, 4], [G6, 6], [G9, 9]]) {
    assert.equal(c.check(g, g.map(() => 0), n), "correct");
    assert.equal(c.conflicts(g, n).size, 0);
  }
});

test("check reports blanks, changed givens and repeats in rows, columns and boxes", () => {
  const blank = G6.slice(); blank[7] = 0;
  assert.equal(c.check(blank, G6.map(() => 0), 6), "answer has blank cells");
  const givens = G6.map(() => 0); givens[0] = 2;
  assert.equal(c.check(G6, givens, 6), "answer changes a given digit");
  // swap two cells in one row: the row still holds 1..6 but two columns and boxes now repeat
  const sw = G6.slice(); [sw[0], sw[1]] = [sw[1], sw[0]];
  assert.equal(c.check(sw, G6.map(() => 0), 6), "a digit repeats in a row, column or box");
  // a grid whose rows and columns are fine but boxes are not: a cyclic Latin square
  const latin = Array.from({ length: 36 }, (_, i) => ((Math.floor(i / 6) + (i % 6)) % 6) + 1);
  assert.equal(c.check(latin, latin.map(() => 0), 6), "a digit repeats in a row, column or box");
  assert.equal(c.check(G6.slice(0, 35), G6.map(() => 0), 6), "wrong number of cells");
  const big = G6.slice(); big[3] = 7;
  assert.equal(c.check(big, G6.map(() => 0), 6), "unexpected digit");
});

test("conflicts marks both cells of a repeat, in a row, a column and a box", () => {
  const cells = Array(36).fill(0);
  cells[0] = 3; cells[5] = 3; // same row
  assert.deepEqual([...c.conflicts(cells, 6)].sort((a, b) => a - b), [0, 5]);
  const col = Array(36).fill(0); col[1] = 4; col[31] = 4; // same column
  assert.deepEqual([...c.conflicts(col, 6)].sort((a, b) => a - b), [1, 31]);
  const box = Array(36).fill(0); box[0] = 5; box[8] = 5; // row 1 col 2, same 2x3 box
  assert.deepEqual([...c.conflicts(box, 6)].sort((a, b) => a - b), [0, 8]);
  const apart = Array(36).fill(0); apart[0] = 5; apart[9] = 5; // row 1 col 3: other box, other row/col
  assert.equal(c.conflicts(apart, 6).size, 0);
});

test("canonical is rows joined by '/' with '.' for blanks", () => {
  assert.equal(c.canonical(G6, 6), "123456/456123/231564/564231/312645/645312");
  assert.equal(c.canonical([1, 0, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1], 4), "1.34/3412/2143/4321");
});

test("digest equals the realm's Digest (value read from onyx-1 on 2026-12-09)", async () => {
  // gno.land/r/g1m6zy…ptjv/dailygrid.Digest(0, ADDR, "123456/456123/231564/564231/312645/645312", "s-1")
  const want = "9bb9bfe6b56475ee38f67e577e9d19b624922d248ea4ab21601ecd12e69d59ec";
  assert.equal(await c.digest(0, ADDR, c.canonical(G6, 6), "s-1"), want);
  assert.equal(c.digestMessage(0, ADDR, "a", "b"), "dailygrid|0|" + ADDR + "|a|b");
  await assert.rejects(c.digest(0, ADDR, "x", ""), /salt/);
  await assert.rejects(c.digest(0, ADDR, "x", "x".repeat(65)), /salt/);
  assert.equal((await c.digest(0, ADDR, "x", "x".repeat(64))).length, 64);
});

test("newSalt is 24 URL-safe characters and differs each time", () => {
  const a = c.newSalt(), b = c.newSalt();
  assert.match(a, /^[A-Za-z0-9_-]{24}$/);
  assert.notEqual(a, b);
});

test("isAddress accepts g1 bech32 addresses only", () => {
  assert.ok(c.isAddress(ADDR));
  assert.ok(!c.isAddress(ADDR.slice(0, -1)));
  assert.ok(!c.isAddress(ADDR.replace("q3", "b3"))); // 'b' is not in the bech32 alphabet
  assert.ok(!c.isAddress(ADDR.toUpperCase()));
  assert.ok(!c.isAddress("cosmos1q3c7khympcu9ududzgvc685hgst2yq4arxke0v"));
});

test("links open the gnoweb forms pre-filled; on onyx the commands target onyx-1", () => {
  const h = "ab".repeat(32);
  try {
    c.useNet("onyx");
    assert.equal(c.commitLink(h),
      "https://onyx.testnets.gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid$help&func=Commit&hash=" + h);
    const rl = c.revealLink(3, "12/34", "a+b/c");
    assert.ok(rl.endsWith("$help&func=Reveal&answer=12%2F34&round=3&salt=a%2Bb%2Fc"), rl);
    assert.match(c.gnokeyCommit(h, "me"), /-func Commit -args (ab){32} .*-chainid onyx-1 .* me$/);
    assert.match(c.gnokeyReveal(3, "12/34", "s", "me"), /-func Reveal -args 3 -args 12\/34 -args 's' .* me$/);
  } finally {
    c.useNet(c.DEFAULT_NET);
  }
});

test("commands ask for enough gas: a 9x9 reveal used 18.8M on onyx-1 (2026-12-10)", () => {
  const measuredWorst = 18_849_726;
  for (const cmd of [c.gnokeyCommit("ab".repeat(32), "me"), c.gnokeyReveal(1, "12/34", "s", "me")]) {
    const m = cmd.match(/-gas-wanted (\d+) /);
    assert.ok(m, cmd);
    assert.ok(Number(m[1]) >= 2 * measuredWorst, cmd);
    assert.match(cmd, / -gas-fee 1000000ugnot /);
  }
});

test("abciURL hex-encodes the query and decodeAbci reads Data or the error", () => {
  assert.equal(c.abciURL("vm/qeval", "p.F()"), c.RPC + "/abci_query?path=%22vm/qeval%22&data=0x702e46282" + "9");
  const ok = { result: { response: { ResponseBase: { Error: null, Data: btoa("(3 int)"), Log: "" } } } };
  assert.equal(c.decodeAbci(ok), "(3 int)");
  const bad = { result: { response: { ResponseBase: { Error: { "@type": "x" }, Data: null, Log: "--= Error =--\nData: boom\nMore\nhidden" } } } };
  assert.throws(() => c.decodeAbci(bad), /--= Error =-- Data: boom More$/);
  assert.throws(() => c.decodeAbci({}), /unexpected RPC response/);
  assert.equal(c.parseQevalInt("(12 int)\n"), 12);
  assert.equal(c.parseQevalInt("(-1 int)"), -1);
  assert.throws(() => c.parseQevalInt('("x" string)'));
});

test("round times follow the realm's epoch", () => {
  assert.equal(c.fmtUTC(c.roundStart(0)), "2026-12-08 00:00 UTC");
  assert.equal(c.fmtUTC(c.roundEnd(1)), "2026-12-10 00:00 UTC");
  assert.equal(c.fmtUTC(c.roundEnd(0) + c.REVEAL_WINDOW), "2026-12-16 00:00 UTC");
});

test("roundFromQuery: ?round=<closed> is practice; anything else is the open round", () => {
  assert.deepEqual(c.roundFromQuery("", 3), { round: 3, practice: false });
  assert.deepEqual(c.roundFromQuery("?round=0", 3), { round: 0, practice: true });
  assert.deepEqual(c.roundFromQuery("?x=1&round=2", 3), { round: 2, practice: true });
  assert.deepEqual(c.roundFromQuery("?round=3", 3), { round: 3, practice: false });
  assert.deepEqual(c.roundFromQuery("?round=9", 3), { round: 3, practice: false });
  assert.deepEqual(c.roundFromQuery("?round=1x", 3), { round: 3, practice: false });
  assert.deepEqual(c.roundFromQuery("?round=-1", 3), { round: 3, practice: false });
});

// Home-page tail exactly as rendered on onyx-1 (2026-12-09), plus a made-up second row and a footer.
const HOME_TAIL = `## Leaderboard

| # | player | solved | streak | best |
|---|---|---|---|---|
| 1 | [g1q3c7kh…ke0v](/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid:player/g1q3c7khympcu9ududzgvc685hgst2yq4arxke0v) | 1 | 1 | 1 |
| 2 | [g1m6zyug…ptjv](/r/x:player/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv) | 4 | 2 | 3 |

---
| 3 | [after the footer](/r/x:player/g1q3c7khympcu9ududzgvc685hgst2yq4arxke0v) | 9 | 9 | 9 |
`;

test("parseLeaderboard reads the table rows in order and stops at the footer", () => {
  const rows = c.parseLeaderboard("# Daily Grid\n\n" + HOME_TAIL);
  assert.deepEqual(rows, [
    { rank: 1, addr: ADDR, solved: 1, streak: 1, best: 1 },
    { rank: 2, addr: "g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv", solved: 4, streak: 2, best: 3 },
  ]);
  assert.deepEqual(c.parseLeaderboard("## Leaderboard\n\nNo solved rounds yet.\n"), []);
  assert.throws(() => c.parseLeaderboard("# nothing"), /no leaderboard/);
  assert.equal(c.TEST_KEYS[ADDR], "author's test key");
  assert.ok(c.playerLink(ADDR).endsWith("/dailygrid:player/" + ADDR));
});

test("rpcQuery decodes a good answer, reports HTTP errors and gives up on a silent node", { timeout: 5000 }, async () => {
  const okJSON = { result: { response: { ResponseBase: { Error: null, Data: btoa("(3 int)"), Log: "" } } } };
  let seen = null;
  const good = async (url, opts) => { seen = opts.signal; return { ok: true, json: async () => okJSON }; };
  assert.equal(await c.rpcQuery("u", good, 1000), "(3 int)");
  assert.ok(seen && seen.aborted === false, "the request carries an abort signal");
  await assert.rejects(c.rpcQuery("u", async () => ({ ok: false, status: 503 }), 1000), /RPC answered HTTP 503/);
  // a node that never answers and a fetch that ignores the signal: the page must still get an error
  let hungSignal = null;
  const hung = (url, opts) => { hungSignal = opts.signal; return new Promise(() => {}); };
  await assert.rejects(c.rpcQuery("u", hung, 30), /: no answer in 0\.03 s$/);
  assert.ok(hungSignal.aborted, "the stalled request is aborted, not left open");
  // headers arrive but the body never finishes
  const slowBody = async () => ({ ok: true, json: () => new Promise(() => {}) });
  await assert.rejects(c.rpcQuery("u", slowBody, 30), /no answer in/);
  assert.ok(c.RPC_TIMEOUT_MS >= 5000 && c.RPC_TIMEOUT_MS <= 60000, "timeout is long enough for a slow node, short enough for a person");
});

test("network: ?net= picks a known network only, anything else is the default (mainnet)", () => {
  assert.equal(c.DEFAULT_NET, "mainnet");
  assert.equal(c.NET, "mainnet");
  assert.equal(c.netFromQuery(""), "mainnet");
  assert.equal(c.netFromQuery("?net=mainnet"), "mainnet");
  assert.equal(c.netFromQuery("?round=3&net=onyx"), "onyx");
  assert.equal(c.netFromQuery("?net=onyx&round=3"), "onyx");
  for (const bad of ["?net=Onyx", "?net=ony", "?net=onyxx", "?xnet=onyx&", "?net="]) {
    assert.equal(c.netFromQuery(bad), "mainnet", bad);
  }
  assert.throws(() => c.useNet("testnet"), /unknown network/);
  assert.equal(c.NET, "mainnet");
});

test("network: mainnet (default) and onyx switch RPC, gnoweb, chain id, storage keys and links; onyx keeps the old keys", () => {
  assert.equal(c.RPC, "https://rpc.gno.land");
  assert.ok(c.abciURL("vm/qrender", c.PKG + ":").startsWith("https://rpc.gno.land/abci_query?"));
  assert.ok(c.commitLink("ab").startsWith("https://gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid$help"));
  assert.match(c.gnokeyCommit("ab"), / -chainid gnoland-1 -remote https:\/\/rpc\.gno\.land:443 YOUR_KEY$/);
  assert.match(c.gnokeyReveal(3, "a/b", "s"), / -chainid gnoland-1 -remote https:\/\/rpc\.gno\.land:443 YOUR_KEY$/);
  assert.equal(c.storeKey("v1"), "dailygrid:mainnet:v1");
  assert.equal(c.storeKey("draft:4"), "dailygrid:mainnet:draft:4");
  assert.equal(c.pageLink(3), "?round=3");
  assert.equal(c.pageLink(null), "./");
  try {
    c.useNet("onyx");
    assert.equal(c.RPC, "https://rpc.onyx.testnets.gno.land");
    assert.ok(c.commitLink("ab").startsWith("https://onyx.testnets.gno.land/r/"));
    assert.match(c.gnokeyCommit("ab"), / -chainid onyx-1 -remote https:\/\/rpc\.onyx\.testnets\.gno\.land:443 YOUR_KEY$/);
    assert.equal(c.storeKey("v1"), "dailygrid:v1");
    assert.equal(c.storeKey("addr"), "dailygrid:addr");
    assert.equal(c.pageLink(3), "?round=3&net=onyx");
    assert.equal(c.pageLink(null), "?net=onyx");
    assert.equal(c.roundFromQuery(c.pageLink(3), 9).round, 3);
    assert.equal(c.netFromQuery(c.pageLink(3)), "onyx");
  } finally {
    c.useNet("mainnet");
  }
  assert.equal(c.RPC, "https://rpc.gno.land");
});
