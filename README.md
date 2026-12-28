# modern-quizz

[![CI](https://github.com/slecorvec/modern-quizz/actions/workflows/ci.yml/badge.svg)](https://github.com/slecorvec/modern-quizz/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/slecorvec/modern-quizz/badge)](https://scorecard.dev/viewer/?uri=github.com/slecorvec/modern-quizz)

> **Work in progress.** Games are playable, alone or in teams, with three kinds of rounds. Other
> rounds, actions and media come next, and the name is temporary.

A quiz web app to play on a phone, with no account and no installation: scan the QR code on
the main screen and join. Rounds are inspired by TV game shows, with questions, music, film
clips, pictures and mini-games. Self-hosted, in French and English.

- [Installing](docs/install.md)
- [Specification](docs/spec.md)
- [Round types](docs/round-types.md)
- [Game flow](docs/game-flow.md)
- [Pack format](docs/pack-format.md)
- [Acceptance tests](docs/acceptance-tests.md)
- [Existing projects](docs/prior-art.md)

## Quick start

The questions are in the repository: a clone is ready to play.

```sh
git clone https://github.com/slecorvec/modern-quizz && cd modern-quizz
echo "ADMIN_SECRET=a-long-password-for-the-hosts" > .env
docker compose up -d --build   # http://localhost:8080/admin
```

Your own packs go in the `my-packs` folder, next to `compose.yaml`. More questions can be
[imported](docs/pack-format.md#importing-questions) from open databases. To play on phones, see
[Installing](docs/install.md).

## Developing

Node 26 or later:

```sh
npm ci
npm run build
ADMIN_SECRET=development npm start   # http://localhost:8080/admin
```

`npm run dev` rebuilds and restarts at each change. Tests: `npm run check`, `npm test`, then
`npm run test:e2e` (once built).

## TODO

- [ ] Build the first version, for 31 December 2026
      ([steps](docs/spec.md#12-delivery-steps)).
- [ ] Find and prepare the music and the film clips. They stay out of this repository.
- [ ] Add open sessions, where players come and go all day, for the end of January 2027.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: [SECURITY.md](SECURITY.md).

## License

The code is under [0BSD](LICENSE). Each question pack has its own licence, written in its `pack.json`:

| Pack | Licence |
| --- | --- |
| `general-knowledge`, `video-games` | 0BSD |
| `openquizzdb` | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), from [OpenQuizzDB](https://www.openquizzdb.org) |
| `trivia-api` | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), from [The Trivia API](https://the-trivia-api.com): **no commercial use** |
| `wikidata` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/), from the facts of [Wikidata](https://www.wikidata.org) |

For a commercial use, delete `packs/trivia-api`.

This is a fan-made quiz. The names of TV shows and games belong to their owners, who have no link
with this project.
