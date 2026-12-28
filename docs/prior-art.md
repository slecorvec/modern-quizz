# Existing projects

Survey of 2026-12-27: is there an open-source project to reuse rather than build?

**Conclusion: build our own, and borrow ideas from Razzia and ClassQuiz.** Both
are good live quizzes, but neither has the parts that make this project different: response
time measured on the phone, open sessions at each player's pace, teams that attack one
another, varied TV-style rounds. Those touch the core (session, timing, scoring, storage),
so a fork would rewrite the core and keep mostly the screens.

| Project | Licence | Stack | What it has | What is missing here |
| --- | --- | --- | --- | --- |
| [Razzia](https://github.com/Ralex91/Razzia) (formerly Rahoot) | MIT per its README, ISC in one package | TypeScript, Socket.IO, Docker | Live game, reconnection with score kept, one or several choices, estimate; active (December 2026) | Time taken when the answer reaches the server; running games kept in memory only; no teams found, no open sessions |
| [ClassQuiz](https://github.com/mawoka-myblock/ClassQuiz) | MPL-2.0 | Python, SvelteKit, PostgreSQL, Redis, Meilisearch | Live game, rejoining, choices, ranges, votes; subtracts a latency value on the server; active (December 2026) | Heavy to install; no attacks between teams, no open sessions |
| [Claper](https://github.com/ClaperCo/Claper) | AGPL-3.0 | Elixir, Phoenix, PostgreSQL | Scored quizzes inside a presentation | Audience tool, not a game |
| [Joan/Quiz](https://github.com/Joan/Quiz) | GPL-3.0 | Node | Video, sound and picture riddles, JSON data, QR code | Local network only |
| [blindtest](https://github.com/mauricesvay/blindtest) | BSD, to confirm | Node, SQLite | Music blind test | Small, no teams; compensation for lag still to do |

Checked in the source code: reconnection and timing of Razzia and ClassQuiz. The rest comes
from the projects' own pages; "missing" means not found, not proven absent.

## Fair timing

Kahoot publishes a formula in which speed is worth up to half of the points
([Kahoot support][kahoot], read through a search result only). Both projects above time the
answer when it reaches the server, so a slow network costs points. The method chosen here is
in the [specification](spec.md#5-fair-response-time-on-an-uneven-network).

[kahoot]: https://support.kahoot.com/hc/articles/115002303908

## Question sources and formats

- [OpenQuizzDB](https://www.openquizzdb.org/listing) (French) and
  [OpenTDB](https://opentdb.com) (English): CC BY-SA 4.0. Reuse requires attribution and the
  same licence, hence a separate pack. What is imported today: [spec.md](spec.md#13-to-prepare).
- GIFT (Moodle) is an open text format, but has no media, hints or accepted variants as this
  project needs them. A GIFT import can come later.

## Music and film clips

To check with the rights holders before any company event; this is not legal advice.

- The French exception for private performances covers the "family circle" only. A company
  event most likely falls outside it: music then involves the SACEM, and film clips need the
  rights holder's authorisation, the SACEM covering only a film's music
  ([CNC][cnc]).
- No copyrighted media goes into this public repository.

[cnc]: https://www.cnc.fr/a-propos-du-cnc/missions/reglementer/diffusion-non-commerciale/dispositions-communes-aux-seances-non-commerciales
