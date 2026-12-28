# baduk-teacher

A small Go (baduk) teacher for one beginner. It runs entirely in the phone's browser on a 9x9 board. No server, no account.

It opens with five capture and life problems a day. A game against the engine is one tap behind.
Every problem was found in self-play games and proved by full search; the phone needs no engine to judge them.

- `npm run start` serves the page locally
- `npm run test:unit`, `npm run test:browser` run the tests
- `node scripts/check-puzzles.mjs 0 1` solves every problem again with rules of its own; `--words` checks every sentence
- `bash scripts/fetch-engine.sh` downloads and checks the engine files

Third-party works are listed in [NOTICE.txt](NOTICE.txt).
