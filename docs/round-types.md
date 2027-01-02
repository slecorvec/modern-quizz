# Round types

Working catalogue, adapted from the 28 mini-games of the owner's design notes, played by one team at a time
with a host, to everybody playing at once on phones. A new round on an existing *engine* is mostly
configuration. Order of delivery: [specification](spec.md#12-delivery-steps).

**[D]** In the app, a round bears the real name of the show that inspired it, a trademark with which this
fan-made quiz has no link. The neutral names below are for the documents and the code, and for the app where
no show fits, or none in that language.

| Round | In French | In English |
| --- | --- | --- |
| Choose your risk | Tout le monde veut prendre sa place | Choose your risk |
| True or false | Vrai ou faux | True or false |
| Four hints | Questions pour un champion | Going for Gold |
| Estimate | Le Juste Prix | The Price Is Right |
| Timeline | Dans l'ordre | Timeline |
| Categories | Petit bac | Categories |
| Rising ladder | Qui veut gagner des millions ? | Who Wants to Be a Millionaire? |
| Music blind test | Blind test | Blind test |
| Film clips | Quel film ? | Which film? |
| Year of a song | Quelle année ? | Which year? |
| What happens next | Et après ? | What happens next? |
| Avoid the intruder | Les 12 coups de midi | Avoid the Intruder |
| This one, that one or both | Burger Quiz | Salt or Pepper |
| Chain of memory | Burger de la mort | Chain of Death |
| Hidden picture | Image mystère | Mystery picture |
| Fun with flags | Drapeaux | Fun with Flags |
| Which video game | Retrouve le jeu vidéo | Name that game |

| Engine | Round types | Inspiration |
| --- | --- | --- |
| **Choice** (tap one answer) | Hidden choice (one of two answers is masked), True or false, Two or four choices or free answer, [Which video game](#which-video-game), [Rising ladder](#rising-ladder), [Fun with flags](#fun-with-flags), [This one, that one or both](#this-one-that-one-or-both), One truth among inventions, Common point, Missing link | Les 12 coups de midi, Tout le monde veut prendre sa place, Qui veut gagner des millions, Burger Quiz |
| **Several choices** (tap all those that fit) | [Avoid the intruder](#avoid-the-intruder) | Les 12 coups de midi |
| **Memory** (look first, answer later) | [Chain of memory](#chain-of-memory) | Burger Quiz |
| **Typed answer** ([tolerates spelling](#typed-answers)) | Rapid fire in 60 s, Music blind test, Missing lyrics, Whose voice, What is this sound, Film line, Riddle | Les 12 coups de midi, N'oubliez pas les paroles |
| **Progressive reveal** (the prize falls with time or hints) | [Hidden picture](#hidden-picture), silhouettes included, Zoom out, Four hints | L'étoile mystérieuse, Questions pour un champion |
| **Estimate** (the smaller the gap, the more points) | Absurd right price, Higher or lower, Where is it? | Le Juste Prix, Red Bull GeoGamers |
| **Arrange** (move items) | Timeline, Matching pairs, Families, Odd one out | |
| **Clip** (a video of YouTube plays on the main screen) | [Film clips, Year of a song, What happens next](#clips) | |
| **Letters** | [Categories](#categories), Guess the word in six tries, Word games | Petit bac, Motus, Tout le monde a son mot à dire |

The [mini-games](#mini-games), between two rounds, and the [duel](#duel), after a ranking, are not rounds.

## Adaptations

- *Free answers*, judged aloud in the notes, are [typed](#typed-answers). Prizes that fall with time follow
  the [fair timing](spec.md#5-fair-response-time-on-an-uneven-network).
- *Impossible list* (name five things) and *Mission under constraints* are set aside: they need a human judge
  or much hand-written content. In *categories*, word lists judge, then the players.
- *Video*, excluded in the notes for fear of a failure, is an option, on the main screen only, started before
  its question.

## Numbers for each round

**[D]** Times and points come from the design notes, brought to a 100-point scale, **[P]** and completed. All
are [to adjust](spec.md#tuning) after real games.

| Round | Questions | Limit | Points |
| --- | --- | --- | --- |
| Choose your risk | 8 | 25 s | 50 with two choices, 100 with four, 150 typed |
| True or false | 10 | 10 s | 50 |
| Four hints | 4 | 35 s | 100, 75, 50, 25: the hints come at 0, 6, 14 and 22 s |
| Estimate | 5 | 25 s | 100, 75, 50, 25 up to a gap of 5, 10, 20, 40 % |
| Timeline | 4 | 45 s | 20 for each of the 5 items at its exact place |
| Categories | 2 letters | 90 s | For each of the 5 words, 20 when nobody else has it, 10 otherwise |
| Rising ladder | 15 | 40 s | 50 to 2000: see [below](#rising-ladder) |
| Music blind test | 10 | 25 s | 100 with four choices; typed: 75 for the artist, 75 for the title |
| Avoid the intruder | 6 | 25 s | 20 for each of the 5 that fit, nothing with the intruder |
| This one, that one or both | 8 | 8 s | 50 |
| Chain of memory | 1 chain of 5, 6 or 7 questions | 10 s per question | 30 for each right answer at its place |
| Hidden picture | 4 | 30 s | 100, then 70 after 10 s, 40 after 20 s, 10 after 25 s |
| Fun with flags | 8 | 15 s | 100 |
| Film clips | 6 | 30 s | 100 with four choices, 150 typed |
| Which video game | 8 | 30 s | 100 with four choices, 150 typed |
| Year of a song | 5 | 25 s | 100, 75, 50, 25 up to a gap of 2, 4, 8, 16 years |
| What happens next | 5 | 20 s, after the excerpt | 100 |

- *Speed bonus*: half of the points at most, but for the rounds [without it](spec.md#6-scoring).
- *Rounding*: once per question, by the server, to the nearest whole number.
- *Penalty*: 25 points for a wrong answer in the choice and typed rounds, **[P]** *film clips*, *which video
  game* and *what happens next* included; never in four hints, estimate, year of a song, timeline, chain of
  memory, categories, mini-games and hidden picture.
- *Difficulty*: rises within a round of *choose your risk* and of *rising ladder*, mixed in the others. It can
  also [follow the players](spec.md#adaptive-difficulty).
- *Choose your risk*: the choice of two, four or typed is final, and part of the time: 25 s, not the 15 of the
  notes, since typing is slower than speaking. A question that makes no sense without its choices ("which of
  these…"), as about 150 of the 2,404 of OpenQuizzDB, is marked in the pack (`typed`) and offers no typed
  answer.
- *True or false*: **[D]** a team gives [one answer](spec.md#one-answer-for-the-team).
- *Four hints*: **[D]** same pace for everybody, a single try, hints that stay on screen. The value falls 3
  seconds after a hint appears, to spare who is typing. **[D]** The second hint comes soon, and each leaves a
  little more time than the one before. Their instants are in the rules file (`at`): from 0, going up, all
  before the limit. **[P]** If a rules file changes the limit alone, they are stretched or shortened with it.
- *Estimate*: **[D]** the gap to the right value counts, not the other players. A question can set its own
  tolerance, for dates in particular: the steps are then 1, 2, 4 and 8 times that value. **[P]** A gap equal
  to a step is within it. A decimal comma or point is accepted, spaces and thousands separators are ignored;
  the phone shows the number it understood, with its unit.
- *Timeline*: **[P]** the first order is the same for everybody, never the right one. An item is dragged, or
  tapped, then tapped to its new place; the order can be sent once one has moved. **[D]** The two ends are
  named on the list, above the first place and below the last one ("The oldest", "The newest"), with an axis
  between them: on the phone while ordering, on the main screen, and at the reveal. **[P]** They come from the
  `direction` sentence of the question, shown instead when it has another form.

### Rising ladder

**[D]** Fifteen questions, harder and harder, as in *Who Wants to Be a Millionaire?* All climb at the same
time, each side (a team, or a player alone) on its own ladder.

| Question | 1 | 2 | 3 | 4 | **5** | 6 | 7 | 8 | 9 | **10** | 11 | 12 | 13 | 14 | 15 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Points | 50 | 100 | 150 | 200 | **300** | 380 | 460 | 550 | 650 | **800** | 950 | 1100 | 1300 | 1600 | 2000 |

- **[D]** No speed bonus, and more time to think than in the other rounds, **[P]** those where one sorts, or
  writes several answers, aside.
- **[D]** Questions 5 and 10 are *safe levels*: once reached, their points cannot be lost.
- **[D]** At any question, a side can **stop** and keep the points it has reached. **[P]** It decides after
  reading the question, with a button in the place of *Pass*, or beside it in a team. Not only at the safe
  levels, where nobody risks anything. Time running out counts as stopping.
- **[D]** A wrong answer brings the side down to its last safe level, or to 0 before the first. **[P]** It has
  left the ladder, without another penalty.
- **[D]** The points are added to the score when the side leaves the ladder: **[P]** stop, mistake or top. The
  round ends when nobody climbs any more. If the admin stops the game, those still climbing get what they have
  reached.
- **[P]** Whoever has left the ladder, or arrived during the round, is in **the audience**: they still answer,
  for 10 points per right answer, without a penalty nor a lifeline.
- **[P]** The four choices are on every screen. Three questions per level of difficulty, from 1 to 5; if a
  level has none, the others share its questions evenly. Themes are mixed. A cancelled question is replaced by
  one of the same level.
- **[P]** In a doubled round, every value above is doubled.

**Lifelines. [D]** Each can be used once per ladder, **[P]** several on the same question if need be:

| Lifeline | In French | Effect |
| --- | --- | --- |
| 50:50 | 50:50 | Two wrong choices disappear. **[P]** The right one and the first of `wrong` remain |
| Ask the room | L'avis de la salle | The answers of all the other players, live, as shares |
| Peek | Le coup d'œil | The answer of one chosen side, as soon as it has given it |

- **[D]** *Peek* replaces the call to a friend: opponents would not be sincere. The target **never knows**,
  during the question or after, and nobody else does. **[P]** It offers 30 sides at most, those still climbing
  first, then the best ranked.
- **[P]** Whoever has used *ask the room* or *peek* gets 15 more seconds after the limit, for that question
  only, once. Nobody else can answer then, and an answer sent is final, so what is shown is final. A target
  with the same extra time may answer too late to be seen: accepted, as any wasted lifeline.
- **[P]** With a single side still climbing, the audience goes on answering, so both still work. Alone in the
  game, a player only has the 50:50.
- **[D]** A lifeline wasted, on a silent target for example, is not given back: accepted risk; **[P]** only a
  cancelled question gives it back.

**In teams. [D]** One ladder and one set of lifelines per team, which gives
[one answer](spec.md#one-answer-for-the-team), by majority. **[P]**

- *Stop* is voted for like a choice. With nothing but blank votes, or no vote when the time is up, the team
  stops.
- Any member who has not voted yet can use a lifeline: the first tap decides. The result, on all its phones,
  and the extra time are for the whole team.
- A *50:50* that removes a choice already voted for gives that member their vote back, and their phone says
  so. So does a lifeline that gives more time, to those whose phone had just sent a blank vote at the end of
  the time.
- *Ask the room* counts every player of the other sides only. *Peek* shows what the target team has decided,
  once it has, not its votes.
- A team in the audience votes too, for 10 points in all.

### Categories

**[D]** Known in France as *Petit bac*: one letter, five categories, 90 seconds to write on one's phone one
word per category that starts with the letter. No theme.

**The draw. [P]** Two letters per round, each with its five categories.

- **[D]** Letters that start few words never come: K, Q, W, X, Y and Z in French, Q, X, Y and Z in English.
  Those that start many come more often. Never the same letter twice in a game: when none is left, the round
  is shortened, then another kind takes its place.
- **[P]** Twenty categories: first name, country, city, animal, plant, fruit or vegetable, food, job, sport,
  musical instrument, colour, object, clothes, part of the body, brand, famous person, film or series, singer
  or band, video game, made-up character. **[D]** Those of the two letters of a round are all different.
  **[P]** Those seen least in the game come first, and only with a letter for which the word list has three
  words at least.

**The words.**

- **[D]** A word must start with the letter; accents, capitals and a leading article ("le", "la", "l'", "the")
  are ignored, **[P]** always: "Le Havre" is a word in H. The phone says at once that a word does not fit and
  does not send it, and the server refuses it. From 2 letters to 40 characters.
- **[P]** One word is enough to send, and what is sent is final. At the limit, the phone sends what is
  written, without the words that do not fit.
- **[D]** A word found by the server in its [word lists](#word-lists) is accepted without a vote. **[P]**
  Tolerated: the plural, one error when both words have six letters or more, digits aside, the surname alone
  of a famous person, the title without what follows a colon or a dash. **[D]** Identical answers, with the
  same tolerance, are one word.

**The vote. [D]** Between the question and its reveal, the players judge the words that no list knows. No
timer: it ends once everybody has finished, that is has judged all their words, **[P]** or has tapped *I have
finished*, which leaves the others to the rest of the room. *Next* ends it too.

- **[D]** Everybody judges all the unknown words, without a name, *valid* or *not valid*, but those of their
  own side: **[P]** their phone shows these apart, as judged by the others, so that nobody wonders why there
  is less to judge. Beyond 40 words, in a very large game, each player has 40, shared out so that all words
  get as many voters. A word that every side wrote has no judge: it is accepted.
- **[D]** The majority decides. A tie, or no vote at all, accepts the word. **[P]** A vote can be changed
  until the end of the phase.
- **[D]** With a single side in the game, unknown words are accepted. **[P]** Without any word to vote on,
  there is no vote.
- **[D]** The main screen shows the words being judged, never who wrote them, **[P]** how many players have
  finished and who is waited for. The author of a word is told that it is being voted on, not by whom.
- **[P]** The voters are the players in the game when the vote opens. One who is away then, or
  [leaves](game-flow.md#6-edge-cases), is not waited for, and finds the words on coming back.

**The points. [P]** 20 for a word that no other side has, 10 when another one has it, 0 when it is refused.
**[D]** In a team, the best word in each category counts. Two members with the same word are one side: it is
still worth 20.

**[P]** The answer of a player is right with five words accepted, partly right with one to four, wrong with
none.

#### Word lists

**[P]** One text file per category and language in `server/words/`, read once by the server, never sent to a
screen. `npm run words` writes them from [Wikidata](https://www.wikidata.org) (CC0), completed by hand in
`tools/words/` where it has few words: objects, clothes, food, parts of the body. A missing word only costs a
vote.

### Music blind test

**[D]** The main screen plays an excerpt; everybody answers on their phone. The theme decides what is asked:

| Theme | What is asked |
| --- | --- |
| Music | The artist and the title of a song |
| Films and series | The film or the series |
| Video games | The game |
| Geography | The country of an anthem |
| Adverts | The brand |

**[P]** Any other theme asks for the answer of the pack, like *films and series*.

**[D]** Adverts come with their sound, from the [folder of music](pack-format.md#a-folder-of-music) of whoever
plays, not from the repository: their rights belong to others. **[P]** Four different brands are needed, the
wrong choices being the others of the folder; each is asked for once in a game. Without any on the server, the
setup shows this theme only once the music is said to be on the computer.

- **[D]** For a song, artist and title are both asked; one alone still scores. An excerpt lasts 15 seconds at
  most; one can answer from its first second. The time starts with the **sound of the main screen**, not the
  display on the phone.
- **[P]** Each player first chooses four choices or a free answer: the choice is final. For a song, the free
  answer has two fields, one is enough to send it, and each part is worth half of the points, less if it is
  [close](#typed-answers). A wrong or empty part costs nothing when the other scores; when none scores, the
  answer is wrong. In the other themes, a right free answer is worth all the points.
- **[P]** The wrong choices come from the pack, else from the other tracks of the same theme, which needs four
  different answers to be played. **[D]** They must not be found by elimination, and mislead more when the
  game is harder. **[P]** From the other tracks, in this order:
  1. never a title already played in this game: everybody knows that it is wrong;
  2. a title already shown as a wrong choice can come back, as a wrong one or as the right one, so that
     nothing before tells the right one;
  3. in hard, two artists with two songs each when there are such songs, one of the four being the right one;
     otherwise four different artists. An artist that would come twice alone would give the answer;
  4. in normal and hard, for a song or a work, those known in the same languages as the right one (the packs
     tell a song only known in French from one known everywhere), then those of the nearest level; in easy,
     any. The packs do not know the year of a song.

  When fewer than three are left, titles of the same theme and packs at the other levels complete them, then
  titles already played.
- **[P]** The excerpt starts at the `start` of its question, else at the beginning of a file of one minute at
  most, else 30 seconds in.
- **[P]** A track taken from a file name has no difficulty: it is played whatever that of the game.
- **[P]** The question waits for its music for 10 seconds at most. If the main screen cannot play it (file
  missing, no network), another track of the same theme replaces it, or of any theme when the round draws from
  all and that one has none left; nobody loses points. After three failures in a row, the round ends. *Next*
  while a track loads replaces it too, without counting as a failure.
- **[P]** When the main screen says nothing (sound off or waiting for a click, folder to choose again after a
  reload), the game pauses and the main screen says what to do; it resumes alone once the music is loaded. So
  it does when the main screen is reloaded in the middle of a question.
- **[P]** The same title in several sources is one track: played once in a game, from a file rather than
  online, and never twice among the choices, even under another of its names.

### Clips

**[D]** The main screen plays an excerpt, of 15 seconds in *film clips* and *year of a song*; everybody answers
on their phone. In these two, they can from its first second.

- *Film clips*: **[D]** the title of the video is never visible before the reveal. **[P]** Four choices or a
  free answer, with the choices of the [music blind test](#music-blind-test).
- *Year of a song*: **[P]** the year in which the song came out, not its video. The points of *estimate*, with
  a tolerance of 2 years.
- *What happens next*: **[D]** a scene of a film, a well-known one if possible, stops at a strong, memorable or
  funny moment, and the question is what happens after. It replaces *witness*, which asked what the excerpt had
  shown: far too easy. The question stays hidden during the scene, **[P]** although the phones hold it. Then
  four choices, on the main screen too, without a choice of risk, with the speed bonus and the penalty. **[D]**
  Once the answers are in, the main screen plays [what happens next](game-flow.md#1-from-setup-to-podium), then
  the right answer. **[P]** *Next* during the scene opens the answers. Each question sets the length of both
  parts, usually 10 to 20 seconds each: it is
  [written by hand](pack-format.md#writing-a-what-happens-next-question).
- **[D]** In *what happens next*, nothing after the cut is seen before the sequel, nor the title of the video,
  which often tells the end. **[P]** So the player is cropped as in *film clips*, until the sequel.
- **[P]** In the two others, without a `start`, the excerpt begins at 30 % of the video: the end of a trailer
  often shows its title.
- **[P]** The player leaves the screen at the end of the excerpt and during a pause, and comes back whole at
  the reveal, or for the sequel, with the title and the channel.
- **[P]** A video that cannot be played is replaced, as in the music blind test, by another of the same kind
  of round. One that stops in the middle pauses the game while it loads again, once per question; then the
  question goes on without it. One that stops in the sequel gives way to the answer.
- **[P]** A video is played once per game; of several questions about it, any may be the one asked.

### Avoid the intruder

**[D]** A statement and six propositions: five fit it, one is the intruder. Everybody plays at once.

- **[P]** Each player taps those they are sure of, or taps again to take one back, then sends. Each that fits
  is worth 20 points, plus the speed bonus on what is won. With the intruder among them, all of it is lost and
  the usual penalty applies.
- **[P]** The propositions tapped are sent at the limit, so the phone says to tap only what one is sure of.
  Nothing tapped is a pass.
- **[P]** The same shuffled order for everybody, on the main screen too. Before the reveal, no screen is told
  how many a player has right, nor the intruder.
- **[P]** In a team, the usual rule: the best member, lowered by each one who tapped the intruder.
- The intruder is of the same nature as the others, a country among countries, and certainly wrong.

### This one, that one or both

**[D]** The round announces two options, then quick questions follow: the first one, the second one, or both?
Three large buttons, 50 points like *true or false*, **[P]** with its penalty, its speed bonus, its
[one answer](spec.md#one-answer-for-the-team) per team and its engine: from four kinds of rounds, the two
never follow each other.

- **[P]** Each round plays one *group* of the packs: questions that share their two options, shown at the
  introduction on every screen, then on the buttons, always in the same order: the first, the second, both.
- **[P]** A group is played once in a game. It is chosen among those with enough questions for a full round,
  else the round is shorter. In rounds of one theme, a theme is offered when it has such a group.
- **[P]** The difficulty of the game does not choose the questions: a group is short, and mixes the easy and
  the odd on purpose.

### Chain of memory

**[D]** The finale of memory: very easy questions in a row on the main screen and the phones, and nobody can
answer. Then the phones ask for all the answers, in the same order.

- **[D]** 5, 6 or 7 questions in easy, normal or hard, 5 seconds each. **[P]** When the difficulty follows the
  players, their level decides: 5 below the starting level of normal, 7 from that of hard.
- **[D]** Then the answers are typed, 10 seconds each in all: 50, 60 or 70 seconds, to share as one likes.
  **[P]** Only the numbers of the questions are shown. One can change an answer, or leave it empty, until
  everything is sent.
- **[D]** 30 points for each right answer at its place, no penalty. **[P]** [Close](#typed-answers) counts as
  right: memory is what is tested. A right answer at another place is worth nothing.
- **[P]** The round is one chain, whatever the length of the game. The difficulty does not choose the chain,
  only how much of it is asked.
- **[P]** *Next* during the questions goes straight to the answers. A pause stops the questions, which go on
  from the same one.

### Hidden picture

**[D]** The main screen shows a blurred picture that gets clearer; everybody types what it is on their phone.
The subjects: personalities, films (their posters), video games, paintings, monuments, animals, dishes, and
Pokémon. **[P]** The logos of the 1990s and the 2000s too, in the pack `decades`.

- **[P]** The phones have the field of the answer and *Pass*, not the picture. It gets clearer without a jump,
  from the opening of the answers to the limit, or in four steps, when the value falls, on a screen that asks
  for less motion.
- **[P]** The blur is a share of the width of the picture: a television and a laptop hide as much. The clear
  picture is never on the screen before the reveal, not even for an instant.
- **[P]** *Silhouette*: a Pokémon can be a black shape instead, which takes its colours during the last five
  seconds.
- **[D]** A logo of the 1990s or the 2000s gets clearer too, but never clear before the reveal: many hold their
  name. **[P]** Its blur goes from 14 % of the width down to 6 %, where a name of three letters is hard to read.
- **[D]** A single try, the value falls with time as in *four hints*, and a wrong answer costs nothing.
  Spelling is [tolerated](#typed-answers). **[P]** The instants follow the same rules as [those of the
  hints](#numbers-for-each-round), without a margin after them: the picture does not change at once, as a hint
  does.
- **[P]** The reveal shows the clear picture, the answer, and the credit of the picture when it has one.
- **[P]** The question waits for its picture, replaces it, ends the round or pauses the game as a
  [blind test](#music-blind-test) does for its music.
- **[P]** The page of the main screen holds neither the address nor the name of the file, which could give the
  answer.
- **[D]** A picture on which its answer can be read, on a sign, a poster or an inscription, is taken out of our
  packs, except a logo, which is never clear: [how they are checked](pack-format.md).
- Pictures under copyright: see [the specification](spec.md#9-question-packs).

### Which video game

**[D]** Find the video game from one clue: a screenshot, an artwork, its logo, a music or a sound.

- **[P]** Four choices or a free answer, with the choices of the [music blind test](#music-blind-test).
- **[D]** A screenshot never shows the interface of the game, **[P]** nor its title; nor does an artwork: each
  one was looked at.
- **[P]** A screenshot or an artwork is clear from the first second. A logo holds the name of the game: it is
  blurred, less and less, but never enough to be read before the reveal.
- **[P]** A music or a sound is an excerpt of 15 seconds, played by the main screen.
- **[P]** The clues are mixed in a round, and a game to find comes once per game, whatever the clue.
- **[P]** The question waits for its picture or sound, or is replaced, as in the *hidden picture* and the
  blind test.

### Clear pictures

**[D]** In *choose your risk*, the main screen can show a picture, clear from the first second: one taps who or
what it is. See [which questions come where](spec.md#music-pictures-and-videos).

- **[P]** They are the pictures of the packs of the [hidden picture](#hidden-picture): people, paintings, places,
  animals, dishes, video games and Pokémon, in colour. Never a logo nor a poster, [files of the server](own-media.md)
  included: the answer can be read on them.
- **[P]** Limit, points and ways to answer of [which video game](#which-video-game). The wrong choices are
  the answers of other pictures with the same question and theme, chosen as in the
  [music blind test](#music-blind-test): four different answers are needed.
- **[P]** A picture shown clear does not come back hidden in the same game, nor the other way round.

### Fun with flags

**[D]** Everything about the flags of the world, drawn by the server, without a pack nor a theme. Four
choices, 100 points, the speed bonus, and the penalty of the choice rounds. **[P]** In a team, the usual rule,
without a vote: the best answer, lowered by the wrong ones.

**[P]** Five forms, mixed in each round. The same form never comes twice in a row:

| Form | The question | The choices |
| --- | --- | --- |
| Which country | A flag | Four names |
| Which flag | The name of a country | Four flags |
| Without colours | A flag in shades of grey | Four names |
| Detail | "Which of these countries has a star on its flag?", or has not, or a colour | Four names |
| Story | A written question on the history or the meaning of a flag | Four texts |

- **[P]** The flags and the choices are on the main screen and on the phones: nothing is asked without them.
  The reveal shows the flag of each country next to its name.
- **[P]** The difficulty is that of the country, from 1 (known by everybody) to 5, one more without the
  colours. It follows that of the game, and the players when the game adapts. So do the wrong choices: in
  easy, countries as well known as the right one; in normal, flags of the same part of the world or that look
  alike; in hard, those that look most alike.
- **[P]** Two flags that cannot be told apart, such as those of Chad and Romania, are never in the same
  question. *Without colours* leaves out the flags made of plain bands, which all look the same then.
- **[P]** A colour is only asked when it covers a good part of the flag, and the others have none of it; a
  symbol, only when the flags in doubt are left out.
- **[P]** No question comes twice in a game, and a country is not the answer again before the others that suit
  the difficulty have been.
- **[P]** The 194 states: the members of the United Nations, Palestine and the Vatican, without Afghanistan,
  whose flag depends on who is asked.
- **[P]** Nothing tells the country to a phone before the reveal: the address of a flag only holds the number
  of the question and the place of the choice.

### Mini-games

**[D]** Small games generated by the app, of one minute at most. When they come, and what they have in common,
is in the [specification](spec.md#mini-games). **[P]** Everything below:

| Mini-game | In French | What to do | Items: easy, normal, hard | Limit |
| --- | --- | --- | --- | --- |
| What comes next | La suite | Find the next number or symbol, among four | 5 series | 45 s |
| Odd one out | L'intrus | Tap the cell that is not like the others | 5 grids, of 9 to 20 cells | 30 s |
| Colour or word | Couleur ou mot | A colour name is written in another colour: tap the colour of the letters | 20 words | 40 s |
| Mental arithmetic | Calcul mental | Tap the right result, among four | 10 operations | 45 s |
| How many | Combien ? | Count one kind of symbol among others, four numbers | 5 pictures | 40 s |
| Memory grid | Cases mémoire | Cells light up together, then go out: tap them, in any order | 3 grids: 9, 12, 15 cells in all | 40 s |
| Repeat after me | Répète après moi | Four pads light up one after the other: repeat the order, longer and longer | 14, 18, 22 taps in 4 sequences | 50 s |
| Same shape | Même forme | Find the shape that is the same, only turned; the others are mirrored or different | 5 shapes | 45 s |
| Spot the difference | La différence | Two grids: tap the cell that changes in the second one | 5 pairs, of 9 to 16 cells | 45 s |
| Small sudoku | Mini-sudoku | Each digit once per row, column and block | 10 cells of a 4 × 4 grid, 20 of a 6 × 6 one when hard | 60 s |

- *Points*: 100 shared between the items; a cell or a tap is an item in the two memory games and in the
  sudoku. The speed bonus needs all of them right. A wrong item gives nothing, and costs nothing.
- Each item has **exactly one** right answer: two rules never lead to two different answers in *what comes
  next*, no other choice is the shape turned in *same shape*.
- The items come one after the other, at each player's pace: a tap answers one, is final, and shows the next,
  without saying whether it was right before the reveal. The answer is sent by itself after the last item, or
  at the limit. The buttons of a new item cannot be tapped for a fifth of a second: a double tap answers one
  item only.
- A page reloaded finds its items again. A memory grid or a sequence that was being shown starts again, after
  a pause too.
- *What comes next*: in easy, one step added, removed or doubled each time; then steps that grow or alternate;
  in hard, two operations in turn or the sum of the last two. Two of the five series are made of symbols, that
  repeat or turn.
- *Memory grid*: shown for 1.5 to 2.5 seconds, longer when there are more cells.
- *Repeat after me*: two lights per second, the first one 2 seconds after the answers open, for the eyes to come
  down from the main screen. Each sequence is the one before with one more light. The pads have a symbol as well as
  a colour.
- *Small sudoku*: each grid has a single solution. The blocks are 2 × 2, or 3 wide and 2 high. An unfinished
  grid can be sent.
- In the rules file, a limit of zero leaves a mini-game out.

### Duel

**[D]** One question with four choices, between the last side of a ranking and one ahead: see the
[specification](spec.md#duels). **[P]** The numbers, in the rules file under `duel`:

| | Value |
| --- | --- |
| Theme | 10 s to choose among three, then the theme stays at least 3 s on the screens |
| Question | Limit of *choose your risk*. Each team gives [one answer](spec.md#one-answer-for-the-team) |
| The side that asked, when it is the first of the two who is right | 200 points, without a speed bonus |
| The side challenged, even when it wins | 0 |
| Any other side that is right | No point now: its gain is doubled at the next question |

### Bonus tokens

The [bonus tokens](spec.md#bonus-tokens) are not a round. **[D]** Example of the rounding, done once with the
speed bonus and the last round doubled: a right *true or false* at 5 s is worth 65.625 points; with a token in
a doubled round, 197 (196.875). A wrong one costs 50 there, as without a token.

### Shared pot

The [shared pot](spec.md#shared-pot) is not a kind of round but a way to count one. **[P]** With its 300
points per question:

| Sides that are right | 1 or 2 | 3 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- |
| Points for each | 150 | 100 | 75 | 60 | 50 | 43 |

### Mystery star

For the [mystery star](spec.md#mystery-star), **[P]** 12 tiles, 10 of them gone at the last ranking. After the
ranking *k* of the *r* rankings of a game, 10 × *k* / *r* are gone, rounded up:

| Rounds | Tiles still there at each ranking |
| --- | --- |
| 3 | 7, 2 |
| 5 | 9, 7, 4, 2 |
| 8 | 10, 9, 7, 6, 4, 3, 2 |

**[P]** Beyond 11 rounds, there are more rankings than tiles to remove: nothing leaves at some of them.

### Where is it?

**[D]** Accepted for a later stage: a place is named or shown, and each player puts a pin on a blank map from
their phone. **[P]** To settle with its first version:

- The nearer the pin, the more points, on the steps of *Estimate*. No penalty.
- The map is a file of the application, without a third-party request. The places come from Wikidata (CC0),
  their pictures from Wikimedia Commons with their credit.
- For video games, a screenshot replaces the picture and the map of the game replaces the world. Both are
  copyrighted: the host adds them on the server, they are never in the repository.

## Typed answers

**[D]** One or two missing or misplaced letters still score, a little less.

1. *Normalise* the answer and the expected ones: case, accents, punctuation, spaces, œ and æ, leading article
   (le, la, les, l', un, une, des, du, the, a, an). **[P]** "et" and "and" between two words do not count:
   "Tom Jerry" for "Tom et Jerry".
2. *Exact*: equal to the answer or an accepted variant: all the points. **[P]** A number is enough when the
   answer is a number and its unit: "24" for "24 ans".
3. *Close*: **[P]** 75 % of the points. An error is a letter missing, added, replaced or swapped with its
   neighbour: none allowed up to 3 letters, one from 4 to 6, two from 7. Digits must be exact: "Rocky 2" is
   not "Rocky 3".
4. *Wrong choices win*: a typed answer as near to one of the question's wrong choices as to the right one, or
   nearer, is wrong, since some are within that tolerance of the right one.
5. *Refused by mistake*: the player [flags the question](game-flow.md#5-questions-to-review).

## Rhythm

With the default breaks, a round lasts about 7 to 16 minutes, a chain of memory about 4, a rising ladder about
25, less when everybody has left it. The same kind never comes twice in a row, unless no other kind switched
on has a full round left.
From four kinds, two consecutive rounds also use different engines.
