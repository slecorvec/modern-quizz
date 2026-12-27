# Round types

Working catalogue: the order of delivery is in the
[specification](spec.md#12-delivery-steps). It is drawn from the "Opération Minuit"
design notes, which described 28 mini-games played by one team at a time with a host. Here
they are adapted to everybody playing at once on phones, and grouped by the *engine* that
runs them: a new round type on an existing engine is mostly configuration.

Names of real TV shows are trademarks. They are mentioned here as inspiration only; the app
uses its own names.

| Engine | Round types | Inspiration |
| --- | --- | --- |
| **Choice** (tap one answer) | Hidden choice (one of two answers is masked), True or false, Two or four choices or free answer, Rising ladder, One truth among inventions, This one, that one, both or neither, Common point, Missing link | Les 12 coups de midi, Tout le monde veut prendre sa place, Qui veut gagner des millions, Burger Quiz |
| **Typed answer** (tolerates spelling) | Rapid fire in 60 s, Music blind test, Missing lyrics, Whose voice, What is this sound, Film line, Riddle | Les 12 coups de midi, N'oubliez pas les paroles |
| **Progressive reveal** (the prize falls with time or hints) | Hidden picture, Zoom out, Silhouette, Four hints | L'étoile mystérieuse, Questions pour un champion |
| **Estimate** (the closest wins most) | Absurd right price, Higher or lower | Le Juste Prix |
| **Arrange** (move items) | Timeline, Matching pairs, Families, Odd one out | |
| **Letters** | Guess the word in six tries, Word games | Motus, Tout le monde a son mot à dire |
| **Mini-game** (generated, no knowledge) | Small sudoku, Number or symbol sequence, Colour sequence to repeat, Memory cards, Look then answer, Spot the difference | |

## Adaptations

- *Free answers.* The notes had a host judge them aloud. With everybody answering at once,
  they are typed, compared with a tolerance for accents, case and small typing errors, and
  the admin can accept a refused answer afterwards.
- *Time-based prizes* follow the fair timing rules of the [specification](spec.md).
- *Impossible list* (name five things) and *Mission under constraints* are set aside: they
  need a human judge or much hand-written content.
- *Video* was excluded in the notes for fear of a failure during the evening. It comes back
  as an option, on the main screen only, loaded before the round starts.
- *Small sudoku.* A 4 × 4 grid (6 × 6 when hard), under a minute, tapped on the phone. Each
  correct cell scores, so an unfinished grid still counts.

## Rhythm

A round lasts 3 to 5 minutes and holds 5 to 10 questions of one type. Two consecutive rounds
never use the same engine.
