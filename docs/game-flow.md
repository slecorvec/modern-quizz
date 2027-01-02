# Game flow (Live)

What each screen shows and when, and what happens when something goes wrong. Rules: [specification](spec.md),
with the meaning of **[D]** and **[P]**. Numbers: [round-types.md](round-types.md). The duration of every
phase is a [setting](spec.md#tuning), not a constant.

## 1. From setup to podium

| Phase | Lasts | Main screen | Phones |
| --- | --- | --- | --- |
| Setup | Admin decides | Settings and estimated duration | |
| Lobby | Admin decides | Large QR code, live list of players and teams | Nickname, rules, team |
| [Programme](#programme) | As long as the break between two games, 2 min at most | The rounds and the mini-games, in order | The same, shorter; *I'm ready* |
| Round intro | 8 s | Kind of round, theme if it has a single one, rule in one sentence | Same sentence; [bonus token](#bonus-token) |
| Reading | 3 s | Question | Question, answers locked |
| Question | Limit of the round type | [Question screen](#3-main-screen) | Question and answers |
| Vote | Until everybody has finished, in *categories* only, when a word is unknown | The words being judged, without a name | Words of the others: valid or not |
| Sequel | 4 to 32 s, in *what happens next* only | The rest of the scene | Own answer |
| Reveal | [Set](#2-setup-and-lobby), 1 min | [Reveal screen](#reveal) | Own result, time, points, rank, actions |
| [Interlude](#interludes) | 8 s, then as a question; its reveal lasts as long as a ranking | Its rule and an example, the progress of the sides, its ranking | Its rule, then the mini-game |
| Round ranking | [Set](#2-setup-and-lobby), 2 min, and 10 s more while the [star](#mystery-star) is there | Full ranking, next game and its rule, who is last and what they can do, next theme or round being chosen in rounds of one theme, duel asked for | The advantages of the last one first; own rank, next game and its rule |
| [Duel](#duel), when asked for | 8 to 13 s, then as a question, with the break between two games | Who against whom, the theme, then the question | The same; the side that asked for it chooses the theme |
| [Star](#mystery-star), when found, else at the end | 10 s | The whole picture, who it is, who has found it | The name, own points |
| Podium | Admin closes | First three, full ranking, [summary](#summary-of-the-game) | Own rank and score, own summary |

- Reading: **[D]** in *what happens next*, the question is hidden while its scene plays on the main screen,
  **[P]** for the time that each question sets. **[D]** In the *chain of memory*, 5 seconds per question, one
  after the other on both screens.
- *Sequel*: **[D]** once the answers are in, the main screen plays what happens next, before the answer.
  **[P]** It starts again 2 seconds before the cut. Until its end, no screen says who is right. *Next* goes to
  the reveal, and so does the game at once when the video cannot be played; *Skip* cancels the question, *Pause*
  stops the video.
- **[D]** A question ends as soon as everybody has answered, **[P]** that is the connected players: a phone
  disconnected for 5 seconds is not waited for. If one dropped during the question, or at the limit, late
  answers given in time are awaited 3 seconds at most
  ([grace period](spec.md#5-fair-response-time-on-an-uneven-network)).
- **[P]** *Pass* counts as answered, for zero point: nobody waits for who prefers not to answer. An answer is
  final once sent, so what takes a single tap, an answer, a choice of risk or *Pass*, opens half a second after the
  rest, and after a pause, or the choice of risk before it: a tap aimed earlier does not count. The clock does not
  wait. No trial question: the round intro gives the rule.
- **[D]** The answers and fields already on a phone while the question is read do not move when they open.
  **[P]** The timer and *Pass* only show then, but their room is kept from the start: *Pass* never comes where an
  answer was.
- **[P]** At the limit, the phone sends what is on its screen in estimate, year of a song, timeline (if an
  item was moved), chain of memory (the answer being typed included), categories (the words that start with
  the letter) and mini-games, which have no penalty, and in *avoid the intruder*, where one only taps what one
  is sure of. A page reloaded before finds it all again.

### Programme

**[D]** When the game starts, before the first round, a page shows the sequence of the rounds and the
mini-games, each with its rule and, in a game with teams, that of the teams, both in a few words.

- **[P]** The main screen shows all of it without scrolling, at 1920 × 1080, even with 20 rounds and ten
  mini-games: a kind of round that comes again only bears its name. The phones have the same list, without the
  rules of the teams. A round that counts double is marked.
- **[P]** Neither the [pot round](#shared-pot) nor the [mystery star](#mystery-star) are announced there. A
  line says that a round can change, if its questions run out.
- **[P]** At each round ranking, the main screen shows that sequence in one or two lines of numbers, what is
  over, what was really played and what comes next.
- **[P]** It lasts as long as the break between two games, and `phases.plan` of the
  [rules file](spec.md#tuning) at most, 2 minutes; zero removes the page. *Next*, or everybody
  [ready](#im-ready), ends it. *Pause* and *Stop* work as in a reveal. Whoever joins meanwhile arrives after
  the start.

### I'm ready

**[D]** On every page between two questions, a button of the phones says *I'm ready*. Once all have tapped it,
the game goes on at once.

- **[P]** These pages are the programme, the reveals, those of a mini-game and of a duel included, and the
  round rankings. All means every connected player, as for the
  [end of a question](#1-from-setup-to-podium): an absent one is not waited for, and with nobody connected the
  game does not go on by itself.
- **[P]** A second tap takes it back, as long as the page is there. Each page starts with nobody ready.
- **[P]** It is the same as *Next*: a theme not chosen is drawn, the names proposed for the star are judged, a
  duel without an opponent does not take place.
- **[P]** In a pause, the button is not there and nothing moves; who was ready still is once resumed.
- **[D]** The main screen tells by a colour who is ready, **[P]** and by a mark, with how many out of how many.
  Beyond ten players, it only names five of those who are not. The phones have the count, which beyond 50
  players only follows their own taps.

### Interludes

A [mini-game](spec.md#mini-games) comes between the ranking of a round and the intro of the next one. **[P]**

1. *Intro*, 8 s: both screens say its name and its rule in one sentence. The main screen shows an example,
   with its right answer.
2. *Reading*, 3 s: the rule again. The mini-game only appears when the answers open, on every phone at once.
3. *Question*: the phones have the mini-game. The main screen keeps the rule and the example, with the time
   left and how far the eight sides furthest ahead have gone, a team by its most advanced member, never how
   much is right.
4. *Reveal*: on the main screen, the solution and the ranking of the interlude, eight sides at most, with what
   each had right and its points; on each phone, how many it had right, item by item.

- The main screen shows all of it without scrolling, at 1920 × 1080. Both screens say *Mini-game* in the place
  of the number of the question.
- The ranking of a round and the reveal of an interlude say what comes next, with its rule.
- **[P]** No video plays under a mini-game or a duel: a clip that comes next is only loaded after it, and its
  question waits.
- The vote of *categories* belongs to its question: an interlude only comes after the reveal of the words.
- *Pause*, *Next*, *Skip* and *Flag* work as on a question. After *Skip* or a restart of the server, the next
  round follows.

### Duel

A [duel](spec.md#duels) comes right after the ranking where it was asked for. **[P]**

1. *Ranking*: *Ask for a duel* is among the [advantages of the last side](#advantages-of-the-last-side) and
   opens the list of the opponents. Both screens then say who challenges whom.
2. *Intro*: **[D]** both names are large on the main screen, with the rule. All phones show the three themes
   and who chooses. The one chosen is shown for 3 s at least, the intro lasting 8 s at least.
3. *Reading* and *question*: **[D]** both names stay large above the question and its choices, each one marked
   once it has answered, never with what. **[P]** A team has answered when all its connected members have.
4. *Reveal*: that of a question with four choices, as long as the break between two games. Both screens say who has won the duel,
   and which sides will have their next gain doubled.

- **[D]** On the phones, the side that asked sees that it plays for 200 points, the one challenged that it defends
  its place, the others that a right answer doubles their next gain. Then, until that question is over, the phones
  of the sides concerned recall their double. **[P]** The screens say *Duel* in the place of the number of the question.
- *Pause*, *Next*, *Skip* and *Flag* work as on a question; *Next* during the choice of the theme draws it,
  and after *Skip* the game goes on without the duel.

### Advantages of the last side

**[D]** At each round ranking, the phones of the last side open on a card, *You are last: your advantages*, above
everything else. It is never hidden by *I'm ready*, nor below the [mystery star](#mystery-star).

- **[P]** It holds, in this order: the choice of the [theme or of the round](spec.md#keeping-the-scores-close),
  when there is one; *Ask for a duel*, when there is somebody to challenge; that the three actions can be used
  again. What is done stays, with its result.
- **[D]** The main screen names the last side and says what it can still do: choose the theme or the round, ask
  for a duel. **[P]** The other phones say it in one line.
- **[P]** On the smallest phone, 320 × 568, the title and the first button are visible without scrolling.

### Bonus token

With the [bonus tokens](spec.md#bonus-tokens) switched on. **[P]**

- *Intro* of a round: a button of the phone places a token, and says what it does; **[D]** the tokens left are
  shown, or that none is. **[P]** Once one is placed, every phone of the side says so, with the nickname in a
  team; the phone that placed it can take it back.
- During the round, the header of the phone has a "×1,5", next to the "×2" of a doubled round.
- *Reveal* of the first question of the round: the main screen names the sides that have placed one, the eight
  best ranked at most, and how many others.
- *Ranking*: the phone says how many tokens are left, and that one has been given back.
- *Summary*: on the phones, the rounds played with a token are marked.

### Shared pot

In a [pot round](spec.md#shared-pot): **[P]**

- *Intro*: both screens say *Pot: 300 points to share*, and how, in the place of the rule of the round.
- During the round, the header of the main screen has a *Pot* mark; the phones say how many points there are
  to share above the answers, and no other value.
- *Reveal*: both screens say between how many the points were shared and how much each has, or that nobody has
  any.
- *Summary*: on the phones, the round is marked.

### Mystery star

With the [mystery star](spec.md#mystery-star) switched on. **[P]**

- *Ranking*: on the main screen, the picture behind its twelve tiles, those that leave disappearing, what is
  asked ("Who is this?"), the points it is worth now and how many names have been proposed; on the phones, the
  same points and a field for one name, shown on every phone of the side once sent.
- *Intro* of the next round: the phones of a side that was wrong say so.
- *Reveal of the star*, 10 s: right after the ranking where it is found, else before the podium. On the main
  screen, the whole picture, the name, its credit, and who has found it for how many points, eight sides at
  most; on each phone, the name and what its side wins.
- *Pause* and *Next* work as in a reveal.
- *Summary*: on the phones, the name of the star and what the side has won with it, apart from the points of
  the round.

## 2. Setup and lobby

- **[D]** The home page offers two choices of the same size, *Quiz* and *Tier list*, then *Join*, with the code
  of a game or of the votes of a [tier list](spec.md#votes-on-the-phones). **[P]** An
  admin's browser also finds the way back to its game there, until it sees that the game is over or gone. A
  browser that refuses to keep data is told that it cannot create one.
- **[D]** A discreet "source:" followed by the logo of GitHub, which links to the repository, is at the bottom
  of the home page, of the setup and of the page to join.
- **[D]** The setup shows an estimated duration at the top, next to the number of rounds, updated at each
  change. **[P]** For each round: intro + ranking + number of questions × (reading + 75 % of the limit +
  reveal), since questions end early; the ranking that the last round does not have stands for the
  [programme](#programme). *Categories* adds 15 s per letter for the vote, which has no limit. Each mini-game
  adds its intro, reading and ranking, and 75 % of the average of their limits; the mystery star, its 10
  seconds per ranking and as many before the podium. Duels are left out: nobody knows whether they will be
  asked for.
- **[D]** Each of the two [breaks](spec.md#8-content-and-settings) has a line with two buttons, shorter and
  longer, **[P]** by steps. **[D]** Each kind of round switched on has its number of questions, with a button
  to take one away and one to add one. *Short*, *medium* and *long* each show the number of questions of the
  whole game, for the current settings.
- **[D]** A theme that has [sub-themes](spec.md#sub-themes) unfolds, with a button in its chip. **[P]** The
  button says how many are on when some are off. A theme on in part is neither ticked nor unticked: a tap puts
  all of it on, another all off. In a theme that is off, ticking a sub-theme turns on that one alone;
  unticking the last one turns the theme off. Another language for the questions puts every sub-theme back on,
  since each has its own.
- **[D]** Each option, level of difficulty, kind of round (with its rule), theme, sub-theme and pack explains
  what it does in a small box, when the mouse stays on it or the keyboard reaches it. **[P]** Escape closes
  it. It takes no click, and a finger never opens it, not to get in the way of a tap.
- **[P]** *Music and sounds*, *pictures* and *videos* each have their [switch](spec.md#music-pictures-and-videos),
  and a fourth one lets them come in the other rounds too; all are on at first. A kind of round made only of what
  is off looks like one without questions. The folder of the admin is offered as long as a music can come.
- **[D]** On a computer screen of 1600 × 900, the whole setup is visible without scrolling, **[P]** in the 760
  pixels that the browser leaves to the page.
- **[P]** The packs, their licences and sources, rarely changed or read, are folded in one line, closed at
  first, which says how many packs are on out of how many. The sentence that TMDB asks for stays in view.
- **[D]** The attribution of the sources, with the date on which their questions were extracted, is at the
  very bottom of the setup, **[P]** in that line once unfolded.
- **[D]** The lobby shows players, teams and who is in them, live. A nickname is mandatory, a team is not. The
  admin can move a player, **[P]** and rename a team. A team disappears when its last member leaves it; at the
  start, the member of a one-player team plays alone.
- **[P]** Nickname and team name: 1 to 16 characters. Each team gets a colour and a symbol, so colour is never
  the only clue.
- **[P]** The setup asks whether the music of the blind test is on this computer. If so, the main screen asks
  for its folder in the lobby, and after a reload, and says how many tracks it found in each theme; the game
  needs one to start.
- **[P]** One player is enough to start.

## 3. Main screen

**[D]** Phones are where people read and answer; the main screen gives the overview. It always shows the QR
code, the number of players and teams, the progress of the game, the question, its possible answers in a small
size, the running timer and the admin buttons.

```text
+----------------------------------------------------------------+
| Round 3/8 - Geography - Question 2/8     14 players - 4 teams  |
+------------------------------------------------+---------------+
|                                                |   QR code     |
|   Which river flows through Budapest?          |   quiz.../ABCD|
|                                                |               |
|   A Danube   B Rhine   C Elbe   D Oder         |  1 Reds   820 |
|                                                |  2 Blues  790 |
|   [=========== 12 s ======-------]  9/14       |  3 Lea    640 |
+------------------------------------------------+---------------+
| Pause | Next | Skip | Flag | Sound | Players | Stop             |
+----------------------------------------------------------------+
```

- **[D]** Exception: in *choose your risk*, *music blind test*, *film clips* and *which video game*, the
  choices only come there at the reveal, not to give the free answer away.
- **[P]** A hidden picture is on the main screen only, a flag on every screen.
- **[P]** Estimate shows the unit, and the clue if there is one; timeline the five items, in the same shuffled
  order as the phones, between the two ends of the axis; sudoku the grid to solve; categories the letter, very
  large, and the five categories; *avoid the intruder* the six propositions; *this one, that one or both* the
  three possible answers; the *chain of memory* its questions one by one, then only how many answers are to be
  typed.
- **[D]** While a question runs, nothing on the main screen tells who answered what; **[P]** only how many
  did, how far each side has gone in a mini-game, which of the two sides have answered in a duel, and how many
  have finished voting in *categories*, and who has not.

- **[D]** The top bar says continuously where the game is, *Round 4/16* first, from the first round to the
  podium: in the questions, reveals, rankings, pauses, **[P]** mini-games and duels, which keep the number of
  the round that they follow. The phones have it too, above the number of the question. The programme says how
  many rounds there are.

### Where to look

- **[D]** Both screens are blue while a question is open: look at your phone; and burgundy for everything
  between (round intro, reading, reveal, round ranking, **[P]** a pause): look at the main screen. **[P]** The
  vote of *categories* is blue, except on a phone that has nothing left to vote on. The lobby and the podium
  keep the colours of the site. The [sounds](#sounds) and the [vibrations](#vibrations) follow the same rule.
- **[D]** The phone shows its answers as soon as they open, *Pass* included, even while a clip plays or a
  picture is to be looked at on the main screen: nothing has to be tapped first. **[P]** The main screen keeps
  the colour of what is to be watched until the end of it: an excerpt; two thirds of the time for a picture or
  a logo that gets clearer; 8 seconds for a clear picture.
- **[D]** The phone never says in words to look at a screen: "the screen" does not say which one. The vibration
  calls to the phone. **[P]** A player who arrived during the question has the burgundy mood until the next one.

### What the team has answered

**[D]** Once a player has answered, their phone lists their team-mates, live: waiting, passed, or the answer
in clear, text, choice or value. For a timeline, an *avoid the intruder*, a *chain of memory*, *categories*
and a mini-game, it only says that they have answered: it would be too long.

- **[D]** The server sends it only to a player who has answered, **[P]** or passed, since neither can answer
  any more, never to another team nor to the main screen.
- **[D]** In every round, those where a team [votes](spec.md#one-answer-for-the-team) included. **[P]** There,
  the phone says before the vote "one answer for the team: the majority wins, the first vote decides when
  equal". On the *rising ladder*, what a lifeline shows then takes its place.

### Reveal

- **[D]** The right answer or answers, the explanation if any, how the answers are spread, the time left
  before the next question. **[P]** On the phones, what was right in one's own answer.
- **[P]** When the [difficulty](spec.md#adaptive-difficulty) has just risen or fallen, a discreet line says so
  on the main screen only, unless no question is left.
- **[D]** Typed answers: only the most frequent, **[P]** five at most, grouped after normalisation, with their
  count.
- **[P]** By kind of round:
  - *choose your risk*: the four choices with their counts, then the typed answers;
  - *true or false*: how many players tapped each answer and, in teams, what each team has answered, eight
    teams at most, the best ranked first;
  - *estimate*: the right value and the closest five, with their nicknames;
  - *timeline*: the right order with its values, and how many players placed each item; **[D]** on the phones,
    one's own order next to the right one, line by line, **[P]** each line marked right or wrong;
  - *sudoku*: the solved grid and how many finished it. **[D]** On the phone, when one's own grid has a mistake, it
    stands beside the solution: **[P]** the wrong cells filled, those left empty hatched, the digits that a wrong
    one repeats framed, and the right values filled in the solution;
  - *avoid the intruder*: the five that fit and the intruder, with how many players tapped each one;
  - *chain of memory*: each question with its answer, and how many had it at its place;
  - *rising ladder*: the four choices with their counts, and who left the ladder at this question, with their
    points. During the question, the main screen shows the ladder and how many are still climbing. It never
    tells that a lifeline was used, except for the extra time, without a name;
  - *categories*: for each one, **[D]** the words accepted with who found them and those refused, **[P]**
    without a name for these; six words, three names per word and three refused words at most, then how many
    others. On the phones, one's own words with their points, or why a word has none.
- **[P]** Where a team votes, its phones show whether the team is right and what it has answered, then what
  their player has.
- **[D]** On the phones, the time that one's answer took and the points that speed brought. **[P]** The time
  is the one the server kept, to a tenth of a second; none for a pass. The points, unless zero, are the speed
  bonus in the gain: in a team, that of the answer that counted, doubled, stolen or blocked like the rest by
  the actions.
- **[P]** Actions of the question, doubles won at a duel among them: who did what to whom, and the points
  moved, or that the action is lost. The main screen shows the eight that moved the most points, and how many
  others; the phones, those that the side used or suffered, and the change of its score.
- **[D]** Right after the result, before anything else, each phone that may act shows *Actions against the
  other players*, for the next question. **[P]** Always the three, each with what it does and its state:
  how many times it can be used (twice when the last side has it again), already used, already doubled by a duel,
  nobody ahead. Those not possible cannot be tapped. Attacks
  ask for the target, in two columns beyond six. New buttons cannot be tapped for half a second, so that a
  double tap uses nothing. An action used is shown up to its question.

### Summary of the game

**[D]** Shown with the podium: a synthesis on the main screen, the details of its player and team on each
phone, the best member included. The rest of this part is **[P]**. It stays until the screens leave, even once
the game is closed. A game without any question that counts only has its podium.

**What counts.** Not a question cancelled, or that no phone answered. A passed or missing answer is a silence.
A close answer is right; a song with only the artist or the title right is not. The shares of right answers,
the streaks, the hardest and the easiest question only look at the *sure* rounds, where an answer is right or
wrong: all but *estimate*, *year of a song*, *timeline*, *avoid the intruder*, *chain of memory* and
*categories*, where each answer scores a part.

- The answers to mini-games, which say nothing of what a player knows, and to duels, where not everybody plays
  for the same thing, are in no figure, award or share. Their points are in those of the round, and the
  actions played on a mini-game are listed.
- The *rising ladder* is a sure round, audience included, but its times count nowhere, since one takes the
  time to think, and its points only in those of the round, since they come when a side leaves. Nor do the
  times of *categories*; in a team, its points are nobody's best question: several members make them.
- A player removed is named nowhere; their answers stay in the figures of the game. A late one counts from
  their first question.

**Main screen**, all of it visible without scrolling at 1920 × 1080:

- the first three and the full ranking; a long one scrolls in its own frame;
- the number of questions, of answers given, the share of right ones among these, and the number of duels, if
  any;
- the scores after each round, from two rounds played: a line for each of the first six, with its name and
  score at its end. A late player starts from zero when they arrived;
- the awards, when they mean something. Equal results share one, up to three; beyond, it is not given. The
  first three need two players in the game, and at least half as many right answers, or answers for the second
  one, as the player who has the most:

  | Award | For | From |
  | --- | --- | --- |
  | Fastest | The shortest average time of right answers, to a tenth of a second, without the *rising ladder*, *categories* and the *chain of memory* | 3 right answers |
  | Most accurate | The highest share of right answers among those given, to one percent; when equal, the most answers | 5 answers |
  | Longest streak | Right answers one after the other; a wrong one or a silence ends it | 3 in a row |
  | Comeback | The side that climbed the most places from the ranking of a round to that of a later one; when equal, the one that finished the climb the highest. At the start of the climb, equal scores share the best place. Whoever was removed since takes none | 2 places |
  | Best action | The action that moved the most points; when equal, the first | 1 point |
  | Best of each team | The best performing member of each of the first four teams, below | |

- the hardest and the easiest question, with the right answer and how many found it, out of the phones that
  were there: from three questions, and when these two shares differ. When equal: the question asked to the
  most phones, then the first. *Four hints* is told by its last hint.

**Best performing member**: the most right answers, then the most answers that counted for the team, then the
shortest average time. None when all are equal, or nobody scored. The answer that *counts* is the one whose
points the team took; where the team [votes](spec.md#one-answer-for-the-team), that of each member who voted
for the right answer it gave. Nobody is ever shown as the worst.

**Phones**: own rank and score, the first three, then

- own answers: right, partly right, wrong, silences; average time of the right ones, longest streak; best kind
  of round, from three questions of it, a partly right answer counting for half; best question, the one where
  their own answer brought the most points;
- the duels of the side, if any: how many won, lost, and won by nobody;
- the points of each round, changes by the actions and the admin included: their sum is the score;
- on the phones of the team only: right answers, average time and number of answers that counted of each
  member, the best one highlighted;
- on the phones of the side only: the actions that it used and suffered, with the points
  moved.

The scores are saved at each ranking, since the questions do not tell everything: the admin corrects scores,
and an interrupted ladder pays without a question. A game saved before this summary existed only lacks the
scores of the rounds already played.

### Absent players

- **[D]** On the main screen, in the lobby, in the rankings and during a pause, an absent player or team is in
  red, followed by a space and *(absent)*, in italics and between brackets.
- **[D]** During a pause, the main screen lists every player, so that the admin can sort out connection
  problems before resuming: **[P]** live, the absent first, with the badge of each one's team. During the
  reveal it takes two lines and scrolls, so that the answer stays on screen.

### Rules on the phones

**[D]** Short, and only what a player could not guess, under the nickname form, then behind the *Rules* button
at the top of the screen, in every phase. **[P]** Only what the admin has switched on, with the values of the
rules file:

- answering fast brings up to half as many points again; in *four hints*, the points fall with time instead;
- a wrong answer costs 25 points, in which rounds; passing costs nothing; the last round counts double, losses
  included, when there are several;
- **[P]** mini-games come between two rounds, and nothing can be lost in them;
- the duel: who can ask for one and when, what that side wins, that the other one only defends its place, that
  a right answer doubles the next gain of the others, no actions;
- **[P]** the bonus tokens (how many, what one does, when, one per round), the mystery star (one name per
  ranking, a wrong one costs nothing), the shared pot (how it is shared, speed does not count);
- **[D]** in teams: the best answer counts, a quarter less for each wrong one, in the rounds where an answer
  can be wrong; 25 points lost once when nobody is right; one answer for the team in *true or false*, *this
  one, that one or both*, the *rising ladder* and a duel: the most voted wins, the first vote
  decides when equal, passing leaves the choice to the others;
- *categories*: no speed bonus, 20 points for a word that nobody else has, 10 otherwise, the players judge the
  unknown words; in teams, the best word in each category counts;
- **[D]** the last of the ranking, team or lone player, chooses the next theme, or the next round when it has no
  theme, in rounds of one theme only, and has the three actions again at each round; **[P]** said when there are teams or actions;
- **[D]** the actions: what each one does, and that a thief must score; free, used during the reveal for the next
  question, one at a time, by the first member who taps in a team, each once per game; only somebody ahead can
  be attacked. **[P]** Not said when the
  *rising ladder* is the only kind of round;
- the *rising ladder*: no speed bonus, no actions, a mistake brings back to the last safe level, stopping
  keeps the points.

### Sounds

- **[D]** Only the main screen plays sounds, on by default. **[P]** While a browser keeps the page silent,
  until the first click or key on it, the button says so. Sounds start switched off in a tab opened while
  another plays those of the game; a tab still silent takes them from no other, and gives them up when it
  wakes while another plays, unless by its own button.
- **[D]** A countdown during each question, and a clearly different one between two questions (round intro,
  reveal, round ranking), tell roughly how much time is left without looking. **[P]** One beat every two
  seconds, then every second for the last ten, then two per second for the last five. The pause is silent.
- **[D]** No countdown during the vote of *categories*, which has no limit.
- **[D]** No countdown nor tune during a question whose sound or video the main screen plays, **[P]** but in
  *what happens next*, whose excerpt is over when the answers open. The sequel has neither.
- **[D]** The countdown of a question is the clock of a TV quiz: a soft tick-tock on two pitches, **[P]**
  which climb slowly to the end, **[D]** a low pulse on each beat, a heartbeat and a tension that rises in the
  last ten seconds, stronger in the last five, then a clear "time's up", **[P]** only when the time has run
  out. The other one is made of soft bells that climb too, without pulse nor tension.
- **[D]** A "to your phones!" jingle when the answers open, **[P]** also after a pause and when a vote opens;
  **[D]** a softer one, with another timbre, when the reveal begins. **[P]** A tune at the podium.
- **[D]** In the lobby, *Test the sound* lets one set the volume before the start: **[P]** the opening jingle, a
  few beats, then that of the reveal, in five seconds. The volume is set next to the sound button, in every
  phase, kept by the browser, and is that of the excerpts too.
- **[D]** Nothing harsh: every sound is filtered, **[P]** and generated by the app.

### Vibrations

- **[D]** When the answers open: **[P]** two pulses, long enough to be felt; also after a pause, and for the
  vote of *categories*; not when the player has already answered, or has nothing to vote on.
- **[D]** When something else waits on that phone alone, a theme or an opponent to choose: **[P]** the same.
- **[P]** Five seconds before the end of a question not answered: one long pulse. Not in a question of
  ten seconds or less.
- **[P]** At the reveal, when somebody has attacked the player's side, even in vain: three short pulses.
- **[D]** The screen does not flash: it did not help.
- **[P]** A *Vibrations* switch, in the lobby and in the menu of the phone, is on by default and kept on the
  phone. Switched on, it vibrates at once, as a check.
- **[D]** In Firefox on Android, a window and a message say that Chrome, on the same phone, vibrates: **[P]** the
  window once per game, before a place is taken, with a link that opens the page in Chrome; the message on that
  page, then in place of the switch.
- Read on 2026-12-30 in the
  [documentation](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate) of the browsers: no page
  vibrates on an iPhone, an iPad or in Firefox, where the switch is not shown. On Android, Chrome and Samsung
  Internet do, once the page has been touched since it was opened or reloaded; some phones do not when silent,
  in *do not disturb*, or with vibrations off in their settings: the switch says so.

### Keyboard of the phones

- **[D]** The keyboard must come when a player touches a field. **[P]** Until the answers open, a field cannot take
  the focus: an iPhone, tried on 2027-01-01, never opens its keyboard under a field touched while it was only
  read-only, until the page is reloaded. The [journal](spec.md#journal) says when a field was touched and no keyboard
  came.

### Any screen size

**[D]** The interface is responsive by design.

- **[P]** Phone first, from 320 px wide, portrait and landscape. The answers fit without scrolling and stay
  above the keyboard; touch targets are at least 48 px.
- **[P]** The main screen works from a laptop to a 4K television, and on a phone: the side column then moves
  below the question, and the QR code stays visible, smaller.
- **[P]** Light and dark themes, AA contrast, choices told apart by a letter and a shape as well as a colour,
  animations off when the system asks for it.
- **[P]** Interface language: the browser's, French or English, with a switch on each device.

## 4. Admin controls

| Button | Effect |
| --- | --- |
| Pause / Resume | See below. **[P]** The space bar does the same |
| Next | Ends the current phase now. **[P]** During a question, only the answers already received count |
| Pace | **[D]** Changes the two [breaks](spec.md#8-content-and-settings) during the game: see below |
| Skip | Cancels the question, even once revealed: nobody wins or loses points, actions and doubles are given back |
| Flag | Marks the last revealed question for review |
| Sound | Mutes or unmutes this main screen; next to it, its volume |
| Test the sound | In the lobby: see [Sounds](#sounds) |
| Players | Adjust a score, rename, remove |
| Stop | Goes to the podium, after a confirmation |

- **[D]** Pause freezes the timer and the game until *Resume*, and the main screen lists the
  [players](#absent-players). **[P]** The question is hidden and answers are locked, so nobody uses the pause
  to think; answers already sent are kept, and paused time is not counted. Resuming gives a 3-second
  countdown, during which it can be paused again. A pause during the reveal keeps it on screen.
- **[D]** *Pace* opens the two lines of the setup, after a question and between two games, with the same two
  buttons and bounds. **[P]** A change applies at once, for the rest of the game and to the break that is
  running, paused or not: it ends as if it had always had that length, at once if that time is over.
- **[P]** The main screen can be open in several tabs of the admin's browser, for one who plays on the same
  phone, each with its own [sound](#sounds) button. Any other browser is told that the game was created
  elsewhere.
- **[P]** Removing a player ends their session; the same phone can join again from the QR code.

## 5. Questions to review

- **[D]** The admin flags the last question revealed, at any time; each player, the one whose result is on
  their screen. One tap on *Flag*, which then says *Flagged*: nothing else is asked during the game. **[P]**
  One flag per person and question. Those of the players change nothing in the game and do not show on the
  main screen.
- **[D]** A flagged question is stored on the server, **[P]** with its identifier, its pack, the date and what
  the player had answered, perhaps a variant that the pack lacks. The flags of the older versions keep the
  reason that was asked then: wrong answer, ambiguous, badly written, too hard, other.
- **[D]** One button for everything, a mistake in the question as an answer wrongly refused: it serves to
  improve the questions, not to contest a score, which never changes. **[P]** Every player has it during the
  reveal. The phone then says thank you, and the admin has nothing to do.
- **[D]** The flag is a line of the [journal](spec.md#journal) of the game, **[P]** with the question, who
  flagged it and what they had answered. A command [lists them](install.md#journal-of-the-games) for all games.
- **[P]** Flags stay when the question is then skipped.
- **[P]** There is one review file per server, the input for correcting the packs, read outside the game,
  which its owner gets with a command: flags, the answers that players of older versions thought right, and each
  question's success rate. In estimate, timeline, avoid the intruder and chain of memory, a success is an
  answer worth all the points. A question skipped at the reveal does not count, nor does *categories* or a
  mini-game, which have nothing to correct; a mini-game that is flagged is written with its name, its
  difficulty and the number that draws it again, a sudoku with its whole grid. The file holds no nickname.

## 6. Edge cases

| Case | What happens |
| --- | --- |
| **[D]** Nickname already taken | Refused, ignoring case and accents. **[P]** Same for teams |
| Known phone comes back | Same player, same score, without typing anything |
| Equal scores | **[P]** The shortest average time on right answers is ahead; a partly right one does not count, nor those of the mini-games, the duels and the *chain of memory* |
| Everybody at zero at the start | **[P]** No action before the first question is revealed |
| Team that disappears, its last member removed, or lone player removed, after an action was used by it or against it | **[P]** The action is cancelled, and can be used again |
| Player joins during a question | **[P]** Plays from the next one, alone, from zero |
| Side of a [duel](spec.md#duels) disconnected | **[P]** The duel goes on without it: the server draws the theme, the other one can still win. An absent side is not offered as an opponent |
| Side of a duel removed | **[P]** Before the duel, the last side can pick another opponent. Once it has begun, until its reveal, it is cancelled as by *Skip* |
| Phone asleep at the start of a question | **[P]** Not waited for; joins with the time left. Its time starts when it shows the question, within [the limits](spec.md#5-fair-response-time-on-an-uneven-network) of the server |
| Same player in several tabs | **[P]** Here as long as one of them is on screen |
| Phone asleep in general | **[P]** The page asks to keep the screen on, where allowed |
| Whole team disconnected | **[P]** Scores zero; keeps its place in the ranking |
| Main screen closed | **[P]** The game goes on; reopening shows the current phase. A question whose sound, video or picture it plays waits for it: the game pauses |
| **[D]** Server restart, as simple as possible | See below |
| **[P]** Member of a team disconnected or removed while the team [votes](spec.md#one-answer-for-the-team) | Not waited for. The vote already given by who is disconnected counts, not that of who is removed |
| **[P]** Player joins during a rising ladder | In the audience until the end of the round |
| Player leaves during the vote of *categories* | **[P]** Not waited for; the votes already given count. Removed by the admin: their votes and their words go with them |
| *Skip* during the vote | **[P]** Cancels the question, like during the question itself |
| Not enough questions left for a round | **[P]** The round is shortened, never repeats a question |
| None left for a kind of round | **[P]** Another kind switched on takes its place, those that need no question last; without any, the game goes to the podium early |
| Connection lost | **[P]** The phone or the main screen says so within 10 seconds, even when the network vanishes without a word, and reconnects alone |
| Nobody connected, or every page hidden | **[P]** The game pauses by itself after 30 seconds; during a break, only once it is over |

**[P]** Server restart: the game is saved after each question, and whenever a player joins, a team changes, an
action is used, a theme or a round is chosen, a lifeline is used or the admin corrects a score, lobby included. When
the server comes back, phones reconnect alone, the interrupted question is cancelled as by *Skip*, and the
game waits, paused, for the admin. A vote of *categories* is not cancelled: the words are saved when it opens,
and it starts again from the beginning once resumed. A saved game that cannot be read is left out, and the
others come back.
