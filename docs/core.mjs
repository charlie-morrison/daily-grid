// Daily Grid browser helper: the pure logic behind docs/index.html, tested by docs/core.test.mjs (node --test).
//
// The page solves nothing and sends no answer anywhere. It reads the open round from the RPC of the chosen network (read-only
// queries), lets you fill the grid, checks it locally with the same rules as p/gridcheck, and computes the
// commitment exactly like the realm's Digest: hex(sha256("dailygrid|<round>|<address>|<grid>|<salt>")).

// The same realm path lives on two networks. "?net=mainnet" or "?net=onyx" picks one; anything else means
// DEFAULT_NET. RPC, GNOWEB and CHAIN_ID are live bindings that useNet() switches before the page reads anything.
export const NETS = {
  onyx: { rpc: "https://rpc.onyx.testnets.gno.land", gnoweb: "https://onyx.testnets.gno.land", chainId: "onyx-1",
    label: "onyx testnet", adena: "Onyx", store: "" },
  mainnet: { rpc: "https://rpc.gno.land", gnoweb: "https://gno.land", chainId: "gnoland-1",
    label: "Gno.land mainnet", adena: "Mainnet", store: "mainnet:" },
};
export const DEFAULT_NET = "mainnet";
export let NET = DEFAULT_NET;
export let RPC = NETS[NET].rpc;
export let GNOWEB = NETS[NET].gnoweb;
export let CHAIN_ID = NETS[NET].chainId;

const hasNet = (name) => Object.prototype.hasOwnProperty.call(NETS, name);

// netFromQuery reads "?net=<name>". An unknown or missing name gives DEFAULT_NET, never a guess.
export function netFromQuery(search) {
  const m = /[?&]net=([a-z]+)(?:&|$)/.exec(search || "");
  return m && hasNet(m[1]) ? m[1] : DEFAULT_NET;
}

export function useNet(name) {
  if (!hasNet(name)) throw new Error("unknown network " + name);
  NET = name;
  RPC = NETS[name].rpc;
  GNOWEB = NETS[name].gnoweb;
  CHAIN_ID = NETS[name].chainId;
}

// storeKey keeps each network's saved commits, drafts and address apart. Onyx keeps the original keys
// ("dailygrid:v1", ...), so commits saved before the switch still show up.
export function storeKey(base) {
  return "dailygrid:" + NETS[NET].store + base;
}

// pageLink links to round k (or today's round when k is null) on the current network.
export function pageLink(k) {
  const net = NET === DEFAULT_NET ? "" : "net=" + NET;
  if (k === null) return net ? "?" + net : "./";
  return "?round=" + k + (net ? "&" + net : "");
}

export const PKG = "gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid";
export const EPOCH = 1796688000; // 2026-12-08 00:00:00 UTC, start of round 0 (same constant as the realm)
export const PERIOD = 86400;
export const REVEAL_WINDOW = 7 * 86400;

const PATH = PKG.slice("gno.land".length); // "/r/<addr>/dailygrid"

// boxDims mirrors gridcheck.BoxDims: 4 -> 2x2, 6 -> 2x3, 9 -> 3x3.
export function boxDims(n) {
  if (n === 4) return [2, 2];
  if (n === 6) return [2, 3];
  if (n === 9) return [3, 3];
  throw new Error("unsupported size " + n);
}

export const roundStart = (k) => EPOCH + k * PERIOD;

// roundFromQuery reads "?round=<k>" to practise a closed round. A missing, malformed or not-yet-closed round
// means the open round, so a link can never point a commit at the wrong round.
export function roundFromQuery(search, current) {
  const m = /[?&]round=(\d{1,4})(?:&|$)/.exec(search || "");
  if (!m) return { round: current, practice: false };
  const k = Number(m[1]);
  if (k >= current) return { round: current, practice: false };
  return { round: k, practice: true };
}
export const roundEnd = (k) => roundStart(k) + PERIOD;

