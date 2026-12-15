// Daily Grid browser helper: DOM glue around core.mjs. Storage: localStorage only, keys from c.storeKey()
// ("dailygrid:v1" on onyx, "dailygrid:mainnet:v1" on mainnet).
import * as c from "./core.mjs";

const $ = (id) => document.getElementById(id);
c.useNet(c.netFromQuery(location.search));
const STORE = c.storeKey("v1");
let state = null; // { round, n, givens, cells, practice }

function load() {
  try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch { return []; }
}
function save(list) { localStorage.setItem(STORE, JSON.stringify(list)); }

function query(path, data) {
  return c.rpcQuery(c.abciURL(path, data));
}

function draftKey(round) { return c.storeKey("draft:" + round); }

function buildGrid() {
  const { n, givens } = state;
  const [br, bc] = c.boxDims(n);
  const table = $("grid");
  table.textContent = "";
  for (let r = 0; r < n; r++) {
    const tr = document.createElement("tr");
    for (let col = 0; col < n; col++) {
      const i = r * n + col;
      const td = document.createElement("td");
      if ((col + 1) % bc === 0 && col + 1 < n) td.classList.add("br");
      if ((r + 1) % br === 0 && r + 1 < n) td.classList.add("bb");
      td.id = "c" + i;
      if (givens[i]) {
        td.classList.add("given");
        td.textContent = String(givens[i]);
      } else {
        const inp = document.createElement("input");
        inp.inputMode = "numeric";
        inp.maxLength = 1;
        inp.setAttribute("aria-label", "row " + (r + 1) + " column " + (col + 1));
        inp.value = state.cells[i] ? String(state.cells[i]) : "";
        inp.addEventListener("input", () => {
          const v = inp.value.replace(/[^1-9]/g, "").slice(-1);
          inp.value = v && Number(v) <= n ? v : "";
          state.cells[i] = inp.value ? Number(inp.value) : 0;
          localStorage.setItem(draftKey(state.round), JSON.stringify(state.cells));
          paint();
        });
        inp.addEventListener("keydown", (e) => move(e, i));
        td.appendChild(inp);
      }
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }
}

function move(e, i) {
  const n = state.n;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key];
  if (!step) return;
  e.preventDefault();
  for (let j = i + step; j >= 0 && j < n * n; j += step) {
    if (Math.abs(step) === 1 && Math.floor(j / n) !== Math.floor(i / n)) return;
    const inp = document.querySelector("#c" + j + " input");
    if (inp) { inp.focus(); return; }
  }
}

function paint() {
  const bad = c.conflicts(state.cells, state.n);
  for (let i = 0; i < state.n * state.n; i++) $("c" + i).classList.toggle("bad", bad.has(i));
  $("commit").disabled = true;
  setMsg("", "");
}

function setMsg(text, kind) {
  const m = $("msg");
  m.textContent = text;
  m.className = "msg" + (kind ? " " + kind : "");
}

function onCheck() {
  const verdict = c.check(state.cells, state.givens, state.n);
  const addr = $("addr").value.trim();
  if (verdict !== "correct") { setMsg("Not yet: " + verdict + ".", "bad"); return; }
  if (state.practice) {
    setMsg("Correct. Round " + state.round + " is closed, so this was practice; commits go to today's round.", "ok");
    return;
  }
  if (!c.isAddress(addr)) { setMsg("The grid is correct. Enter your g1… address to make the commit.", "ok"); return; }
  setMsg("Correct. Make the commit before " + c.fmtUTC(c.roundEnd(state.round)) + ".", "ok");
  $("commit").disabled = false;
}

async function onCommit() {
  const addr = $("addr").value.trim();
  if (state.practice || c.check(state.cells, state.givens, state.n) !== "correct" || !c.isAddress(addr)) return onCheck();
  const answer = c.canonical(state.cells, state.n);
  const salt = c.newSalt();
  const hash = await c.digest(state.round, addr, answer, salt);
  const list = load().filter((x) => !(x.round === state.round && x.addr === addr));
  list.push({ round: state.round, addr, answer, salt, hash, at: Math.floor(Date.now() / 1000) });
  save(list);
  localStorage.setItem(c.storeKey("addr"), addr);
  $("out-round").textContent = String(state.round);
  $("out-hash").textContent = hash;
  $("out-link").href = c.commitLink(hash);
  $("out-cli").textContent = c.gnokeyCommit(hash);
  $("copy").onclick = () => navigator.clipboard.writeText(
    "Daily Grid round " + state.round + " · " + addr + "\nanswer: " + answer + "\nsalt: " + salt + "\nhash: " + hash);
  $("out").hidden = false;
  renderSaved();
  $("out").scrollIntoView({ behavior: "smooth" });
}

