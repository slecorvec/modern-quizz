# modern-quizz

[![CI](https://github.com/slecorvec/modern-quizz/actions/workflows/ci.yml/badge.svg)](https://github.com/slecorvec/modern-quizz/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/slecorvec/modern-quizz/badge)](https://scorecard.dev/viewer/?uri=github.com/slecorvec/modern-quizz)

> **Work in progress.** Nothing to run yet: the specification is ready, the code is not
> written, and the name is temporary.

A quiz web app to play on a phone, with no account and no installation: scan the QR code on
the main screen and join. Rounds are inspired by TV game shows, with questions, music, film
clips, pictures and mini-games. Self-hosted, in French and English.

- [Specification](docs/spec.md)
- [Round types](docs/round-types.md)
- [Game flow](docs/game-flow.md)
- [Pack format](docs/pack-format.md)
- [Existing projects](docs/prior-art.md)

## TODO

- [ ] Build the first version, for 31 December 2026
      ([steps](docs/spec.md#12-delivery-steps)).
- [ ] Find and prepare the music and the film clips. They stay out of this repository.
- [ ] Look for other pools of questions, and check their licences.
- [ ] Convert the existing questions into packs.
- [ ] Build and publish the container image in CI, with a sample Docker Compose file.
- [ ] Add open sessions, where players come and go all day, for the end of January 2027.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: [SECURITY.md](SECURITY.md).

## License

[0BSD](LICENSE).
