# Specification

**Status: draft 0.1, work in progress.** Nothing is implemented yet. Each rule carries a
status:

- **[D]** decided by the owner;
- **[P]** proposed, applies unless the owner objects;
- **[Q*n*]** open: waits for the answer to question *n* in
  [Open questions](#13-open-questions).

The catalogue of round types is in [round-types.md](round-types.md), the study of existing
projects in [prior-art.md](prior-art.md).

## 1. Purpose

A quiz web app in the spirit of Kahoot, whose rounds borrow the mechanics of well-known TV
game shows, and where a player who knows nothing about a theme can still score.

- **[D]** No account to create, no app to install: a phone browser is enough.
- **[D]** Anyone joins by scanning a QR code that stays visible on the main screen at all
  times, during questions included.
- **[D]** The repository holds the app, this specification, and questions with their answers
  in an open, portable format (what is published exactly: [Q3]).

## 2. The two uses

| | **Live** (party with friends) | **Open** (company event) |
| --- | --- | --- |
| Players | All present at the same time | Unknown number, coming and going all day |
| Network | Often one shared wifi | 4G, no local network with the server |
| Pace | The same question for everybody | Each player at their own pace |
| Main screen | Question, media, scores, QR code | QR code, live leaderboard |
| Teams, attacks, catch-up | Yes, optional | No **[P]** |

- **[D]** Only an admin opens and closes a session.
- **[P]** Both uses share the same questions, scoring and player screens. Only the
  *conductor* differs: the session moves everybody forward together (Live), or each player
  has their own progress (Open).
- **[P]** Attacks and catch-up need everybody to be on the same question, so they exist in
  Live only.

## 3. Roles and screens

| Screen | Used by | Content |
| --- | --- | --- |
| Main screen | TV or projector | QR code, question, media, timer, answers, ranking |
| Player | Phone | Join, answer, own score and rank, team actions |
| Admin | Computer or phone | Prepare, start, pause, skip, correct, stop |

- **[P]** The player screen shows the question too, so a player who cannot see the main
  screen can follow. In Live, sound and video play on the main screen only; in Open, they
  play on the phone.
- **[P]** The admin can pause, skip or replace a question, accept a refused answer, adjust a
  score, and remove or rename a player.
- **[Q2]** Whether the admin also plays decides how automatic a Live session must be.

## 4. Joining, leaving, coming back

- **[D]** A player can leave and come back without losing progress.
- **[P]** Joining asks for a nickname only (and a team when there are teams).
- **[P]** The phone stores a random player key: reopening the page resumes the game. A short
  recovery code, always visible in the player's menu, covers a changed phone, a private
  browsing window or a cleared browser.
- **[P]** Live: questions missed while away score zero; joining late is allowed.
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
6. **Let speed matter less than knowledge.** See [Scoring](#6-scoring): small differences in
   time make small differences in points.

Known limit: a player who modifies the page can lie about their time, within the bounds of
step 4. Acceptable between friends; for a contest with a prize, see [Q7].

## 6. Scoring

- **[D]** Each question gives points; a ranking closes the game.
- **[P]** A correct answer is worth 100 points, plus a speed bonus of 0 to 50, full during
  the first two seconds, then decreasing steadily until the limit.
- **[P]** No negative points on questions, except when the player chose to take a risk.
- **[D]** Everybody can score a little, even on an unknown theme. **[P]** How:
  - *choose your risk*: the same question with 2 choices (few points), 4 choices (more) or a
    free answer (most);
  - *partial points*: closest estimate, partly ordered timeline, hints that lower the prize;
  - *no-knowledge rounds*: at least one round in four relies on observation, logic or speed;
  - *mixed themes*: the same theme never comes twice in a row.

## 7. Teams (Live, optional)

- **[D]** After each question, the team scores its best answer: the earliest correct one.
- **[Q4]** As stated, this rule can be broken: four team-mates each tapping a different
  choice are sure to win. A cost for wrong answers is needed.
- **[P]** Teams of 2 to 5, chosen when joining, balanced by the admin if needed.

### Actions on other teams

- **[D]** Steal points, double one's own next gain, or block another team's gain. Each
  action is paid with one's own points: it is an investment.
- **[Q5]** Paying in points favours the leading team, which contradicts the wish to keep the
  teams close. The price must depend on the rank.
- **[P]** Actions are bought between two questions, never during one. A team suffers at most
  one attack per question and two per round. The price is known before buying, a score never
  goes below zero.

### Keeping the teams close

- **[D]** After each round, the last team gets an advantage: it chooses the next theme, or
  wins a bonus action.
- **[P]** Both: it chooses the theme among three, and gets one free action.
- **[P]** The last round counts double, so that the game stays open until the end.

## 8. Content

- **[D]** Kinds of rounds: classic questions, music blind test, film clips with a line to
  guess, pictures from films, series and comics to recognise, and very short mini-games
  (for example a small sudoku in under a minute).
- **[D]** The admin sets the game before starting: video or not, music or not, teams or not.
- **[P]** Also set: themes, difficulty, length, and the packs in use. A round whose media
  are switched off is never drawn.
- **[P]** Mini-games are generated by the app (nothing to write), identical for all players
  of a session, and score by progress, not only when finished.

## 9. Question packs

- **[P]** A pack is a folder, or the same folder zipped: one `pack.json` (title, language,
  author, licence, questions) and a `media/` folder. A JSON Schema in the repository
  documents and checks the format.
- **[P]** JSON is the reference format, because a question holds lists (choices, hints,
  accepted answers, media). A CSV import, one file per question type, allows writing in a
  spreadsheet.
- **[P]** Each question carries: identifier, type, theme, sub-theme, difficulty (1 to 5),
  text, answer, accepted variants, explanation, source, origin, licence, review status.
- **[P]** Third-party questions live in their own pack, under their own licence: the
  repository's 0BSD licence does not cover them.
- **[P]** Music, film clips and copyrighted pictures are **never** committed: they stay in
  packs kept outside the repository and loaded on the server. For a company event, the
  organiser checks the rights first: see [prior-art.md](prior-art.md#music-and-film-clips).

## 10. Privacy and safety

- **[P]** Data kept: nickname, team, answers, times. No email, no IP address in the
  database, no tracker, no third-party request from the pages.
- **[P]** Session data are deleted automatically, 30 days after closing by default.
- **[P]** Admin access is protected by a secret set on the server. Answers are never sent to
  a phone before the question closes.

## 11. Technical orientations

- **[P]** One server process and one container image, one data folder: the same installation
  serves both uses, on a home server or a rented one.
- **[P]** Own code rather than a fork: see [prior-art.md](prior-art.md).
- **[P]** TypeScript everywhere, real time over WebSocket, SQLite storage. No external
  service.
- **[P]** Reachable over HTTPS on a public address, for 4G as for wifi.
- **[P]** Tests simulate slow, lossy and interrupted connections: fairness (section 5) and
  resuming (section 4) are checked by the CI, not only by hand.
- **[Q6]** The number of simultaneous players to support sets the load test.
- **[P]** Interface in French first, texts separated from the code so that other languages
  can follow.

## 12. Delivery steps

**[Q1]** The order depends on the date of the first real use.

1. Live game without teams: joining, resuming, fair timing, multiple choice, typed answers,
   pictures and sound.
2. Teams, actions, catch-up; progressive reveal, estimates and ordering rounds.
3. Open sessions.
4. Video and mini-games.

## 13. Open questions

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | Date of the first real use, number of players, duration | A reduced Live version first |
| 2 | Does the admin also play? | Fully automatic game, admin controls optional |
| 3 | Which questions are published in this public repository? | A demonstration pack only |
| 4 | Cost of a wrong answer in a team | Each wrong answer lowers the team's gain by a quarter |
| 5 | Price of actions, by rank | Half price for the last team, steal only from a team ahead |
| 6 | Hosting, and number of simultaneous players | One public server, tested with 300 players |
| 7 | Open use: is there a prize? how long is a game? | No prize, about 20 questions drawn from a larger pack |
| 8 | Which round types come first? | Two or four choices or free answer, blind test, hidden picture, estimate, timeline |

## 14. Out of scope

- **[P]** From the "Opération Minuit" sources: teams playing in turns, the race-style finale,
  the 500-point entry threshold, power tokens, and answers judged aloud by a host. The rules
  above replace them.
- **[P]** Player accounts, native apps, a public marketplace of packs.
