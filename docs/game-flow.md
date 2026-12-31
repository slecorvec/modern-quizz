# Game flow (Live)

What each screen shows and when, and what happens when something goes wrong. The rules are in
the [specification](spec.md), the numbers of each round type in
[round-types.md](round-types.md). **[D]** and **[P]** have the same meaning as there. The duration
of every phase is a setting, not a constant: see [Tuning](spec.md#tuning).

## 1. From setup to podium

| Phase | Lasts | Main screen | Phones |
| --- | --- | --- | --- |
| Setup | Admin decides | Settings and estimated duration | |
| Lobby | Admin decides | Large QR code, live list of players and teams | Nickname, rules, team |
| Round intro | 8 s | Kind of round, theme if it has a single one, rule in one sentence | Same sentence; [bonus token](#bonus-token) |
| Reading | 3 s | Question | Question, answers locked |
| Question | Limit of the round type | [Question screen](#3-main-screen) | Question and answers |
| Vote | 20 s, in *categories* only, when a word is unknown | The words being judged, without a name | Words of the others: valid or not |
| Reveal | [Set](#2-setup-and-lobby), 1 min | [Reveal screen](#reveal) | Own result, time, points, rank, actions |
| [Interlude](#interludes) | 8 s, then as a question; its reveal lasts as long as a ranking | Its rule and an example, the progress of the sides, its ranking | Its rule, then the mini-game |
| Round ranking | [Set](#2-setup-and-lobby), 2 min, and 10 s more while the [star](#mystery-star) is there | Full ranking, next game and its rule, next theme being chosen in rounds of one theme, duel asked for | Own rank, next game and its rule; theme choice, free actions and duel for the last |
| [Duel](#duel), when asked for | 8 to 13 s, then as a question | Who against whom, the theme, then the question | The same; the side that asked for it chooses the theme |
| [Star](#mystery-star), when found, else at the end | 10 s | The whole picture, who it is, who has found it | The name, own points |
| Podium | Admin closes | First three, full ranking, [summary](#summary-of-the-game) | Own rank and score, own summary |

- **[D]** In *witness*, the question is hidden while its excerpt plays: **[P]** reading lasts as long
  as the excerpt, the main screen shows the video, and the phones say "Look at the big screen".
- **[D]** A question ends as soon as everybody has answered, without waiting for the timer.
  **[P]** "Everybody" means the connected players: a phone disconnected for 5 seconds is not
  waited for. If a phone dropped during the question, the reveal is held 3 more seconds: an answer
  it gave in time still counts.
- **[P]** At the limit, late deliveries are awaited 3 seconds at most
  ([grace period](spec.md#5-fair-response-time-on-an-uneven-network)).
- **[P]** A *Pass* button counts as answered, for zero point: whoever prefers not to answer does not
  make the others wait.
- **[P]** An answer is final once sent. There is no trial question: the round intro gives the
  rule.
- **[D]** The phone of a member of a team who has answered shows what the others have done: see
  [below](#what-the-team-has-answered).
- **[P]** In estimate, year of a song, timeline, chain of memory, categories and mini-games, which have no
  penalty, the phone sends at the limit what is on its screen: the number typed, the order if an item was moved, the answers
  typed, the items answered, the cells filled, the words that start with the letter. So it does in *avoid the
  intruder*, where one only taps what one is sure of. A page reloaded before that finds them again.
- **[D]** In the *chain of memory*, the reading phase lasts 5 seconds per question of the chain, shown one
  after the other on the main screen and on the phones. **[P]** In *witness*, it lasts the 15 seconds of the
  excerpt.

### Interludes

A [mini-game](spec.md#mini-games) comes between the ranking of a round and the intro of the next one. **[P]**

1. *Intro*, 8 s, like that of a round: both screens say its name and its rule in one sentence. The main
   screen shows an example, with its right answer.
2. *Reading*, 3 s: the rule again. The mini-game itself only appears when the answers open, on every phone
   at once.
3. *Question*: the phones have the mini-game. The main screen keeps the rule and the example, with the time
   left and how far each side has gone, the most advanced member speaking for a team: eight sides at most,
   those furthest ahead. It says how much is done, never how much is right.
4. *Reveal*: the main screen shows the solution and the ranking of the interlude, eight sides at most, with
   what each one had right and its points. Each phone shows how many it had right, item by item.

- The main screen shows all of it without scrolling, on a screen of 1920 × 1080.
- Its screens say *Mini-game* in the place of the number of the round and of the question.
- The ranking of a round, and the reveal of an interlude, say what comes next, mini-game or round, with its rule.
- **[P]** No video plays under a mini-game or a duel. When a clip comes next, the main screen loads it once
  the interlude is over, and its question waits for it as usual.
- The vote of *categories* belongs to its question: a mini-game or a duel only comes after the reveal of
  the words.
- *Pause*, *Next*, *Skip* and *Flag* work as on a question. After *Skip* or a restart of the server, the game
  goes on after the interlude, with the next round.

### Duel

A [duel](spec.md#duels) comes right after the ranking where it was asked for. **[P]**

1. *Ranking*: the phone of the last side has a button, *Ask for a duel*, below the choice of the theme. It opens
   the list of the opponents. Once one is picked, both screens say who challenges whom.
2. *Intro*: **[D]** both names are large on the main screen, with the rule. The phones of the side that asked for
   it have the three themes; the others see them, and who chooses. Once the theme is known, it is shown for 3 s at
   least, the intro lasting 8 s at least.
3. *Reading* and *question*: **[D]** both names stay large above the question and its choices, each one marked once
   it has answered, never with what. **[P]** A team has answered when all its connected members have.
4. *Reveal*: that of a question with four choices, with the winner of the duel. Each phone says who has won.

- **[D]** On the phones, the two sides see that they play the duel, and the others that they play for normal
  points.
- The screens say *Duel* in the place of the number of the round and of the question.
- *Pause*, *Next*, *Skip* and *Flag* work as on a question. *Next* while the theme is being chosen draws the theme. After
  *Skip*, the game goes on without the duel.

### Bonus token

With the [bonus tokens](spec.md#bonus-tokens) switched on. **[P]**

- *Intro* of a round: a button of the phone places a token and says what it does and how many are left. Once one
  is placed, every phone of the side says so, with the nickname in a team; the phone that placed it can take it back. Without
  any left, the phone says so.
- During the questions of that round, the header of the phone has a "×1,5", next to the "×2" of a doubled round.
- *Reveal* of the first question of the round: the main screen names the sides that have placed one, eight at
  most, the best ranked first, and how many others.
- *Ranking*: the phone says how many tokens are left, and that one has been given back.
- *Summary*: on the phones, the rounds played with a token are marked.

### Shared pot

In a [pot round](spec.md#shared-pot): **[P]**

- *Intro*: both screens say *Pot: 300 points to share*, and how it is shared in the place of the rule of the round.
- During the round, the header of the main screen has a *Pot* mark; the phones say how many points there are to share
  above the answers, and show no other value.
- *Reveal*: both screens say between how many the points were shared and how much each has, or that nobody has any.
- *Summary*: on the phones, the round is marked.

### Mystery star

With the [mystery star](spec.md#mystery-star) switched on. **[P]**

- *Ranking*: the main screen shows the picture behind its twelve tiles, those that leave disappearing, with what is
  asked ("Who is this?"), the points it is worth now and how many names have been proposed. The phones have a field for one name and
  the same points; once it is sent, every phone of the side shows it.
- *Intro* of the next round: the phones of a side that was wrong say so.
- *Reveal of the star*, 10 s: right after the ranking where it is found, else before the podium. The main screen shows the whole picture, the name,
  its credit, and who has found it for how many points, eight sides at most. Each phone says the name and what its side wins.
- *Pause* and *Next* work as in a reveal.
- *Summary*: on the phones, the name of the star and what the side has won with it, apart from the points of the round.

## 2. Setup and lobby

- **[D]** The home page offers two choices: *Create a game* and *Join a game*, the second with the
  code of the game. **[P]** A browser that is the admin of a game also finds the way back to it
  there, until it sees that the game is over or gone. A browser that refuses to keep data is told
  that it cannot create a game.
- **[D]** A discreet link to the source code is at the bottom of the home page, of the setup and of the page to
  join a game.
- **[D]** The admin is the browser that created the game. Nothing is asked: no password, no name.
- **[D]** The setup shows an estimated duration at the top, next to the number of rounds, updated at
  each change. **[P]** For each round:
  intro + ranking + number of questions × (reading + 75 % of the limit + reveal); 75 % because
  questions end early. *Categories* adds 75 % of the vote. The number of questions is the one set for each kind. Each mini-game adds intro + reading + 75 % of the
  average of their limits + ranking. The mystery star adds its 10 seconds per ranking and one reveal. The duels are not in it, since nobody knows whether they will be asked
  for.
- **[D]** The setup has a line for each of the two [breaks](spec.md#8-content-and-settings), with a button to shorten
  it and one to lengthen it, **[P]** by steps between 5 seconds and 5 minutes.
- **[D]** Next to each kind of round switched on, the setup has its number of questions, with a button to
  take one away and one to add one; three buttons set them all: *short*, *medium*, *long*. Each of
  the three shows the number of questions of the whole game with it, for the current settings.
- **[D]** A theme that has [sub-themes](spec.md#sub-themes) unfolds, with a button in its chip, to
  show them. **[P]** The button says how many are on when some are off. A theme that is on in part is neither ticked nor
  unticked: a tap puts all of it on, another one all off. Ticking a sub-theme of a theme that is off
  turns on that one alone; unticking the last one turns the theme off. Changing the language of the
  questions puts every sub-theme back on, since each language has its own.
- **[D]** Each option, level of difficulty, kind of round, theme, sub-theme and pack of the setup explains what it
  does, in a small box, when the mouse stays on it or the keyboard reaches it; a kind of round gives
  its rule. **[P]** Escape closes the box. It takes no click, and a finger never opens it: it must not
  get in the way of a tap.
- **[D]** On a computer screen of 1600 × 900, the whole setup is visible without scrolling. **[P]**
  The browser takes a part of that height: 760 pixels are left to the page.
- **[P]** The packs, their licences and their sources are rarely changed or read: they are folded in one
  line, closed when the page opens, which says how many packs are on out of how many. The sentence that
  TMDB asks for stays in view.
- **[D]** The attribution of the sources is at the very bottom of the setup, **[P]** in that line once
  unfolded, **[D]** with the date on which their questions were extracted.
- **[D]** Each player chooses a nickname (mandatory), then may create a team or join one. The
  lobby shows players, teams and who is in them, live. The admin can move a player, **[P]** and
  rename a team.
- **[D]** Teams are frozen when the game starts. **[P]** The member of a one-player team then plays
  alone; a team is full at five, and disappears when its last member leaves it.
- **[P]** Nickname and team name: 1 to 16 characters. Each team gets a colour and a symbol, so
  colour is never the only clue.
- **[P]** The setup asks whether the music of the blind test is on this computer. If so, the main
  screen asks for its folder in the lobby, and says how many tracks it found in each theme; the game
  starts once there is one to play. After a reload of the page, the browser needs the folder again.
- **[P]** The game starts with one player or more. Actions need two sides or more, a side
  being a team or a lone player.

## 3. Main screen

**[D]** Phones are where people read and answer; the main screen gives the overview. It
always shows the QR code, the number of players and teams, the progress of the game, the
question, its possible answers in a small size, the running timer and the admin buttons. **[D]** In a
round that draws from every theme, each question shows its own, here and on the phones.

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

- **[D]** Exception: in *choose your risk*, *music blind test*, *film clips* and *which video game*,
  the choices are not shown on the main screen before the reveal, otherwise the free answer is given away.
- **[P]** A hidden picture is on the main screen only, a flag on every screen.
- **[P]** Estimate shows the unit, and the clue if there is one; timeline the five items, in the same
  shuffled order as the phones, between the two ends of the axis; sudoku the grid to solve; categories
  the letter, very large, and the five categories; *avoid the intruder* the six propositions; *this one,
  that one or both* the three possible answers; the *chain of memory* its questions one by one, then only
  how many answers are to be typed.
- **[D]** While a question runs, nothing on the main screen tells who answered what; **[P]** only how many
  did, in a mini-game how far each side has gone, and in a duel which of the two sides have answered.
  During the vote of *categories*, how many have finished voting.

### Where to look

- **[D]** The main screen and the phones have one colour mood while a question is open, and another one for
  everything between: round intro, reading, reveal, round ranking, **[P]** and a pause. Blue: look at
  your phone. Burgundy: look at the main screen. **[P]** The vote of *categories* has the first one, except
  on a phone that has nothing left to vote on. The lobby and the podium keep the colours of the
  site.
- **[D]** One look at each screen per question, without going back and forth. While a clip plays, or a hidden
  picture is unclear, the answers are open but the phone only has one large button, *I know it!*, that can be
  tapped without looking down, and *Pass*. **[P]** The answers take its place once it is tapped, or at the end of the excerpt, for a picture
  after two thirds of the time. Only then does the phone change mood, vibrate and flash; the main screen waits
  for the end. The time that counts is still the one of the answer.
- **[D]** In the second mood, the phone says "Look at the big screen", **[P]** except to who can
  choose a theme or an opponent on it, and while the game is about to resume: it is time to take the phone. A player who arrived during the question has that mood until the next one.
- The [sounds](#sounds) and the [vibrations](#vibrations) follow the same rule.

### What the team has answered

**[D]** Once a player has answered, their phone lists their team-mates, live: waiting, passed, or the answer in
clear, text, choice or value. For a timeline, an *avoid the intruder*, a *chain of memory*, *categories*
and a mini-game it only says that they have answered: it would be too long.

- **[D]** Only to a player who has answered, **[P]** or passed: neither can answer any more. The server does not
  send it to the others, nor to another team, nor to the main screen.
- **[D]** In every round, those where a team [votes](spec.md#one-answer-for-the-team) included.
- **[P]** Where it votes, the phone says before the vote "one answer for the team: the majority wins, the
  first vote decides when equal". On the *rising ladder*, what a lifeline shows then takes its place.

### Reveal

- **[D]** Shows the right answer or answers, the explanation when there is one, how the players'
  answers are spread, and the time left before the next question.
- **[P]** When the [difficulty](spec.md#adaptive-difficulty) has just changed, a discreet line says so on
  the main screen.
- **[D]** For typed answers, only the most frequent ones are listed, **[P]** five at most,
  grouped after normalisation, with their count.
- **[P]** Estimate: the right value and the closest five, with their nicknames. Timeline: the right
  order with its values, and how many players placed each item. Sudoku: the solved grid and how many
  finished it. Avoid the intruder: the five that fit and the intruder, with how many players tapped each
  one. Chain of memory: each question with its answer, and how many had it at its place. On the phones, each player sees what was right in their own answer.
- Categories: **[D]** for each one, the words accepted with who found them and those refused, **[P]** without
  a name for these; six words, three names per word and three refused words at most per category, then how
  many others. On the phones, one's own words with their points, or why a word has none.
- **[P]** Choose your risk: the four choices with their counts, then the typed answers.
- **[P]** True or false: how many players tapped each answer and, in teams, what each team has answered,
  eight teams at most, the best ranked first.
- **[P]** Where a team votes, its phones show whether the team is right and what it has answered, then what
  their player has.
- **[P]** Rising ladder: the four choices with their counts, and who left the ladder at this question,
  with their points. During the question, the main screen shows the ladder and how many are still
  climbing. It never tells that a lifeline was used, except for the extra time, without a name.
- **[D]** On the phones, each player sees the time that their answer took and the points that speed
  brought. **[P]** The time is the one the server kept, to a tenth of a second; there is none for a
  player who passed. The points are the part of the gain that comes from the speed bonus: in a team,
  that of the answer that counted, doubled, stolen or blocked with the rest of the gain by the
  actions. Nothing is said of a bonus of zero.
- **[P]** The actions of the question: who did what to whom, and the points moved, or that the action
  is lost. The main screen shows eight at most, those that moved the most points, and how many others.
  The phones of a side show those it bought or suffered, and what its score has changed by, stake
  included.
- **[D]** Right after the result, before anything else, each phone that may act shows *Actions against
  the other players*, for the next question. **[P]** The three of them, each with what it does and its
  state: price, *free*, already used, the points it needs, nobody ahead. Those that are not possible cannot
  be tapped. Attacks ask for the target, in two columns when there are more than six.
  Buttons that have just appeared cannot be tapped for half a second, so that a double tap buys nothing. Once one is bought, they show it, up to that question.

### Summary of the game

**[D]** Shown with the podium: a synthesis on the main screen, the details on the phones. The rest of
this part is **[P]**. It stays until the screens leave, the game once closed included. A game without
any question that counts only has its podium.

**What counts.** A question cancelled, or that no phone answered at all, does not count. A passed or
missing answer is a silence. A *sure* round is one where an answer is right or wrong: all of them but
*estimate*, *year of a song*, *timeline*, *avoid the intruder*, *chain of memory* and *categories*, where each answer scores a part. The answers to a mini-game or
to a duel are in none of these figures, awards and shares: in a duel, not everybody plays for the same
thing. Its points are in those of the round, and the actions played on a mini-game are listed. The shares of
right answers, the streaks, the hardest and the easiest question only look at the sure rounds. A close
answer is right; a song of which only the artist or the title is right is not. The *rising ladder* is a
sure round like the others, for those who climb and for the audience alike, but its times count nowhere,
since one takes the time to think, and its points only count in those of the round, since they come when a
side leaves. **[P]** The times of *categories* do not count either, and in a team its points are not the
best question of anybody: several members make them. A player removed from the game is named nowhere;
their answers stay in the figures of the game. A player who arrived late counts from their first question.

**Main screen**, all of it visible without scrolling on a screen of 1920 × 1080:

- the first three and the full ranking, as before; a long ranking scrolls in its own frame;
- the number of questions, of answers given, and the share of right ones among these; the number of duels, if any;
- the scores after each round, as a line for each of the first six, with its name and score at its
  end, from two rounds played. Someone who arrived late starts from zero when they arrived;
- the awards, each only when it means something. Equal results share it, up to three; beyond, nobody
  stands out and it is not given. The first three need two players in the game, and at least half as
  many right answers, or answers for the second one, as the player who has the most:

  | Award | For | From |
  | --- | --- | --- |
  | Fastest | The shortest average time of right answers, to a tenth of a second, without the *rising ladder*, *categories* and the *chain of memory* | 3 right answers |
  | Most accurate | The highest share of right answers among those given, to one percent; when equal, the most answers | 5 answers |
  | Longest streak | Right answers one after the other; a wrong one or a silence ends it | 3 in a row |
  | Comeback | The side that climbed the most places from the ranking of a round to that of a later one; when equal, the one that finished the climb the highest. At the start of the climb, equal scores share the best place. Whoever was removed since takes none | 2 places |
  | Best action | The action that moved the most points; when equal, the cheapest, then the first | 1 point |
  | Best of each team | The best performing member of each of the first four teams, below | |

- the hardest and the easiest question, with the right answer and how many found it, out of the phones
  that were there: from three questions, and when these two shares differ. When equal: the question
  asked to the most phones, then the first. For *four hints*, its last hint tells which one it was.

**Best performing member**: the most right answers, then the most answers that counted for the team,
then the shortest average time. None when all the members are equal, or when nobody scored. The answer
that *counts* is the one whose points the team took; where the team
[votes](spec.md#one-answer-for-the-team), that of each member who voted for the right answer it gave. Nobody is ever shown as the worst.

**Phones**: own rank and score, the first three, then

- own answers: right, partly right, wrong, silences; average time of the right ones, longest streak;
  best kind of round, from three questions of it, a partly right answer counting for half; best
  question, the one where their own answer brought the most points;
- the duels of the side, if any: how many won, how many lost, and how many that nobody won;
- the points of each round, what the actions and the admin changed included: their sum is the score;
- in a team: for each member, right answers, average time and how many times their answer counted, the
  best one highlighted. Only the phones of that team receive these details;
- the actions that the team, or the player alone, bought and suffered, with their stake and the points
  moved: on their own phones only.

The scores are saved at each ranking, since the points of the questions do not tell everything: the
admin corrects scores, and a ladder interrupted pays without a question. In a game saved before this
summary existed, the rounds already played are missing from the scores by round; the rest is there.

### Absent players

- **[D]** On the main screen, in the lobby, in the rankings and during a pause, an absent player or
  team is in red, followed by *(absent)*, in italics and between brackets, separated from the name by a space.
- **[D]** During a pause, the main screen lists every player, present or absent, so that the admin can
  sort out connection problems before resuming. **[P]** The list follows the connections as they
  come and go, the absent players first, and shows the badge of each player's team. During the reveal
  it takes two lines and scrolls, so that the answer stays on screen.

### Rules on the phones

**[D]** Short, and only what a player could not guess. They are under the nickname form, then behind the
*Rules* button at the top of the screen, in every phase. **[P]** They only speak of what the admin has
switched on, with the values of the rules file:

- answering fast brings up to half as many points again; in *four hints*, the points fall with time
  instead;
- a wrong answer costs 25 points, in which rounds; passing costs nothing;
- the last round counts double, losses included, when there are several;
- **[P]** mini-games come between two rounds, and nothing can be lost in them;
- the duel: who can ask for one and when, what the first of the two wins, what the others play for, and that
  actions do not apply to it;
- **[P]** the bonus tokens: how many, what one does, when it is placed, and only one per round;
- **[P]** the mystery star: one name per ranking, and that a wrong one costs nothing;
- **[P]** the shared pot: how the points are shared, and that speed does not count;
- **[D]** in teams: the best answer of the team counts; each wrong answer of a member lowers it by a
  quarter, in the rounds where an answer can be wrong; the team loses 25 points once when nobody is
  right; in *true or false*, *this one, that one or both*, the *rising ladder* and a duel that the team plays, one answer for the team:
  the majority wins, the first vote decides when equal, passing leaves the choice to the others;
- in *categories*: no speed bonus, 20 points for a word that nobody else has and 10 otherwise, the players
  judge the words that the game does not know; in teams, the best word in each category counts;
- **[D]** the last of the ranking, team or lone player, chooses the next theme, in rounds of one theme
  only, and has its actions for free, once each per round; **[P]** said when there are teams or actions;
- **[D]** the actions: what each one does, and that a thief must score; they are bought during the
  reveal for the next question, one at a time, by the first member who taps in a team; each one once per
  game; the stake is never given back, and is lower for those behind; only somebody ahead can be
  attacked. **[P]** Not said when the *rising ladder* is the only kind of round;
- in the *rising ladder*: no speed bonus, a mistake brings back to the last safe level, stopping
  keeps the points; there are no actions.

### Sounds

- **[D]** The main screen alone plays sounds, and they are on by default. **[P]** A browser may keep a
  page silent until the first click or key on it: the button says so meanwhile. In a tab opened while
  another one already plays the sounds of the game, they start switched off; a tab that is still
  silent takes them from no other, and gives them up when it wakes while another one plays, unless by
  its own button.
- **[D]** No countdown and no tune during a question whose sound or video is played by the main
  screen: only the music is heard. **[P]** The excerpt of *witness* is over when its answers open: the
  countdown is then the usual one.
- **[D]** A countdown is heard during the whole time of each other question, and another one, with a
  clearly different sound, between two questions: round intro, reveal, round ranking. It tells roughly
  how much time is left without looking at the screen. **[P]** One beat every two seconds, then every
  second for the last ten, then two per second for the last five. The pause is silent.
- **[D]** That of a question is the clock of a TV quiz: a soft tick-tock on two pitches, with a low pulse on
  each beat; a heartbeat and a tension that rises in the last ten seconds, stronger in the last five;
  then a clear "time's up", **[P]** only when the time has run out. **[P]** The two pitches climb slowly
  from the start to the end. The other countdown is made of soft bells that climb too, without pulse nor
  tension.
- **[D]** A "to your phones!" jingle when the answers open, **[P]** also after a pause and when a vote
  opens; a softer one, with another timbre, when the reveal begins. **[P]** A tune at the podium.
- **[D]** Nothing harsh: every sound is filtered. **[P]** They are all generated by the app.

### Vibrations

- **[D]** The phone vibrates when the answers open. **[P]** Two pulses, long enough to be felt; also
  after a pause, and for the vote of *categories*; not on the phone of a player who has already answered, or
  has nothing to vote on.
- **[P]** Once more, one long pulse, five seconds before the end of a question that this player has not
  answered, or of a vote not finished. Not in a question of ten seconds or less.
- **[D]** Whenever something else waits on that phone alone: a theme or an opponent to choose. **[P]** Like
  an opening.
- **[D]** The whole screen also flashes, twice at an opening and once for the reminder, since many phones do not
  vibrate. **[P]** Not when the system asks for less motion.
- **[P]** Three short pulses at the reveal, when somebody has attacked the player's side, even in vain.
- **[P]** A *Vibrations* switch, in the lobby and in the menu of the phone: on by default, kept on the
  phone. Switched on, it vibrates at once, so that everybody can check their own phone.
- What the app cannot change, read on 2026-12-30 in the
  [documentation](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate) of the browsers: no
  browser of an iPhone or an iPad vibrates for a page, nor does Firefox. The switch is not shown there.
  Chrome and Samsung Internet do on Android, once the page has been touched since it was opened or
  reloaded, and some phones do not when they are silent, in *do not disturb*, or with vibrations switched
  off in their settings. The switch says so.

### Any screen size

**[D]** The interface is responsive by design.

- **[P]** Phone first, from 320 px wide, portrait and landscape. The answers fit without
  scrolling and stay above the keyboard; touch targets are at least 48 px.
- **[P]** The main screen works from a laptop to a 4K television, and on a phone: the side column
  then moves below the question, and the QR code stays visible, smaller.
- **[P]** Light and dark themes, AA contrast, choices told apart by a letter and a shape as well
  as a colour, animations off when the system asks for it.
- **[P]** Interface language: the browser's, French or English, with a switch on each device.
  Question language: one for the whole game, chosen at setup.

## 4. Admin controls

| Button | Effect |
| --- | --- |
| Pause / Resume | See below. **[P]** The space bar does the same |
| Next | Ends the current phase now. **[P]** During a question, only the answers already received count |
| Skip | Cancels the question, even once revealed: nobody wins or loses points, stakes are given back |
| Flag | Marks the last revealed question for review |
| Sound | Mutes or unmutes this main screen |
| Players | Adjust a score, rename, remove |
| Stop | Goes to the podium, after a confirmation |

- **[D]** Pause works on any question: the timer freezes and the game does not go further until
  *Resume*, and the main screen lists the [players](#absent-players). **[P]** The question is hidden and
  answers are locked meanwhile, so nobody uses the pause to think; answers already sent are kept.
  Resuming gives a 3-second countdown, during which it can be paused again, and paused time is not counted. During the reveal,
  pausing keeps the reveal on screen.
- **[P]** The main screen can be open in several tabs of the browser that created the game: an admin
  who plays on the same phone keeps it in another tab. Each tab has its own [sound](#sounds) button. Any
  other browser that opens its address is told that the game was created elsewhere.
- **[P]** Removing a player ends their session; the same phone can join again from the QR code.

## 5. Questions to review

- **[D]** The admin flags the last question revealed, at any time; each player flags the one whose
  result is on their screen, with a button of the same name, *Flag*. One tap is enough: the button says
  *Flagged*, and nothing else is asked during the game. **[P]** One flag per person and
  question. The flags of the players change nothing in the game and do
  not show on the main screen. They stay when the question is then skipped.
- **[D]** A flagged question is stored on the server. **[P]** With the question's identifier, its
  pack and the date. The flags of the older versions keep the reason that was asked then: wrong answer,
  ambiguous, badly written, too hard, other.
- **[D]** "I was right" serves to improve the questions, not to contest a score. **[P]** The button
  appears during the reveal, on a refused typed answer, one of those of a *chain of memory* included. A tap writes the question and what was typed
  in the review file, once per player and question; the phone says thank you, no score changes and
  the admin has nothing to do. The trace stays when the question is then skipped.
- **[P]** There is one review file per server, which its owner gets with a command: flags, answers
  that players thought right (candidate variants) and each question's success rate. In estimate,
  timeline, avoid the intruder and chain of memory, a success is an answer worth all the points. A question skipped at the reveal does not
  count, nor does *categories* or a mini-game, which have nothing to correct; a mini-game that is
  flagged is written with its name, its difficulty and the number that draws it again, a sudoku with its
  whole grid. The file holds no nickname. It is the
  input for correcting the packs.

## 6. Edge cases

| Case | What happens |
| --- | --- |
| **[D]** Nickname already taken | Refused, ignoring case and accents. **[P]** Same for teams |
| Known phone comes back | Same player, same score, without typing anything |
| Equal scores | **[P]** The shortest average time on right answers is ahead; a partly right one does not count, nor those of the mini-games, the duels and the *chain of memory* |
| Everybody at zero at the start | **[P]** No action before the first question is revealed |
| Team that disappears, its last member removed, or lone player removed, after an action was bought by it or against it | **[P]** The action is cancelled, and can be used again; its stake is given back |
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

**[P]** Server restart: the game is saved after each question, and whenever a player joins, a team
changes, an action is bought, a theme is chosen, a lifeline is used or the admin corrects a score, lobby included. When
the server comes back, phones reconnect alone, the interrupted question is cancelled as by *Skip*,
and the game waits, paused, for the admin. **[P]** A vote of *categories* is not cancelled: the words are
saved when it opens, and it starts again from the beginning once resumed. A saved game that cannot be
read is left out, and the others come back.
