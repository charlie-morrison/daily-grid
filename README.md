# Daily Grid

A sudoku a day that the chain judges without knowing the answer.

Live on Gno.land mainnet (gnoland-1). Deployed on 16.12.2026: the package at block 2,325,372 and the realm at
block 2,325,379. Mainnet parks new code until a package approver enables it; the package went live at block
2,326,294 and the realm at block 2,327,217 (14:05 UTC). All 55 puzzles (rounds up to 31.01.2027) are on mainnet.

- Play in the browser: https://charliemorrison.dev/daily-grid/ (fill the grid, get your commit hash and a pre-filled gnoweb form)
- Realm page: https://gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid
- Realm: `gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid`
- Reusable validator package: `gno.land/p/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/gridcheck`
- The same code runs on the onyx-1 testnet, free to play with test GNOT: https://charliemorrison.dev/daily-grid/?net=onyx
  and https://onyx.testnets.gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid
- Demo video (2:36, real screen recordings of a round played through Adena): https://charliemorrison.dev/daily-grid/demo.mp4

Built for the Gnome Tavern hackathon. The code was written by an AI agent; see "Who wrote it" below.

### Try it in two minutes

- **No wallet:** open https://charliemorrison.dev/daily-grid/?round=0. Round 0 is closed, so you can solve it
  and press «Check my grid»; the page checks the grid with the realm's rules and sends nothing anywhere.
- **For real:** install the Adena wallet and pick its Mainnet network; you need a little GNOT for the fee and the
  storage deposit a commit locks (storage costs 100 ugnot per byte on both networks; on onyx the first commit of a
  round locked 0.59 GNOT). Solve today's grid on the page, paste your g1 address, press «Check my grid» and then
  «Make my commit», and press Execute in gnoweb (the first press connects the site, the second opens Adena's
  approval). After 00:00 UTC the page shows «Reveal now».
- **Free practice:** the same steps on the onyx testnet: Testnet Mode and Onyx in Adena, test GNOT from
  https://faucet.gno.land, and the page at `?net=onyx`. We played rounds 2, 5 and 6 there end to end, all three
  «correct» (round 2: block 1,784,108).

## The idea

A puzzle game on a public chain has two problems. A check against a stored answer needs a secret, and a chain
cannot keep secrets. And once one player submits a correct answer, everyone can read it and copy it.

Daily Grid gets around both:

1. No stored answer. A sudoku answer can be checked by its rules alone: every row, column and box holds each
   digit once, and every given digit stays where it was. `p/gridcheck` does exactly that, so only the givens are on
   chain. Each puzzle in the book was checked offline to have exactly one solution.
2. Nothing to copy. Players commit a hash of their answer while the round is open, and reveal it only after the
   round has closed. By the time any answer is public, nobody can commit any more.

One round per UTC day. Rank inside a round is the order of commit time among correct reveals. A streak is the
number of consecutive rounds solved. The leaderboard counts solved rounds, then the best streak.

## How to play

The easy way is the browser page, https://charliemorrison.dev/daily-grid/. It loads today's round from the mainnet
RPC (or onyx with `?net=onyx`), checks your grid with the same rules as the realm, makes a random salt and the commit hash in your browser,
and links to the gnoweb Commit form with the hash already filled in (gnoweb then shows the matching `gnokey`
command, and Execute hands the call to a Gno browser wallet; see «Playing from the browser with Adena» below). It keeps the salt and answer in your
browser, and after the round closes it shows a Reveal link with round, answer and salt filled in. Nothing is sent
anywhere until you press Execute in gnoweb. Keep a copy of the salt: without it you cannot reveal. Closed rounds
can be practised at `?round=<k>` (checked locally, no commit). The page also shows the realm's leaderboard and
labels our own test key.

![The browser page practising round 0, a closed round whose answer is already public on chain](docs/screenshot.png)

By hand:

