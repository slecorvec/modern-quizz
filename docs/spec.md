# Specification

**Status: 1.10, 2026-12-30**, from version 1.0 validated by the owner on 2026-12-27 and their
decisions since. Stage 1 of section 12 is implemented, and stage 2: the music blind test, the hidden
picture, film clips, year of a song and *witness*. **V1**
is the Live use, without music, pictures or clips. Two marks keep the origin of each rule:

- **[D]** asked by the owner: only the owner changes it;
- **[P]** proposed, then accepted with the whole: an adjustment found necessary while
  building or testing is possible, and is reported in the pull request.

The details are in separate files: [game-flow.md](game-flow.md) (screens, phases, edge cases),
[round-types.md](round-types.md) (rules and numbers of each round), and
[pack-format.md](pack-format.md) (questions). What is left to do outside the code is in
[To prepare](#13-to-prepare), the study of existing projects in [prior-art.md](prior-art.md).

## 1. Purpose

A quiz web app in the spirit of Kahoot, whose rounds borrow the mechanics of well-known TV
game shows, and where a player who knows nothing about a theme can still score. It is made
for fun: no commercial use, no prize, a high score at most. **[D]** It is a fan-made quiz: its
rounds bear the real names of the shows that inspired them, and the README says that it has no link
with them.

- **[D]** No account to create, no app to install: a phone browser is enough.
- **[D]** Anyone joins by scanning a QR code that stays visible on the main screen at all
  times, during questions included.
- **[D]** Anyone can host it, like any usual open-source web app.
- **[D]** Whoever arrives on the site has two choices only: create a game, or join one.
- **[D]** The repository is in English and holds the app, this specification and the question
  packs, answers included. Players could read the answers there: accepted risk.
- **[D]** The app is in French and English. The first packs are in French.

## 2. The two uses

| | **Live** | **Open** |
| --- | --- | --- |
| Players | All present at the same time, 20 at first | Unknown number, coming and going all day |
| Network | Often one shared wifi | 4G, no local network with the server |
| Pace | The same question for everybody | Each player at their own pace |
| Main screen | Question, media, scores, QR code | QR code, high scores |
| Teams, actions, catch-up | Yes, optional | No **[P]** |

- **[D]** The browser that created a game is its admin, and the only one: no password, no account.
  **[P]** The server gives it a random key for that game, which the browser keeps. Another device
  cannot take the game over; a new tab of the same browser can.
- **[P]** Both uses share the same questions, scoring and player screens. Only the
  *conductor* differs: the session moves everybody forward together (Live), or each player
  has their own progress (Open).
- **[D]** Open: about 20 questions drawn from a larger pack for each player, and a high
  score. Nothing really prevents someone from playing twice; without a prize, it does not
  matter.

## 3. Roles and screens

| Screen | Used by | Content |
| --- | --- | --- |
| Main screen | TV, projector, computer | QR code, question, timer, ranking, admin buttons |
| Player | Phone | Join, rules, answer, own score and rank, actions |

- **[D]** The game runs by itself, and the admin can play too.
- **[D]** The admin buttons are on the main screen, which never shows an answer before the
  question closes. The admin plays on their phone like anybody else.
- **[D]** Colours and sounds say where to look: one mood while a question is open, when phones matter,
  another one for everything between two questions, when the main screen does. Details:
  [game-flow.md](game-flow.md#where-to-look).
- **[D]** During a clip, the mood of the main screen stays until the end of the excerpt, although the
  answers are open.
- **[D]** The admin can pause on any question, and flag the previous question. Each player can flag,
  on their phone, the question whose result is on screen. One tap records it, and nothing else is
  asked during the game. A flag changes no score: it goes to the
  [review file](game-flow.md#5-questions-to-review), read outside the game. **[P]** The admin can also skip a question, adjust a score, remove or rename a player. Details:
  [game-flow.md](game-flow.md#4-admin-controls).
- **[D]** A player whose typed answer was refused can tap "I was right". It does not contest the
  score, which never changes: it leaves a trace in the same file, to improve the questions later.
- **[D]** The game ends with a [summary](game-flow.md#summary-of-the-game), not only a podium: the main
  screen shows a synthesis, and each phone the details of its player and team, the best performing
  member included.
- **[D]** The [rules](game-flow.md#rules-on-the-phones) that a player could not guess are on the page
  where they join, then behind a button of their screen during the whole game.
- **[P]** The player screen shows the question too, so a player who cannot see the main
  screen can follow. In Live, sound and video play on the main screen only; in Open, they
  play on the phone. In [*witness*](round-types.md#clips), no screen shows the question during the
  excerpt.

## 4. Joining, leaving, coming back

- **[D]** A player can leave and come back without losing progress.
- **[D]** Joining asks for a nickname, unique in the game. Before the start, the player can also
  create or join a team.
- **[P]** The phone stores a random player key: reopening the page resumes the game. A short
  recovery code, always visible in the player's menu, covers a changed phone, a private
  browsing window or a cleared browser.
- **[D]** In Live, whoever arrives after the start plays alone, from zero.
- **[P]** Live: questions missed while away score zero.
- **[P]** Open: the player resumes at the first unanswered question. Quitting shows their
  current rank; the game stays resumable until the admin closes the session.
- **[D]** Server restart: as simple as possible. **[P]** Live: scores are saved after each question,
  and only the interrupted question is lost. Open: each answer is saved before it is acknowledged.

## 5. Fair response time on an uneven network

**[D]** Response time counts, and a slow 4G connection must not cost points.

**[P]** The phone measures, the server checks:

1. **Load first.** The next question and its media are sent ahead of time, without the
   answer. In Live, the countdown starts once the connected and awake phones are ready, or
   after 3 seconds at most: one slow or sleeping phone never blocks the room.
2. **Start together.** Each phone estimates its clock offset from the server with a few
   short exchanges; the server announces a start instant, and each phone displays the
   question at that instant.
3. **Measure on the phone.** Response time is the time between the moment the answers unlock on
   screen, after the reading phase, and the tap, both read on the phone. Network travel time is
   not in it. On a phone that was asleep or was reloaded, it starts when the question appears.
   When a sound or a clip is played by the main screen, the time starts with it: the question waits
   until the main screen has loaded it. In *witness*, the time starts after the excerpt, when the
   answers open. For a clip, the question waits 45 seconds at most, since an advertisement may come
   first; then the game pauses. **[D]** The player
  sees this time at the reveal, and the points that it brought.
4. **Check on the server.** The server compares the claimed time with the time elapsed on its own
   clock: never longer, and shorter by 3 seconds at most. Beyond that, it uses the nearest
   possible value. It refuses anything after the limit. An answer that seems up to one second too
   early counts as given at the unlock, since a phone's clock can run a little ahead; earlier, it is
   refused.
5. **Grace period.** An answer given in time but delivered late is accepted for 3 more seconds;
   the phone resends until the server acknowledges, **[P]** and at once when it has reconnected.
6. **Let speed matter less than knowledge**: see [Scoring](#6-scoring).

Known limit: a player who modifies the page can lie about their time, within the bounds of
step 4, or read the next question or hint ahead. Accepted, since there is no prize.

## 6. Scoring

The points of each round type are in [round-types.md](round-types.md#numbers-for-each-round).

- **[D]** A correct answer is worth 100 points, plus a speed bonus of up to 50. **[P]** The
  bonus is full during the first two seconds, then decreases steadily until the limit.
  **[D]** No speed bonus in four hints, whose value already falls with time, nor in the rising
  ladder, where one takes the time to think. **[P]** Nor in [categories](round-types.md#categories),
  where writing fast is already what one does.
- **[P]** *Choose your risk*: 50 points with two choices, 100 with four, 150 for a free
  answer; the speed bonus adds up to half of the points earned.
- **[D]** A wrong answer costs a few points. **[P]** 25 points; not answering costs nothing;
  a score never goes below zero.
- **[D]** The *rising ladder* has its own points: they are won when a side leaves the ladder, and a
  wrong answer brings it down to its last safe level.
- **[P]** Why 25: tapping at random among four choices still gains a little on average. The
  break-even point is 33; above it, a player who knows nothing would be better off not
  playing, against the rule below.
- **[D]** Everybody can score a little, even on an unknown theme. **[P]** How: the choice of
  risk, partial points (near estimate or year of a song, partly ordered timeline, hints that
  lower the prize, each word of *categories*; no penalty there), and themes that never come twice in a row,
  **[P]** unless a single one is left. When rounds [draw from every theme](#draw-of-the-questions), it
  is within a round.
- **[D]** The last round counts double: on or off, chosen by the admin. **[P]** On by default. Gains
  and losses are doubled, the price of actions is not. In a game of one round, nothing is doubled.

### Tuning

- **[D]** Times and points will change after each game, with the players' feedback.
- **[P]** They are therefore all in one rules file, checked at startup. The host can replace it in
  the data folder, without rebuilding the application.

## 7. Teams (Live, optional)

- **[D]** Players form the teams themselves in the lobby; they are frozen when the game starts. A
  player without a team plays alone.
- **[P]** Teams of 2 to 5. Teams and lone players share one ranking.
- **[D]** After each question, the team scores its best answer, lowered according to the
  number of wrong answers in the team. **[P]** Minus a quarter for each wrong answer, with a
  floor of one quarter. If somebody is wrong and nobody right, the team loses 25 points once.
- **[P]** Estimate, year of a song, timeline, chain of memory and mini-games have no wrong answer: the team
  scores its best member's result as it is, even when another member scores nothing. **[D]** In *categories*, it scores the best
  word of its members in each category. In four hints and hidden picture, wrong answers lower the gain,
  without a loss.
- **[D]** In *true or false* and in the *rising ladder*, **[P]** and in *this one, that one or both*, a team
  gives a single answer, by [majority](#one-answer-for-the-team). The two rules above do not apply there.
- **[D]** Once a player has answered, their phone shows what each team-mate has done, live. Before,
  it shows nothing: otherwise one would copy. Details:
  [game-flow.md](game-flow.md#what-the-team-has-answered).
- Effect: four team-mates who tap four different choices get 25 to 38 points instead of
  100 to 150. Not answering when in doubt costs the team nothing.

#### One answer for the team

- **[D]** In *true or false* and in the *rising ladder*, each member votes and the majority decides.
  *Pass* is a blank vote: it leaves the choice to the others. When votes are equal, the first one given
  decides. Why: with the best answer, two members who tapped *true* and *false* won about 47 points at
  every question without knowing anything.
- **[P]** A vote is final once tapped, and the first one is told by the time counted on the phones, not by
  the order in which they reach the server.
- **[P]** The team has decided as soon as every connected member has voted, else at the limit. An absent
  member who comes back in time can still vote. The vote of a member who has left the screen counts, that of
  a member removed from the game does not.
- **[P]** *This one, that one or both* follows the same rule: it is a *true or false* with a third answer.
- **[P]** In both of them, the points of the team are those of its answer, with the time of the first vote
  for it: the value and the speed bonus, or the penalty once. The members who voted otherwise change
  nothing. Only blank votes, or no vote at all: 0.
- **[P]** In a [duel](#duels), the two sides that play it vote too. The other teams keep the usual rule: their
  best answer, lowered by the wrong ones.
- **[P]** What is said of a player (right answers, streak, average time) and the
  [adaptive difficulty](#adaptive-difficulty) follow the vote of each one, not the answer of the team.

### Actions

Actions are bought between two questions, during the reveal, and apply to the next one,
in the following round if need be. Nothing can be bought after the last question of the game.

**[D]** Lone players act and are attacked like teams, in a game without teams too. A *side* is a team
or a lone player. **[P]** There are actions as soon as the setting is on and the game has two sides,
late arrivals and absent ones included. **[D]** On the phones they are under the title *Actions against
the other players*, right after the result of the question, on every phone that may act.

**[D]** Any member of a team can buy, one action per side and per question: the first tap decides, and
**[P]** cannot be undone.

**[D]** There are no actions in the *rising ladder*, which has its own lifelines. **[P]** Nothing can be
bought for it, and the free actions of a side that was last before it are kept for the round after, if
there is one: otherwise, nobody is told of them. An action already bought when a ladder comes, because the
round it was for has ended without a question, is given back.

| Action | Effect | Can be lost when |
| --- | --- | --- |
| **Double** | The side's gain is doubled | The side is wrong |
| **Steal** | Takes half of the target's gain | The side or the target is wrong |
| **Block** | Cancels the target's gain | The target is wrong anyway |

- **[D]** An action is a stake, paid with the side's own points. A side can use each one once per game:
  one *double*, one *steal*, one *block*. **[P]** Whatever the target, and whoever buys in a team. The
  price does not rise with the uses: the limit is what prevents repetition.
- **[D]** The price depends on the rank: half price for the last side, full price for the
  first. Only a side ahead can be attacked, so the leader can only double.
- **[P]** Price = 50 × rank (1 for the first, down to 0.5 for the last, evenly spread in between),
  rounded up to a multiple of 5. The rank is counted among all the sides. A side that cannot pay
  cannot buy.
- **[P]** The phones always show the three actions, each with its state: its price, *free*, already
  used, the points that are missing to pay for it, or nobody ahead to attack.
- **[P]** A phone offers 30 targets at most: those just ahead, the best one first. With more sides
  ahead, offering the best ones would send everybody against the same few, who can only be attacked once.
- **[P]** Rank, price and "ahead" are those of the ranking at the moment of buying, equal scores
  included: what the admin corrects afterwards does not change an action already bought.
- **[P]** The stake is never given back, even after a correct answer, unless the question is
  cancelled, never comes because the game is stopped, or loses a side that the action concerns. The
  right to use that action comes back with the stake, free or not.
- **[P]** The stake leaves the score at the reveal of the question it was bought for, before the
  points of that question: a score going down earlier would tell who has bought. If a correction has
  left less than the stake, the side pays what it has.
- **[P]** A side suffers at most one attack per question: the second attacker is told so, pays
  nothing and can buy something else.
- **[P]** The price is shown before buying: a tap that arrives when the action has become dearer, or
  when its target is no longer ahead, is refused with a message. If it has become cheaper, the side
  pays the lower price.
- **[P]** When actions cross, they apply in this order: each side's own gain; *double*; then *block*
  and *steal*, computed on that own gain. Points won by stealing cannot be blocked or stolen in
  turn. Example: a side doubles 100 into 200; another one steals 100 from it.
- **[P]** Hence a thief whose own gain is blocked or stolen still steals. *Double* never doubles a
  loss. Half of a gain is rounded once, and the thief wins exactly what the target loses. A target
  that did not answer has no gain: the attack is lost. A thief that did not answer steals nothing,
  but a side that is wrong or silent still blocks.
- **[P]** The reveal shows who did what to whom, and the points it moved. Nobody is told beforehand,
  not even the admin; the side itself sees on its phones what was bought, at what price and, in a team,
  by whom. The main screen tells the eight that moved the most points when there are more.

These rules were compared in a rough simulation: four uneven teams, right 70, 60, 50 and 40 times out
of 100, 8 rounds of 6 questions, the last one doubled, actions picked at random as soon as they are
possible. The strongest team wins 82 % of games without actions, and 81 % with each action once per
game: acting more than the others brings it nothing. The values are a starting point, to adjust after
real games.

### Keeping the scores close

- **[D]** After each round, the last side of the whole ranking gets an advantage, a team counting as
  one player. **[P]** It chooses the next theme, among up to three that have enough questions for the
  next kind of round. Without an answer after ten seconds, the app picks the
  theme. Before *fun with flags*, *categories* or a rising ladder, which have no theme, it only gets the
  free actions below.
  **[P]** The same goes for a round that [draws from every theme](#draw-of-the-questions), which is the
  default: nobody chooses a theme before it.
- **[D]** The actions of that last side are free, and it has them again at each round instead of once
  per game: each of the three once, until the next ranking. Before the first ranking, nobody is last.
  **[P]** A free action does not use up the one that the side can pay for: once *steal* has been used for
  nothing, it can still be bought, once per game. The other rules apply to it. Unused, the free actions
  are lost when the next ranking comes, unless a rising ladder has just been played; given back with a
  cancelled question, one can be used again, but a side never holds two of the same.
- **[P]** Players who arrived after the start are not counted as last, nor is a side with nobody
  connected at that moment: the next one above is.
- **[P]** The first of the ranking is never the last. When it is the only one left to be counted, nobody
  is last: the app draws the theme, and nobody gets free actions. Alone in the game, a side still
  chooses its themes.
- **[D]** That last side can also ask for a [duel](#duels), at each ranking.
- In the same simulation, this advantage is what brings the scores together: with the free actions, the
  strongest team wins 77 % of games instead of 81 %, and the gap between the first and the last falls by
  a fifth (1900 points instead of 2450; 2550 without any action).

## 8. Content and settings

- **[D]** Kinds of rounds: classic questions, music blind test, film clips to recognise, songs
  whose year is to guess, questions on what an excerpt has just shown (*witness*), pictures from
  films, series and comics to recognise. Very short
  [mini-games](#mini-games) are scattered between them. **[D]** Since then, *categories*, a word game.
- **[D]** Before starting, the admin switches on or off: teams, last round doubled, mini-games, duels, bonus
  tokens, shared pot, mystery star, each theme, each kind of round (video, blind test, pictures…).
- **[P]** Also set: actions, difficulty, language, packs, number of rounds (8 by default, 20 at
  most). Teams and actions are on by default, and each is set without the other. **[D]** The setup
  screen estimates the duration of the game.
- **[D]** The number of questions of each kind of round is set too, **[P]** from 1 to 20, except for
  the *rising ladder*, which has 15 by nature, and the *chain of memory*, always one chain; a group of
  *this one, that one or both* has 12 at most. By default, it is the one of the
  [rules](round-types.md#numbers-for-each-round). A shortcut sets them all: short (half), medium, long
  (half as many again), rounded, 20 at most. **[D]** Each of the three says, before it is chosen, how
  many questions the whole game will have with it. **[P]** The number has an "≈" when the draw of the
  kinds, or a lack of questions, can change it,
  and with *witness*, where several questions can be about one video, which is played once. A
  chain of memory counts for one question.
- **[D]** A theme can have [sub-themes](#sub-themes), each switched on or off.
- **[D]** Each element of the setup page explains what it does: see
  [game-flow.md](game-flow.md#2-setup-and-lobby).
- **[P]** Difficulty: easy (levels 1 and 2), normal (1 to 3, by default), hard (3 to 5). It can then
  [follow the players](#adaptive-difficulty).
- **[D]** A round draws from every theme switched on. An option of the setup, *one round = one theme*,
  off by default, gives each round a single theme.
- **[P]** The app draws the order of the kinds at the start:
  each one once if there are enough rounds, else those that come are drawn at random, *categories*
  and *fun with flags* a little less often than the others; then more often those whose questions cover many
  themes: *choose your risk* and *true or false* come more often than *four hints*, whose questions
  cover fewer, and than *categories* and *fun with flags*, which have none. In rounds of one theme, the last
  side of the ranking chooses it. The first theme is drawn.
- **[P]** A *rising ladder* comes once per game at most: exactly once when it is switched on, at a round
  drawn at random, with questions of every theme switched on. It is long, about eleven minutes, so it is
  off by default. It ignores the difficulty of the game, since its own rises. It is offered only when
  there are enough questions for a whole one. As the only kind switched on, it is a game of its own.
- **[D]** The *small sudoku* is a mini-game, not a kind of round any more. **[P]** The games and the
  settings of the versions where it was one still load and play as before: it has no theme, it comes
  less often than the others, and never fills a game alone unless it is the only kind switched on.
- **[P]** [*Categories*](round-types.md#categories) needs no question either, and comes less often than
  the others. It never fills a game alone unless no other kind is switched on: when none of the others
  has a question left to offer, the game cannot start. Alone, it needs neither a theme nor a pack.
- **[D]** A question already seen in an earlier game can come back: the more content, the rarer.
  **[P]** Never twice in the same game.
- **[D]** The questions of a game are all in one language, French or English, chosen at setup.
- **[P]** Only rounds that have content for the chosen settings are offered. A kind that has too little
  for a full round comes once, shorter; after that, a kind that still has a full round takes its place.
- **[P]** A clip is started, silent, by the main screen just before its question, then played from
  the right instant. If it cannot be played, the question is replaced and nobody loses points. The
  same goes for the music of a blind test and for a hidden picture, loaded before their question.
- **[P]** [*Fun with flags*](round-types.md#fun-with-flags) needs no question from a pack either. Like
  *categories*, it makes up for the lack of questions of the other kinds, but after those that have some.

### Mini-games

Their rules and numbers are in [round-types.md](round-types.md#mini-games).

- **[D]** Mini-games are not a kind of round. A setting switches them all on or off for the whole game,
  **[P]** on by default in the setup. They are scattered through the quiz, between two rounds or in the
  middle of one. Each lasts less than one minute.
- **[D]** Each type comes once per game at most, and is **never** repeated.
- **[P]** The server draws which ones come, and where, when the game starts:
  - at most one per round, before it or in the middle of it, in every round until no type is left;
  - about half of them between two rounds, just after the ranking, the others inside a round, in its
    second third;
  - never before the first question of the game, never after the last one, and never inside a *rising
    ladder*: only before it. A round of one question has none inside either.
- **[P]** One that has no place left, because its round has been shortened, is not played. Neither is one
  that the admin or a restart of the server has cancelled: it does not come back.
- **[P]** A mini-game is an *interlude*, not a round: it is not counted among the rounds nor among the
  questions of its round, has no theme, is never doubled, even inside the last round, and does not change
  the adaptive level. The round that it interrupts goes on where it was.
- **[P]** They are generated by the app: nothing to write, no knowledge and no language needed. The game is
  the same for all the players of a session, and harder with the difficulty of the game.
- **[P]** They score by progress, not only when finished: 100 points are shared between the items, and the
  speed bonus needs all of them right. Nothing is ever lost. In a team, the best member counts.
- **[P]** Actions are bought for the next question, and an interlude is one: when it comes next, they apply
  to it, the free ones included. The phones say so before the purchase. Before a *rising ladder*, actions can
  be bought for the interlude, and still not for the ladder.
- **[P]** The points of an interlude are in the score at once, and in those of the round that it is in, or
  that it comes before. The [summary](game-flow.md#summary-of-the-game) leaves its answers out of its
  figures: they say nothing of what a player knows.
- **[P]** No phone receives a solution before the end, but a mini-game shows what it takes to solve it, and a
  memory game sends what must be remembered: a player who reads the messages of the page can cheat.
  Accepted, as in [section 5](#5-fair-response-time-on-an-uneven-network). Answers are checked, and
  points counted, by the server.
- **[P]** No mini-game relies on colours alone: what must be told apart has a shape or a place of its own. One
  exception, *colour or word*, whose very subject is the colour: its four colours also differ in
  lightness, and passing costs nothing.

### Duels

The duel of *Tout le monde veut prendre sa place*. Its numbers are in [round-types.md](round-types.md#duel).

- **[D]** At each round ranking, the last side can ask for a duel, for nothing. It picks its opponent among
  the sides ahead, or does nothing. The duel is one question with four choices, played right after the
  ranking, before the next round. **[P]** The last side is the one that
  [chooses the theme and has the free actions](#keeping-the-scores-close): there is no duel when nobody is last.
- **[D]** A setting switches the duels on or off, on by default in the setup. **[P]** A game saved without it
  has none.
- **[D]** In a team, the first member who taps decides, **[P]** and it cannot be undone. A phone offers twelve
  opponents at most: those just ahead who are connected, the best one first.
- **[P]** Asking for a duel changes nothing to the ranking: it lasts as long, and the last side still chooses the
  next theme. Whoever has not picked an opponent when it ends has no duel.
- **[D]** The side that asked for the duel chooses the theme of the question among three. **[P]** It has ten
  seconds, during the intro of the duel; else the server draws it. The three are drawn among those that have a question left, without the theme
  of the next round when there are others, and then near the adaptive level when there are some. A single one is
  not chosen. In a team, the first tap decides.
- **[D]** The question is never one already used in the game, and has the difficulty of the game. **[P]** It is
  taken among those of *choose your risk*, even when that kind is off, as near as possible to the
  [adaptive level](#adaptive-difficulty). It does not change that level.
- **[D]** The two sides play for double points: **[P]** 200 for the first of the two who is right, by the time
  measured on the phones, not by the order in which the answers arrive. The other one wins nothing and loses
  nothing; neither right, nobody wins. At exactly the same time, the side that asked for the duel wins.
- **[D]** In a team, the whole side plays the duel. **[P]** It gives
  [one answer](#one-answer-for-the-team), by majority, with the time of the first vote for it. Why: with
  its first right answer, a team whose members tapped the four choices always had the right one.
- **[D]** The other players answer the same question, for the points of a question with four choices, speed
  bonus included, and without penalty. **[P]** In a team, wrong answers still lower the gain.
- **[P]** A duel is an *interlude*, like a [mini-game](#mini-games): it is counted neither among the rounds nor
  among the questions, and is never doubled. Its points are in the score at once, and in those of the round
  that it comes before.
- **[P]** [Actions](#actions) do not apply to a duel: neither paid, nor lost. Those bought before it are for the
  next question of the game after it, even when the duel is cancelled. The phones say so where they say what an
  action is for. The free actions of the last side can still be used at the reveal of the duel.
- **[P]** When a mini-game is planned at the same place, the duel comes first, then the mini-game, then the round.
- **[P]** No duel is offered when it would take a question that the next round, or a *rising ladder* to come,
  needs.
- **[P]** Cancelled by the admin, by a restart of the server while it is being played, or because one of its two
  sides has been removed, a duel gives no point to anybody and does not come back: the ranking where it
  was asked for is over, and another one comes after the next round. If a side is removed before the duel
  begins, the last side can pick somebody else.
- In the [simulation](#actions) of the actions, with a duel at each ranking against a side ahead drawn at random,
  the strongest team wins 80 % of games instead of 77 %, and the gap between the first and the last goes back up from
  1900 points to 2150. The last side, right 40 times out of 100, wins 32 % of its duels. A duel is a chance to
  come back at once, not a help on average: over a game, it brings more to those ahead. That is why the last
  side chooses the theme, which the simulation does not count: its players are as good at every theme.

### Bonus tokens

Their numbers are in [round-types.md](round-types.md#bonus-tokens).

- **[D]** Each side has 3 tokens for the whole game. During the intro of a round, once its kind and its theme
  are shown and before any question, a phone can place one on that round: the gains of the side are then
  multiplied by 1.5, its losses never. One token per round.
- **[D]** A setting switches the tokens on or off, **[P]** off by default in the setup. A game saved without it
  has none.
- **[D]** In a team, the first member who taps decides, and the others see it. The token can be taken back until
  the intro ends, **[P]** by the member who placed it, or by anybody once that member has been removed.
- **[D]** None can be placed on a mini-game, a duel or a *rising ladder*. **[P]** A mini-game in the middle of a
  round is not multiplied either.
- **[D]** With the last round doubled, both apply, once each, and the result is rounded once.
- **[D]** The main screen says at the reveal of the first question of the round who has placed one, never
  before. **[P]** Nor do the phones of the others.
- **[D]** The tokens left are shown on the phones; those that are not used are worth nothing.
- **[D]** A token is given back when its round is cancelled, or ends early for want of questions. **[P]** Cancelled:
  none of its questions counts, each one having been skipped, or left without any answer. The points already
  won stay multiplied.
- **[P]** [Actions](#actions) apply to the gain as multiplied. A player who arrives during the game has 3 tokens too.

### Shared pot

Its numbers are in [round-types.md](round-types.md#shared-pot).

- **[D]** In a pot round, the points of each question are shared between the sides that are right.
- **[P]** One round per game at most, from three sides up, drawn at the start among those of *choose your risk*,
  *true or false* and *four hints*. If it cannot be one when it begins, because another kind has taken its place or
  fewer than three sides are left, a later round is drawn. The last round is never one when it is doubled. A game
  that has drawn none of these three kinds has no pot.
- **[P]** Both screens announce it at its intro, with the points to share.
- **[P]** Each question shares 300 points: divided by the number of sides that are right, rounded, 150 at most for one
  side. Time does not count: no speed bonus, and in *four hints* the points do not fall. The usual penalty
  applies: 25 points where an answer can be wrong, nothing in *four hints*.
- **[P]** A close answer is right. A team has one share: the wrong answers of its members do not lower it, and in *true or
  false* its [vote](#one-answer-for-the-team) decides.
- **[P]** Every way to answer *choose your risk* would be worth the same: there is nothing to choose, the four choices come at
  once, on both screens.
- **[P]** [Actions](#actions) apply to the share as to any gain. So does a [bonus token](#bonus-tokens), after the limit of
  150: the result is rounded once.
- **[P]** A setting switches it on or off, on by default in the setup. A game saved without it has none.

### Mystery star

The one of *Les 12 coups de midi*. Its numbers are in [round-types.md](round-types.md#mystery-star).

- **[D]** Over the whole game, the main screen hides a picture behind tiles: a famous person or a work. **[P]** That is, a person, a
  painting or a well-known place.
- **[D]** At each ranking of a round, some tiles leave, spread so that about 80 % are gone at the last ranking. **[P]** They
  leave at random. There is no ranking after the last round.
- **[D]** At each ranking, each side can propose one name, typed on a phone, with the [tolerance](round-types.md#typed-answers) of typed
  answers. A wrong one costs nothing. **[P]** In a team, the first member who sends decides, and the others see it.
- **[P]** The ranking lasts 10 seconds more as long as the star is there. What was proposed is only judged at its end: until then,
  no screen says whether a name is right.
- **[D]** The first ranking where somebody is right ends it: every side that is right at that ranking wins the same points,
  50 for each tile still there. **[P]** Both screens then show the picture, the name and who has found it. Actions and bonus tokens
  do not apply.
- **[D]** Found by nobody, it is shown before the podium. **[P]** *Stop* goes straight to the podium: the names already proposed are
  judged, and the summary of the phones says who it was.
- **[D]** A setting switches it on or off, on by default in the setup when a picture is available. It takes a game of three rounds
  at least. **[P]** A game saved without it has none.
- **[D]** Its picture is never that of a question of the same game. **[P]** Nor is its subject, under another key.
- **[P]** It comes from the packs that are on, whatever the themes: a *hidden picture* on people, general knowledge or
  places, at the level of the game when there is one. Only two sources: Wikimedia Commons, whose pictures are free, and the
  `media` folder of a pack. The server reads it, which pictures under copyright forbid: neither posters, nor games, nor
  Pokémon.
- **[D]** The messages never make it readable. **[P]** The server asks for the picture itself and gives it to the main screen only,
  at an address that says nothing; the screens only know which tiles are gone. The main screen receives the whole
  file, though, since the server cannot cut a picture without a library: its page only draws what is uncovered, but
  whoever takes its memory apart finds the rest.
- **[P]** When the server cannot have the picture, another one takes its place before the first ranking, three times at most, then the
  game goes on without a star.

### Sub-themes

- **[D]** A theme can hold sub-themes: *Harry Potter* in *geek culture*, the generations of
  *Pokémon*. All are on by default; the admin switches one off, or keeps only one.
- **[P]** The list of themes declares them, with the `subtheme` texts and the Wikidata templates that
  belong to each: see [pack-format.md](pack-format.md#themes).
- **[P]** A sub-theme is offered when it has 20 questions or more in the language of the game, all
  packs together. The questions of the others, and those without a sub-theme, make up *the rest*, which is
  switched like a sub-theme. A theme with nothing to separate has none.
- **[P]** A group of *this one, that one or both* is not a sub-theme, although its questions name it in
  `subtheme`: it is always in the rest.
- **[P]** A question whose sub-theme is off is never asked, whatever the kind of round, nor is a title of
  the blind test or of the film clips offered as a wrong choice. The music of a folder has no sub-theme: it is in the rest.
  Hidden pictures follow it too, the one that replaces another included. *Fun with flags* has no theme,
  so no sub-theme either: it stays whole, whatever is off.
- **[P]** The theme stays the unit of the draw: with a single sub-theme on, it comes as often as another
  one. A theme with none on is off.
- **[P]** A game saved without this setting has every sub-theme on.

### Draw of the questions

- **[D]** A round is varied: it does not ask ten times whether two countries share a border.
  **[P]** Each question belongs to a *family*: the template that produced it for the questions made
  from Wikidata (`wd-border-…`), else its `subtheme` within its theme, else none:
  it is then alone of its kind.
- **[P]** No family comes twice in a round while another one still has questions, nor twice in a row
  when it can be avoided. In *choose your risk*, where the difficulty rises, that order is only
  arranged within a level.
- **[P]** In a round that draws from every theme:
  - no theme comes twice while another one still has questions of that kind; those seen least since the
    start of the game come first. The rule on families comes next;
  - each question shows its own theme on both screens; the round has none;
  - nobody chooses a theme before it. The last side still gets its free actions.
- **[P]** In rounds of one theme, a theme whose questions of that kind all come from one template is
  only offered when no other theme is available: ten borders in a row are no round. A theme with a
  single `subtheme`, such as *Pokémon*, is not concerned: its questions are written one by one.
- **[P]** A game saved before these settings goes on with rounds of one theme.

### Adaptive difficulty

- **[D]** If a big majority has the right answer, and quickly, the difficulty rises at once, during the
  game. **[P]** On by default in the setup, it can be switched off. Every number is in the rules file.
- **[P]** The game has a level, which starts at 1.5 (easy), 2 (normal) or 3.5 (hard). It moves at the
  reveal of each question:

  | Right answers | Average time of the right answers | Level |
  | --- | --- | --- |
  | 70 % or more | First half of the limit | + 0.5 |
  | 30 % or less | Any | − 0.5 |
  | Any other case | | Unchanged |

- **[P]** A close answer is right, a partly right one counts for half, and is left out of the average
  time. A pass is wrong, and so is the silence of a connected player; a player who is away and has said
  nothing does not count.
- **[P]** The level stays from 1 to 3 in easy, 1 to 5 in normal, 2 to 5 in hard, and so do the questions.
- **[P]** Questions are drawn as near as possible to the level: first among those one level away at
  most, where the rules of the draw apply, then the nearest of the others. When the level moves, the
  questions of the round that nobody has seen are drawn again, the very next one included, and the
  next rounds follow. In rounds of one theme, a theme without a full round that near is only offered
  when no other one has it. In *choose your risk*, the difficulty then rises within what is left of the
  round.
- **[P]** The *rising ladder*, which has its own difficulty, *categories* and the mini-games neither
  change the level nor depend on it. *This one, that one or both* and the *chain of memory* move it, but
  draw their questions whatever the level, which only sets the length of the chain.
- **[P]** A question cancelled at its reveal gives its effect back. The next question, already on the
  phones, is kept, unless a mini-game comes before it; those after it are drawn again.
- **[P]** At the reveal, the main screen says in a few words that the difficulty rises or falls, unless
  no question is left. The phones say nothing.

## 9. Question packs

The fields are described in [pack-format.md](pack-format.md).

- **[P]** A pack is a folder, later the same folder zipped too: `pack.json` (title, author,
  licence), one question file per language (`questions.fr.json`, `questions.en.json`) with
  the same identifiers, and a `media/` folder shared by all languages. Translating a pack
  means adding one file.
- **[P]** JSON is the reference format, because a question holds lists (choices, hints,
  accepted answers, media). A JSON Schema in the repository documents and checks it. Later,
  a CSV import, one file per question type, will allow writing in a spreadsheet.
- **[P]** Each question carries: identifier, type, theme, sub-theme, difficulty (1 to 5),
  text, answer, accepted variants, explanation, source, origin, licence, review status.
- **[P]** Third-party questions live in their own pack, under their own licence: the
  repository's 0BSD licence does not cover them.
- **[D]** A clone of the repository is ready to play: the packs are in it, each with the licence of
  its source, which the setup screen shows. **[D]** It also shows the date on which the questions
  taken from another site were extracted.
- **[D]** Questions come from modules, one per source: a command downloads them and writes a pack,
  which the host can keep outside the repository. **[P]** An import never changes nor brings back a
  question corrected or removed in the pack, and never happens during a game: a game needs no
  external service, the online blind test, the clips and the hidden pictures aside.
- **[D]** The app also reads the packs of a folder put next to it.
- **[D]** Music and film clips are **never** in the repository. **[P]** The same goes for any
  copyrighted picture; freely licensed pictures can be in the repository, with their credit.
- **[D]** Pictures under copyright (film posters, video games, Pokémon) are accepted as long as they are
  found publicly online. A pack only holds their address; the browser of the main screen loads them
  during the game, like the excerpts of Deezer. The [mystery star](#mystery-star) is an exception, for free pictures only. **[P]** Three hosts are allowed, in the code: Wikimedia
  Commons, the files of GitHub, for the pictures of PokéAPI, and the public pictures of Steam. A
  picture of Commons is credited at the reveal.
- **[P]** The posters come from [TMDB](https://www.themoviedb.org), whose official service gives their
  address to the server. It takes a free key, given by whoever installs the app
  ([how](install.md#film-posters)): without one, there is no question on a poster. The key is never
  written in a journal nor sent to a screen. TMDB asks for a sentence on the page: it is there as soon
  as there is a key.
- **[P]** The flags are drawings in the public domain, from
  [country-flags](https://github.com/hampusborgos/country-flags), kept in the repository.
- **[D]** The music of a blind test comes from three places, which can be mixed:
  1. a folder of the admin's computer, chosen on the main screen: the files never leave the
     computer, the server only receives their names;
  2. a folder of the server, or a pack with its `media` folder;
  3. online, the 30-second excerpts of Deezer, played by the browser of the admin. The repository
     only holds the list of titles, as a pack that is switched off at setup like any other.
- **[P]** Shortcut for the first two: files named `Artist - Title.mp3` in a folder, and the app
  builds the questions: see [pack-format.md](pack-format.md#a-folder-of-music).
- **[D]** Adverts come from these folders only: the repository holds neither their sound nor a list of them.
  **[P]** That is for the blind test: a pack can ask about an advert in words, as `decades` does.
- **[D]** The terms of Deezer, read on 2026-12-29, only allow excerpts through its own widget, which
  shows the title. Playing them in the blind test departs from them, on the owner's decision. To
  respect them, switch the pack off or delete the folder `packs/deezer`.
- **[D]** Clips are played online, from YouTube, by the browser of the admin, whose settings apply
  (Premium, ad blocker). Nothing is downloaded: a pack only holds the identifiers of videos. The
  terms of YouTube forbid hiding any part of its player. *Film clips* crops it, because the title
  would give the answer: it departs from them, on the owner's decision. To respect them, switch the
  pack off or delete the folder `packs/youtube-films`. The other rounds show the whole player.
- For a public event, whoever organises it checks the rights first: see
  [prior-art.md](prior-art.md#music-and-film-clips).

## 10. Privacy and safety

- **[P]** Data kept: nickname, team, answers, times. No email, no IP address in the
  database, no tracker, no third-party request from the pages. **[D]** The
  exceptions, for the main screen only: it asks Deezer for its excerpts when the online blind test
  is on, YouTube for its clips when a round of clips is on, and the sites named in
  [section 9](#9-question-packs) for the hidden pictures. YouTube may then use its cookies.
  The phones never contact any of them. **[P]** YouTube,
  which asks for it, and Deezer learn the domain of the site, never the address of the game; the
  sites of the pictures learn neither. The player of YouTube is a
  script of theirs in the page of the main screen: whoever hosts the application trusts it with the games
  that this browser administers. No other page may load it. The picture of the
  [mystery star](#mystery-star) is asked by the server itself, to `upload.wikimedia.org` only, with nothing
  about the game or its players.
- **[P]** The music files of the server are only given to the main screen of a game, one at a time,
  when their question comes. Anyone can create a game, though: prefer short excerpts to whole songs.
- **[P]** Session data are deleted automatically, 30 days after closing by default.
- **[D]** Everything that happens in a game is written in its [journal](#journal). **[P]** It holds
  nicknames, team names and answers, so it is deleted after the same number of days as the game, and
  only the owner of the server can read it, with a command on the server. It never holds the key of the
  admin or of a player, a recovery code, or an address. What the server prints, which Docker keeps for
  as long as it likes, has no nickname, no team name and no answer.
- **[P]** The commands of the admin need the key of the game. Answers are never sent to
  a phone before the question closes. In *choose your risk*, *music blind test*, *film clips* and
  *witness*, a phone gets the four choices with the question, without which one is right: asking the server for them after
  the choice of risk would cost time on a slow network. In *categories*, nothing says who wrote the words
  put to the vote.
- **[P]** Anyone can create a game, so the server protects itself, with limits set in `rules.json`:
  - 50 games at once, 10 of them created from one address, and 10 created per hour from one
    address. When all the places are taken, a new game replaces one that nobody is connected to:
    first one that has no player, a minute after its creation, otherwise the oldest, if it was
    created more than a day ago. With none to replace, it is refused;
  - 1000 connections, 200 of them from one address, hence as many phones behind one shared wifi. A
    connection that has not named an existing game after 10 seconds is closed, and so is one that
    has stopped answering, or that has tried ten wrong codes. Another site cannot show the
    application inside its own page;
  - 60 music files a minute sent to one address.

  Behind the reverse proxy, the address is the one the proxy gives; an IPv6 one counts by its first
  64 bits, the share of one home. It is kept in memory only.
- **[P]** The review file holds what every game flagged: only the owner of the server can read it,
  with a command on the server.

## 11. Technical orientations

- **[D]** Self-hosted, one server for both uses, behind the host's own domain name.
- **[D]** Installed with a simple Docker Compose file, from an image built by the CI.
- **[P]** One container image (amd64 and arm64), published on the GitHub registry; one port,
  one data folder, settings through environment variables. HTTPS comes from the host's reverse proxy;
  the documentation covers the usual ones, WebSocket included.
- **GitHub Pages is not enough**: it serves fixed files only, while the game needs a program that
  receives the answers, keeps the scores and holds the answers back. No separate database is needed
  though: SQLite is a file in the data folder. Running the game inside the main screen's browser,
  with direct links to the phones, was dropped: these links often fail on 4G without a relay
  server, and closing the tab would end the game.
- **[P]** Own code rather than a fork: see [prior-art.md](prior-art.md).
- **[P]** TypeScript everywhere, real time over WebSocket, SQLite storage. No external
  service. Node.js (current LTS), Fastify and `ws` on the server; Svelte and Vite in the browser,
  for light pages; Vitest and Playwright for the tests. Three folders: `server`, `web`, and
  `shared` for the rules and the messages, used by both sides.
- **[P]** Settings: public address (written in the QR code), port, data folder. One
  server can run several games; each has a four-letter code, part of the QR code address.
- **[P]** Supported: the last two major versions of Chrome, Firefox, Edge, Safari and Samsung
  Internet, and iOS from 16.4. HTTPS is needed to keep phone screens on.
- **[P]** 300 players per game at most; the next one is told that the game is full.
- **[D]** Target: 300 simultaneous players on a small home server (Intel N100 class).
  **[P]** The home connection's upload speed will limit before the processor does: media are
  compressed beforehand, never converted during a game, and loaded ahead of time.
- **[P]** Tests simulate slow, lossy and interrupted connections: fairness (section 5) and
  resuming (section 4) are checked by the CI, not only by hand.

### Journal

- **[D]** The journal of a game says everything that happened in it: who answered what, the questions
  asked, their answers, and every other event. A setting gives its level.
- **[P]** The levels: `off` writes nothing; `info`, the default, writes the events of the game; `debug`
  adds what helps to understand a network problem: connections, pages hidden or shown, phones that
  have loaded a question, phases with their end, messages refused as invalid.
- **[P]** At `info`: the settings; who joins, leaves, comes back, is removed, renamed or moved, and the
  teams; the plan of the game, with its mini-games, its shared pot and its mystery star; each round and its questions; each mini-game; each duel, who
  asked for it, against whom, its theme and its winner; each question with its choices as they are
  shown, its theme, its right answer and its difficulty; each change of the level of an
  [adaptive](#adaptive-difficulty) game, with the questions drawn again; each answer in clear, with the time claimed by the phone
  and the time counted; each answer that does not count, with the reason; at the reveal, the verdict of
  each player, what each side wins or loses and why; the actions and lifelines, bought or refused; the bonus tokens, placed, taken back or given back; the
  theme, and who chose it; the ranking after each round, and who gets the free actions; every command of the admin; pauses, flags and
  "I was right"; the music, the clips and the pictures that could not be played; the podium and the end.
- **[P]** Read alone, the journal is enough to find the final scores again.
- **[P]** One file per game, in the data folder, with one JSON object per line. After a restart, a game
  goes on in the same file. A command lists the games, and prints one of them as a timeline.
- **[P]** The server also prints one line for each main step of a game, to be followed live.
- **[P]** What players type can neither add a line to the journal nor send a command to the terminal
  that shows it.
- **[P]** A journal that cannot be written never stops a game: the server says so once. A game stops
  writing after 80 MB, about twice what the longest game with 300 players takes, and the oldest
  journals are deleted beyond 500 MB in all: anyone can create a game, and nobody may fill the disk.

## 12. Delivery steps

Each stage leaves a playable game, and is done when its criteria are met by an automated test or,
where noted, by hand.

1. **V1: Live, without media.**
   1. *Base*: setup, lobby, joining, resuming, fair timing, admin controls, flags, container image;
      choose your risk, true or false, four hints.
      - 20 simulated players finish a full game, with 300 ms of delay and 5 % of loss for some.
      - The same tap time gives the same points at 20 and 800 ms of network delay, within 2 points.
      - A phone reloaded or offline for 30 seconds finds its player and score again.
      - The server restarted during a game: scores kept, game paused.
      - No message sent to a phone holds the answer before the question closes.
      - Main and player screens without overflow at 320, 768 and 1920 px, in both languages.
      - By hand: one complete game with at least one iPhone and one Android phone.
   2. *Simple teams*: the team score follows section 7, checked by unit tests.
   3. *Estimate, timeline*, **[D]** *small sudoku*, *categories*: one full game with every kind of round. Then the
      [mini-games](#mini-games), the sudoku among them.
   4. *Actions*: each action, their order and their price are unit tested, crossed cases included.
   5. **[D]** *Avoid the intruder*, *this one, that one or both*, *chain of memory*: one full game with them.
   6. **[D]** *Rising ladder*: safe levels, lifelines and teams are unit tested; one ladder is played on
      screen.
2. **Media rounds**, after a working V1: music blind test, hidden picture, **[D]** film clips, year
   of a song and *witness* (done).
3. **Open**: own pace, high scores, load test with 300 players
   on 4G conditions, automatic deletion.
4. **Later**: **[D]** [*Where is it?*](round-types.md#where-is-it) and clips of video games from
   Steam, then other round types.

## 13. To prepare

- Clips are imported from Wikidata. **[P]** The questions of *witness* are
  [written by hand](pack-format.md#writing-a-witness-question).
- Music: [music.md](music.md) says where to find it and how to prepare it.
- **Questions of the repository**, one pack per source:

  | Pack | Language | Licence | Content |
  | --- | --- | --- | --- |
  | `general-knowledge` | fr | 0BSD | 240 questions, validated: choice, true or false, four hints |
  | `video-games` | fr | 0BSD | 534: choice, true or false, four hints |
  | `pokemon` | fr | 0BSD | 168: choice, all wordplay, in nine sub-themes: the generations |
  | `pop-culture` | fr | 0BSD | 494 in twelve sub-themes, from Harry Potter to board games: choice, true or false, four hints, estimate, timeline |
  | `decades` | fr | 0BSD | 495 on the 1990s and the 2000s, in eight sub-themes each: choice, true or false, four hints, estimate, timeline, hidden picture |
  | `openquizzdb` | fr | CC BY-SA 4.0 | 2,404: choice |
  | `trivia-api` | en | CC BY-NC 4.0 | 779: choice |
  | `wwtbm` | fr | none stated | 930: choice |
  | `wikidata` | fr, en | CC0 | 2,224 in each language: choice, true or false, estimate, timeline, 368 lists for *avoid the intruder* |
  | `pictures` | fr, en | CC0, the pictures at their own sites | 1,024 in each language: hidden picture, from 94 paintings to 180 Pokémon by subject |
  | `game-shows` | fr, en | 0BSD | in French 86 lists, 29 groups of 12 items for *this one, that one or both* and 43 *chains of memory*; in English 10 groups and 17 chains |

  The videos of the rounds of clips are in three more packs: `youtube-films`, `youtube-years` and
  `youtube-witness`.

  English has no *four hints* question yet, and only `wikidata` gives it *true or false*, *estimate*
  and *timeline*. In French, *estimate* and *timeline* also come from `pop-culture` and `decades`.
- **[D]** *Pokémon* is a theme of its own, made of riddles: the clue plays on the French name of a
  Pokémon, which is the answer. **[P]** One riddle per Pokémon, and a full round of *choose your
  risk* in every difficulty. They are in French, since the puns do not translate.
- **[D]** *The 1990s* and *the 2000s* are two themes of their own, with the same eight
  [sub-themes](#sub-themes) each: series, films, adverts, brands, logos, games, toys and video
  games. **[P]** They ask about what people in France watched, bought and played in these years.
  Each sub-theme has 20 questions at least, so that all are offered, in *choose your risk*, *true or
  false*, *four hints*, *estimate* and *timeline*, and each theme has a full round of each of them
  in every difficulty. *Logos* also has *hidden pictures*, from Wikimedia Commons. The adverts are
  only asked about in words: their sound still comes [from a folder](#9-question-packs). They are in
  French, since slogans do not translate.
- The *rising ladder* uses the `choice` questions. In French, every level has some, 150 at level 5; in
  English, only levels 2 to 4.
- **[D]** *Geography* has a varied *true or false*, 250 statements at least, half of them true.
  **[P]** They are made from Wikidata, from 10 templates at least: capitals, cities, islands, areas,
  rivers, coasts, languages, currencies. A number is only compared with another one clearly apart; a
  value in dispute, or that has several answers at the source, gives no statement; a false one is
  plausible, and its explanation gives the truth. Other themes have statements from Wikidata too.
- **[P]** The wrong choices of a capital are countries nearby, and the right choice of a question made
  from Wikidata is not recognised by its length.
- **[D]** *Geek culture* needs more questions, in every kind of round: it comes first when questions
  are added.

- **[D]** Nobody proofreads them one by one: mistakes are corrected after the games, from the flags.
  **[P]** Before that, an automatic check answers each question without seeing the expected answer,
  then compares; disagreements are checked against the source, and left out when still in doubt. It
  also proposes the missing accepted variants. `checked` questions went through it.
- **[D]** Sources: [OpenQuizzDB](https://www.openquizzdb.org) in French,
  [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) in both languages and
  [The Trivia API](https://the-trivia-api.com) in English. Licences, read on 2026-12-28:
  - OpenQuizzDB is under CC BY-SA 4.0: same licence and attribution.
  - The Trivia API is under CC BY-NC 4.0: attribution, and **no commercial use**. Its French
    questions need a paid key. The repository holds a selection, not a copy of the database. For a
    commercial event, switch this pack off or delete its folder.
  - Wikidata is under CC0. Its facts also give the estimate and timeline questions, the
    [word lists](round-types.md#word-lists) of *categories*, and will give the places of *Where is it?*.
  - **[D]** The French questions of the
    [WWTBM dataset](https://huggingface.co/datasets/WWTBM/wwtbm) are used on the owner's decision,
    with attribution. Read on 2026-12-29: neither its page nor its files name a licence;
    [its article](https://arxiv.org/abs/2506.05991) calls it "an open-source resource" and does not
    say where the French questions come from. The pack says that no licence is stated. If its authors
    or the producers of the show object, delete its folder. The automatic check corrected 26 answers
    and left out the questions that were wrong, doubtful, or true only on the day of the show.
  - The author of the first two packs agrees to any publication.

## 14. Out of scope

- **[P]** From the owner's design notes: teams playing in turns, the race-style finale,
  the 500-point entry threshold, power tokens (the [bonus tokens](#bonus-tokens) aside), jokers (the lifelines of the rising ladder aside) and
  sabotages, perfect round
  bonus, and answers judged aloud by a host. The rules above replace them.
- **[P]** Player accounts, native apps, a public marketplace of packs.