function renderSaved() {
  const list = load().sort((a, b) => b.round - a.round);
  const box = $("saved");
  if (!list.length) return;
  const now = Date.now() / 1000;
  const ul = document.createElement("ul");
  ul.className = "saved";
  for (const x of list) {
    const li = document.createElement("li");
    const head = document.createElement("span");
    head.textContent = "Round " + x.round + " · " + x.addr.slice(0, 8) + "…" + x.addr.slice(-4) + " · ";
    li.appendChild(head);
    const a = document.createElement("a");
    a.target = "_blank";
    a.rel = "noopener";
    if (now < c.roundEnd(x.round)) {
      a.href = c.commitLink(x.hash);
      a.textContent = "Commit form";
      li.appendChild(a);
      li.appendChild(document.createTextNode(" · reveal opens " + c.fmtUTC(c.roundEnd(x.round))));
    } else if (now < c.roundEnd(x.round) + c.REVEAL_WINDOW) {
      a.href = c.revealLink(x.round, x.answer, x.salt);
      a.textContent = "Reveal now";
      li.appendChild(a);
      li.appendChild(document.createTextNode(" (until " + c.fmtUTC(c.roundEnd(x.round) + c.REVEAL_WINDOW) + ")"));
    } else {
      li.appendChild(document.createTextNode("reveal window closed"));
    }
    ul.appendChild(li);
  }
  box.textContent = "";
  box.appendChild(ul);
}

async function renderBoard() {
  const box = $("board");
  try {
    const rows = c.parseLeaderboard(await query("vm/qrender", c.PKG + ":"));
    if (!rows.length) { box.textContent = "No solved rounds yet."; return; }
    const t = document.createElement("table");
    t.className = "board";
    const head = t.insertRow();
    for (const h of ["#", "player", "solved", "streak", "best"]) {
      const th = document.createElement("th");
      th.textContent = h;
      head.appendChild(th);
    }
    for (const r of rows.slice(0, 10)) {
      const tr = t.insertRow();
      tr.insertCell().textContent = String(r.rank);
      const a = document.createElement("a");
      a.href = c.playerLink(r.addr);
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = r.addr.slice(0, 8) + "…" + r.addr.slice(-4);
      const cell = tr.insertCell();
      cell.appendChild(a);
      if (c.TEST_KEYS[r.addr]) cell.appendChild(document.createTextNode(" (" + c.TEST_KEYS[r.addr] + ")"));
      for (const v of [r.solved, r.streak, r.best]) tr.insertCell().textContent = String(v);
    }
    box.textContent = "";
    box.appendChild(t);
  } catch (e) {
    box.textContent = "Leaderboard unavailable (" + e.message + ").";
  }
}

function labelNet() {
  const n = c.NETS[c.NET];
  for (const el of document.querySelectorAll("[data-net]")) el.textContent = n[el.dataset.net];
}

async function main() {
  labelNet();
  const realm = c.GNOWEB + c.PKG.slice("gno.land".length);
  $("realm-link").href = realm;
  renderSaved();
  renderBoard();
  try {
    const k = c.parseQevalInt(await query("vm/qeval", c.PKG + ".CurrentRound()"));
    if (k < 0) throw new Error("no round is open yet");
    const pick = c.roundFromQuery(location.search, k);
    const p = c.parseRound(await query("vm/qrender", c.PKG + ":round/" + pick.round));
    if (p.round !== pick.round) throw new Error("round page mismatch");
    let cells = p.givens.slice();
    try {
      const d = JSON.parse(localStorage.getItem(draftKey(p.round)));
      if (Array.isArray(d) && d.length === cells.length) cells = cells.map((g, i) => g || (Number(d[i]) | 0));
    } catch { /* no draft */ }
    state = { round: p.round, n: p.n, givens: p.givens, cells, practice: pick.practice };
    $("status").textContent = pick.practice
      ? "Practice: round " + p.round + " · " + p.n + "x" + p.n + " · closed " + c.fmtUTC(c.roundEnd(p.round)) +
        ". Commits only go to today's round " + k + "."
      : "Round " + k + " · " + p.n + "x" + p.n + " · opened " + c.fmtUTC(c.roundStart(k)) +
        " · commits close " + c.fmtUTC(c.roundEnd(k)) + ".";
    const nav = $("rounds");
    for (let j = 0; j <= k; j++) {
      const a = document.createElement("a");
      a.href = c.pageLink(j === k ? null : j);
      a.textContent = j === k ? "today (" + k + ")" : String(j);
      if (j === p.round) a.className = "here";
      nav.appendChild(a);
    }
    if (pick.practice) $("commit").hidden = true;
    $("addr").value = localStorage.getItem(c.storeKey("addr")) || "";
    buildGrid();
    paint();
    $("play").hidden = false;
    $("check").onclick = onCheck;
    $("commit").onclick = onCommit;
    $("addr").addEventListener("input", () => { $("commit").disabled = true; });
    $("clear").onclick = () => {
      state.cells = state.givens.slice();
      localStorage.removeItem(draftKey(state.round));
      buildGrid();
      paint();
    };
  } catch (e) {
    $("status").textContent = "Could not load the round from the " + c.NETS[c.NET].label + " RPC (" + e.message + "). The realm page still works: ";
    const a = document.createElement("a");
    a.href = realm;
    a.textContent = "open it in gnoweb";
    $("status").appendChild(a);
  }
}

main();