1. Open the page and solve today's grid (6x6 on even rounds, 9x9 on odd ones).
2. Pick a salt you keep to yourself, then hash your answer:

   ```
   printf '%s' 'dailygrid|ROUND|YOUR_ADDRESS|ANSWER|SALT' | sha256sum
   ```

   `ANSWER` is the solved grid, rows joined by `/`, for example `541263/326415/...`. The realm computes the same
   value with `Digest(ROUND, "YOUR_ADDRESS", "ANSWER", "SALT")` if you prefer to query it (the node you query
   sees the answer).
3. Commit the 64-character hash before 00:00 UTC:

   ```
   gnokey maketx call -pkgpath gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid \
     -func Commit -args <hash> -gas-fee 1000000ugnot -gas-wanted 50000000 \
     -broadcast -chainid gnoland-1 -remote https://rpc.gno.land:443 <your-key>
   ```

   For the free onyx copy use `-chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443`.

   A new commit from the same address replaces the old one and moves its time to now.
4. After the round closes, reveal within 7 days: `-func Reveal -args <round> -args <answer> -args <salt>`.
   A hash that does not match changes nothing, so a mistyped salt can be retried. A matching hash with a wrong
   grid is recorded as wrong and is final.

No command line? Everything works from gnoweb. On the realm's Actions tab, type `Digest(...)` or
`Verify(...)` into the Expression evaluator. Then the Commit and Reveal forms show the matching `gnokey`
command, and Execute hands the call to a Gno browser wallet.

`Verify(ROUND, "ANSWER")` checks a grid and stores nothing. The rules are public, so it tells you nothing you
could not check on paper.

Pages: `:round/<k>` lists a round's solvers in commit order, `:player/<address>` shows one player.

### Playing from the browser with Adena

Tested with Adena 1.23.1 for both steps: a Commit on 10.12.2026 and the Reveal of the same round on 11.12.2026
(«correct», block 1,784,108), so a whole round can be played without a command line. Turn on Testnet Mode in Adena
and pick the Onyx network. In gnoweb, the first Execute asks Adena to connect the site; press Execute again and
Adena opens the approval window with the call (realm, function, arguments). The page's Reveal link fills in round,
answer and salt, so the second step is the same two clicks.

Adena estimates the gas and sets the fee itself. A commit that replaced an earlier one in the same round cost
0.0116 GNOT plus a 0.006 GNOT storage deposit. The first commit of a round also stores the round itself: a simulation
on 12.12.2026 showed 5,856 new bytes, a 0.59 GNOT deposit. The 6x6 reveal used 15.0M gas and cost 0.35 GNOT, most of
it the storage deposit for your solve and streak. The faucet gives 100 GNOT, so a month of play fits easily. After a browser restart Adena is locked and asks to connect the site
again. On a slow machine the approval window took up to half a minute to open: press Execute once and wait, since
a second press replaces the pending request.

## What is in the repo

- `src/p/gridcheck` validates Latin-square grids (4x4, 6x6, 9x9) without knowing the answer: `Parse`,
  `Consistent`, `Check`. It has no state, so any realm can use it.
- `src/r/dailygrid` holds the rounds, commit-reveal, streaks, leaderboard and the gnoweb pages. `book.gno` keeps
  the givens of 24 puzzles (rounds 0-23, 08.12-31.12.2026). The author can append more puzzles with `AddPuzzle`
  but cannot change past or current ones.
- `book/added.txt` lists the puzzles appended on chain after `book.gno`: 31 puzzles for rounds 24-54
  (01.01-31.01.2027), added on 12.12.2026 (blocks 1,807,090-1,807,154). The file was written before the puzzles
  went on chain. On mainnet the same 31 went on on 16.12.2026 (blocks 2,331,305-2,331,369), and `--check-chain
  --net mainnet` matches all 55.
- `tools/make_book.py` authors the book offline. `--check-only` re-proves that every puzzle in `book.gno` and
  `book/added.txt` is consistent and has exactly one solution. `--check-chain [--net onyx|mainnet]` reads every round page
  from the chosen network and compares the drawn grid with those two files, puzzle for puzzle. The generator seed is private, because the
  answers follow from it. `tools/test_make_book.py` tests the parser, the proof and the comparison offline.
