# Contributing

Issues and pull requests are welcome. Everyone taking part follows the
[code of conduct](CODE_OF_CONDUCT.md); security issues are reported privately, as
described in [SECURITY.md](SECURITY.md).

- One branch and one pull request per change; only the maintainer merges.
- Pull requests are squash-merged, and each merge publishes a version: its number and its changelog come from
  the **title**, in English, which follows the
  [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), `type(scope): what changes`:

  | Type | For | Version |
  | --- | --- | --- |
  | `feat` | something new for the players or the host | 0.**2**.0 |
  | `fix` | a correction | 0.1.**1** |
  | `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `revert` | the rest | 0.1.**1** |
  | `feat!`, `fix!`… | a change that breaks something, such as older games or packs | 0.**2**.0 |

  For example `feat(packs): add a theme on cinema`. The commits inside the branch are free.
- CI (tests, desktop application, lint and secret scan) must be green.
- The repository is public, history included: commit with a noreply address (GitHub's,
  or the one a Claude session provides), and never a secret, a personal email, a hostname
  or a private IP address.
- Before your first pull request, turn on "Keep my email addresses private" in your GitHub
  email settings: the squash commit carries the pull request author's name and address.
