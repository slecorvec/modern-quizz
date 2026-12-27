# Specification

**Status: 1.0, validated by the owner on 2026-12-27.** Nothing is implemented yet. Two
marks keep the origin of each rule:

- **[D]** asked by the owner: only the owner changes it;
- **[P]** proposed, then accepted with the whole: an adjustment found necessary while
  building or testing is possible, and is reported in the pull request.

What is left to do outside the code is in [To prepare](#13-to-prepare). The catalogue of
round types is in [round-types.md](round-types.md), the study of existing projects in
[prior-art.md](prior-art.md).

## 1. Purpose

A quiz web app in the spirit of Kahoot, whose rounds borrow the mechanics of well-known TV
game shows, and where a player who knows nothing about a theme can still score. It is made
for fun: no commercial use, no prize, a high score at most.

- **[D]** No account to create, no app to install: a phone browser is enough.
- **[D]** Anyone joins by scanning a QR code that stays visible on the main screen at all
  times, during questions included.
- **[D]** Anyone can host it, like any usual open-source web app.
- **[D]** The repository is in English and holds the app, this specification and the question
  packs, answers included. Players could read the answers there: accepted risk.
- **[D]** The app is in French and English. The first packs are in French.

## 2. The two uses

| | **Live** (party with friends) | **Open** (company event) |
| --- | --- | --- |
| First use | 31 December 2026, up to 20 players | End of January 2027 |
| Players | All present at the same time | Unknown number, coming and going all day |
| Network | Often one shared wifi | 4G, no local network with the server |
| Pace | The same question for everybody | Each player at their own pace |
| Main screen | Question, media, scores, QR code | QR code, high scores |
| Teams, actions, catch-up | Yes, optional | No **[P]** |

- **[D]** Only an admin opens and closes a session.
- **[P]** Both uses share the same questions, scoring and player screens. Only the
  *conductor* differs: the session moves everybody forward together (Live), or each player
  has their own progress (Open).
- **[D]** Open: about 20 questions drawn from a larger pack for each player, and a high
  score. Nothing really prevents someone from playing twice; without a prize, it does not
  matter.

## 3. Roles and screens

| Screen | Used by | Content |
| --- | --- | --- |
| Main screen | TV or projector | QR code, question, media, timer, answers, ranking |
| Player | Phone | Join, answer, own score and rank, team actions |
| Admin | Computer or phone | Prepare, start, pause, skip, correct, stop |

- **[D]** The game runs by itself, and the admin can play too.
- **[P]** The admin's phone is therefore a player screen with an extra menu, which never
  shows an answer before the question closes.
- **[P]** The menu allows to pause, skip a question, adjust a score, remove or rename a
  player. After a question, a player whose typed answer was refused can tap "I was right";
  the admin accepts in one tap and the score is corrected.
- **[P]** The player screen shows the question too, so a player who cannot see the main
  screen can follow. In Live, sound and video play on the main screen only; in Open, they
  play on the phone.

## 4. Joining, leaving, coming back

- **[D]** A player can leave and come back without losing progress.
- **[P]** Joining asks for a nickname only.
- **[P]** The phone stores a random player key: reopening the page resumes the game. A short
  recovery code, always visible in the player's menu, covers a changed phone, a private
  browsing window or a cleared browser.
- **[D]** In Live, whoever arrives after the start plays alone, from zero.
- **[P]** Live: questions missed while away score zero.
- **[P]** Open: the player resumes at the first unanswered question. Quitting shows their
  current rank; the game stays resumable until the admin closes the session.
- **[P]** The server saves every accepted answer before acknowledging it: a server restart
  loses nothing.

## 5. Fair response time on an uneven network

**[D]** Response time counts, and a slow 4G connection must not cost points.

**[P]** The phone measures, the server checks:

1. **Load first.** The next question and its media are sent ahead of time, without the
   answer. In Live, the countdown starts once the phones are ready, or after a few seconds
   at most: one slow phone never blocks the room.
2. **Start together.** Each phone estimates its clock offset from the server with a few
   short exchanges; the server announces a start instant, and each phone displays the
   question at that instant.
3. **Measure on the phone.** Response time is the time between the actual display and the
   tap, both read on the phone. Network travel time is not in it.
4. **Check on the server.** The server caps the claimed time to what is possible given when
   it sent the start and received the answer, and refuses anything after the limit.
5. **Grace period.** An answer given in time but delivered late is accepted for a few more
   seconds; the phone resends until the server acknowledges.
6. **Let speed matter less than knowledge**: see [Scoring](#6-scoring).

Known limit: a player who modifies the page can lie about their time, within the bounds of
step 4. Accepted, since there is no prize.

## 6. Scoring

- **[D]** A correct answer is worth 100 points, plus a speed bonus of up to 50. **[P]** The
  bonus is full during the first two seconds, then decreases steadily until the limit.
- **[P]** *Choose your risk*: 50 points with two choices, 100 with four, 150 for a free
  answer; the speed bonus adds up to half of that value.
- **[D]** A wrong answer costs a few points. **[P]** 25 points; not answering costs nothing;
  a score never goes below zero.
- **[P]** Why 25: tapping at random among four choices still gains a little on average. The
  break-even point is 33; above it, a player who knows nothing would be better off not
  playing, against the rule below.
- **[D]** Everybody can score a little, even on an unknown theme. **[P]** How: the choice of
  risk, partial points (closest estimate, partly ordered timeline, hints that lower the
  prize; no penalty there), and themes that never come twice in a row.
- **[D]** The last round counts double: on or off, chosen by the admin.

## 7. Teams (Live, optional)

- **[D]** Teams are formed before the game starts. A player without a team plays alone.
- **[P]** Teams of 2 to 5. Teams and lone players share one ranking.
- **[D]** After each question, the team scores its best answer, lowered according to the
  number of wrong answers in the team. **[P]** Minus a quarter for each wrong answer, with a
  floor of one quarter. If nobody is right, the team loses 25 points once.
- Effect: four team-mates who tap four different choices get 25 to 37 points instead of
  100 to 150. Not answering when in doubt costs the team nothing.

### Actions

Actions are bought between two questions and apply to the next one.

| Action | Effect | Can be lost when |
| --- | --- | --- |
| **Double** | The team's gain is doubled | The team is wrong |
| **Steal** | Takes half of the target's gain | The team or the target is wrong |
| **Block** | Cancels the target's gain | The target is wrong anyway |

- **[D]** An action is a stake, paid with the team's own points, and its price rises at each
  use to discourage repetition.
- **[D]** The price depends on the rank: half price for the last team, full price for the
  first. Only a team ahead can be attacked, so the leader can only double.
- **[P]** Price = 50 × rank (1 for the first, down to 0.5 for the last) × repetition (1, then
  1.5, 2, 2.5…). The repetition count restarts at each round.
- **[P]** The stake is never given back, even after a correct answer.
- **[P]** A team suffers at most one attack per question. The price is shown before buying.
- **[P]** Only teams can act or be attacked, not lone players.

These rules were compared in a rough simulation (four uneven teams, 8 rounds of 6
questions, actions picked at random). The strongest team, acting on every question, wins
95 % of games when a flat stake is given back, 88 % when a rising one is, and 20 % with the
rules above: repetition does not pay. The values are a starting point, to adjust after real
games.

### Keeping the teams close

- **[D]** After each round, the last team gets an advantage. **[P]** It chooses the next
  theme among three and gets one free action. Without an answer after ten seconds, the app
  picks the theme.
- **[P]** Without teams, the last player chooses the theme. Players who arrived after the
  start are not counted as last.
- In the same simulation, this advantage is what brings the scores together; the actions
  alone do not.

## 8. Content and settings

- **[D]** Kinds of rounds: classic questions, music blind test, film clips with a line to
  guess, pictures from films, series and comics to recognise, and very short mini-games
  (for example a small sudoku in under a minute).
- **[D]** Before starting, the admin switches on or off: teams, last round doubled, each
  theme, each kind of round (video, blind test, pictures, mini-games…).
- **[P]** Also set: actions, difficulty, language, packs, number of rounds. By default 8
  rounds of 6 questions, about 40 minutes.
- **[P]** Only rounds that have enough content for the chosen settings are offered.
- **[P]** Mini-games are generated by the app (nothing to write), identical for all players
  of a session, and score by progress, not only when finished.
- **[P]** A film clip is fully loaded by the main screen before its round starts. If it
  cannot be played, the question is replaced and nobody loses points.

## 9. Question packs

- **[P]** A pack is a folder, or the same folder zipped: `pack.json` (title, author,
  licence), one question file per language (`questions.fr.json`, `questions.en.json`) with
  the same identifiers, and a `media/` folder shared by all languages. Translating a pack
  means adding one file.
- **[P]** JSON is the reference format, because a question holds lists (choices, hints,
  accepted answers, media). A JSON Schema in the repository documents and checks it. A CSV
  import, one file per question type, allows writing in a spreadsheet.
- **[P]** Each question carries: identifier, type, theme, sub-theme, difficulty (1 to 5),
  text, answer, accepted variants, explanation, source, origin, licence, review status.
- **[P]** Third-party questions live in their own pack, under their own licence: the
  repository's 0BSD licence does not cover them.
- **[D]** Music and film clips are **never** in the repository: the host adds them on the
  server. **[P]** The same goes for any copyrighted picture; freely licensed pictures can be
  in the repository, with their credit.
- **[P]** Shortcut for blind tests: drop sound files named `Artist - Title.mp3` in a folder,
  and the app builds the questions.
- For a company event, the organiser checks the rights first: see
  [prior-art.md](prior-art.md#music-and-film-clips).

## 10. Privacy and safety

- **[P]** Data kept: nickname, team, answers, times. No email, no IP address in the
  database, no tracker, no third-party request from the pages.
- **[P]** Session data are deleted automatically, 30 days after closing by default.
- **[P]** Admin access is protected by a secret set on the server. Answers are never sent to
  a phone before the question closes.

## 11. Technical orientations

- **[D]** Self-hosted, one server for both uses, behind the host's own domain name.
- **[D]** Installed with a simple Docker Compose file, from an image built by the CI.
- **[P]** One container image (amd64 and arm64), published on the GitHub registry; one port,
  one data folder, settings through environment variables. HTTPS comes from the host's reverse proxy;
  the documentation covers the usual ones, WebSocket included.
- **[P]** Own code rather than a fork: see [prior-art.md](prior-art.md).
- **[P]** TypeScript everywhere, real time over WebSocket, SQLite storage. No external
  service.
- **[D]** Target: 300 simultaneous players on a small home server (Intel N100 class).
  **[P]** The home connection's upload speed will limit before the processor does: media are
  compressed beforehand, never converted during a game, and loaded ahead of time.
- **[P]** Tests simulate slow, lossy and interrupted connections: fairness (section 5) and
  resuming (section 4) are checked by the CI, not only by hand.

## 12. Delivery steps

1. **Live, for 31 December 2026** (20 players), in this order, so that each stage leaves a
   playable game:
   1. joining, resuming, fair timing, settings, container image; *choose your risk* and
      *four hints*, whose questions already exist;
   2. simple teams;
   3. music blind test, hidden picture, estimate, timeline;
   4. **[D]** film clips and small sudoku;
   5. actions (section 7), only used in Live: switched off that evening if not tested enough.
2. **Open, for the end of January 2027**: own pace, high scores, load test with 300 players
   on 4G conditions, automatic deletion.
3. **Later**: other mini-games and round types, English packs.

## 13. To prepare

- **[D]** Music and film clips: chosen and prepared in a separate session. Rounds that need
  them can be built and tested with placeholder media.
- **[D]** Other pools of questions to look for, each with its licence.
- Questions of the "Opération Minuit" sources: their author agrees to any publication. They
  are still to be converted into packs. About 700 come from OpenQuizzDB: that agreement does
  not cover them, their licence (CC BY-SA 4.0, to confirm for the archive used) does.
- Freely licensed pictures for the hidden picture round.

## 14. Out of scope

- **[P]** From the "Opération Minuit" sources: teams playing in turns, the race-style finale,
  the 500-point entry threshold, power tokens, and answers judged aloud by a host. The rules
  above replace them.
- **[P]** Player accounts, native apps, a public marketplace of packs.