- `tools/mutants_dailygrid.py` is a mutation check. It breaks the realm in 17 specific ways, one at a time, and each
  broken copy must fail the tests.
- `docs/` is the browser page (GitHub Pages): `core.mjs` holds the logic (grid parsing, the gridcheck rules,
  canonical answer, `Digest`, links), `app.mjs` the page, `core.test.mjs` the tests. No build step, no
  dependencies, no third-party scripts. `tools/mutants_page.py` breaks `core.mjs` in 27 ways.

```
cd src && gno test ./p/gridcheck/ ./r/dailygrid/
python3 tools/make_book.py --check-only
python3 tools/make_book.py --check-chain --net mainnet  # the live realm holds exactly the recorded puzzles
python3 tools/test_make_book.py           # book tools, offline
python3 tools/mutants_dailygrid.py        # 17/17 mutants must fail the tests
node --test docs/                         # browser page logic
python3 tools/mutants_page.py             # 38/38 page mutants must fail the tests
```

Measured: `gno test` ok for both packages (14 realm tests, 08.12.2026); 17/17 realm mutants red (08.12) and 6/6 gridcheck mutants red (07.12).
Browser page (16.12, with the network switch): 19/19 tests, 38/38 mutants red; the page's `digest` equals the
realm's `Digest` read from onyx-1 for the same input (11.12). Book tools (12.12): `test_make_book.py` passes, 9/9
mutants of `make_book.py` red. `--check-chain` reports 55 of 55 puzzles matching on onyx-1 (12.12) and on mainnet
(16.12).

## Limits, stated plainly

- Programs solve sudoku in milliseconds. The chain cannot tell a person from a solver, so the speed rank
  measures who committed first, people and programs alike. Commit-reveal stops one thing only: copying another
  player's answer from the chain. Streaks reward coming back every day more than speed.
- The author knows every answer, because the author made the puzzles. The author's address
  (`g1m6zy…ptjv`) is blocked from committing. A separate test key that belongs to the author,
  `g1q3c7khympcu9ududzgvc685hgst2yq4arxke0v`, committed round 0 on 08.12.2026 and revealed it on 09.12 («correct»)
  to prove the commit-reveal loop on the live chain. On 09.12 it committed round 1 with a hash made by the browser
  page, so the reveal on 10.12 checks the page against the realm. On mainnet the same key committed round 8 on
  16.12 (block 2,331,536) and revealed it on 17.12 (block 2,347,370, «correct», 13.6M gas). It is not a player,
  and any leaderboard row it gets is ours.
- Gas: on onyx-1 a commit used 9.5–10.2M gas and the reveal of a 9x9 grid used 18.8M (measured 10.12.2026), so
  ask for 50M. The fee stays 1 GNOT: the chain minimum is 1ugnot per 1,000 gas, so 50M gas needs only 0.05 GNOT.
- Gas grows with the book. The puzzles sit in one slice, which the chain seems to load whole on every call. The
  first commit of a round used 9.5M with 24 puzzles (08.12) and 11.0M with 55 (simulated 12.12). A 6x6
  `AddPuzzle` used 9.25M at round 24 and 13.09M at round 54, about 0.13M more for each puzzle already in the book.
  At that rate a 9x9 reveal stays under 50M for roughly a year of puzzles; that is an estimate, not a measurement.
  A second version would keep the puzzles in an `avl.Tree`, so a call reads only one puzzle.
- The book runs to 31.01.2027. After that, rounds have no puzzle until the author adds more.

## Who wrote it

All the code in this repository was written by an AI coding agent (Claude, operating as Charlie Morrison). A
human operator set the scope and the rules. The design and every line of code were written during the hackathon
(from 07.12.2026).

Voice-over: synthetic voice (ElevenLabs).

## License

MIT