// parseRound reads the markdown the realm renders for ":round/<k>": header, size and the first fenced grid.
export function parseRound(md) {
  const head = md.match(/^# Daily Grid · round (\d+)$/m);
  const meta = md.match(/· (\d)x(\d) · (\d+) givens/);
  if (!head || !meta || meta[1] !== meta[2]) throw new Error("not a Daily Grid round page");
  const n = Number(meta[1]);
  boxDims(n);
  const fence = md.match(/```\n([\s\S]*?)```/);
  if (!fence) throw new Error("grid block missing");
  const rows = fence[1].split("\n").filter((l) => l.startsWith("|")).map((l) => l.replace(/[| ]/g, ""));
  if (rows.length !== n) throw new Error("grid has " + rows.length + " rows, want " + n);
  const givens = [];
  for (const r of rows) {
    if (r.length !== n) throw new Error("grid row has " + r.length + " cells, want " + n);
    for (const c of r) {
      if (c === ".") givens.push(0);
      else if (c >= "1" && c <= String(n)) givens.push(Number(c));
      else throw new Error("unexpected character in grid: " + c);
    }
  }
  if (givens.filter((v) => v > 0).length !== Number(meta[3])) throw new Error("givens count does not match the header");
  return { round: Number(head[1]), n, givens };
}

// TEST_KEYS are addresses that belong to the author and are disclosed in the README; the page labels their rows.
export const TEST_KEYS = { g1q3c7khympcu9ududzgvc685hgst2yq4arxke0v: "author's test key" };

// parseLeaderboard reads the "## Leaderboard" table of the realm's home page: rank, address, solved, streak, best.
export function parseLeaderboard(md) {
  const i = md.indexOf("## Leaderboard");
  if (i < 0) throw new Error("no leaderboard section");
  const rows = [];
  for (const line of md.slice(i).split("\n").slice(1)) {
    if (line.startsWith("## ") || line.startsWith("---")) break;
    const m = line.match(/^\| (\d+) \| \[[^\]]*\]\([^)]*:player\/(g1[02-9ac-hj-np-z]{38})\) \| (\d+) \| (\d+) \| (\d+) \|$/);
    if (m) rows.push({ rank: +m[1], addr: m[2], solved: +m[3], streak: +m[4], best: +m[5] });
  }
  return rows;
}

export function playerLink(addr) {
  return GNOWEB + PATH + ":player/" + addr;
}

// parseInt reads a vm/qeval result such as "(3 int)".
export function parseQevalInt(s) {
  const m = String(s).trim().match(/^\((-?\d+) int\)/);
  if (!m) throw new Error("unexpected qeval result: " + String(s).slice(0, 80));
  return Number(m[1]);
}

// peers lists the cells that share a row, column or box with cell i.
export function peers(n, i) {
  const [br, bc] = boxDims(n);
  const r = Math.floor(i / n), c = i % n;
  const r0 = r - (r % br), c0 = c - (c % bc);
  const out = new Set();
  for (let k = 0; k < n; k++) {
    out.add(r * n + k);
    out.add(k * n + c);
  }
  for (let y = r0; y < r0 + br; y++) for (let x = c0; x < c0 + bc; x++) out.add(y * n + x);
  out.delete(i);
  return out;
}

// conflicts returns the filled cells whose digit repeats in a row, column or box (for highlighting).
export function conflicts(cells, n) {
  const bad = new Set();
  cells.forEach((v, i) => {
    if (v === 0) return;
    for (const p of peers(n, i)) if (cells[p] === v) bad.add(i);
  });
  return bad;
}

// check mirrors gridcheck.Check for a full answer: "correct" or the reason it is not.
export function check(cells, givens, n) {
  if (cells.length !== n * n || givens.length !== n * n) return "wrong number of cells";
  if (cells.some((v) => !Number.isInteger(v) || v < 0 || v > n)) return "unexpected digit";
  if (cells.some((v) => v === 0)) return "answer has blank cells";
  if (givens.some((g, i) => g !== 0 && cells[i] !== g)) return "answer changes a given digit";
  if (conflicts(cells, n).size > 0) return "a digit repeats in a row, column or box";
  return "correct";
}

