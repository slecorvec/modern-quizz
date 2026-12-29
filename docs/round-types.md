# Round types

Working catalogue: the order of delivery is in the
[specification](spec.md#12-delivery-steps). It is drawn from the owner's
design notes, which described 28 mini-games played by one team at a time with a host. Here
they are adapted to everybody playing at once on phones, and grouped by the *engine* that
runs them: a new round type on an existing engine is mostly configuration.

**[D]** In the app, a round bears the real name of the show that inspired it. These names are
trademarks of their owners: this fan-made quiz has no link with them. The documents and the code keep
the neutral names below, and so does the app where no show fits, or none in that language.

| Round | In French | In English |
| --- | --- | --- |
| Choose your risk | Tout le monde veut prendre sa place | Choose your risk |
| True or false | Vrai ou faux | True or false |
| Four hints | Questions pour un champion | Going for Gold |
| Estimate | Le Juste Prix | The Price Is Right |
| Timeline | Dans l'ordre | Timeline |
| Small sudoku | Mini-sudoku | Mini sudoku |

| Engine | Round types | Inspiration |
| --- | --- | --- |
| **Choice** (tap one answer) | Hidden choice (one of two answers is masked), True or false, Two or four choices or free answer, Rising ladder, One truth among inventions, This one, that one, both or neither, Common point, Missing link | Les 12 coups de midi, Tout le monde veut prendre sa place, Qui veut gagner des millions, Burger Quiz |
| **Typed answer** ([tolerates spelling](#typed-answers)) | Rapid fire in 60 s, Music blind test, Missing lyrics, Whose voice, What is this sound, Film line, Riddle | Les 12 coups de midi, N'oubliez pas les paroles |
| **Progressive reveal** (the prize falls with time or hints) | Hidden picture, Zoom out, Silhouette, Four hints | L'étoile mystérieuse, Questions pour un champion |
| **Estimate** (the smaller the gap, the more points) | Absurd right price, Higher or lower, Where is it? | Le Juste Prix, Red Bull GeoGamers |
| **Arrange** (move items) | Timeline, Matching pairs, Families, Odd one out | |
| **Letters** | Guess the word in six tries, Word games | Motus, Tout le monde a son mot à dire |
| **Mini-game** (generated, no knowledge) | Small sudoku, Number or symbol sequence, Colour sequence to repeat, Memory cards, Look then answer, Spot the difference | |

## Adaptations

- *Free answers.* The notes had a host judge them aloud. With everybody answering at once,
  they are typed, and compared with a tolerance for accents, case and small typing errors.
- *Time-based prizes* follow the fair timing rules of the [specification](spec.md).
- *Impossible list* (name five things) and *Mission under constraints* are set aside: they
  need a human judge or much hand-written content.
- *Video* was excluded in the notes for fear of a failure during the game. It comes back
  as an option, on the main screen only, loaded before the round starts.
- *Small sudoku.* A 4 × 4 grid (6 × 6 when hard), under a minute, tapped on the phone. Each
  correct cell scores, so an unfinished grid still counts.

## Numbers for each round

**[D]** Times and points come from the design notes, brought to a 100-point scale. **[P]** What
the notes did not say is filled in. All of it is a starting point, to adjust after real games:
see [Tuning](spec.md#tuning).

| Round | Questions | Limit | Points |
| --- | --- | --- | --- |
| Choose your risk | 8 | 25 s | 50 with two choices, 100 with four, 150 typed |
| True or false | 10 | 10 s | 50 |
| Four hints | 4 | 40 s | 100, 75, 50, 25: a new hint every 10 s |
| Estimate | 5 | 25 s | 100, 75, 50, 25 up to a gap of 5, 10, 20, 40 % |
| Timeline | 4 | 45 s | 20 for each of the 5 items at its exact place |
| Small sudoku | 3 | 60 s | 100 shared between the cells to fill |
| Music blind test | 10 | 25 s | 100 with four choices; typed: 75 for the artist, 75 for the title |
| Hidden picture | 4 | 30 s | 100, then 70 after 10 s, 40 after 20 s, 10 after 25 s |
| Film clips | 6 | Clip + 15 s | 100 with four choices, 150 typed |

- *Speed bonus*: up to half of the points earned, in every round except four hints and hidden
  picture, where time already lowers the points.
- *Rounding*: the result of a question is rounded once, by the server, to the nearest whole number.
- *Penalty*: 25 points for a wrong answer in the choice and typed rounds, **[P]** never in four
  hints, estimate, timeline, sudoku and hidden picture.
- *Choose your risk*: the choice of two, four or typed is final, and part of the time. The notes
  gave 15 seconds, for answers said aloud; typing on a phone needs more, and the question ends
  early when everybody has answered.
- A question that makes no sense without its choices ("which of these…") offers no typed answer: the
  pack says so (`typed`). About 150 of the 2,404 OpenQuizzDB questions are concerned.
- *Four hints*: **[D]** same pace for everybody, a single try. The hints stay on screen. A new hint
  lowers the value 3 seconds after it appears, so that someone who is typing is not caught out.
- *Estimate*: **[D]** the gap to the right value counts, not the other players. A question can set
  its own tolerance, for dates in particular; the steps are then 1, 2, 4 and 8 times that value.
  **[P]** A gap equal to a step is within it. A decimal comma or point is accepted, spaces and
  thousands separators are ignored; the phone shows the number it understood, with its unit.
- *Timeline*: the order on screen is sent at the limit if the player moved at least one item.
  **[P]** The first order is the same for everybody and never the right one. An item is dragged, or
  tapped, then tapped to its new place. It can be sent once an item has been moved.
- *Small sudoku*: 4 × 4 with 10 cells to fill, 6 × 6 with 20 when hard. A wrong cell gives nothing.
  The speed bonus needs a complete grid, **[P]** all right. Each grid has a single solution. The
  blocks are 2 × 2, or 3 wide and 2 high. An unfinished grid can be sent.
- *Music blind test*: **[D]** both artist and title are asked; one of them alone still scores. An
  excerpt lasts 15 seconds at most, and answering is possible from its first second. The time
  starts with the **sound of the main screen**, not with the display on the phone.
- The difficulty rises within a round of *choose your risk*, and is mixed in the others.

### Where is it?

**[D]** Accepted for a later stage: a place is named or shown, and each player puts a pin on a blank
map from their phone. **[P]** To settle with its first version:

- The nearer the pin, the more points, on the steps of *Estimate*. No penalty.
- The map is a file of the application, without a third-party request. The places come from Wikidata
  (CC0), pictures of places from Wikimedia Commons with their credit.
- For video games, a screenshot replaces the picture and the map of the game replaces the world.
  Both are copyrighted: the host adds them on the server, they are never in the repository.

## Typed answers

**[D]** One or two missing or misplaced letters still score, a little less.

1. *Normalise* the answer and the expected ones: case, accents, punctuation, spaces, œ and æ,
   leading article (le, la, les, l', un, une, des, du, the, a, an). **[P]** "et" and "and" between
   two words do not count: "Tom Jerry" for "Tom et Jerry".
2. *Exact*: equal to the answer or an accepted variant: all the points. **[P]** A number is enough
   when the answer is a number and its unit: "24" for "24 ans".
3. *Close*: **[P]** 75 % of the points. An error is a letter missing, added, replaced or swapped
   with its neighbour: none allowed up to 3 letters, one from 4 to 6, two from 7. Digits must be
   exact: "Rocky 2" is not "Rocky 3".
4. *Wrong choices win*: a typed answer nearer to one of the question's wrong choices than to the
   right one, or as near, is wrong. Needed: in about 60 of the 4,145 choice questions, a wrong
   choice is within that tolerance of the right one.
5. *Refused by mistake*: the player taps ["I was right"](game-flow.md#5-questions-to-review), for the
   packs to be corrected.

## Rhythm

A round lasts about 3 to 5 minutes. The same kind never comes twice in a row, unless it is
the only one switched on. From four kinds, two consecutive rounds also use different engines.
