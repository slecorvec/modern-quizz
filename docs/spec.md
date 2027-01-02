# Specification

**Status: 1.14, 2027-01-02**, from version 1.0, validated by the owner on 2026-12-27, and their decisions
since. [Stages](#12-delivery-steps) 1 and 2 are implemented. **V1** is the Live use, without music, pictures
or clips. Two marks keep the origin of each rule:

- **[D]** asked by the owner: only the owner changes it;
- **[P]** proposed, then accepted with the whole: it can be adjusted if building or testing shows the need,
  and the pull request reports it.

Each rule is written once: scoring, teams, settings, data and privacy here; screens, phases and edge cases in
[game-flow.md](game-flow.md); rounds and their numbers in [round-types.md](round-types.md); questions in
[pack-format.md](pack-format.md). See also the work left outside the code ([To prepare](#13-to-prepare)) and
[prior-art.md](prior-art.md).

## 1. Purpose

A quiz web app in the spirit of Kahoot, with rounds borrowed from well-known TV game shows, where a player who
knows nothing about a theme can still score. It is made for fun: no commercial use, no prize, a high score at
most. **[D]** It is fan-made: its rounds bear the real names of the shows, and the README says that it has no
link with them.

- **[D]** It is called Knowledge Party, in both languages. Its repository is still `modern-quizz`.
- **[D]** No account, no app to install for the players: a phone browser is enough.
- **[D]** Anyone joins by scanning a QR code, always visible on the main screen, even during questions.
- **[D]** Anyone can host it, like any open-source web app, or play without a server, with the
  [desktop application](#desktop-application).
- **[D]** The home page offers the two modes, the quiz and the [tier list](#tier-list), and a field to join
  either one with its code.
- **[D]** The repository is in English and holds the app, this specification and the question packs, answers
  included. Players could read them there: accepted risk.
- **[D]** The app is in French and English. The first packs are in French.

## 2. The uses

| | **Live** | **Open** |
| --- | --- | --- |
| Players | All present at the same time, 20 at first | Unknown number, coming and going all day |
| Network | Often one shared wifi | 4G, no local network with the server |
| Pace | The same question for everybody | Each player at their own pace |
| Main screen | Question, media, scores, QR code | QR code, high scores |
| Teams, actions, catch-up | Yes, optional | No **[P]** |

- **[D]** The browser that created a game is its only admin: no password, name or account. **[P]** It keeps a
  random key given by the server. A new tab of that browser can take the game over, another device cannot.
- **[P]** Live and Open share questions, scoring and player screens. Only the *conductor* differs: the session
  moves everybody together (Live), or each player has their own progress (Open).
- **[D]** Open: about 20 questions per player, drawn from a larger pack, and a high score. Nothing really
  prevents playing twice; without a prize, it does not matter.

### Tier list

**[D]** A second mode, beside the quiz: characters of films, series, comics, novels and games to rank
together, as a support to talk. It was called *debate*: **[P]** its old address, `/debate`, leads to the new
one, `/tier-list`. No point, and nothing to win.

- **[D]** A host leads on the main screen, and can always place, move, correct or undo by hand, whatever the
  votes: the app does not try to foresee everything. Without any phone, the page works alone.
- **[D]** Banned: characters whose power is essentially absolute, meta-narrative, without a ceiling on
  purpose, or so abstract that a 1v1 across universes cannot reasonably be argued. For example: Zeno,
  Aurelion Sol, the Living Tribunal, the One Above All, Saitama, the Presence, Sargeras and the Chaos
  Gods. Being a god is not enough: Thor, Loki, Sauron and Wonder Woman are in the list.
- **[D]** The whole character counts, not its strength alone. The rules say only these two things, behind a
  button; they never open by themselves.
- **[P]** *Set aside* takes away a character that the room would ban too, or that nobody knows. Another one,
  drawn from the rest of the selection, takes its place while there is one.
- **[D]** Each card has a picture and a name. **[P]** The pictures are those of Wikipedia: the
  character, else its actor, else the cover or the poster of the work. The repository only holds their
  address ([packs](#9-question-packs)), the main screen loads them from Wikimedia, **[D]** and
  the phones never do: they show the name and the work only. **[P]** Each card on show on the main screen links to the page of its file: author and licence. Without a picture, its initials.
- **[P]** Three ways to rank:
  - a *tier list*, from S to D, where everything can still move, **[D]** also inside a tier, where the
    characters are in order;
  - *blind*, ten places to fill without knowing who comes next, with two swaps;
  - *duel*, **[D]** a tournament: one against one, then the winners against the winners, until the champion.
    The whole bracket, with every fight already played, stays on screen all along.
- **[D]** The host sets how many characters there are to sort, in the tier list and in the duel. **[P]** Tier
  list: 20 by default, up to all of them; a change keeps what is ranked. Duel: 4, 8, 16 (by default) or 32,
  the powers of two, without which somebody would have no opponent; a change starts a new tournament. With
  fewer characters than that, the largest power of two that they fill.
- **[P]** In a tournament, the fights of a round are all played before those of the next one. Only somebody
  who has not won a fight yet can be set aside, and only while somebody can take the place.
- **[P]** The question can be changed at any time: fifteen are proposed, any other can be typed.
- **[P]** One can choose the kinds of works, **[D]** and within each one its genres (science-fiction, comedy…);
  the button of the characters says how many are selected. **[P]** One can add characters of one's own,
  without a picture, which are always selected. All of it, and the ranking under way, stays in the browser of
  the main screen; only the character on show is sent, to the server and to the phones that vote.
- **[P]** One tab at a time: a new tab of the page in the same browser takes over the ranking and the votes,
  and the former one says so, with a button to take them back.

#### Votes on the phones

- **[D]** The main screen always shows a QR code, a link and a code to take part. **[P]** No nickname: a vote
  has no name. The code has five letters, and that of a game four: none can be taken for the other, and the
  home page takes both.
- **[D]** In the three ways to rank, the phones show the character of the moment, or the two that fight, and
  what can be chosen: a tier, a free place, or one of the two. A vote can be changed while it is open.
- **[D]** Once every connected participant has voted, the choice with the most votes wins, and the character
  is placed. **[P]** Three seconds are left before, to change one's mind: each change starts them again, both
  screens say so, and somebody who arrives meanwhile is waited for.
- **[P]** A tie places nobody: the main screen says so, with the votes, and the host decides, or somebody
  changes their vote.
- **[P]** The host can close a vote at any time: the votes already given decide, in the same way. Who places or
  picks by hand does not wait for them either.
- **[D]** A countdown, for information only: no sound, no blinking, and nothing happens at its end. One minute
  by default, **[P]** or from 30 seconds to 5 minutes, or none.
- **[P]** The main screen says how many have voted, out of how many; the votes themselves only once the
  character is placed, or at a tie, not to influence those who have not voted yet. Each fight of a tournament
  keeps its percentages, when there were votes, also when the host picked the winner.
- **[P]** One vote per browser: a phone that reloads finds its own again, and a main screen that reloads finds
  the vote under way. A participant whose connection is
  lost is not waited for, and their vote counts.
- **[P]** The server only keeps in memory the character of the moment and its votes; the main screen holds all
  the rest. If the server restarts, the page opens the same vote again, under the same code, and the phones
  come back alone. Known limit: after such a restart, a guest who knows the code could take the room before the
  main screen does, which then opens another one under a new code.

## 3. Roles and screens

| Screen | Used by | Content |
| --- | --- | --- |
| Main screen | TV, projector, computer | QR code, question, timer, ranking, admin buttons |
| Player | Phone | Join, rules, answer, own score and rank, actions |

- **[D]** The game runs by itself, and the admin can play too, on their phone: the main screen, with the admin
  buttons, never shows an answer before the question closes.
- **[D]** Colours and sounds say [where to look](game-flow.md#where-to-look).
- **[D]** The admin can pause on any question. **[P]** They can also skip it, adjust a score, remove or rename
  a player: see [Admin controls](game-flow.md#4-admin-controls).
- **[D]** Admin and players can [flag a question](game-flow.md#5-questions-to-review), whatever the reason, an
  answer wrongly refused included. No score changes: this serves to improve the questions.
- **[D]** The game ends with a [summary](game-flow.md#summary-of-the-game), not only a podium: a synthesis
  on the main screen, and on each phone the details of its player and team, the best member included.
- **[D]** The phone shows the [rules](game-flow.md#rules-on-the-phones) that a player could not guess, from
  the page where they join to the end.
- **[P]** The phone shows the question too, for who cannot see the main screen. Sound and video play on the
  main screen only in Live, on the phone in Open. In [*what happens next*](round-types.md#clips), no screen
  shows the question during the excerpt.

## 4. Joining, leaving, coming back

- **[D]** A player can leave and come back without losing progress.
- **[D]** Joining asks for a nickname, unique in the game. Before the start, one can also create or join a
  team.
- **[P]** The phone stores a random player key: reopening the page resumes the game. A short recovery code,
  always in the player's menu, covers a changed phone, a private window or a cleared browser.
- **[D]** Live: whoever arrives after the start plays alone, from zero. **[P]** Questions missed while away
  score zero.
- **[P]** Open: the player resumes at the first unanswered question. Quitting shows their current rank; the
  game stays resumable until the admin closes the session.
- **[D]** Server restart: as simple as possible. **[P]** Live: scores are saved after each question, only the
  interrupted one is lost. Open: each answer is saved before it is acknowledged.

## 5. Fair response time on an uneven network

**[D]** Response time counts, and a slow 4G connection must not cost points. **[P]** The phone measures, the
server checks:

1. **Load first.** The next question and its media are sent ahead, without the answer. In Live, the countdown
   starts once the connected and awake phones are ready, or after 3 seconds: a slow or sleeping phone never
   blocks the room.
2. **Start together.** Each phone estimates its clock offset from the server with a few short exchanges, then
   displays the question at the instant announced by the server.
3. **Measure on the phone.** Response time runs from the unlocking of the answers, after the reading phase, to
   the tap, both read on the phone: network time is not in it. What takes a single tap [opens half a second
   later](game-flow.md#1-from-setup-to-podium), on every phone alike. On a phone that was asleep or reloaded, it
   starts when the question appears. With a sound or a clip on the main screen, it starts with it, once
   loaded; for a clip, the question waits 45 seconds at most, since an advertisement may come first, then the
   game pauses. In *what happens next*, it starts after the excerpt, when the answers open.
4. **Check on the server.** The claimed time is never longer than the time elapsed on the server's clock, and
   shorter by 3 seconds at most; beyond, the nearest possible value is used. Anything after the limit is
   refused. An answer up to one second too early counts as given at the unlock, since a phone's clock can run
   a little ahead; earlier, it is refused.
5. **Grace period.** An answer given in time but delivered late is accepted for 3 more seconds. The phone
   resends until the server acknowledges, **[P]** and at once when reconnected.
6. **Let speed matter less than knowledge**: see [Scoring](#6-scoring).

Known limit: a player who modifies the page can lie about their time, within the bounds of step 4, or read the
next question or hint ahead. Accepted, since there is no prize.

## 6. Scoring

Points of each round: [round-types.md](round-types.md#numbers-for-each-round).

- **[D]** A correct answer to four choices is worth 100 points, plus a speed bonus of up to 50. **[P]** The
  bonus, half of the points earned at most, is full for two seconds, then decreases steadily until the limit.
- No speed bonus **[D]** in *four hints*, whose value already falls, nor the *rising ladder*, where one takes
  the time to think; **[P]** nor *hidden picture*, whose value falls too, *chain of memory*, where only memory
  counts, and *categories*, where writing fast is already the game.
- **[P]** *Choose your risk*: 50 points with two choices, 100 with four, 150 for a free answer.
- **[D]** A wrong answer costs a few points: **[P]** 25. Not answering costs nothing; a score never goes below
  zero. Why 25: tapping at random among four choices still gains a little on average. Above 33, the break-even
  point, a player who knows nothing would be better off not playing, against the next rule.
- **[D]** Everybody can score a little, even on an unknown theme. **[P]** How: the choice of risk; partial
  points without penalty (near estimate or year of a song, partly ordered timeline, hints that lower the
  prize, each word of *categories*); themes never twice in a row (within a round, when it
  [draws from every theme](#draw-of-the-questions)), unless a single one is left.
- **[D]** The *rising ladder* has [its own points](round-types.md#rising-ladder), won when a side leaves it.
- **[D]** The last round counts double: on or off, chosen by the admin, **[P]** on by default. Gains and
  losses are doubled. Nothing is doubled in a game of one round, nor in one that
  ends, for want of questions, before the last round planned.

### Tuning

**[D]** Times and points will change after each game, with the players' feedback. **[P]** So they are all in
one rules file, checked at startup, which the host can replace in the data folder without rebuilding the
application.

## 7. Teams (Live, optional)

- **[D]** Players form the teams in the lobby; the start freezes them. A player without a team plays alone.
  **[P]** Teams of 2 to 5. Teams and lone players share one ranking.
- **[D]** After each question, the team scores its best answer, lowered by its wrong answers: **[P]** minus a
  quarter for each, with a floor of one quarter. If somebody is wrong and nobody right, it loses 25 points
  once.
- **[P]** Estimate, year of a song, timeline, chain of memory and mini-games have no wrong answer: the team
  scores its best member's result as it is, even when another scores nothing. **[D]** In *categories*, it
  scores its best word in each category. In four hints and hidden picture, wrong answers lower the gain,
  without a loss.
- **[D]** In *true or false* and the *rising ladder*, **[P]** and in *this one, that one or both*, the team
  gives a single answer, [by majority](#one-answer-for-the-team), instead of the two rules above.
- **[D]** Once a player has answered, not before since one would copy, their phone shows
  [what each team-mate has done](game-flow.md#what-the-team-has-answered).
- Effect: four team-mates who tap four different choices get 25 to 38 points instead of 100 to 150. Not
  answering when in doubt costs the team nothing.

#### One answer for the team

- **[D]** In *true or false* and the *rising ladder*, each member votes and the most voted answer wins. *Pass*
  is a blank vote, which leaves the choice to the others. When equal, the first vote given decides. Why: with
  the best answer, two members who tapped *true* and *false* won about 47 points at every question without
  knowing anything. **[P]** Same for *this one, that one or both*, a *true or false* with a third answer.
- **[P]** A vote is final. The first one is told by the time counted on the phones, not by the arrival on the
  server.
- **[P]** The team has decided once every connected member has voted, else at the limit. An absent member back
  in time can still vote. The vote of a member who has left the screen counts, not that of one removed from
  the game.
- **[P]** In *true or false* and *this one, that one or both*, the team scores its answer with the time of the
  first vote for it: value and speed bonus, or the penalty once. The other votes change nothing. Only blank
  votes, or none: 0.
- **[P]** In a [duel](#duels), every team votes, whether it plays the duel or not.
- **[P]** What is said of a player (right answers, streak, average time) and the
  [adaptive difficulty](#adaptive-difficulty) follow each one's vote, not the team's answer.

### Actions

Used during the reveal, for the next question, in the following round if need be. None after the last question
of the game.

| Action | Effect | Can be lost when |
| --- | --- | --- |
| **Double** | The side's gain is doubled | The side is wrong |
| **Steal** | Takes half of the target's gain | The side or the target is wrong |
| **Block** | Cancels the target's gain | The target is wrong anyway |

- **[D]** A *side* is a team or a lone player: both act and are attacked, even in a game without teams.
  **[P]** Actions need the setting on and two sides in the game, late arrivals and absent ones included.
- **[D]** Actions are free, for everybody: no side pays anything. A side can use each of the three once per
  game, **[P]** whatever the target, and whoever uses it in a team; **[D]** the last side of a ranking
  [has them again](#keeping-the-scores-close).
- **[D]** Any member of a team can act, one action per side and per question: the first tap decides, **[P]**
  and cannot be undone.
- **[D]** Only a side ahead can be attacked, so the leader can only double. **[P]** "Ahead" is that of the
  moment of the tap, equal scores included, whatever the admin corrects later: when the target is no longer
  ahead, the tap is refused with a message.
- **[P]** An action is used up even when it brings nothing, unless the question is cancelled, never comes
  because the game is stopped, or loses a side that the action concerns: the side can then use it again.
- **[P]** A side suffers at most one attack per question: the second attacker is told so, uses up nothing and
  can choose something else. A phone offers 30 targets at most, those just ahead, best first: offering the best
  of all would send everybody against the same few.
- **[P]** Crossed actions apply in this order: each side's own gain; *double*; then *block* and *steal*,
  computed on that own gain. Points won by stealing cannot be blocked or stolen in turn, so a thief whose own
  gain is blocked or stolen still steals. Example: a side doubles 100 into 200; another one steals 100 from
  it.
- **[P]** *Double* never doubles a loss. Half of a gain is rounded once, and the thief wins exactly what the
  target loses. A target that did not answer has no gain: the attack is lost. A thief that did not answer
  steals nothing, but a side that is wrong or silent still blocks.
- **[P]** Nobody, not even the admin, is told of an action before the [reveal](game-flow.md#reveal). The side
  itself sees on its phones what was used and, in a team, by whom.
- **[D]** No actions in the *rising ladder*, which has its own lifelines. **[P]** Nothing can be used for
  it. The side that was last before it keeps the actions that it has again for the round after; without such a
  round, nobody is told of them. An action already used when a ladder comes, because the round it was for has
  ended without a question, is given back.
- **[P]** A game saved when actions had a price goes on with free ones. What was paid before stays paid, and is
  still told and given back as it was.

A rough simulation compared these rules: four uneven teams, right 70, 60, 50 and 40 times out of 100, 8 rounds
of 6 questions, the last one doubled, actions at random as soon as possible. The strongest team wins 82 % of
games without actions, and as many with each action once per game for everybody: alone, free actions help those
ahead as much as the others. To adjust after real games.

### Keeping the scores close

- **[D]** After each round, the last side of the whole ranking, a team counting as one player, gets an
  advantage: the choice of what comes next; the three actions again; a [duel](#duels) if it asks for one.
  **[D]** Its phones show these advantages first, above the rest of the ranking, and the main screen says who
  has them.
- **[D]** *Theme*, only with *one round = one theme*: **[P]** a choice among up to three that have enough
  questions for the next kind of round. It is open as long as the ranking; when that ends without a choice, the
  app picks.
- **[P]** *Round*: in such a game, when the next kind of round has no theme to choose (*fun with flags*,
  *categories*, or a kind with questions in a single theme), the last side first chooses which of the rounds
  left comes now: the one planned, or up to two others. The two rounds change places, and the programme shows
  it: the game keeps the same rounds. Then it chooses the theme, if the round chosen has several.
  - Never a round that would follow one of the same kind, here or at the place of the other, unless the plan
    already does.
  - A *rising ladder* never moves, nor does the last round when it is doubled; the shared pot moves with its
    round. With nothing else to offer, there is no choice, as before.
  - A round whose choice would leave no question for the duel already asked for is not offered.
- **[D]** *Actions again*: each of the three once more, again at each round, until the next ranking. Before the
  first ranking, nobody is last. **[P]** They are used before those of the game, and follow the other rules.
  Unused, they are lost when the next ranking comes, unless a rising ladder has just been played. One given back
  with a cancelled question can be used again, but a side never has two of the same kind again.
- **[P]** Players who arrived after the start are not counted as last, nor is a side with nobody connected at
  that moment: the next one above is. The first of the ranking is never the last: when only it is left to
  count, nobody is last, the app draws the theme, and nobody has the actions again. Alone in the game, a side
  still chooses its themes and rounds. When the side that is choosing is removed from the game, the app picks at
  once.
- In the same simulation, this advantage brings the scores together: with the actions again at each round, the
  strongest team wins 78 % of games instead of 82 %, and the gap between the first and the last falls by a
  fifth (1950 points instead of 2490).

## 8. Content and settings

- **[D]** Kinds of rounds: classic questions, *categories* (a word game), music blind test, film clips, year
  of a song, *what happens next* (a scene of a film stops at its best moment), pictures from films, series and
  comics, video games to recognise from a screenshot, an artwork, a logo, a music or a sound. Very short
  [mini-games](#mini-games) come between them.
- **[D]** The admin first switches on or off: teams, last round doubled, mini-games, duels, bonus tokens,
  shared pot, mystery star, [music, pictures and videos](#music-pictures-and-videos), each theme and
  [sub-theme](#sub-themes), each kind of round. **[P]** Also set:
  actions, difficulty, language, packs, number of rounds (8 by default, 20 at most). The page:
  [game-flow.md](game-flow.md#2-setup-and-lobby).
- On by default: **[D]** duels, mystery star when a picture is available, [music, pictures and videos in the
  other rounds](#music-pictures-and-videos); **[P]** teams and actions, each set
  without the other, mini-games, shared pot. **[P]** Bonus tokens are off. A game saved without the setting of
  the duels, tokens, pot or star has none.
- **[D]** Two breaks are set too: after each question, 1 minute by default; between two games (after a round,
  a mini-game or a duel), 2 minutes by default. **[P]** From 5 seconds to 5 minutes. During the second, both
  screens name what comes next, with its rule. *Next* ends a break at once, **[D]** and so do the players, once
  all are [ready](game-flow.md#im-ready). **[D]** The admin can change both
  [during the game](game-flow.md#4-admin-controls).
- **[D]** The game opens on its [programme](game-flow.md#programme): its rounds and mini-games, with their rules.
- **[D]** So is the number of questions of each kind, **[P]** from 1 to 20, by default that of
  [round-types.md](round-types.md#numbers-for-each-round); but the *rising ladder* has 15, the *chain of
  memory* is one chain, and a group of *this one, that one or both* has 12 at most.
- **[D]** Three shortcuts set them all: **[P]** short (half), medium, long (half as many again), rounded, 20
  at most. **[D]** Each says beforehand how many questions the whole game will have, **[P]** with an "≈" when
  the draw of the kinds or a lack of questions can change it, and with *what happens next* and *which video
  game*, where several questions can be about one video or one game, which comes once. A chain counts for one
  question.
- **[P]** Difficulty: easy (levels 1 and 2), normal (1 to 3, by default), hard (3 to 5). It can
  [follow the players](#adaptive-difficulty).
- **[D]** A round draws from every theme switched on. An option, *one round = one theme*, off by default,
  gives each round a single one: **[P]** the first is drawn, the last side of the ranking
  [chooses the next ones](#keeping-the-scores-close).
- **[P]** The app draws the order of the kinds at the start: each once if there are enough rounds, else some
  at random, *categories* and *fun with flags* a little less often. Then those whose questions cover many
  themes come more often: *choose your risk* and *true or false* more than *four hints*, and than *categories*
  and *fun with flags*, which have no theme.
- **[P]** The *rising ladder*, when on, comes exactly once, at a round drawn at random, with questions of
  every theme switched on. It is off by default, being long, about 25 minutes. Its difficulty rises
  whatever that of the game. It is offered only with enough questions for a whole one. As the only kind on, it
  is a game of its own.
- **[P]** [*Categories*](round-types.md#categories) and [*fun with flags*](round-types.md#fun-with-flags) need
  no pack: they make up for the lack of questions of the other kinds, after those that have some. *Categories*
  only fills a game alone, without theme nor pack, when no other kind is on: when the others have no question
  to offer, the game cannot start.
- **[D]** The *small sudoku* is a mini-game, not a kind of round any more. **[P]** Games and settings of the
  versions where it was one still load and play as before: it has no theme, comes less often than the others,
  and never fills a game alone unless it is the only kind on.
- **[D]** A question seen in an earlier game can come back: the more content, the rarer. **[P]** Never twice
  in the same game.
- **[D]** The questions of a game are all in one language, French or English, chosen at setup.
- **[P]** Only rounds with content for the chosen settings are offered. A kind with too little for a full
  round comes once, shorter; then a kind that still has a full round takes its place.
- **[P]** The main screen starts a clip, silent, just before its question, then plays it from the right
  instant; it also loads the music of a blind test and a hidden picture beforehand. If one cannot be played,
  the question is replaced and nobody loses points.

### Mini-games

Rules and numbers: [round-types.md](round-types.md#mini-games). Screens:
[game-flow.md](game-flow.md#interludes).

- **[D]** They are not a kind of round; one setting switches them all. They come between two rounds, never
  inside one, one at most each time: a game with too few rounds does not have them all. Each takes one minute
  at most, comes once per game at most, and is **never** repeated.
- **[P]** The server draws them when the game starts: one before each round but the first, just after the
  ranking, until no type is left. One cancelled by the admin or a restart of the server does not come back.
- **[P]** A mini-game is an *interlude*: it counts neither among the rounds nor the questions, has no theme,
  is never doubled, even before the last round, and does not change the adaptive level. Its points are in the
  score at once, and in those of the round that follows.
- **[P]** The app generates them: nothing to write, no knowledge nor language needed. They are the same for
  all, and harder with the difficulty of the game. They score by progress, not only when finished, and nothing
  is ever lost.
- **[P]** Actions apply to a mini-game when it comes next; the phones say so before the tap. Before a *rising
  ladder*, they can be used for the mini-game, still not for the ladder.
- **[P]** No phone receives a solution before the end, but a mini-game shows what it takes to solve it, and a
  memory game sends what must be remembered: a player who reads the messages of the page can cheat. Accepted,
  as in [section 5](#5-fair-response-time-on-an-uneven-network). The server checks the answers and counts the
  points.
- **[P]** What must be told apart has a shape or a place of its own, not only a colour. One exception, *colour
  or word*, whose subject is the colour: its four colours also differ in lightness, and passing costs nothing.

### Duels

The duel of *Tout le monde veut prendre sa place*. Numbers: [round-types.md](round-types.md#duel). Screens:
[game-flow.md](game-flow.md#duel).

- **[D]** At each round ranking, the last side can challenge a side ahead, for nothing. The duel is one
  question with four choices, right after the ranking, before the next round, **[P]** and before the mini-game
  if there is one. The last side, and it alone, is the one that [has the actions again](#keeping-the-scores-close): when
  nobody is last, no duel.
- **[D]** In a team, the first member who taps decides, **[P]** and it cannot be undone. A phone offers twelve
  opponents at most: those just ahead who are connected, best first.
- **[P]** The ranking lasts as long with a duel, and the last side still chooses the next theme. No opponent
  picked when it ends, no duel.
- **[D]** The side that asked chooses the theme of the question among three. **[P]** It has ten seconds,
  during the intro; else the server draws it. The three are among those with a question left, without the
  theme of the next round when there are others, then near the adaptive level when there are some. A single
  one is not chosen. In a team, the first tap decides.
- **[D]** The question was not used before in the game, and has the difficulty of the game. **[P]** It is one
  of *choose your risk*, even when that kind is off, as near as possible to the
  [adaptive level](#adaptive-difficulty), which it does not change.
- **[D]** The side that asked wins 200 points if it is the first of the two who is right, **[P]** by the time
  measured on the phones, not by the arrival of the answers; at exactly the same time, it wins. **[D]** The side
  that it challenges only defends its place: it wins nothing, even when it wins the duel, and nobody loses
  anything. **[P]** Neither right, nobody wins the duel.
- **[D]** In a team, the whole side plays. **[P]** It gives [one answer](#one-answer-for-the-team), by
  majority, with the time of the first vote for it. Why: with its first right answer, a team whose members
  tapped the four choices always had the right one.
- **[D]** The other sides answer too, for no point at once: each one that is right has its gain doubled at the
  next question. **[P]** A team is right when [its vote](#one-answer-for-the-team) is, else spreading over the
  four choices would always win. This double:
  - applies as the action *double*, but is not one: it uses up nothing, and works with the actions off. It
    never doubles a loss, can be stolen or blocked, and the reveal tells it apart;
  - is for the next question that the actions would be for, a mini-game included; a *rising ladder* leaves it
    for the question after;
  - does not add to *double*, which its side cannot use for that question: one used before the duel is given
    back, and the phones say so. *Steal* and *block* stay possible;
  - is given back with a cancelled question, for the one after; else it is lost when its side is wrong or silent.
- **[P]** A duel is an *interlude* too: not counted among the rounds nor the questions, never doubled, its
  points in the score at once and in those of the round that follows.
- **[P]** [Actions](#actions) do not apply to a duel. Those used before it are for the next question of the game
  after it, even if the duel is cancelled, and the phones say so. Every side can still act at the reveal of the
  duel.
- **[P]** No duel is offered when it would take a question that the next round, or a *rising ladder* to come,
  needs.
- **[P]** Cancelled by the admin, a restart of the server while it is played, or the removal of one of its
  sides, a duel gives no point nor double and does not come back; the next chance is the ranking after the next round. If
  a side is removed before it begins, the last side can pick somebody else.
- In the [simulation](#actions), with a duel at each ranking against a side ahead drawn at random, the
  strongest team wins 77 % of games, as without duels, the gap between the first and the last stays the same
  (1950 points), and the first place changes hands more often. When the side challenged won the 200 points too,
  a duel helped those ahead: 80 %, and a gap of 2170.

### Bonus tokens

Example: [round-types.md](round-types.md#bonus-tokens). Screens: [game-flow.md](game-flow.md#bonus-token).

- **[D]** Each side has 3 tokens for the game, **[P]** a player who arrives during it too. **[D]** During the
  intro of a round, once its kind and theme are shown, a phone can place one, no more, on that round: the
  gains of the side are multiplied by 1.5, its losses never. Unused tokens are worth nothing.
- **[D]** In a team, the first member who taps decides, and the others see it. The token can be taken back
  until the intro ends, **[P]** by who placed it, or by anybody once that member has been removed.
- **[D]** None on a mini-game, a duel or a *rising ladder*.
- **[D]** With the last round doubled, both apply, once each, and the result is rounded once. **[P]**
  [Actions](#actions) apply to the gain as multiplied.
- **[D]** The main screen says who has placed one at the reveal of the first question of the round, never
  before, **[P]** nor do the phones of the others.
- **[D]** A token is given back when its round is cancelled, or ends early for want of questions. **[P]**
  Cancelled: every question was skipped, or left without any answer. The points already won stay multiplied.

### Shared pot

Shares: [round-types.md](round-types.md#shared-pot). Screens: [game-flow.md](game-flow.md#shared-pot).

- **[D]** In a pot round, the points of each question are shared between the sides that are right.
- **[P]** One round per game at most, from three sides up, drawn at the start among those of *choose your
  risk*, *true or false* and *four hints*; no pot without any of these. If it cannot be one when it begins
  (another kind has taken its place, fewer than three sides are left), a later round is drawn. Never the last
  round when it is doubled.
- **[P]** Each question shares 300 points: divided by the number of sides that are right, rounded, 150 at most
  for one side. Time does not count: no speed bonus, and in *four hints* the points do not fall. The usual
  penalty applies: 25 points, but nothing in *four hints*.
- **[P]** A close answer is right. A team has one share: its wrong answers do not lower it, and in *true or
  false* its [vote](#one-answer-for-the-team) decides.
- **[P]** *Choose your risk* has nothing to choose, since every way to answer would be worth the same: the
  four choices come at once, on both screens.
- **[P]** No [music, picture or video](#music-pictures-and-videos) comes in it.
- **[P]** [Actions](#actions) apply to the share as to any gain. So does a [bonus token](#bonus-tokens), after
  the limit of 150: the result is rounded once.

### Mystery star

The one of *Les 12 coups de midi*. Tiles: [round-types.md](round-types.md#mystery-star). Screens:
[game-flow.md](game-flow.md#mystery-star).

- **[D]** Over the whole game, of three rounds at least, the main screen hides a picture behind tiles: a
  famous person or a work, **[P]** that is a person, a painting or a well-known place.
- **[D]** At each ranking of a round, some tiles leave, so that about 80 % are gone at the last one, **[P]**
  at random. No ranking after the last round.
- **[D]** At each ranking, each side can propose one name, typed on a phone, with the
  [tolerance](round-types.md#typed-answers) of typed answers. A wrong one costs nothing. **[P]** In a team,
  the first member who sends decides, and the others see it.
- **[P]** The ranking lasts 10 seconds more while the star is there. The names are judged at its end: until
  then, no screen says whether one is right.
- **[D]** The first ranking where somebody is right ends it: every side right then wins the same points, 50
  for each tile still there. **[P]** Actions and bonus tokens do not apply.
- **[D]** Found by nobody, it is shown before the podium. **[P]** *Stop* goes straight to the podium: the
  names already proposed are judged, and the summary of the phones says who it was.
- **[D]** Its picture is never that of a question of the same game, **[P]** nor is its subject, under another
  key.
- **[P]** It comes from the packs that are on, whatever the themes: a *hidden picture* on people, general
  knowledge or places, at the level of the game when there is one. The server reads it, which pictures under
  copyright forbid: so only Wikimedia Commons, whose pictures are free, and the `media` folder of a pack,
  neither posters, nor games, nor Pokémon.
- **[D]** The messages never make it readable. **[P]** The server fetches the picture and gives it to the main
  screen only, at an address that says nothing; the screens only know which tiles are gone. The main screen
  does receive the whole file, since the server cannot cut a picture without a library: its page only draws
  what is uncovered, but whoever takes its memory apart finds the rest.
- **[P]** A picture that the server cannot have is replaced before the first ranking, by a subject not asked
  either; after three failures, no star.

### Sub-themes

- **[D]** A theme can hold sub-themes: *Harry Potter* in *geek culture*, the generations of *Pokémon*. All are
  on by default; the admin switches one off, or keeps only one.
- **[P]** The list of themes declares them, with their `subtheme` texts and Wikidata templates: see
  [pack-format.md](pack-format.md#themes).
- **[P]** A sub-theme is offered from 20 questions in the language of the game, all packs together. *The
  rest*, switched like a sub-theme, holds the questions of the others, those without a sub-theme, the music of
  a folder, and the groups of *this one, that one or both*, although their questions name the group in
  `subtheme`. A theme with nothing to separate has none.
- **[P]** A question whose sub-theme is off is never asked, in any kind of round, even to replace a hidden
  picture; nor is a title of the blind test, the film clips or *which video game* offered as a wrong choice.
  *Fun with flags* has no theme: it stays whole.
- **[P]** The theme stays the unit of the draw: with a single sub-theme on, it comes as often as another; with
  none, it is off.
- **[P]** A game saved without this setting has every sub-theme on.

### Music, pictures and videos

- **[D]** A music, a picture or a video is a way to ask, not only a round of its own: such questions also come in
  the other rounds. The rounds made of them alone (*music blind test*, *film clips*, *hidden picture*…) stay.
- **[P]** Which ones come where:

  | Round | Welcomes |
  | --- | --- |
  | *Choose your risk* | Questions of the *music blind test*, *film clips* and *which video game*, and [clear pictures](round-types.md#clear-pictures) |
  | *Four hints* | Those of the *hidden picture* |
  | *Estimate* | Those of the *year of a song* |

  They come even when the round that they are from is off. The other rounds stay as they are, and so do the
  duel, the *rising ladder* and the [shared pot](#shared-pot).
- **[P]** A welcomed question keeps the rules of its own round: ways to answer, limit, points, screens, team
  rule. The round keeps its name and its number of questions. Both screens say what kind of question it is.
- **[P]** One question in four, rounded, and one at least in a round of three questions or more; never the first
  one, nor two in a row, since each has to load. They follow the other rules of the draw: themes and
  sub-themes that are on, the theme of a round of one theme, the level, never twice in a game.
- **[P]** Without a fitting one, the round has an ordinary question instead. Never one that a round to come
  needs. One that cannot be played is replaced by another one of its kind, then by an ordinary question; nobody
  loses points.
- **[D]** At setup, *music and sounds*, *pictures* and *videos* are each switched on or off for the whole game:
  off, no question with one is asked, in any round, and the kinds of rounds made of them alone are not offered.
  **[P]** All are on by default. *Year of a song* and *what happens next* are videos; *which video game* has pictures and sounds. *Fun
  with flags* and the mystery star have their own switch. Another setting keeps these questions in their own
  rounds.
- **[P]** A game saved before these settings has every question in its own round.

### Draw of the questions

- **[D]** A round is varied: it does not ask ten times whether two countries share a border. **[P]** Each
  question belongs to a *family*: its template when made from Wikidata (`wd-border-…`), else its `subtheme`
  within its theme, else none: it is then alone of its kind.
- **[P]** No family comes twice in a round while another still has questions, nor twice in a row when
  avoidable. In *choose your risk*, where the difficulty rises, that order is only arranged within a level.
- **[P]** In a round that draws from every theme, no theme comes twice while another still has questions of
  that kind, and those seen least in the game come first; the rule on families comes next. The round has no
  theme: **[D]** both screens show that of each question.
- **[P]** In rounds of one theme, a theme whose questions of that kind all come from one template is only
  offered when no other theme has a full round: ten borders in a row are no round. A theme with a single
  `subtheme`, such as *Pokémon*, is not concerned: its questions are written one by one.
- **[P]** A game saved before these settings goes on with rounds of one theme.

### Adaptive difficulty

- **[D]** If a big majority has the right answer, and quickly, the difficulty rises at once, during the game.
  **[P]** On by default, it can be switched off. Every number is in the rules file.
- **[P]** The game has a level, which starts at 1.5 (easy), 2 (normal) or 3.5 (hard) and moves at the reveal
  of each question:

  | Right answers | Average time of the right answers | Level |
  | --- | --- | --- |
  | 70 % or more | First half of the limit | + 0.5 |
  | 30 % or less | Any | − 0.5 |
  | Any other case | | Unchanged |

- **[P]** A close answer is right; a partly right one counts for half, and not in the average time. A pass is
  wrong, and so is the silence of a connected player; an away player who has said nothing does not count.
- **[P]** The level and the questions stay from 1 to 3 in easy, 1 to 5 in normal, 2 to 5 in hard.
- **[P]** Questions are drawn near the level: first among those one level away at most, where the rules of the
  draw apply, then the nearest of the others. When the level moves, the questions of the round that nobody has
  seen are drawn again, the very next one included, and the next rounds follow. In rounds of one theme, a
  theme without a full round that near is only offered when no other has one. In *choose your risk*, the
  difficulty then rises within what is left of the round.
- **[P]** The *rising ladder*, *categories* and the mini-games neither change the level nor depend on it.
  *This one, that one or both* and the *chain of memory* move it, but draw their questions whatever the level,
  which only sets the length of the chain.
- **[P]** A question cancelled at its reveal gives its effect back. The next one, already on the phones, is
  kept; those after it are drawn again.

## 9. Question packs

Their files, and **[P]** the fields that each question carries, from its difficulty (1 to 5) to its review
status, are in [pack-format.md](pack-format.md).

- **[P]** A pack is a folder, later zipped too, with one question file per language: translating means adding
  one, with the same identifiers. The `media/` folder is shared by all languages.
- **[P]** Reference format: JSON, because a question holds lists (choices, hints, accepted answers, media),
  checked by a JSON Schema in the repository. Later, a CSV import, one file per question type, to write in a
  spreadsheet.
- **[D]** A clone of the repository is ready to play, packs included. The setup screen shows the licence of
  each source, and the date on which the questions of another site were extracted. **[P]** Third-party
  questions have their own pack and licence, not the repository's 0BSD.
- **[D]** Questions come from modules, one per source: a command writes them into a pack, which the host can
  keep outside the repository. **[P]** An import never changes a question corrected in the pack, nor brings
  back a removed one, nor happens during a game: only the rounds of music, clips and pictures need an external
  service.
- **[D]** The app also reads the packs of a folder put next to it.
- **[D]** Music and film clips are **never** in the repository; **[P]** freely licensed pictures
  can be, with their credit.
- **[D]** Pictures under copyright (film posters, video games, Pokémon) are accepted if public online, but
  never in the repository. A pack only holds their address; the browser of the main screen
  loads them during the game, like the excerpts of Deezer, but for the [mystery star](#mystery-star), with
  free pictures only. **[P]** Four hosts are allowed, in the code: the two of Wikimedia (whole files, reduced
  copies), credited at the reveal, the files of GitHub, for the pictures of PokéAPI, and the public pictures
  of Steam; that of TMDB too, once the host has its key.
- **[P]** The posters come from [TMDB](https://www.themoviedb.org), whose official service gives their address
  to the server. It takes a free key from the host ([how](install.md#film-posters)): without one, no poster.
  The key is never written in a journal nor sent to a screen. With it, the page shows the sentence that TMDB
  asks for.
- **[P]** The flags are drawings in the public domain, from
  [country-flags](https://github.com/hampusborgos/country-flags), kept in the repository.
- **[D]** The music of a blind test comes from three places, which can be mixed:
  1. a folder of the admin's computer, chosen on the main screen: the files never leave it, the server only
     receives their names;
  2. a folder of the server, or a pack with its `media` folder;
  3. online, the 30-second excerpts of Deezer, played by the browser of the admin. The repository only holds
     the list of titles, as a pack that is switched off at setup like any other.
- **[P]** For the first two, the app builds the questions from the
  [names of the files](pack-format.md#a-folder-of-music), `Artist - Title.mp3`. **[D]** Adverts come from
  these folders only: the repository holds neither their sound nor a list of them. **[P]** That is for the
  blind test: a pack can ask about an advert in words, as `decades` does.
- **[D]** The terms of Deezer, read on 2026-12-29, only allow excerpts through its own widget, which shows the
  title. The blind test departs from them, on the owner's decision, and so does **[P]** *which video game*;
  to respect them, switch their packs off, or delete `packs/deezer` and `packs/which-game`.
- **[D]** Clips are played online, from YouTube, by the browser of the admin, whose settings apply
  (Premium, ad blocker). The app and its tools download none: a pack only holds the identifiers of
  videos. The terms of YouTube forbid hiding any part of its player. *Film clips* and *what happens
  next*, unlike *year of a song*, crop it until the answers are in, because the title would give the
  answer, on the owner's decision; to respect them, switch their packs off or delete
  `packs/youtube-films` and `packs/youtube-next`.
- **[D]** Whatever a licence keeps out of the repository, and that the app takes online, can come
  from a folder of the server instead: sounds, videos and pictures ([own-media.md](own-media.md)).
  Its administrator fills it, answers for the rights, and gives the app access to it, on the server
  or on the network: without the folder that it was told to read, the app starts all the same, and
  the setup shows a warning. **[P]** A video or a picture has the identifier of its question as its
  name, and its question then belongs to a pack of the server, *My videos* or *My pictures*: the
  online packs can be switched off without losing it.
- Before a public event, its organiser checks the rights: see
  [prior-art.md](prior-art.md#music-and-film-clips).

## 10. Privacy and safety

- **[P]** Data kept: nickname, team, answers, times; in the [journal](#journal), the browser and the system of
  the phone with their versions, and whether it vibrates. No email, no IP address in the database, no tracker, no
  third-party request from the pages. **[D]** Exceptions, for the main screen only, never the phones: Deezer
  when the online blind test or *which video game* is on, YouTube, which may then use its cookies, when a
  round of clips is on, and the sites named in [section 9](#9-question-packs) for the hidden pictures; all of
  them too when [the other rounds](#music-pictures-and-videos) welcome such questions, none when their music,
  videos or pictures are switched off.
  **[P]** The main screen of a [tier list](#tier-list) asks Wikimedia for the pictures of the characters; the
  phones that vote on it never do.
- **[P]** YouTube, which asks for it, and Deezer learn the domain of the site, never the address of the game;
  the sites of the pictures learn neither. The player is a script of YouTube in the page of the main screen,
  and in no other: the host trusts it with the games that this browser administers. The server itself asks for
  the picture of the [mystery star](#mystery-star), to `upload.wikimedia.org` only, with nothing about the
  game or its players.
- **[P]** The server gives its files of music, videos and pictures to the main screen of a game
  only, one at a time, when their question comes. Anyone can create a game, though: prefer excerpts
  to whole songs or scenes.
- **[P]** Session data are deleted automatically, 30 days after closing by default.
- **[D]** Everything that happens in a game is written in its [journal](#journal). **[P]** With its nicknames,
  team names and answers, it is deleted after the same number of days as the game. It never holds the key of
  the admin or of a player, a recovery code, or an address. What the server prints, which Docker may keep
  forever, has no nickname, team name or answer.
- **[P]** Only the owner of the server can read the journals and the review file, which holds the flags of
  every game, with a command there.
- **[P]** The commands of the admin need the key of the game. Answers are never sent to a phone before the
  question closes. In *choose your risk*, *music blind test*, *film clips*, *which video game* and *what
  happens next*, a phone gets the four choices with the question, but not which one is right: asking for them
  after the choice of risk would cost time on a slow network. In *categories*, nothing says who wrote the words put to
  the vote.
- **[P]** Anyone can create a game, so the server protects itself, with limits set in `rules.json`:
  - 50 games at once, 10 of them created from one address, and 10 created per hour from one address. When all
    the places are taken, a new game replaces one that nobody is connected to: first one without players, a
    minute after its creation, otherwise the oldest, if created more than a day ago. With none to replace, it
    is refused;
  - 50 [votes on a tier list](#votes-on-the-phones) at once, 10 of them from one address, and 300 participants
    in each. A vote that no screen is connected to is forgotten at once; when all the places are taken, a new
    one replaces one whose main screen has left. Only the browser that opened it holds its key: a phone can
    vote, never propose a character nor close a vote;
  - 1000 connections, 400 of them from one address: a full game behind one shared wifi. A connection is closed
    when it has not named an existing game after 10 seconds, has stopped answering, or has tried ten wrong
    codes. Another site cannot show the application inside its own page;
  - 60 music files a minute sent to one address.

  Behind the reverse proxy, the address is the one the proxy gives; an IPv6 one counts by its first 64 bits,
  the share of one home. It is kept in memory only.

## 11. Technical orientations

- **[D]** Self-hosted: one server for both uses, behind the host's domain name, installed with a simple Docker
  Compose file from an image built by the CI.
- **[P]** One container image (amd64 and arm64), published on the GitHub registry; one port, one data folder.
  The environment variables set the public address (written in the QR code), the port and the data folder.
  HTTPS, needed to keep phone screens on, comes from the host's reverse proxy; the documentation covers the
  usual ones, WebSocket included.
- **GitHub Pages is not enough**: it serves fixed files, while the game needs a program that receives the
  answers, keeps the scores and holds the answers back. No separate database is needed: SQLite is a file in
  the data folder. Running the game in the main screen's browser was dropped: direct links to the phones often
  fail on 4G without a relay server, and closing the tab would end the game.
- **[D]** A frozen [demo](https://slecorvec.github.io/modern-quizz/) on GitHub Pages lets anyone browse the screens without a server, and the
  README shows some of them. **[P]** At each change of `master`, the CI plays a game with simulated players and
  publishes its screens, so that none is older than the application. Nothing under copyright is in them: no
  round of music, clips or pictures, and only characters whose picture is free.
- **[P]** Own code rather than a fork: see [prior-art.md](prior-art.md).
- **[P]** TypeScript everywhere, real time over WebSocket, SQLite storage, no external service but those that
  hold [media](#9-question-packs). Node.js (current LTS), Fastify and `ws` on the server; Svelte and Vite in
  the browser, for light pages; Vitest and Playwright for the tests. Three folders: `server`, `web`, and
  `shared` for the rules and the messages of both sides.
- **[P]** One server can run several games; each has a four-letter code, part of the QR code address.
- **[P]** Supported: the last two major versions of Chrome, Firefox, Edge, Safari and Samsung Internet, and
  iOS from 16.4.
- **[D]** Target: 300 simultaneous players on a small home server (Intel N100 class). **[P]** 300 players per
  game at most; the next one is told that the game is full. The home connection's upload limits before the
  processor: media are compressed beforehand, never converted during a game, and loaded ahead.
- **[P]** The CI checks fairness (section 5) and resuming (section 4) on simulated slow, lossy and interrupted
  connections.

### Desktop application

- **[D]** An application to install on Windows, macOS or Linux plays without any web server to set up. The phones
  still use their browser.
- **[P]** It holds the server and the questions, and its window is the main screen. The phones join it by the local
  network, without HTTPS: on the same wifi as the computer, and they may go to sleep.
- **[P]** The QR code holds the address of the computer on that network. With several, those of VPNs and virtual
  machines come last, and a menu chooses another one. It is looked up again at each page.
- **[P]** It takes port 8080, or another one when a program already has it, and keeps it the next times: the keys of
  the games depend on it. Started twice, it shows the window
  already open.
- **[P]** The games are kept: closing the window, at any time, stops the server, and the next start finds them as after a
  [restart](#4-joining-leaving-coming-back).
- **[P]** The packs left out are named in a file of the data folder, since nobody sees what it prints.
- **[P]** A link to another site opens in the browser of the computer. Other sites, those of the videos included,
  are granted nothing but full screen.

### Versions

- **[D]** Each merge into `master` gives a version by itself: a tag, a changelog made from the merged titles, and
  the files to install. Numbers start at 0: the first one is 0.1.0.
- **[D]** The title of a pull request follows a rule, so that the changelog can sort it: the
  [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/).
- **[P]** `feat` raises the second number, everything else the third. While the first is 0, a change that breaks
  something raises the second too: leaving 0 is the owner's decision.
- **[P]** The changelog is the page of the [releases](https://github.com/slecorvec/modern-quizz/releases). Merges made
  less than one run of the CI apart can share a version, which names them all. The automatic updates of Dependabot
  start no run: the next merge names them.

### Journal

- **[D]** The journal of a game says everything that happened in it. A setting gives its level: **[P]** `off`
  writes nothing; `info`, the default, writes the events of the game; `debug` adds what helps to understand a
  network problem: connections, pages hidden or shown, phones that have loaded a question, players who say that
  they are ready, phases with their end, messages refused as invalid.
- **[P]** At `info`:
  - the settings; the plan of the game, with its mini-games, shared pot and mystery star; each round and its
    questions; each mini-game;
  - who joins, leaves, comes back, is removed, renamed or moved, and the teams;
  - each duel: who asked for it, against whom, its theme and its winner;
  - each question with its choices as shown, its theme, right answer and difficulty; each change of the level
    of an [adaptive](#adaptive-difficulty) game, with the questions drawn again;
  - each answer in clear, with the time claimed by the phone and the time counted, or why it does not count;
    at the reveal, the verdict of each player, what each side wins or loses and why;
  - the actions and lifelines, used or refused; the doubles won at a duel; the bonus tokens, placed, taken back or given back; the
    theme, and who chose it; the ranking after each round, and who gets the actions again;
  - every command of the admin; pauses and flags; the music, clips and pictures that could not be played, and the
    second of its video where each clip begins; the breaks ended by the players, all ready; the podium and the
    end;
  - the browser and the system of each phone, without more detail than their version, and whether it can vibrate;
    each time it is asked to, whether the browser accepts; each time the keyboard was missing under a field,
    whether it has come.
- **[P]** The journal alone is enough to find the final scores again. What players type can neither add a line
  to it nor send a command to the terminal that shows it.
- **[P]** One file per game, in the data folder, one JSON object per line; after a restart, the game goes on
  in the same file. A command lists the games, and prints one as a timeline. The server also prints one line
  for each main step of a game, to follow it live.
- **[P]** A journal that cannot be written never stops a game: the server says so once. A game stops writing
  after 80 MB, about twice what the longest game with 300 players takes, and the oldest journals are deleted
  beyond 500 MB in all: anyone can create a game, and nobody may fill the disk.

## 12. Delivery steps

Each stage leaves a playable game, and is done when an automated test or, where noted, a person has checked
its criteria.

1. **V1: Live, without media.**
   1. *Base*: setup, lobby, joining, resuming, fair timing, admin controls, flags, container image; choose
      your risk, true or false, four hints.
      - 20 simulated players finish a full game, with 300 ms of delay and 5 % of loss for some.
      - The same tap time gives the same points at 20 and 800 ms of network delay, within 2 points.
      - A phone reloaded or offline for 30 seconds finds its player and score again.
      - The server restarted during a game: scores kept, game paused.
      - No message sent to a phone holds the answer before the question closes.
      - Main and player screens without overflow at 320, 768 and 1920 px, in both languages.
      - By hand: one complete game with at least one iPhone and one Android phone.
   2. *Simple teams*: the team score follows section 7, checked by unit tests.
   3. *Estimate, timeline*, **[D]** *small sudoku*, *categories*: one full game with every kind of round. Then
      the [mini-games](#mini-games), the sudoku among them.
   4. *Actions*: each action and their order are unit tested, crossed cases included.
   5. **[D]** *Avoid the intruder*, *this one, that one or both*, *chain of memory*: one full game with them.
   6. **[D]** *Rising ladder*: safe levels, lifelines and teams are unit tested; one ladder is played on
      screen.
2. **Media rounds**, after a working V1: music blind test, hidden picture, **[D]** film clips, year of a song,
   *what happens next* and *which video game* (done).
3. **Open**: own pace, high scores, load test with 300 players on 4G conditions, automatic deletion.
4. **Later**: **[D]** [*Where is it?*](round-types.md#where-is-it) and videos of games from Steam, then other
   round types.

## 13. To prepare

- Clips are imported from Wikidata. **[P]** The questions of *what happens next* are
  [written by hand](pack-format.md#writing-a-what-happens-next-question).
- Music: [music.md](music.md) says where to find it and how to prepare it.
- **Questions of the repository**, one pack per source:

  | Pack | Language | Licence | Content |
  | --- | --- | --- | --- |
  | `general-knowledge` | fr | 0BSD | 240 questions, validated: choice, true or false, four hints |
  | `video-games` | fr | 0BSD | 534: choice, true or false, four hints |
  | `pokemon` | fr | 0BSD | 168: choice, all wordplay, in nine sub-themes: the generations |
  | `pop-culture` | fr | 0BSD | 494 in twelve sub-themes, from Harry Potter to board games: choice, true or false, four hints, estimate, timeline |
  | `decades` | fr | 0BSD | 495 on the 1990s and the 2000s, in eight sub-themes each: choice, true or false, four hints, estimate, timeline, hidden picture |
  | `nature-science` | fr | 0BSD | 867 on animals, nature, biology, astronomy and science, in 21 sub-themes: every kind without media |
  | `conspiracy` | fr | 0BSD | 230 in six sub-themes, astrology among them, always with the true facts: the same kinds |
  | `warhammer` | fr | 0BSD | 155 in three sub-themes: the same kinds |
  | `le-tunnel` | fr | 0BSD | 682 from the games of the show *Le Tunnel*: 652 on *Warhammer*, 30 on *Warcraft*; choice, true or false, four hints, estimate, this one, that one or both |
  | `openquizzdb` | fr | CC BY-SA 4.0 | 2,404: choice |
  | `trivia-api` | en | CC BY-NC 4.0 | 779: choice |
  | `wwtbm` | fr | none stated | 930: choice |
  | `wikidata` | fr, en | CC0 | 2,224 in each language: choice, true or false, estimate, timeline, 368 lists for *avoid the intruder* |
  | `pictures` | fr, en | CC0, the pictures at their own sites | 1,008 in each language: hidden picture, from 90 paintings to 180 Pokémon by subject |
  | `which-game` | fr, en | 0BSD, the pictures at Steam, the excerpts at Deezer | 306 in each language: 116 screenshots, 54 artworks, 69 logos, 65 musics and 2 sounds of 204 video games |
  | `game-shows` | fr, en | 0BSD | in French 86 lists, 29 groups of 12 items for *this one, that one or both* and 43 *chains of memory*; in English 10 groups and 17 chains |

  Three more packs hold the videos of the rounds of clips: `youtube-films`, `youtube-years` and
  `youtube-next`. The last one has 38 questions in each language: 15 on scenes of well-known films, and 23 on
  eleven free films of Blender.

  English has no *four hints* question yet, and only `wikidata` gives it *true or false*, *estimate* and
  *timeline*. In French, the last two also come from `pop-culture`, `decades`, `nature-science`, `conspiracy`
  and `warhammer`, and a few estimates from `le-tunnel`.
- **[D]** *Pokémon* is a theme of its own, made of riddles: the clue plays on the French name of a Pokémon,
  which is the answer. **[P]** One riddle per Pokémon, and a full round of *choose your risk* in every
  difficulty. In French only, since the puns do not translate.
- **[D]** *The 1990s* and *the 2000s* are two themes of their own, with the same eight
  [sub-themes](#sub-themes) each: series, films, adverts, brands, logos, games, toys and video games. **[P]**
  They ask about what people in France watched, bought and played in these years. Each sub-theme has 20
  questions at least, so that all are offered, in *choose your risk*, *true or false*, *four hints*, *estimate*
  and *timeline*, and each theme has a full round of each of them in every difficulty. *Logos* also has *hidden
  pictures*, from Wikimedia Commons. The adverts are only asked about in words: their sound still comes
  [from a folder](#9-question-packs). In French only, since slogans do not translate.
- **[D]** The statements of *Filon ou foutaise ?*, a game of the YouTube show *Le Tunnel*, are questions of our
  packs. Those on Warcraft are in *Warcraft*, a sub-theme of *video games*. **[P]** The others are in
  *Warhammer*. They are *true or false*, one question per statement kept, and the explanation gives the anecdote;
  the direct questions of *Le Maître du Tunnel* are `choice`, `estimate` for a number, or a statement, and the
  riddles are *four hints*. The show has two false statements for a true one:
  some are turned round, so that about half are true, at each level too. The wording is ours. Each question links
  to the moment of the video it comes from, even when its facts were corrected or completed. It stays
  `unverified` when only the show says so. The 12 items of *Warcraft, Warhammer or both* are a group of *this
  one, that one or both*, which has no sub-theme: they are in *the rest*.
- The *rising ladder* uses the `choice` questions: in French, of every level, 190 at level 5; in English, of
  levels 2 to 4 only.
- **[D]** *Geography* has a varied *true or false*, 250 statements at least, half of them true. **[P]** They
  are made from Wikidata, from 10 templates at least: capitals, cities, islands, areas, rivers, coasts,
  languages, currencies. A number is only compared with another one clearly apart; a value in dispute, or with
  several answers at the source, gives no statement; a false one is plausible, and its explanation gives the
  truth. Other themes have statements from Wikidata too.
- **[P]** The wrong choices of a capital are countries nearby, and the right choice of a question made from
  Wikidata is not recognised by its length.
- **[D]** *Geek culture* needs more questions, in every kind of round: it comes first when questions are
  added.
- **[D]** Nobody proofreads the questions one by one: mistakes are corrected after the games, from the flags.
  **[P]** Before that, an automatic check answers each one without seeing the expected answer, then compares;
  disagreements are checked against the source, and left out when still in doubt. It also proposes the missing
  accepted variants. `checked` questions went through it.
- **[D]** Sources: [OpenQuizzDB](https://www.openquizzdb.org) in French,
  [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) in both languages and
  [The Trivia API](https://the-trivia-api.com) in English. Licences, read on 2026-12-28:
  - OpenQuizzDB: CC BY-SA 4.0, same licence and attribution.
  - The Trivia API: CC BY-NC 4.0, attribution and **no commercial use**. Its French questions need a paid key.
    The repository holds a selection, not a copy. For a commercial event, switch the pack off or delete its
    folder.
  - Wikidata: CC0. Its facts also give the estimate and timeline questions, the
    [word lists](round-types.md#word-lists) of *categories*, and will give the places of *Where is it?*.
  - **[D]** The French questions of the [WWTBM dataset](https://huggingface.co/datasets/WWTBM/wwtbm) are used
    on the owner's decision, with attribution. Read on 2026-12-29: neither its page nor its files name a
    licence; [its article](https://arxiv.org/abs/2506.05991) calls it "an open-source resource" and does not
    say where the French questions come from. The pack says that no licence is stated. If its authors or the
    show's producers object, delete its folder. The automatic check corrected 26 answers and left out the
    questions that were wrong, doubtful, or true only on the day of the show.
  - The author of the first two packs agrees to any publication.

## 14. Out of scope

- **[P]** From the owner's design notes, replaced by the rules above: teams playing in turns, the race-style
  finale, the 500-point entry threshold, power tokens (the [bonus tokens](#bonus-tokens) aside), jokers (the
  lifelines of the rising ladder aside) and sabotages, perfect round bonus, and answers judged aloud by a
  host.
- **[P]** Player accounts, native phone apps, a public marketplace of packs.
