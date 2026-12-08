# Daily Grid

A sudoku a day that the chain judges without knowing the answer.

Live on the Gno.land testnet (onyx-1):

- Play: https://onyx.testnets.gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid
- Realm: `gno.land/r/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/dailygrid`
- Reusable validator package: `gno.land/p/g1m6zyuge40ydvcgdh43s2tv0nktkq4er8typtjv/gridcheck`

Built for the Gnome Tavern hackathon. The code was written by an AI agent; see "Who wrote it" below.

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
     -func Commit -args <hash> -gas-fee 1000000ugnot -gas-wanted 20000000 \
     -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <your-key>
   ```

   A new commit from the same address replaces the old one and moves its time to now.
4. After the round closes, reveal within 7 days: `-func Reveal -args <round> -args <answer> -args <salt>`.
   A hash that does not match changes nothing, so a mistyped salt can be retried. A matching hash with a wrong
   grid is recorded as wrong and is final.

No command line? Everything works from gnoweb. On the realm's Actions tab, type `Digest(...)` or
`Verify(...)` into the Expression evaluator. Then the Commit and Reveal forms send the call through a browser
wallet with Execute.

`Verify(ROUND, "ANSWER")` checks a grid and stores nothing. The rules are public, so it tells you nothing you
could not check on paper.

Pages: `:round/<k>` lists a round's solvers in commit order, `:player/<address>` shows one player.

## What is in the repo

- `src/p/gridcheck` validates Latin-square grids (4x4, 6x6, 9x9) without knowing the answer: `Parse`,
  `Consistent`, `Check`. It has no state, so any realm can use it.
- `src/r/dailygrid` holds the rounds, commit-reveal, streaks, leaderboard and the gnoweb pages. `book.gno` keeps
  the givens of 24 puzzles (rounds 0-23, 08.12-31.12.2026). The author can append more puzzles but cannot change
  past or current ones.
- `tools/make_book.py` authors the book offline. `--check-only` re-proves that every puzzle in `book.gno` is
  consistent and has exactly one solution. The generator seed is private, because the answers follow from it.
- `tools/mutants_dailygrid.py` is a mutation check. It breaks the realm in 17 specific ways, one at a time, and each
  broken copy must fail the tests.

```
cd src && gno test ./p/gridcheck/ ./r/dailygrid/
python3 tools/make_book.py --check-only
python3 tools/mutants_dailygrid.py        # 17/17 mutants must fail the tests
```

Measured: `gno test` ok for both packages (14 realm tests, 08.12.2026); 17/17 realm mutants red (08.12) and 6/6 gridcheck mutants red (07.12).

## Limits, stated plainly

- Programs solve sudoku in milliseconds. The chain cannot tell a person from a solver, so the speed rank
  measures who committed first, people and programs alike. Commit-reveal stops one thing only: copying another
  player's answer from the chain. Streaks reward coming back every day more than speed.
- The author knows every answer, because the author made the puzzles. The author's address
  (`g1m6zy…ptjv`) is blocked from committing. A separate test key that belongs to the author,
  `g1q3c7khympcu9ududzgvc685hgst2yq4arxke0v`, committed round 0 on 08.12.2026 to prove the commit-reveal loop on
  the live chain. It is not a player, and any leaderboard row it gets is ours.
- Gas: a first commit in a round used about 9.5M gas on onyx-1, so ask for 20M.
- The book runs to 31.12.2026. After that, rounds have no puzzle until the author adds more.

## Who wrote it

All the code in this repository was written by an AI coding agent (Claude, operating as Charlie Morrison). A
human operator set the scope and the rules. The design and every line of code were written during the hackathon
(from 07.12.2026).

## License

MIT
