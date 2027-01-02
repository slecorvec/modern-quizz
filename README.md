# Knowledge Party

[![CI](https://github.com/slecorvec/modern-quizz/actions/workflows/ci.yml/badge.svg)](https://github.com/slecorvec/modern-quizz/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/slecorvec/modern-quizz/badge)](https://scorecard.dev/viewer/?uri=github.com/slecorvec/modern-quizz)

> **Work in progress.** Games are playable, alone or in teams, with seventeen kinds of rounds, a music
> blind test, video clips, blurred pictures and flags among them, and actions against the other players.

A quiz web app to play on a phone, with no account and no installation: scan the QR code on
the main screen and join. Rounds are inspired by TV game shows, with questions, music, film
clips, pictures and mini-games. Self-hosted, in French and English.

The same site has a second mode, the [tier list](docs/spec.md#tier-list): fictional characters to rank
together, from S to D, blindly or in a tournament, with the votes of the phones.

**[Browse the demo](https://slecorvec.github.io/modern-quizz/)**: every screen of a game, frozen.

| Main screen | Phone |
| --- | --- |
| ![A question on the main screen, with the QR code and the ranking](https://slecorvec.github.io/modern-quizz/screens/risk-question-main.png) | ![The same question on a phone, with its answers](https://slecorvec.github.io/modern-quizz/screens/risk-question-phone.png) |
| ![The rounds and mini-games of the game to come](https://slecorvec.github.io/modern-quizz/screens/plan-main.png) | ![The same plan on a phone, with the button to say that one is ready](https://slecorvec.github.io/modern-quizz/screens/plan-phone.png) |
| ![A tier list under way](https://slecorvec.github.io/modern-quizz/screens/tier-list-main.png) | ![Voting for the tier of a character](https://slecorvec.github.io/modern-quizz/screens/tier-list-phone.png) |
| ![The bracket of a tournament](https://slecorvec.github.io/modern-quizz/screens/tournament-main.png) | ![Voting for one of two characters](https://slecorvec.github.io/modern-quizz/screens/tournament-phone.png) |

- [Installing](docs/install.md)
- [What is new](https://github.com/slecorvec/modern-quizz/releases), version by version
- [Specification](docs/spec.md)
- [Round types](docs/round-types.md)
- [Game flow](docs/game-flow.md)
- [Pack format](docs/pack-format.md)
- [Music of the blind test](docs/music.md)
- [Your own sounds, videos and pictures](docs/own-media.md)
- [Acceptance tests](docs/acceptance-tests.md)
- [Existing projects](docs/prior-art.md)

## Quick start

The questions are in the repository: a clone is ready to play.

```sh
git clone https://github.com/slecorvec/modern-quizz && cd modern-quizz
docker compose up -d --build   # http://localhost:8080
```

Without a server, install the [application](docs/install.md#on-a-computer-without-a-server) for Windows, macOS or Linux:
the phones on the same wifi join it.

Your own packs go in the `my-packs` folder, next to `compose.yaml`. More questions can be
[imported](docs/pack-format.md#importing-questions) from open databases. To play on phones, see
[Installing](docs/install.md).

## Developing

Node 26 or later:

```sh
npm ci
npm run build
npm start   # http://localhost:8080
```

`npm run dev` rebuilds and restarts at each change. Tests: `npm run check`, `npm test`, then
`npm run test:e2e` (once built).

`npm run desktop` opens the desktop application (once built), and `npm run desktop:build` makes its installers for
the system it runs on.

## TODO

- [ ] Build the first version ([steps](docs/spec.md#12-delivery-steps)).
- [ ] Add open sessions, where players come and go all day.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: [SECURITY.md](SECURITY.md).

## License

The code is under [0BSD](LICENSE). Each question pack has its own licence, written in its `pack.json`:

| Pack | Licence |
| --- | --- |
| `general-knowledge`, `video-games`, `pokemon`, `pop-culture`, `decades`, `game-shows` | 0BSD |
| `deezer` | 0BSD for the list of titles; the excerpts stay at [Deezer](https://www.deezer.com), whose [terms](docs/music.md) apply |
| `le-tunnel` | 0BSD for the questions, written from two games of the YouTube show *Le Tunnel*, to which each one links |
| `openquizzdb` | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), from [OpenQuizzDB](https://www.openquizzdb.org) |
| `trivia-api` | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), from [The Trivia API](https://the-trivia-api.com): **no commercial use** |
| `pictures` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) for the questions, from the facts of [Wikidata](https://www.wikidata.org). The pictures are not in this repository: each one stays under its own licence, at Wikimedia Commons, Steam, TMDB or PokéAPI |
| `which-game` | 0BSD for the list of games. The pictures stay at [Steam](https://store.steampowered.com) and the excerpts at [Deezer](https://www.deezer.com), each one under its own licence |
| `wikidata` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/), from the facts of [Wikidata](https://www.wikidata.org) |
| `youtube-films`, `youtube-years` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) for the facts of [Wikidata](https://www.wikidata.org) and the list of videos; the videos stay on [YouTube](https://www.youtube.com), whose [terms](docs/spec.md#9-question-packs) apply |
| `youtube-next` | 0BSD for the questions; the videos stay on [YouTube](https://www.youtube.com), whose [terms](docs/spec.md#9-question-packs) apply, and belong to their owners. The films of the [Blender](https://studio.blender.org) studio are under Creative Commons, and credited in its `pack.json` |
| `wwtbm` | None stated by its authors, who call it "an open-source resource": the [WWTBM dataset](https://huggingface.co/datasets/WWTBM/wwtbm), [article](https://arxiv.org/abs/2506.05991) |

The pictures of the characters of the tier list are not in this repository: each one stays at Wikipedia,
and many are under copyright: the page of its file, one tap away from the card, says so.

The drawings of the flags are in the public domain, from
[country-flags](https://github.com/hampusborgos/country-flags).

For a commercial use, delete `packs/trivia-api`, `packs/wwtbm` and `packs/pictures`.

This is a fan-made quiz. The names of TV shows and games belong to their owners, who have no link
with this project.