// canonical is gridcheck's Grid.String(): rows joined by "/", digits only ('.' for a blank).
export function canonical(cells, n) {
  const rows = [];
  for (let r = 0; r < n; r++) rows.push(cells.slice(r * n, r * n + n).map((v) => (v === 0 ? "." : String(v))).join(""));
  return rows.join("/");
}

export function digestMessage(round, player, answer, salt) {
  return "dailygrid|" + round + "|" + player + "|" + answer + "|" + salt;
}

export async function sha256hex(text) {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function digest(round, player, answer, salt) {
  if (salt.length < 1 || new TextEncoder().encode(salt).length > 64) throw new Error("salt must be 1..64 bytes");
  return sha256hex(digestMessage(round, player, answer, salt));
}

// newSalt makes a URL-safe random salt (24 characters from 18 random bytes).
export function newSalt() {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(18));
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_");
}

// isAddress accepts a Gno bech32 user address: "g1" + 38 characters of the bech32 alphabet.
export function isAddress(s) {
  return /^g1[02-9ac-hj-np-z]{38}$/.test(s);
}

export function commitLink(hash) {
  return GNOWEB + PATH + "$help&func=Commit&hash=" + encodeURIComponent(hash);
}

export function revealLink(round, answer, salt) {
  return GNOWEB + PATH + "$help&func=Reveal&answer=" + encodeURIComponent(answer) + "&round=" + round +
    "&salt=" + encodeURIComponent(salt);
}

// Measured on onyx-1 (10.12.2026): a commit used 9.5-10.2M gas and a 9x9 reveal 18.8M, so 20M was too tight.
// The fee stays 1 GNOT; the chain minimum is 1ugnot per 1,000 gas (50M gas = 0.05 GNOT).
export const GAS_WANTED = "50000000";

export function gnokeyCommit(hash, key = "YOUR_KEY") {
  return "gnokey maketx call -pkgpath " + PKG + " -func Commit -args " + hash +
    " -gas-fee 1000000ugnot -gas-wanted " + GAS_WANTED + " -broadcast -chainid " + CHAIN_ID + " -remote " + RPC + ":443 " + key;
}

export function gnokeyReveal(round, answer, salt, key = "YOUR_KEY") {
  return "gnokey maketx call -pkgpath " + PKG + " -func Reveal -args " + round + " -args " + answer + " -args '" +
    salt + "' -gas-fee 1000000ugnot -gas-wanted " + GAS_WANTED + " -broadcast -chainid " + CHAIN_ID + " -remote " + RPC + ":443 " + key;
}

function hexOf(text) {
  return Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, "0")).join("");
}

// abciURL builds a read-only RPC query: vm/qrender ("<pkg>:<path>") or vm/qeval ("<pkg>.<expr>").
export function abciURL(path, data) {
  return RPC + "/abci_query?path=%22" + path + "%22&data=0x" + hexOf(data);
}

export function decodeAbci(json) {
  const r = json && json.result && json.result.response && json.result.response.ResponseBase;
  if (!r) throw new Error("unexpected RPC response");
  if (r.Error || !r.Data) throw new Error((r.Log || "query failed").split("\n").slice(0, 3).join(" "));
  const bin = atob(r.Data);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// A query gives up after RPC_TIMEOUT_MS. Without a limit a silent node leaves "Loading…" on screen for good and the
// error text with the gnoweb link never shows (seen 11.12 while onyx answered slowly).
export const RPC_TIMEOUT_MS = 20000;

// rpcQuery fetches one abci_query URL and decodes it. The race also covers a fetch that ignores the abort signal
// and a body that never finishes; fetchImpl is a parameter so the tests can stub the network.
export function rpcQuery(url, fetchImpl = (u, o) => fetch(u, o), ms = RPC_TIMEOUT_MS) {
  const ctl = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctl.abort();
      reject(new Error("no answer in " + ms / 1000 + " s"));
    }, ms);
  });
  const work = (async () => {
    const res = await fetchImpl(url, { signal: ctl.signal });
    if (!res.ok) throw new Error("RPC answered HTTP " + res.status);
    return decodeAbci(await res.json());
  })();
  work.catch(() => {}); // the side that loses the race must not surface as an unhandled rejection
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export function fmtUTC(t) {
  return new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}
