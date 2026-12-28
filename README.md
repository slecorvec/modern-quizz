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

## Developing

Node 26 or later:

```sh
npm ci
npm run build
npm start   # http://localhost:8080
```

`npm run dev` rebuilds and restarts at each change. Tests: `npm run check`, `npm test`, then
`npm run test:e2e` (once built).

## TODO

- [ ] Build the first version ([steps](docs/spec.md#12-delivery-steps)).
- [ ] Find and prepare the music and the film clips. They stay out of this repository.
- [ ] Look for other pools of questions, and check their licences.
- [ ] Add open sessions, where players come and go all day.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: [SECURITY.md](SECURITY.md).

## License

[0BSD](LICENSE).
