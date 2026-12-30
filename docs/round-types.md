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
| Rising ladder | Qui veut gagner des millions ? | Who Wants to Be a Millionaire? |
| Music blind test | Blind test | Blind test |
| Avoid the intruder | Les 12 coups de midi | Avoid the Intruder |
| This one, that one or both | Burger Quiz | Salt or Pepper |
| Chain of memory | Burger de la mort | Chain of Death |

| Engine | Round types | Inspiration |
| --- | --- | --- |
| **Choice** (tap one answer) | Hidden choice (one of two answers is masked), True or false, Two or four choices or free answer, [Rising ladder](#rising-ladder), [This one, that one or both](#this-one-that-one-or-both), One truth among inventions, Common point, Missing link | Les 12 coups de midi, Tout le monde veut prendre sa place, Qui veut gagner des millions, Burger Quiz |
| **Several choices** (tap all those that fit) | [Avoid the intruder](#avoid-the-intruder) | Les 12 coups de midi |
| **Memory** (look first, answer later) | [Chain of memory](#chain-of-memory) | Burger Quiz |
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
see [Tuning](spec.md#tuning). **[D]** The number of questions can also be changed for
one game, at setup, the *rising ladder* and the *chain of memory* aside.

| Round | Questions | Limit | Points |
| --- | --- | --- | --- |
| Choose your risk | 8 | 25 s | 50 with two choices, 100 with four, 150 typed |
| True or false | 10 | 10 s | 50 |
| Four hints | 4 | 35 s | 100, 75, 50, 25: the hints come at 0, 6, 14 and 22 s |
| Estimate | 5 | 25 s | 100, 75, 50, 25 up to a gap of 5, 10, 20, 40 % |
| Timeline | 4 | 45 s | 20 for each of the 5 items at its exact place |
| Small sudoku | 3 | 60 s | 100 shared between the cells to fill |
| Rising ladder | 15 | 40 s | 50 to 2000: see [below](#rising-ladder) |
| Music blind test | 10 | 25 s | 100 with four choices; typed: 75 for the artist, 75 for the title |
| Avoid the intruder | 6 | 25 s | 20 for each of the 5 that fit, nothing with the intruder |
| This one, that one or both | 8 | 8 s | 50 |
| Chain of memory | 1 chain of 5, 6 or 7 questions | 10 s per question | 30 for each right answer at its place |
| Hidden picture | 4 | 30 s | 100, then 70 after 10 s, 40 after 20 s, 10 after 25 s |
| Film clips | 6 | Clip + 15 s | 100 with four choices, 150 typed |

- *Speed bonus*: up to half of the points earned, in every round except four hints and hidden
  picture, where time already lowers the points, and the chain of memory, where only memory counts.
- *Rounding*: the result of a question is rounded once, by the server, to the nearest whole number.
- *Penalty*: 25 points for a wrong answer in the choice and typed rounds, **[P]** never in four
  hints, estimate, timeline, sudoku, chain of memory and hidden picture.
- *Choose your risk*: the choice of two, four or typed is final, and part of the time. The notes
  gave 15 seconds, for answers said aloud; typing on a phone needs more, and the question ends
  early when everybody has answered.
- *True or false*: **[D]** a team gives [one answer](spec.md#one-answer-for-the-team), by majority.
- A question that makes no sense without its choices ("which of these…") offers no typed answer: the
  pack says so (`typed`). About 150 of the 2,404 OpenQuizzDB questions are concerned.
- *Four hints*: **[D]** same pace for everybody, a single try. The hints stay on screen. A new hint
  lowers the value 3 seconds after it appears, so that someone who is typing is not caught out.
  **[D]** The second hint comes soon, and each one leaves a little more time than the one before. The
  instants are in the rules file (`at`): the first one is 0, they go up, and the last one is before the
  limit. **[P]** A rules file that changes the limit without them keeps the same rhythm, stretched or
  shortened with it.
- *Estimate*: **[D]** the gap to the right value counts, not the other players. A question can set
  its own tolerance, for dates in particular; the steps are then 1, 2, 4 and 8 times that value.
  **[P]** A gap equal to a step is within it. A decimal comma or point is accepted, spaces and
  thousands separators are ignored; the phone shows the number it understood, with its unit.
- *Timeline*: the order on screen is sent at the limit if the player moved at least one item.
  **[P]** The first order is the same for everybody and never the right one. An item is dragged, or
  tapped, then tapped to its new place. It can be sent once an item has been moved.
  **[D]** The two ends are named on the list itself, above the first place and below the last one, for
  example "The oldest" and "The newest", with an axis between them: on the phone while ordering, on the
  main screen, and at the reveal. **[P]** They are read in the `direction` sentence of the question; when it
  has another form, the sentence is shown instead.
- *Small sudoku*: 4 × 4 with 10 cells to fill, 6 × 6 with 20 when hard. A wrong cell gives nothing.
  The speed bonus needs a complete grid, **[P]** all right. Each grid has a single solution. The
  blocks are 2 × 2, or 3 wide and 2 high. An unfinished grid can be sent.
- *Music blind test*, *avoid the intruder*, *this one, that one or both*, *chain of memory*: see below.
- The difficulty rises within a round of *choose your risk* and of *rising ladder*, and is mixed in the
  others. It can also [follow the players](spec.md#adaptive-difficulty) during the game.

### Rising ladder

**[D]** Fifteen questions, harder and harder, in the spirit of *Who Wants to Be a Millionaire?*
Everybody climbs at the same time, each side (a team, or a player alone) on its own ladder.

| Question | 1 | 2 | 3 | 4 | **5** | 6 | 7 | 8 | 9 | **10** | 11 | 12 | 13 | 14 | 15 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Points | 50 | 100 | 150 | 200 | **300** | 380 | 460 | 550 | 650 | **800** | 950 | 1100 | 1300 | 1600 | 2000 |

- **[D]** Questions 5 and 10 are *safe levels*, as in the show: once reached, their points cannot be
  lost.
- **[D]** At any question, a side can **stop** and keep the points it has reached. **[P]** It decides
  after reading the question, with a button in the place of *Pass*, or beside it in a team. Stopping only at the safe levels
  would be pointless: nobody risks anything there. Time running out counts as stopping.
- **[D]** A wrong answer brings the side down to its last safe level, or to 0 before the first.
  **[P]** It has left the ladder, and there is no other penalty.
- **[P]** The points are added to the score when the side leaves the ladder, by stopping, by a mistake or
  at the top. The round ends as soon as nobody climbs any more. If the admin stops the game, those who
  are still climbing get what they have reached.
- **[P]** Whoever has left the ladder joins **the audience**, with the players who arrived during the
  round: they still answer, for 10 points per right answer, without a penalty nor a lifeline.
- **[D]** No speed bonus, and more time to think than in the other rounds.
- **[P]** The four choices are on every screen, main screen included. Three questions per level of
  difficulty, from 1 to 5; when a level has no question, those that remain are shared evenly. Themes
  are mixed. A cancelled question is replaced by another one of the same level.
- **[P]** In a doubled round, every value above is doubled.

**Lifelines. [D]** Each one can be used once per ladder, **[P]** several of them on the same question if
need be:

| Lifeline | In French | Effect |
| --- | --- | --- |
| 50:50 | 50:50 | Two wrong choices disappear. **[P]** The right one and the first of `wrong` remain |
| Ask the room | L'avis de la salle | The answers of all the other players, live, as shares |
| Peek | Le coup d'œil | The answer of one chosen side, as soon as it has given it |

- **[D]** *Peek* replaces the call to a friend: opponents would not be sincere. The target **never knows**,
  during the question or after, and nobody else does.
- **[P]** *The last answer comes at the last second*: whoever has used *ask the room* or *peek* gets 15 more
  seconds after the limit, for that question only. The others can no longer answer then, so what is
  shown is final. The extra time does not add up. A target that used one of them at the same question
  has the same extra time, and may answer too late to be seen: accepted, as any wasted lifeline.
- **[P]** *Only one side is still climbing*: the audience goes on answering, so both lifelines still
  work. Alone in the game, a player only has the 50:50.
- **[D]** A lifeline can be wasted, on a target that says nothing for example: accepted risk, it is not
  given back, **[P]** unless the question is cancelled.
- **[P]** An answer is final once sent, so a target cannot change it after being seen. *Peek* offers 30
  sides at most, those still climbing first, then the best ranked.

**In teams. [D]** One ladder and one set of lifelines per team. Every member votes at each question, and
the team gives [one answer](spec.md#one-answer-for-the-team), by majority. **[P]**

- *Stop* is voted for like a choice. *Pass* is a blank vote. With nothing but blank votes, or without any
  vote when the time is up, the team stops.
- Any member who has not voted yet can use a lifeline: the first tap decides for the team, and all its
  phones show the result. The extra time is for the whole team.
- A *50:50* that removes a choice already voted for gives that member their vote back, and their phone
  says so. In the same way, a lifeline that gives more time gives their vote back to those whose phone
  had just sent a blank one, at the end of the time.
- *Ask the room* counts the other sides only, every player of a team included. *Peek* shows what the
  target team has decided, once it has, not the votes of its members.
- A team in the audience votes too, for 10 points in all.

**[D]** The usual actions against the other players are off in this round.

### Music blind test

**[D]** The main screen plays an excerpt; everybody answers on their phone. The theme of the question
decides what is asked:

| Theme | What is asked |
| --- | --- |
| Music | The artist and the title of a song |
| Films and series | The film or the series |
| Video games | The game |
| Geography | The country of an anthem |

**[P]** Any other theme asks for the answer of the pack, like *films and series*.

- **[D]** For a song, both artist and title are asked; one of them alone still scores. An excerpt
  lasts 15 seconds at most, and answering is possible from its first second. The time starts with
  the **sound of the main screen**, not with the display on the phone.
- **[P]** Each player first chooses four choices or a free answer, as in *choose your risk*: the
  choice is final. For a song, the free answer has two fields, and one is enough to send it.
- **[P]** Free answer to a song: each part is worth half of the points, less if it is
  [close](#typed-answers). A part that is wrong or empty costs nothing when the other scores; when
  none scores, the answer is wrong. In the other themes, a right free answer is worth all the
  points.
- **[P]** The three other choices come from the pack, else from the other tracks of the same theme:
  a theme needs four different answers to be played. The choices are not on the main screen before
  the reveal.
- **[D]** The choices must not be found by elimination, and mislead more when the game is harder.
  **[P]** Those taken from the other tracks follow these rules, in this order:
  1. never a title already played in this game: everybody knows that it is wrong;
  2. nothing that happened before tells the right one: a title already shown as a wrong choice can come
     back, as a wrong one or as the right one;
  3. in hard, two artists with two songs each when there are such songs, one of the four being the right
     one; otherwise four different artists. An artist that would come twice alone would give the answer;
  4. in normal and hard, for a song or a work, those known in the same languages as the right one (the
     packs tell a song only known in French from one known everywhere), then those of the nearest
     level. In easy, any of them. The packs do not know the year of a song.

  When fewer than three are left, titles of the same theme and packs at the other levels complete them,
  then titles already played.
- **[P]** The excerpt starts at the `start` of its question, else at the beginning of a file of one
  minute at most, else 30 seconds in.
- **[P]** A track taken from a file name has no difficulty: it is played whatever that of the game.
- **[P]** The question waits for its music for 10 seconds at most. When the main screen cannot
  play it (file missing, no network), another track of the same theme replaces it (of any theme when
  the round draws from all of them and that one has none left), and nobody loses points; after
  three failures in a row, the round ends. When the main screen says nothing, because its sound is
  off or waits for a click, or because the folder must be chosen again after a reload, the game
  pauses and the main screen says what to do; it resumes alone once the music is loaded. A main
  screen reloaded in the middle of a question pauses it too, until it has the music again.
- **[P]** *Next* while a track loads gives it up for another one, which is not a failure.
- **[P]** The same title held by several sources is one track: it is played once in a game, from a
  file rather than online, and is never offered twice among the choices, even under another of its
  names.

### Avoid the intruder

**[D]** A statement and six propositions: five fit it, one is the intruder. Everybody plays at once.

- **[P]** Each player taps those they are sure of, then sends. A second tap takes one back. Each one that
  fits is worth 20 points, so the five of them 100, plus the speed bonus on what is won. With the intruder
  among them, everything of the question is lost and the usual penalty applies.
- **[P]** At the limit, the propositions tapped are sent: only what one is sure of is tapped, and the phone
  says so. Nothing tapped is a pass. A page reloaded before that finds them again.
- **[P]** The six propositions are in the same shuffled order for everybody, on the main screen too. No screen
  is told how many a player has right before the reveal, nor which one is the intruder.
- **[P]** In a team, the usual rule: the best member, lowered by each one who tapped the intruder.
- The intruder is of the same nature as the others: a country among countries. It must be certainly wrong.

### This one, that one or both

**[D]** The round announces two options, then quick questions follow: is it the first one, the second one,
or both? Three large buttons, 50 points like *true or false*.

- **[P]** Each round plays one *group* of the packs: questions that share their two options. The two
  options are shown at the introduction of the round, on every screen, and stay on the buttons, always in the
  same order: the first, the second, both.
- **[P]** A group is played once in a game. It is chosen among those with enough questions for a full
  round, else the round is shorter. In rounds of one theme, a theme is offered when it has such a group.
- **[P]** The difficulty of the game does not choose the questions: a group is short, and mixes the easy and
  the odd on purpose. The answers still move the adaptive level.
- **[P]** The penalty and the speed bonus are those of *true or false*, and so is the engine: the two never
  follow each other.
- **[P]** A team gives [one answer](spec.md#one-answer-for-the-team), by majority, as in *true or false*.

### Chain of memory

**[D]** The finale of memory: very easy questions in a row on the screens, and nobody can answer. Then the
phones ask for all the answers, in the same order.

- **[D]** 5, 6 or 7 questions in easy, normal or hard, 5 seconds each. **[P]** When the difficulty follows
  the players, their level decides: 5 below the starting level of normal, 7 from that of hard.
- **[D]** Then the answers are typed, 10 seconds each in all: 50, 60 or 70 seconds, to share as one likes.
  **[P]** The questions are no longer shown, only their numbers. One can go back to an answer and change
  it, or leave it empty, until everything is sent.
- **[D]** 30 points for each right answer at its place, no penalty. **[P]** [Close](#typed-answers) counts
  as right: memory is what is tested. No speed bonus. A right answer at another place is worth nothing.
- **[D]** The phone shows the questions too, for who cannot see the main screen.
- **[P]** At the limit, what is typed is sent, the answer being typed included. A page reloaded before that
  finds it again.
- **[P]** The round is one chain, whatever the length of the game. The difficulty of the game does not
  choose the chain, only how much of it is asked.
- **[P]** *Next* during the questions goes straight to the answers. A pause stops the questions, and they
  go on from the same one.
- **[P]** In a team, the member with the most right answers counts.
- At the reveal, each question comes back with its answer, and how many players had it.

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

A round lasts about 3 to 5 minutes; a rising ladder about eleven, less when everybody has left it, and
fourteen if every question takes all its time. The same kind never comes twice in a row, unless it is
the only one switched on. From four kinds, two consecutive rounds also use different engines.
