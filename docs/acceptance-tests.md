# Acceptance tests

What the application must do, case by case. This book is written from the
[specification](spec.md) only, never from the code, so that it can prove the code wrong. The
automated tests are built from it, and the owner uses it by hand before a real game.

**The rule:** a change of behaviour first changes the case here, then the test. The title of a
test starts with the identifier of its case, for example `[TEAM-03] ...`.

- **Identifier**: the prefix of the area, then a number. A number is never reused: a dropped case
  leaves a gap, a new one goes at the end of its table.
- **Spec**: where the rule comes from. S = [spec.md](spec.md), G = [game-flow.md](game-flow.md),
  R = [round-types.md](round-types.md), K = [pack-format.md](pack-format.md),
  I = [install.md](install.md), followed by the section.
- **Level**: the lowest level that really proves the case.

| Level | What runs |
| --- | --- |
| `unit` | Pure rules, or the engine with a fake clock |
| `network` | A real server and real sockets, with a simulated network |
| `e2e` | Real browsers: what a person sees and does |
| `ci` | The container job of the CI |
| `desktop` | The packaged desktop application, started by the CI on Windows, macOS and Linux |
| `manual` | A person, with real devices |

**In scope:** stage 1 of the [delivery steps](spec.md#12-delivery-steps), and the Live game with
*music blind test*, *film clips*, *year of a song*, *what happens next*, *hidden picture*, *which video game*,
*fun with flags*, *avoid the intruder*, *this one, that one or both*, *chain of memory*,
*choose your risk*, *true or false*,
*four hints*, *estimate*, *timeline*, *categories* and *rising ladder*,
the mini-games, *small sudoku* among them, the duels, the bonus tokens, the shared pot, the mystery star,
simple teams, and the actions. The [tier list](#tier-list) too.

**Out of scope:** the videos of games from Steam, Open mode.

Unless a case says otherwise, the default rules apply, the last round is not doubled, and a time
is counted from the moment the answers unlock. "At the limit" means sent exactly at the limit,
still in time. A network delay is a round trip. Results separated by commas, semicolons or "then"
follow the order of the situations.

## Setup

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SETUP-01 | Create a game from the home page, close the tab, reopen the home page, go back to the game | No password nor name asked. The home page offers the way back; the browser is still the admin | S3, G2 | e2e |
| SETUP-02 | Open the setup | 8 rounds, normal difficulty, 1 minute after each question, 2 minutes between two games. On: teams, actions, mini-games, duels, shared pot, mystery star, last round doubled, music and sounds, pictures, videos, and these in the other rounds too, every kind of round (*film clips*, *year of a song* and *what happens next* included) but the *rising ladder*. Off: bonus tokens. *Small sudoku* is not among the kinds; *fun with flags* and *categories* are said to have no theme. All these options, each theme, each kind (under the name of its show) and the packs can be set, and the question language if the packs offer several. The packs are folded in one line, which says how many are on; unfolded, each shows its licence and its source's attribution | S6, S8 | e2e |
| SETUP-03 | Duration of one round of each kind | *Choose your risk* 782 s, *true or false* 833 s, *four hints* 485 s, *estimate* and *year of a song* 536.75 s, *timeline* 515 s, *sudoku* 452 s, *rising ladder* 1,523 s, *music blind test* 945.5 s, *film clips* 641 s, *which video game* 812 s, *what happens next* 638 s, *hidden picture* 470 s, *fun with flags* 722 s, *avoid the intruder* 618.5 s, *this one, that one or both* 680 s, *chain of memory* 250.5, 263, 275.5 s in easy, normal, hard. Four, two and two rounds of the first three: 5,764 s, about 96 minutes; with breaks of 10 and 15 s, 1,924 s, about 32 minutes | G2 | unit |
| SETUP-04 | Keep only *true or false*, no mini-games nor mystery star; go from 8 to 4 rounds | The duration shown changes at once, from about 1 h 51 to about 56 minutes | G2 | e2e |
| SETUP-05 | Draw questions in easy, normal, hard | Only levels 1 and 2; 1 to 3; 3 to 5 | S8 | unit |
| SETUP-06 | Switch off one kind, one theme and one pack; leave another kind without questions; draw whole games | None of the four ever appears, in the rounds or the themes offered | S8 | unit |
| SETUP-07 | Switch off every kind; every theme listed (adverts are listed only with a folder that has some); in English, the only pack with English questions | The game cannot start and the screen says why, although *categories* needs no question | S8 | e2e |
| SETUP-08 | Play two games on one server | Two different four-letter codes; players, questions and scores never mix | S11 | network |
| SETUP-09 | First visit to the site | The two modes, of the same size: the quiz, which opens the setup, and the tier list, which opens its page; then one field to join with a code | S1, G2 | e2e |
| SETUP-10 | Ask the server for 20 rounds, then 21 | Created, then refused | S8 | network |
| SETUP-11 | Create a game with a browser that refuses to keep data | It says why it cannot; no game is created | G2 | e2e |
| SETUP-12 | With the packs of the repository, choose French questions, then English; play until every kind has come | All questions are in the language chosen, whatever the language of each device | S8, G3 | unit |
| SETUP-13 | Create a game with the settings of an older setup page: *sudoku* as the only kind, no theme, no pack, nothing about mini-games | It starts, with a round of sudokus as before | S8 | e2e |
| SETUP-14 | Open the setup with every pack of the repository, in a window of 1600 × 760, in French and English | The whole page is visible without scrolling, line of the packs and sources included. Folded, this line says how many packs are on and shows none | G2 | e2e |
| SETUP-15 | Unfold the line of the packs, on a computer and on a phone | The duration is at the top, on the line of the number of rounds. The attribution of each source comes last, with the date its questions were extracted; a pack without attribution has no line there | S9, G2 | e2e |
| SETUP-16 | Open the setup. In *true or false*, add a question, take two away; switch the kind off, then on; tap *short*, *long*, *medium*. Start a game of *true or false* alone with 3 questions | At first, *One round = one theme* is off, the adaptive difficulty on. Each kind switched on has its number of questions, 10 for *true or false*; the *rising ladder* and the *chain of memory* have none to set. The number changes, and the duration with it; a kind switched off shows none, and finds it again. The shortcuts set every number: 5, 15, 10 for *true or false*. The round has 3 questions | S8, G2 | e2e |
| SETUP-17 | On the setup page, put the mouse on an option, a difficulty, a kind of round, a theme and a pack; reach some with the keyboard, then press Escape; tap one on a phone; check the box at the edges of a screen of 320 px | A box explains each one (the rule, for a kind) and is the control's description for a screen reader. It goes away with the mouse, the focus or Escape. The tap switches the option at once, and no box opens. The box never leaves the screen, even once the page has moved, nor blocks a click on the next element | G2 | e2e |
| SETUP-18 | Ask the server for a game with 1, 20 questions of *true or false*; 0, 21, 1.5; a number for the *rising ladder*; no number | Created twice; refused four times; created | S8 | network |
| SETUP-19 | Duration of a round of 5 questions of *true or false*, then of *four hints* when only *true or false* was changed | 480.5 s (128 + 5 × 70.5), then 485 s. That of a *rising ladder* never changes | G2 | unit |
| SETUP-20 | Numbers of the three shortcuts with the default rules, then with a rules file giving *true or false* 16 questions and *four hints* 1 | For *choose your risk*, *true or false*, *four hints*, *estimate*, *timeline*, *blind test*, *sudoku*, *hidden picture*, *which video game*, *fun with flags*, *categories*, *avoid the intruder*, *this one, that one or both*, *film clips*, *year of a song*, *what happens next*, in this order: short 4, 5, 2, 3, 2, 5, 2, 2, 4, 4, 1, 3, 4, 3, 3, 3; medium 8, 10, 4, 5, 4, 10, 3, 4, 8, 8, 2, 6, 8, 6, 5, 5; long 12, 15, 6, 8, 6, 15, 5, 6, 12, 12, 3, 9, 12, 9, 8, 8. None for the *rising ladder* nor the *chain of memory*. Then 8, 16, 20 for *true or false*, and 1, 1, 2 for *four hints* | S8 | unit |
| SETUP-21 | Number of questions of a whole game. Plenty of questions: 4 rounds of *true or false* in short, medium, long; 2 rounds of *true or false* and *four hints*; 1 round of the same two; 3 rounds of the *rising ladder* and *true or false*. Only 12 questions of *true or false* left: 4 rounds, then 3, drawing from every theme, then of one theme each. Enough *true or false* left for one round: 4 rounds of it and *four hints*. *This one, that one or both* with three groups of 12 questions in two themes: 3 rounds; 4 rounds; 2 rounds with *chain of memory*. Groups of 4: 4 rounds with *true or false* | 20, 40, 60; 14; about 7; 35. About 12 each time. About 22: *four hints* replaces the round that lacks questions. 24; about 24, since a group is played once; 9, a chain counting for one. About 34, since only one round is short. "About" is said only, and always, when the draw or a lack of questions can change the number | S8 | unit |
| SETUP-22 | Play whole games with the packs of the repository: every kind, one or some; 1, 3, 8, 20 rounds; the three shortcuts; rounds drawing from every theme, and from one | A number announced as exact is the number of questions asked. It is never exact with a round of *what happens next* or *which video game*: several questions can share a video or a game, which comes once | S8 | unit |
| SETUP-23 | See *short*, *medium* and *long* on the setup page, in French and English, before touching anything; then keep two kinds and two rounds; one round and one theme; no theme | Each button has its number of questions before any tap, approximate since there are more kinds than rounds. All three follow at once, with an "≈" when the draw of the kinds decides. Without a question to ask, no number is shown | S8, G2 | e2e |
| SETUP-24 | Ask the server for breaks of 5, 45, 300 s; 4, 301, 7.5 s; none given | Created; refused; created | S8 | network |
| SETUP-25 | On the setup page, shorten the break after each question, then lengthen the one between two games, up to the last step; play one question | Each tap moves one step and changes the duration; at a last step, the button is disabled. The reveal lasts the time chosen | S8, G2 | e2e |

## Tier list

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| DEBATE-01 | From the home page, open the tier list; then open its old address, `/debate`; look for it in the setup | A character to rank at once, without a popup, and a QR code. No game is created. A button opens the rules: two points, the whole character counts, and those whose power is absolute, without a ceiling or too abstract are banned. The old address leads to the same page. The setup does not speak of it | S1, S2 | e2e |
| DEBATE-02 | Rank cards in a tier, move one to another tier, set aside one of the board, then the one of the pile, with others in reserve then without; do the same without any card left | Each card is in one place only, at the end of its tier; the pile only moves when its card is used. Somebody from the reserve takes the place of each one set aside. Nothing happens without a card | S2 | unit |
| DEBATE-03 | Blind: fill nine places, one of them twice; swap with the free place, then two others, then once more | A taken place refuses. Two swaps, not three. The last card fills the last place | S2 | unit |
| DEBATE-04 | A tournament of eight: play every fight, then once more; with 12, 2, 1 and no character for a size of eight | Four fights, two, one, each between the winners of the round before, in the order of the bracket, then a champion; nothing more happens. Eight, two and one enter; with nobody, nothing | S2 | unit |
| DEBATE-05 | Tier list: place by tapping, move by tapping then by dragging, drag the card on show, tap the empty part of a row, undo, set aside; change the question, then the way to rank, and undo; at the end of the pile, set aside a card of the board | Each action does what it says. Undo brings the board back, and leaves the question | S2 | e2e |
| DEBATE-06 | Blind: with a swap, drop the card on a taken place, set it aside while another one is chosen, fill the ten places, reload the page; then a tournament of four, reloaded in the middle | The drop changes nothing; only the card on show leaves. The screen says that the top 10 is full, with nothing left to set aside. The board is found again. The bracket shows each winner in the next round, is found again, and ends with the champion | S2 | e2e |
| DEBATE-07 | Add characters: with and without a work, an empty line, a name already in the list, the same name twice | One card for each new name | S2 | unit |
| DEBATE-08 | Open a board kept by the browser: as it was, after two characters left the list, damaged, a tournament that lost one of its characters, one kept by the version of the debate | The same board; the same one without them; a new one; a new one; the tier list and the blind ranking as they were, a new tournament | S2 | unit |
| DEBATE-09 | Apply the choice of the characters without a change; then switch every kind off and add two characters, one of them written as HTML; undo, make the change again, rank both, then reload | Without a change, the board stays. Undo brings the old one back. Then only these two come, the second one as typed, and the button of the characters says 2. Then the screen says that no character is left. The reload finds them again | S2, S10 | e2e |
| DEBATE-10 | Read the list of characters | No name twice, ten characters of each kind or more, each in one of the genres of its kind, from three genres per kind and two characters per genre, a picture for most of them, all on Wikimedia, whose address leads to the page of its file | S2, S9 | unit |
| DEBATE-11 | Look at twelve characters with the site of the pictures, then without it | A picture and a link to its source, or initials; initials for all of them without the site | S2, S9 | e2e |
| DEBATE-12 | The rules, the choice of the characters and the three ways to rank, with cards, tournaments of 32 included, and the phone of a voter in each, at 320, 768, 1920 and 3840 px, light and dark, in French and in English | Nothing overflows sideways, no text is cut, no contrast below AA. A long question may end with an ellipsis | S2 | e2e |
| DEBATE-13 | Add characters, two of them already in the list, one by its English name; start a duel, rename a fighter, undo; change the language with a question of the app, then with one typed | Those two do not come twice. Undo brings back the duel, its champion and the list of that time. The question of the app follows the language, the one typed stays | S2 | e2e |
| DEBATE-14 | Change of card while the site of the pictures does not answer; then open the page while its file cannot be loaded | Never the picture of the card before. A sentence says that the server does not answer | S2, S9 | e2e |
| TIER-01 | Move a card of a tier before another one of it, to its end, and by one place to each side; from another tier, between two cards; choose its own tier without a place | The order is the one asked for; at an end, one more step changes nothing, and nor does its own tier. The card is nowhere else | S2 | unit |
| TIER-02 | Thirty characters, twenty to sort: rank five, ask for ten, then for thirty, then for three | Ten in all, then thirty, the five ranked ones where they were; then these five only, and nothing left to rank | S2 | unit |
| TIER-03 | Tournament: set aside a fighter of the first round, then one that has won, then with nobody in reserve | The first one is replaced; the others stay | S2 | unit |
| TIER-04 | Tournament: a fight won by 3 votes to 1, one placed by the host without a vote | 75 and 25 for the first one, nothing for the second | S2 | unit |
| TIER-05 | Drag a card before another one of its tier, to the right half of the last one, to the empty end of the row; move it with the two buttons, tap the letter of its own tier; reload | The order follows each time, the letter changes nothing, and the order is found again | S2 | e2e |
| TIER-06 | Change the number of characters to sort, in the tier list with cards already ranked, then in the duel; undo | The cards stay, and the count left follows. The bracket has the size asked for; undo brings the former one back | S2 | e2e |
| TIER-07 | Choose the characters by genre: switch one off, then its whole kind, then one genre alone of it | The kind is ticked, half ticked or not; the numbers follow, on the kind, in the dialog and on the button. Only characters of what is on come | S2 | e2e |
| TIER-08 | A tournament of 32 with its bracket, at 1920 × 1080 then 1440 × 900; the same on a phone | The bracket, the fight and the QR code without scrolling at 1920 × 1080; on the laptop no name below 11 px. On the phone, the fights as a list | S2 | e2e |
| TIER-09 | Two phones join, one by the address of the QR code, one by the home page with the code in lower case; both vote for a tier, one changes its mind | The phones show the character and its work, without a picture, and ask nothing from another site. The main screen says 0 of 2, 1 of 2, then that everybody has voted, never the votes before the end. The last choice counts; the character goes to its tier, the phones show the next one, and the main screen says what the votes were | S2 | e2e |
| TIER-10 | Votes in the duel; a fight where the host picks the winner after two votes of three, then one without a vote; then blind with one place taken | The winner goes on, with the percentages in the bracket, those of the two votes included, and none without a vote. Only the nine free places are offered; the character goes to the one chosen | S2 | e2e |
| TIER-11 | Two votes that differ; then the host places by hand; then a tie that a changed vote ends | The main screen says that it is a tie, with the votes; nothing moves. The host's choice stands. The new majority places the character | S2 | e2e |
| TIER-12 | The countdown at 1 minute, past its end, then at none | It goes down on both screens, without a sound nor an animation; at its end, nothing moves and one can still vote. With none, it is not there | S2 | e2e |
| TIER-13 | One of three has not voted: the host closes the vote; then one of two voters leaves, the other one having voted | The votes given decide. The one who left is not waited for | S2 | unit |
| TIER-14 | All have voted: a vote changes one second before the end of the three; a phone arrives meanwhile; a phone comes back with its key | The three seconds start again; the newcomer is waited for; the phone that comes back is the same voter, with its vote | S2 | unit |
| TIER-15 | The server restarts during a vote; then two main screens of different browsers ask for one code | The main screen opens it again under the same code, and the phone comes back alone and votes. The second one is refused | S2 | e2e |
| TIER-16 | From a phone: propose a character, close the vote, vote for a tier that does not exist, a taken place, the character before, twice. From a main screen: a picture, a proposal too long | Ignored, and it has one vote. Refused. No message to a phone says what the others have voted | S2, S10 | network |
| TIER-17 | Open more votes than one address, then than the server, allows, and more participants than a vote takes; once a main screen has left; once everybody has | Refused; the place of a vote without a main screen is given; a vote with nobody is forgotten | S10 | unit |
| TIER-18 | Drag the card on show while the votes place it, drop it on another tier; the same blind, on another place | The card dropped is the one that was dragged: it moves to that tier. Blind, nothing moves. The next card stays on show | S2 | e2e |
| TIER-19 | One of two has voted: the main screen reloads, then the phone | The vote is still counted, and the phone shows its choice; the second vote places the character | S2 | e2e |
| TIER-20 | Open the tier list in a second tab of the browser during a vote; place a card there; come back to the first one | The first tab says that the ranking has gone to the other one, and nothing moves there. Its button brings the ranking back as the second one left it | S2 | e2e |
| TIER-21 | In a duel, everybody has voted for one fighter; the host picks the other one just as the votes end, before the main screen knows it | The fighter of the host goes on, with the percentages of the votes | S2 | e2e |

## Lobby

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LOBBY-01 | A phone opens the address of the QR code and enters a nickname | The code is already filled in, no account is asked. The nickname appears on the main screen without reloading | S1, G2 | e2e |
| LOBBY-02 | Read the QR code of the main screen | It holds `PUBLIC_URL` and the game code; without `PUBLIC_URL`, the address the main screen was opened with | S11, I | e2e |
| LOBBY-03 | Nicknames of 1, 16, 17 characters, empty, of spaces, of invisible characters; "LEA" when "Léa" is in the game | 1 and 16 are accepted, the others refused, "LEA" as already taken | G2, G6 | unit |
| LOBBY-04 | On a phone, enter a taken nickname, then a free one | A clear message, the form stays usable, the second try joins | G6 | e2e |
| LOBBY-05 | At the same instant, two phones send the same nickname; later, two ask for the last place of a team | One succeeds, the other is refused, each time. Never two players with the same name, nor six in a team | S4, G2 | network |
| LOBBY-06 | Enter an unknown game code, the code of a closed game, a wrong recovery code | A clear message each time; no player is created or taken over | S2, S4, S11 | e2e |
| LOBBY-07 | Start with no player, then with one | Impossible with none. With one, the game can be played to the podium | G2 | unit |
| LOBBY-08 | On the home page, join with a game code in lower case, then with an unknown one | The nickname is asked for that game. Then a clear message, with the way back to the home page | G2, S11 | e2e |
| LOBBY-09 | A game has 300 players; one more joins | Refused as full; nobody leaves | S11 | unit |

## Teams

"Four choices" is worth 100 points, 150 with the full speed bonus. The share of a team is its best
answer × (1 − 0.25 × wrong answers), one quarter at least, rounded once.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TEAM-01 | A player creates a team, a second one joins it from their phone | The main screen and all phones show the team with both names, live | G2 | e2e |
| TEAM-02 | Team names of 1, 16, 17 characters, empty, "Les Bleus" when "les bleus" exists, "Zèbres" when "ZEBRES" does | 1 and 16 are accepted, the others refused | G2, G6 | unit |
| TEAM-03 | A team of four gets a fifth member; a sixth tries; the admin moves somebody there | The fifth is in. Both others are refused and nobody changes place | G2 | unit |
| TEAM-04 | Before the start, a member joins another team. After it, try to create, join or change a team | They are in the new team only. After the start everything is refused, for the admin too | S7, G2 | unit |
| TEAM-05 | In the lobby, the admin moves a player to another team | The main screen and the player's phone show it | G2 | e2e |
| TEAM-06 | Start with two full teams, a team of one, and a player without a team | One ranking of four lines, sorted by score. The team of one plays alone, under the member's nickname. Members are not ranked one by one | S7, G2 | unit |
| TEAM-07 | Ten teams in the lobby | Each has a colour and a symbol; no two teams have the same pair | G2 | unit |
| TEAM-08 | Nobody wrong: one member right with four choices at 2 s, the others silent or *Pass*. Then one right with two choices at 2 s (75), one typed right at the limit (150) | 150 both times: the best answer counts, not the first nor the sum | S7 | unit |
| TEAM-09 | Four choices at 2 s: one right and one wrong; one right and two wrong | 113 (112.5 rounded), then 75 | S7 | unit |
| TEAM-10 | Four members tap the four choices, the right one at 2 s, then at the limit. Then a team of five: one typed answer right at 2 s, four wrong | 38 (150 × 0.25 = 37.5), 25, 56 (225 × 0.25 = 56.25) | S7 | unit |
| TEAM-11 | Three members wrong, nobody right; the team has 100 points, then 10 | It loses 25 once: 75. Then 0 | S7 | unit |
| TEAM-12 | One close typed answer at the limit (112.5), with one member wrong, then two | 84 (84.375), then 56 (56.25), not 57: the member's points are not rounded first. A close answer is not a wrong one | S7, R | unit |
| TEAM-13 | *Four hints*: one member right at the first hint, one wrong. Then two wrong, nobody right | 75, then 0: no loss in this round | S7 | unit |
| TEAM-14 | Last round doubled: four members tap the four choices, the right one at 2 s. Then one wrong, nobody right | 75 (37.5 × 2, rounded once), then −50 | S6, S7 | unit |
| TEAM-15 | Every member of a team is disconnected during a question | The team scores 0, without a loss, and stays in the ranking with its score | G6 | unit |
| TEAM-16 | Two browsers in one team answer, one right then one wrong, in *choose your risk* and in *true or false* | At the reveal, each phone shows its own answer, and the team's points, score and rank. The second says wrong in *choose your risk*, right in *true or false*, like the team's answer | G1, S7 | e2e |
| TEAM-17 | In the lobby, the admin renames a team, then gives it a taken name | The new name shows on the main screen and the phones. The taken one is refused | G2, G6 | e2e |
| TEAM-18 | In the lobby, the only member of a team leaves it, or is removed by the admin. Another team is created; a phone that still shows the old one joins it | The empty team is gone, its name is free, and no two teams look the same. The late tap does nothing | G2 | unit |
| TEAM-19 | In a team of four, in each kind of round: Ana answers, Bob passes, Cleo and Dan do nothing. Then Cleo answers; then the reveal | Cleo, Dan, a lone player and the other team are sent nothing of it. Ana and Bob see each other's answer in clear, *passed*, and two others waiting; then Cleo's answer. In a timeline, a sudoku, *avoid the intruder*, *chain of memory* and *categories*, only the existence of an answer is sent. Nothing any more at the reveal | S7, G3 | unit |
| TEAM-20 | Record what the server sends when Bob answers after his team-mate Ana; Cleo, of the same team, has not answered; another team and a lone player have | Ana is sent Bob's answer; Cleo, the other team and the lone player nothing | S7, G3 | network |
| TEAM-21 | On the phones of a team of three, the first answers, the second passes, the third answers | The first phone shows its own answer and *waiting* twice, then *passed*, live. The third shows nothing of the others before it has answered. The words are in the phone's language | S7, G3 | e2e |
| TEAM-30 | One team and two lone players; the team is first, second, then last, at three round rankings | The last lone player chooses the theme and has the actions again, twice; then the team does, as one player | S7 | unit |
| TEAM-31 | At a round ranking, only the first, which had the actions again, is connected, alone or with somebody who arrived after the start. Then only the second of three. Then a single player, and a single team, alone in the game | Nobody is last: the theme is drawn at once, nobody has the actions again or is told to choose. Then the second is the last. Then the player and the team choose | S7 | unit |
| TEAM-32 | A player alone in a game of two rounds, at the round ranking | Their phone asks for the next theme, without saying that they are last | S7 | e2e |

## Actions

Unless a case says otherwise: three teams of two members, first Reds, then Blues, then Greens. A number in
brackets after a name is the score before the question. "Right" is a right answer with four choices at the
limit, 100 points. A team not mentioned does not answer. An action is used during a reveal, for the next
question. It costs nothing, whatever the rank. "Again": those that the last side of a ranking has once more.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| ACTION-01 | *Double*, from a team with 200: right; wrong; silent; one member right and one wrong (75) | 400; 175 (no loss is doubled); 200; 350 (200 + 75 + 75) | S7 | unit |
| ACTION-02 | Blues (200) *steal* from Reds (300): both right; Blues wrong, Reds right; Blues right, Reds wrong; Blues right, Reds silent; Blues silent, Reds right | Blues 350, Reds 350; Blues 175, Reds 400; Blues 300, Reds 275; Blues 300, Reds 300; Blues 200, Reds 400 | S7 | unit |
| ACTION-03 | Blues (200) *block* Reds (300): both right; Blues silent, Reds right; Blues right, Reds wrong; Blues wrong, Reds right | Blues 300, Reds 300; Blues 200, Reds 300; Blues 300, Reds 275; Blues 175, Reds 300 | S7 | unit |
| ACTION-04 | Reds (300) double, Greens (100) steal from them, all right. Then *block* instead of *steal* | Reds 400 (300 + 200 − 100), Greens 300 (100 + 100 + 100). Then Reds 300, Greens 200 | S7 | unit |
| ACTION-05 | Greens (100) steal from Blues (200), who steal from Reds (300), all right. Then Greens block Blues instead | Reds 350, Blues 300 (200 + 100 + 50 − 50), Greens 250: half of 100 is stolen, not half of 150. Then Reds 350, Blues 250, Greens 200: Blues lose their own gain, not what they steal | S7 | unit |
| ACTION-06 | A thief is right; the target gains 75 (one wrong member), then 38 | The thief wins and the target loses 38 (37.5 rounded), then 19 | S7 | unit |
| ACTION-07 | Last round doubled: Reds double, Blues steal from them, both right | Reds' own gain is 200, 400 once doubled; Blues steal 200 and have 200 of their own. | S6, S7 | unit |
| ACTION-10 | A lone player is ahead of all teams, another between two teams: targets | They count like teams: each side can attack all those ahead | S7 | unit |
| ACTION-11 | Targets offered to each team, Blues and Greens having the same score, Blues quicker on average. Attack a team behind, itself, an unknown one | None for Reds, who can still double; Reds for Blues; Reds and Blues for Greens. The three attacks are refused | S7 | unit |
| ACTION-12 | A team with 0 points uses *double*, and is right; the first and the second use *double* too, and are silent | Every side can, and no score changes before the reveal. The first team has 200, the two others what they had | S7 | unit |
| ACTION-13 | Two members of a team tap two different actions. Then one, having used one, tries another | Only the first tap applies | S7 | unit |
| ACTION-14 | Blues attack Reds; Greens try to steal from Reds, then from Blues | The second attack on Reds is refused with a message. The third is accepted | S7 | unit |
| ACTION-15 | Try to act in the lobby, the intro, the reading, the question, the ranking and the last reveal of the game | Nothing is offered, everything is refused. At the last reveal of any other round, the action is accepted for the first question of the next round | S7, G6 | unit |
| ACTION-16 | A game of a single player; of a single team; with actions switched off at setup, with two teams and lone players, then without teams; one where removals have left a single team, which had the actions again | No action is offered; everything is refused | S7, S8, G2 | unit |
| ACTION-17 | Blues attack Reds. Read all that the server sends to every other screen, main screen included, until the reveal | No score changes; nothing tells who has acted, what, or against whom. Both Blues' phones show the action, its target and the nickname of who tapped | S7 | network |
| ACTION-18 | *Skip* during a question for which actions were used, right answers already given. Then *Skip* at its reveal, once *double* and *steal* have moved points, also for a team left at 0 by a loss and a target that had only 40 points before the question | All scores are those before the question. The cancelled actions can be used again | S7, G4 | unit |
| ACTION-19 | *Skip* at the reveal, after actions were used for the next question | They still apply to the next question | S7, G4 | unit |
| ACTION-20 | *Stop* during a question for which an action was used | The podium shows the scores before the question; no phone announces the action any more | S7 | unit |
| ACTION-21 | Restart the server during a reveal, after an action was used; during a question for which one was used; during a ranking | The action, saved at once, is kept, applies to the next question and cannot be used twice. It is cancelled, and can be used again. The last team still has its actions again | S7, G6 | unit |
| ACTION-24 | A round ends: with teams, the phones of the last one connected; with a lone player behind it; with all the phones of the last team disconnected | Only the last team has the actions again; only the lone player; the team just above | S7 | unit |
| ACTION-25 | The last team of the first ranking uses *double* at the second reveal of the second round, then again at the third, then tries once more. It attacks a team behind | Its phones say that each action can be used twice; after the first *double*, once, the two others still twice; then it is already used, and refused. An attack on a team behind is refused, as for anybody | S7 | unit |
| ACTION-26 | The actions again are not used before the next ranking, where another team is last. That one uses *double* on a question skipped before, then after the reveal. In another game, the last team uses *double* at the last reveal of a round, has its actions again at the ranking, then the question is skipped | They are lost: each action of the first team can be used once; each one of the other team twice. *Double* can again be used twice. Twice too in the other game, not three times | S7 | unit |
| ACTION-27 | After a team used an action, the admin takes all its points, or puts its target behind it | The action still applies: the team has twice the gain of the question, or half the gain of the target | S7 | unit |
| ACTION-28 | The admin removes the member who used an action; one by one, all the members of a team that has used one; all those of a team under attack; those of a target during the reveal that shows the attack | The rest of the team still sees who did. The action no longer applies, and nothing breaks at the reveal. The attacker can use the same action again, or another, during the same reveal. The attack is no longer shown, and the reveal goes on, *Skip* included | G6 | unit |
| ACTION-29 | Use *double* on a phone, *steal* on a second one after choosing the target; both teams answer | Before, each phone shows what each action does and how many times it can be used, never a price; after, the whole team sees it. At the reveal, the main screen tells who did what to whom and the points moved; each phone shows its team's change of score; the scores match | S7, G3 | e2e |
| ACTION-30 | A phone whose team has 0 points; the leader's phone; a phone that attacks a team already attacked. Then nobody answers | It can use the three. No attack can be tapped: nobody is ahead. A message says that the team is already under attack, and another action can be used. The main screen tells that both attacks were lost | S7 | e2e |
| ACTION-37 | During the reveal, a double tap on *Steal*, the second one landing on a target; then a tap on the target | Nothing is used, and the target is asked. Then the action is used | G3 | e2e |
| ACTION-31 | At setup, switch teams off, then on. Create a game with actions off | Actions are on, can be switched off, and are still offered without teams. Once off, the phones offer none | S8 | e2e |
| ACTION-32 | Reds use *double* at the last reveal of a round. At the first one of the next round, the last team blocks Reds, who answer right | Reds' phones show their action during the ranking and the intro. At the ranking, the last team is told that it has its actions again. Each is then shown as usable twice; once *block* is used, once. The main screen tells the points blocked | S7, G1 | e2e |
| ACTION-33 | At the same instant, two members tap; two teams attack the same one | The team uses one action. One attack is accepted, the other refused | S7 | network |
| ACTION-34 | An attack is tapped, but the admin's correction has just put the target behind | Refused with a message; nothing is used up | S7 | unit |
| ACTION-35 | A rules file with another share stolen; with more than the whole gain. Then with `price`, `last`, `step` and `growth`, from older versions, a step of 0 included; then with an unknown name | It is applied. The server refuses to start and names the value. It starts, and the actions are free. It refuses to start | S6 | unit |
| ACTION-36 | Open a game saved during a reveal by the version before the actions | It goes on with its players, teams and scores, without any action | S7, G6 | unit |
| ACTION-38 | Without teams: Ana (300), Bob (200), Cleo (100). Bob steals from Ana, Cleo blocks Bob, all right; Ana then doubles. In other games, a wrong thief, a wrong target | Ana 350, Bob 250 (200 + 100 + 50 − 100), Cleo 200. Each phone shows its own change. Ana's *double* is applied. An attack is lost as between teams | S7 | unit |
| ACTION-39 | One team (300), two lone players, Lou (200) and Max (100). Lou steals from the team, Max blocks Lou; then the team, now second, attacks Lou; a member taps after another | Everybody is offered an action; a lone player is named by their nickname, without a badge. The attacks apply both ways; the team's first tap decides | S7 | unit |
| ACTION-40 | 40 lone players with different scores: targets of the 2nd, the 31st and the last; the last attacks the first | 1, 30, 30: those just ahead, the best first. The attack is refused; one on a target offered is accepted | S7 | unit |
| ACTION-41 | Without teams, after Bob has attacked Ana: *Skip* during the question, then at the reveal; restart the server during the reveal; remove Bob; remove Ana | The scores come back. The restart keeps the action. Without who used it it no longer applies; without the target it is given back, and Bob can act again | S7, G4, G6 | unit |
| ACTION-42 | Without teams, a round ends. The last player, at 0 points, uses *double* at the next reveal, on a question then skipped, and again | Only they have the actions again. It does not prevent using the same one a second time later, and is given back by *Skip* | S7 | unit |
| ACTION-43 | One team and two lone players, the second at 0 points: see each phone at the reveal, then a lone player acts against the team | Right after the result, *Actions against the other players*, on every phone. The one at 0 points can act too. The lone player sees what was used, then at the next reveal what it did and their change of score; the team's phones see that they were attacked | S7, G3 | e2e |
| ACTION-44 | 40 lone players at different scores: the last one opens the list of targets, at 320, 768, 1920 px. Then nine of them use *double*, one of whom answers nothing | 30 targets, each at least 48 px high; nothing sticks out. The main screen tells the eight actions that moved the most points, and that there is one more | S7, G3, S12 | e2e |
| ACTION-45 | Open a game saved during a reveal by the version where only teams could act: two teams and a lone player, one attack used, that version's single free action for one of the teams | The attack applies and counts as used, the team has the three actions again, the lone player can act | S7, G6 | unit |
| ACTION-46 | 40 lone players all use *double*: what a phone receives at the reveal; who is told of an action, alone, then in a team | A phone gets only the actions that concern it. Only the side that acts is told | S7, S11 | unit |
| ACTION-47 | Blues, second, use *steal*; see the next question, the next round where they are still second, and the last. Greens use *steal* too. A member of Blues sends *steal* all the same. Then without teams | *Steal* is shown as already used until the end of the game, on the whole side's phones, and is refused. *Double* and *block* can still be used, once each. Each side has its own: Greens could use it | S7 | unit |
| ACTION-48 | Greens have used *double* in the first round and are last at its ranking and the next, not at the third. They use their three actions in the second round, then in the third | In both, *double* can be used once, *steal* and *block* twice, and those that they have again go first. In the fourth round, *steal* and *block* can still be used once each, *double* cannot | S7 | unit |
| ACTION-49 | *Skip* a question for which Blues used *steal* and Greens, last, *block*, at its reveal, then during it. The admin removes the target of a *steal*. *Stop* | *Steal* and *block* can be used again, as many times as before; what was used for other questions stays used | S7, G4, G6 | unit |
| ACTION-50 | Restart the server after Blues have used *double* and Greens, last, *steal*. Open a game saved by the version whose price rose at each use, where a team had bought *double* twice | What was used stays used; what the last has again stays so. In the old game, *double* is already used, the others can be used once | S7, G6 | unit |
| ACTION-51 | At the last reveal of a rising ladder, the team that already had its actions again uses one; another team is last at the ranking | It keeps the two others for the coming round; the other team has three | S7, R | unit |
| ACTION-52 | On a phone in French at 320 px, then in English: a side that has already used *double*, and is second; the leader; the last, with its actions again; the last, *double* being used | Each of the three buttons says its state: twice, once, already used, nobody ahead. Those not possible cannot be tapped; each is at least 48 px high, nothing sticks out | S7, G3, S12 | e2e |
| ACTION-53 | Open a game saved by the version where actions had a price, during a reveal: Blues paid 40 for a *steal*, Greens used a free *double*, and each has an action waiting for the next question, one bought, one free. Then *Skip*; in another copy, go on; in a third, skip the next question | It opens. The stake paid is told, 40, and no other. *Skip* gives back the 40 points and the two actions. Otherwise those waiting apply, and nothing is paid for them; cancelled, each can be used again, the free one as one that the side has again | S7, G6 | unit |

## Fair response time

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TIME-01 | Two phones, with 20 and 800 ms of network delay, tap the same choice at the same time after the unlock | Their points differ by 2 at most | S5, S12 | network |
| TIME-02 | Phones whose clocks are wrong by several minutes, ahead or behind | The question unlocks at the same instant for all, within 0.3 s; the points are not affected | S5 | network |
| TIME-03 | All phones are ready before a question. Then one connected phone never says it is | The question starts without waiting, then after 3 s at most | S5 | unit |
| TIME-04 | Four choices, right. Claimed 2 s when the server has counted 8 s; 10 s when it has counted 6 s | Counted as 5 s, 143 points (at most 3 s below the server's time); as 6 s, 141 points (never above it) | S5 | unit |
| TIME-05 | Four choices, right, limit of 25 s. Claimed 24 s, received at 27.9 s; claimed 24 s, received at 28.1 s; claimed 25.4 s, received at 26 s | Accepted as 24.9 s, 100 points; refused (more than 3 s late); refused (given after the limit). A refusal has no penalty | S5 | unit |
| TIME-06 | During the reading phase, an answer arrives 1.1 s before the unlock, another 0.9 s before | The first is refused, and the player can still answer after the unlock. The second counts as given at the unlock | S5, G1 | unit |
| TIME-07 | The answer or its acknowledgement is lost; or the phone is cut off for 2 s just after the tap | The phone sends again until acknowledged, and at once when reconnected. The answer counts once, and never for the next question | S5 | network |

## Scoring

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SCORE-01 | Right at 2, 13.5, 25 s, with four choices, then two. At 0 s with four | 150, 125, 100, then 75, 63 (62.5), 50. At 0 s: 150 | S6, R | unit |
| SCORE-02 | Typed answer at 2, 13.5, 25 s, exact, then close | 225, 188 (187.5), 150, then 169 (168.75), 141 (140.625), 113 (112.5) | S6, R | unit |
| SCORE-03 | *True or false*, right at 2, 6 and 10 s | 75, 63 (62.5 rounded), 50 | R | unit |
| SCORE-04 | A wrong answer with two choices, four choices, typed, and in *true or false*, with 100 points; then with 10; with 0 | 75 each time, whatever the answer time. Then 0 and 0: a score is never negative | S6, R | unit |
| SCORE-05 | A player does nothing, another taps *Pass*, a third picks a risk but never answers | 0 points, no penalty | S6, G1 | unit |
| SCORE-06 | Last round doubled, on then off: two choices right at 13.5 s, then a wrong answer. Then a game of one round, with it on | On: +125 (62.5 × 2, rounded once), then −50, in the last round only. Off: +63, then −25. One round: nothing is doubled | S6 | unit |
| SCORE-07 | Two players have the same score; their right answers took 4 s and 6 s on average | The one at 4 s is ahead; somebody without any right answer is behind both. A team's time is that of the answer that scored, the quickest if several are worth the same. In an estimate, only an answer worth all the points gives a time. Times not counted: wrong answers, a skipped question, a duel, a mini-game, a *chain of memory* | G6 | unit |
| SCORE-08 | What the phone receives at the reveal: four choices right at 2, 13.5, 25 s; doubled at 2 s; a wrong answer at 3 s; *Pass*; the first hint of *four hints* at 5 s; an estimate worth 75 at 2 s. In a team at 2 s, one right with four choices, one wrong. An answer claimed at 2 s when the server has counted 8 s | A bonus of 50, 25, 0; 100; 0 with a time of 3 s; no time and no bonus; 5 s and no bonus; 38 (113 − 75). 38 for both members (113 − 75), each with their own time. 5 s, the time kept by the server | S5, G3 | unit |
| SCORE-09 | A team is right with four choices at 2 s (150, of which 50 for speed): it doubles; is blocked; has half of its gain stolen; doubles and is stolen. The team that blocks or steals is right at 2 s too | The bonus shown is 100, nothing, 25, 50. The other team sees only the bonus of its own answer, 50 each time | S5, S7, G3 | unit |
| SCORE-10 | A game of three rounds, the last doubled, has no question left after the second | It ends there, and nothing was doubled | S6 | unit |

## Choose your risk

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| RISK-01 | On a phone, the player takes the typed answer, types it and sends it | First, two choices, four choices or a typed answer, with 50, 100 and 150 points, and no choice visible. Then a text field only. The answer is shown again at the reveal | S6, R | e2e |
| RISK-02 | Take two choices | Only the right answer and the first entry of `wrong` (the decoy) | K | unit |
| RISK-03 | Take four choices after 10 s, try to change for two, tap the right one 3.5 s later | The change is refused. Counted as 13.5 s, 125 points | R | unit |
| RISK-04 | A question with `typed: false` | Only two and four choices are offered; the server refuses a typed answer | R, K | unit |
| RISK-05 | Watch the main screen during the question, then at the reveal | No choice before the reveal. Then the four choices with their counts, then the typed answers | G3 | e2e |
| RISK-06 | Place of the right answer over 100 questions | Each of the four places is used; a question has the same letters on all screens | G3 | unit |

## True or false

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TF-01 | Answer on a phone, watch the main screen up to the reveal | Both show the statement and two answers. After the tap the phone accepts no other. The reveal shows the right answer, the explanation if any, and how many chose each one | G1, G3 | e2e |

## One answer for the team

In *true or false*, unless a case says otherwise: the value is 50 points, the limit 10 s. The votes of the
*rising ladder* are in [its own table](#rising-ladder).

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| VOTE-01 | A team of three: right at 6 s, wrong at 1 s, right at 8 s. Then all three right at 6 s | 63 both times (50 × 1.25 = 62.5): the majority, with the time of its first vote, and nothing less for the wrong member | S7 | unit |
| VOTE-02 | A team of three with 100 points: right at 1 s, wrong at 2 s, wrong at 3 s. Then with 10 points | It loses 25 once: 75. Then 0 | S7 | unit |
| VOTE-03 | A team of two: right at 2 s, wrong at 3 s; wrong at 2 s, right at 3 s; right at 3 s, on a slow phone whose vote reaches the server after a wrong one given at 4 s. A team of four: wrong at 1 s and 9 s, right at 2 s and 3 s. In *this one, that one or both*, two members right and two others with each wrong answer | 75, then −25: the first vote decides. 72 (71.875): the first given, not the first received. −25: the first vote of all, not the quickest pair. The points: the most voted answer needs no majority | S7 | unit |
| VOTE-04 | A team of three: right at 2 s and two *Pass*; wrong and two *Pass*; three *Pass*; nobody, phones connected, then disconnected | 75, −25, 0, 0, 0: a blank vote leaves the choice to the others | S7 | unit |
| VOTE-05 | Doubled last round: a team of two is right at 2 s, wrong at 3 s. Then, with actions, that team doubles while another steals from it | 150. Then the actions apply to the team's gain, 75: it is doubled, and the thief takes half of the 150 | S6, S7 | unit |
| VOTE-06 | In a team, Ana is right and first three times, Bob wrong; then Ana is wrong and first, Bob right. See the summary; then the level of an adaptive game where every team is right by its first vote and half of the players are wrong | Right answers: Ana 3, Bob 1. Answers that counted: Ana 3, Bob 0. Longest streak: Ana, 3. The level does not move: it follows each player's vote | S7, S8, G3 | unit |
| VOTE-07 | Phones and main screen at the reveal: a team wrong by two votes to one, another that says nothing, a lone player | The team's three phones say that it is wrong and what it has answered; each keeps its own answer, and how each mate did. Nothing answered by the other team. No team answer for the lone player. The main screen counts the players for each answer, and says what the first team has answered, not the lone player | G3 | unit |
| VOTE-08 | In a team of three, Ana votes wrong and first, then Bob right. In turn: the admin removes Ana; Ana is disconnected; Cleo, away when the two others voted, comes back before the end and votes right. Somebody joins during the question | Ana's vote no longer counts: right. It still counts: wrong. Cleo's counts: right. The newcomer has no say in it | S7, G6 | unit |
| VOTE-09 | Journal and timeline of a question that a team loses by two votes to one, then of a *rising ladder* that it leaves by voting to stop | Each vote with its time, those to stop included, and the team's answer with what it changed | S7, S11 | unit |
| VOTE-10 | Cancel a question at its reveal, after a team was right by majority; load a game that an older version saved at the reveal of a question where a team was right and wrong | The points are taken back. The reveal shows each player's verdict, as before, and the game goes on with votes | G4, G6 | unit |
| VOTE-11 | A team of three and a lone player, in French, on phones of 320 px: two tap *false*, one *true*, which is right | Before the vote, the team's phones, not the lone player's, say that there is one answer for it: the most voted, then the first vote. After it, the votes of the others, live. At the reveal, "Raté", the team's answer and the player's, also when they differ; the main screen says the team's. Nothing overflows | S7, G3 | e2e |
| VOTE-12 | A member of a team votes, then reloads the page; another, who has not voted, reloads it too | The first finds their vote and the mates' again, and cannot vote twice. The second is sent no vote, and can still vote | S4, S7, G3 | network |

## Four hints

A new hint appears at 0, 6, 14 and 22 s, and lowers the value 3 seconds later.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| HINT-01 | A question on a phone and the main screen | One hint at the start, then at 6, 14 and 22 s, hardest first. Earlier ones stay | R | e2e |
| HINT-02 | Exact answer at 1, 5.9, 8.9, 9.1, 16.9, 17.1, 24.9, 25.1, 35 s | 100, 100, 100, 75, 75, 50, 50, 25, 25. No speed bonus | S6, R | unit |
| HINT-03 | Close answer while the value is 100, 75, 50, 25 | 75, 56, 38, 19 | R | unit |
| HINT-04 | A wrong answer, then a second try | 0 points, no penalty; second try refused | R | unit |
| HINT-05 | Rules files: (a) other hint instants; (b) a limit of 70 s, then 14 s, without instants; (c) instants not starting at 0, not going up, the last one at the limit, or only three | (a) Applied to display and value. (b) Default instants stretched to 12, 28, 44 s, then shortened to 2.4, 5.6, 8.8 s. (c) The server refuses to start and names the value | S6, R | unit |

## Estimate

Unless stated otherwise, the right value is 200 metres, with full points up to a gap of 10.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| EST-01 | At the limit: 200, 210, 190, 210.1, 220, 240, 280, 280.1, 0 | 100, 100, 100, 75, 75, 50, 25, 0, 0. No penalty for the last two, even with 100 points before | S6, R | unit |
| EST-02 | At 2 s, then 13.5 s: a gap of 0, then of 20 | 150, 125, then 113 (112.5), 94 (93.75) | S6, R | unit |
| EST-03 | Right answer: the year 1789, tolerance 2. At the limit: 1791, 1792, 1793, 1797, 1805, 1806 | 100, 75, 75, 50, 25, 0 | R, K | unit |
| EST-04 | A team at the limit: 200, 220 and 1000; then 1000 alone | 100: the far one does not lower the best. Then 0, no loss | S7 | unit |
| EST-05 | On a phone, type "1 234,5", "1,234", "12.5", "0,125", "abc", "-5", nothing | Understood as 1234.5, 1234, 12.5, 0.125; the last three are not numbers and cannot be sent | R | unit |
| EST-06 | A question with a unit and a clue. One player sends a number, another types one without sending and reloads, a third types nothing | Unit next to the field, clue below the question, on the main screen too. The phone shows the number understood. At the limit the second number is sent; the third player passes | G1, G3, R | e2e |
| EST-07 | Seven players answer | Reveal: right value with its unit, five closest answers with nicknames, closest first; if equal, quickest first, even if received later. No screen has the value before | G3, S10 | unit |

## Timeline

Five items. An order is worth 20 points for each item at its exact place.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LINE-01 | At the limit: right order, two neighbours swapped, first item moved to the end, reverse order | 100, 60, 0, 20 (the middle one). No penalty, even with 100 points before | S6, R | unit |
| LINE-02 | Right order at 2 s and 23.5 s; two items swapped at 2 s | 150, 125, 90 | R | unit |
| LINE-03 | First order of 100 questions, on phones and main screen | Same on all screens, never the right one | G3, R | unit |
| LINE-04 | Send an order with an item twice, four items, six items, or a place that does not exist | Refused; the player can still answer | R | unit |
| LINE-05 | One player drags an item, taps another and its new place, then sends. A second moves an item, reloads, waits. A third touches nothing | The order follows. *Send* is possible only once an item has moved. At the limit the second order is sent; the third player passes | G1, R | e2e |
| LINE-06 | The reveal; on a phone 320 px wide, a player who had three items out of five at their place, another who passed | On the main screen, the right order with its values, and how many players placed each item. On the first phone, five lines with the player's own item and the right one next to it, with its value, each marked right or wrong, and how many are right; nothing overflows. On the second, the right order alone | G3 | e2e |
| LINE-07 | A team at the limit: nothing placed, three items, then all five | 100 | S7 | unit |
| LINE-08 | Read the two ends in every `direction` of the packs, in both languages, then in sentences of another form | "Du plus ancien au plus récent" → "Le plus ancien", "Le plus récent"; "De la plus courte à la plus longue" → "La plus courte", "La plus longue"; "From the oldest to the newest" → "The oldest", "The newest". Two ends for every pack sentence, none for the others | R | unit |
| LINE-09 | A timeline on the phone while ordering, on the main screen, and at the reveal on both; then a `direction` without ends | Everywhere, the first end above the first place, the second below the last. Without ends, the sentence instead | R | e2e |

## Small sudoku

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SUDOKU-01 | Draw 200 grids in easy or normal, then 50 in hard | 4 × 4 with 10 cells to fill, then 6 × 6 with 20. Each number once per row, column and block (2 × 2, then 3 wide and 2 high). A single solution | R | unit |
| SUDOKU-02 | 4 × 4, at 2 s: all right; one cell wrong; three right, the others empty; all wrong | 150, 90, 30, 0. No bonus without a complete right grid, no penalty | R | unit |
| SUDOKU-03 | 6 × 6 at the limit: 7 right cells out of 20 | 35 | R | unit |
| SUDOKU-04 | Send a grid with a given cell changed, with a 5 in a 4 × 4, of another size, or empty | Refused; the player can still answer | R | unit |
| SUDOKU-05 | On a phone, fill cells, erase one, reload, wait for the limit. Another player sends a full grid | The cells survive the reload; the unfinished grid is sent at the limit. Reveal: the solved grid and how many finished it; on the phone, how many cells were right, those missing marked; a right grid is shown alone | G1, G3 | e2e |
| SUDOKU-06 | A game with sudoku rounds between others, up to the podium | No theme for a sudoku, and none chosen before it, but the last team has its actions again. The themes before and after it differ | S6, S7, S8 | unit |
| SUDOKU-07 | Restart the server during the reveal of a sudoku, then during the next one | The same solved grid again. The running one is cancelled, and the round goes on with its last grid | G6 | unit |
| SUDOKU-08 | A team at 2 s: one grid all right, one with every cell wrong | 150: the wrong one does not lower it | S7 | unit |
| SUDOKU-09 | On a phone, send a 4 × 4 then a 6 × 6 grid with one wrong cell | At the reveal, one's own grid beside the solution, at every width: the wrong cell is filled, with the digits that it repeats framed, and its right value stands out in the solution | G3 | e2e |

These cases also hold for the sudoku as a kind of round, in the games and settings of older versions.

## Mini-games

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| MINI-01 | Draw the mini-games of thousands of games of 1 to 20 rounds | Each type once at most, not always the same first. One before each round but the first, until no type is left | R, S8 | unit |
| MINI-02 | Draw each mini-game thousands of times, in easy, normal and hard | One right answer per item, found again from what the player sees by a program sharing nothing with the one that drew it. No two rules give two different next numbers, offered or not. Numbers of items, cells and taps as in the rules. All choices of an item differ. Same key, same game | R | unit |
| MINI-03 | In these drawings, what tells the right answer from the others; the four colours of *colour or word* as seen without red, without green or without blue | A shape or a direction, never a colour alone. The four colours stay far apart in each case | S8 | unit |
| MINI-04 | *Mental arithmetic*, at 2 s: 10 right; 5 right, others wrong; 5 right, others missing; none right; then 10 right at the limit. *Memory grid*: all cells, in another order | 150, 50, 50, 0, 100; 150 | R | unit |
| MINI-05 | In a team, one has all right, one nothing right, one passes. Then nothing right with a score of 0, then 40 | 150 for the team: nobody lowers it. Scores stay at 0 and 40 | R, S7 | unit |
| MINI-06 | Send an answer that is empty, longer than the game, with a choice that does not exist, with the same cell twice, or of another kind of question | Refused; the player can still answer | R | unit |
| MINI-07 | Three rounds, the last doubled, with a mini-game before the second and the third | Each comes after a ranking and before the round's first question, never between two questions. No theme, no question number, not doubled | S8 | unit |
| MINI-08 | A mini-game between two rounds of one theme each | The ranking announces it and the next kind of round; the last side chooses the theme as usual. Then the mini-game, then the round with that theme and the next round number | S7, S8 | unit |
| MINI-09 | Adaptive difficulty: everybody has all right, at once, in a mini-game | Level unchanged: the next questions keep the level set by the questions before it | S8 | unit |
| MINI-10 | Cancel a mini-game during its reading, question, then reveal | The game goes on after it; it never comes back. At the reveal its points are taken back | S8 | unit |
| MINI-11 | Restart the server in each phase of a mini-game, and in the question after it | Intro or reveal: shown again. Being played: cancelled. The game then goes on where it was, scores and chosen theme kept. The mini-game never comes back | G6 | unit |
| MINI-12 | At the last reveal before a mini-game that everybody has right, use *double* and *steal*, then *block* in another game; act again after it. Repeat, cancelling the mini-game | They apply to the mini-game, and the phones say so. Each is then used up, the others are not, nor are those that the last side has again. They are given back when it is cancelled | S7 | unit |
| MINI-13 | A mini-game just before a *rising ladder*, with actions | Used at the last reveal before the mini-game, they apply to it. At its own reveal, nothing can be used for the ladder | S7 | unit |
| MINI-14 | Many whole games with every kind of round and mini-game, pressing *Next* and *Skip* at random | All reach the podium. No type of mini-game comes twice, or again once cancelled. Every round not skipped has its questions | R, S8 | unit |
| MINI-15 | Reach the podium after mini-games won by one player, with an action used on one; then after mini-games only | The summary counts none of their answers (right, wrong or silent) and names none as best question or round. Their points go to the round they precede. The action is listed. With mini-games only: no summary | S6 | unit |
| MINI-16 | A mini-game before a round of *music blind test*, then of *hidden picture* | The main screen loads nothing during the mini-game. It learns the first excerpt or picture at the round's intro, which waits until it can play it | S8 | unit |
| MINI-17 | Load a game saved in a *sudoku* round by a version without mini-games, and settings that do not mention them; draw the mini-games when *sudoku* is among the kinds | Both reach the podium without mini-games. The sudoku is never both a round and a mini-game | S11 | unit |
| MINI-18 | Record the messages of phones and main screen during every mini-game, one answer at a time | No phone receives the key, seed or solution before the reveal. The main screen gets how many answers each side has given (for a team, its most advanced member), never how many are right; at the reveal, right answers and points | S8, S10 | network |
| MINI-19 | Duration of 4 rounds of *true or false*, then 1 round, with and without mini-games; of 20 rounds; with a single mini-game left by the rules file | One mini-game per round but the first, each worth 11 s, three quarters of the average limit, 44 s, and the break between two games, 120 s: 164 s. Never more than there are types | G2 | unit |
| MINI-20 | A rules file with a limit of 0 for a mini-game; of 0.5; other limits for all | It never comes; refused; applied | R, I | unit |
| MINI-21 | Each mini-game in hard, in French, phone of 320 px and main screen: one player has all right, the other passes | Intro: name and rule on both screens, example on the main one. Nothing of the game on the phone before the answers open. Everything tappable visible without scrolling, portrait and landscape, at least 48 px high and wide. The answer is sent by itself after the last item. Main screen: each side's progress, then right answers and the interlude's ranking. The next round follows. Nothing overflows, no number is cut in two lines, the main screen never scrolls in 1920 × 1080 | S8, S12, G1, G3 | e2e |
| MINI-22 | On the setup page, create a game with *Mini-games* untouched, then switched off | On at first, explained in a box and counted in the duration. The players' rules mention them only when on | S8, G2 | e2e |
| MINI-23 | Answer some items, reload, wait for the limit. In a memory grid, then *repeat after me*: pause while it is being shown, resume; tap one, reload | The answers survive the reload and are sent at the limit, for part of the points. What to remember is shown again after the pause, not after the reload | G1, G6 | e2e |
| MINI-24 | Tap twice, very quickly, on the same place of two successive items | Only one item is answered | G3 | e2e |
| MINI-25 | A mini-game's screens in light and dark mode | An automatic check finds no contrast below AA | G3 | e2e |
| MINI-26 | Print the timeline of a game with two mini-games; flag one | Where each is planned, then a line for each: its right answers, the players' answers. The review file has the key that draws it again, and no success rate for it | S8, S11 | unit |
| MINI-28 | Ten players in a mini-game | The main screen shows eight: during the question, those furthest ahead; at the reveal, those with the most points | G1 | unit |
| MINI-29 | Two rounds of one question, with actions, in French: reveal and ranking before a mini-game | Both screens' ranking announces the mini-game with its rule, then the next round. The phones say that an action is for the coming mini-game | S7, G1 | e2e |
| MINI-30 | Load a game saved when mini-games could come inside a round, with one planned there and one before a round | The first never comes, the second does, and the game reaches its podium | S8, S11 | unit |
| MINI-31 | Three rounds, a mini-game before the second: every reveal and ranking | On both screens, the first round's ranking names the mini-game (its last reveal already tells it to the screens, which do not show it); the mini-game's ranking and reveal name the next kind of round. No other announcement, nor before the podium | S8, G1 | unit |
| MINI-32 | Play *repeat after me* | The first sequence waits 2 s before its first light, the next ones half a second | G3 | e2e |

## Duels

Unless stated otherwise, every player is alone, the last one asks for the duel, and "right" means the right one
of the four choices.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| DUEL-01 | Three players at 300, 200 and 100 points: their phones before and at the end of a round. The second, then the third ask for a duel against the first; the third asks for another | Only the last one is offered a duel, only at the ranking, against the two others, best first. The second is refused. Accepted once, the duel cannot be changed. The ranking lasts as long as usual | S8 | unit |
| DUEL-02 | Setting off, then absent; a player alone; the players ahead all disconnected; nobody asks for a duel; the game's last ranking | No duel is offered, or none is played: the next round begins. After the last round, the podium | S8 | unit |
| DUEL-03 | In rounds of one theme, the last side asks for a duel, then chooses the next theme; then the other order | Both are kept: the duel, then the round with that theme | S8 | unit |
| DUEL-04 | The last one, who asked for the duel, chooses a theme at 2 s, then at 9 s of another duel; its opponent, then somebody else, try first; nobody chooses; a single theme is left | A question of that theme. The intro ends at 8 s, then 12 s. The others are refused. At 10 s the server draws a theme, shown for 3 s. A single theme is given at once, intro of 8 s. In rounds of one theme, the three offered exclude the next round's while there are three others | S8, R | unit |
| DUEL-05 | Ana, last, challenges Bob. Both right, Ana in 3 s, Bob in 4 s; the reverse; the slower one first to reach the server; at the same time; one right, one wrong; both wrong; both silent | The first by measured time wins the duel; at the same time, Ana; only one right, that one; otherwise nobody. Ana has 200 points when she wins, Bob none, even when he wins. Nobody ever loses points | S8 | unit |
| DUEL-06 | In the same duel, Cleo and Dan, not in it: right at 2 s, right at the limit, wrong, silent. A third side, a team: one member right at 2 s and one wrong at 3 s; the wrong one first; all wrong | No point for any. Cleo and Dan have their next gain doubled when right. The team too, only when the vote is for the right choice: the first time | S8, S7 | unit |
| DUEL-07 | Two teams. Reds: first answer wrong, second right in 5 s, third right in 3 s; Blues: right in 4 s, then *Pass*. Then Reds: right by two votes in 5 s and 6 s, after a wrong one at 1 s. Another member taps after the first one has asked for the duel, then after the first one has chosen the theme | Reds, who asked, win 200: the majority, timed by its first vote, 3 s. Then Blues win, for no point: 4 s against 5 s, not 1 s. The first tap decides, both times | S8, S7 | unit |
| DUEL-08 | Before the ranking, Bob uses *double*, Cleo *block* against Ana; Dan, last, asks for a duel against Ana. Everybody is right in the duel and the next question. Repeat with the duel cancelled | In the duel nothing is doubled nor blocked; its reveal lists no action. From the round's last reveal to the duel, the phones say that an action does not apply to it. *Block* applies to the next question, and so does *double* after the cancelled duel. Every side without an action waiting can still act at the duel's reveal | S8, S7 | unit |
| DUEL-09 | A mini-game planned before the same round; then a *rising ladder* as the next round | Ranking, duel, mini-game, round. The duel also precedes the ladder, which all sides then climb | S8 | unit |
| DUEL-10 | The next round is the last one, doubled: round and question numbers | The duel is not doubled (200 points); the round after it is. The duel has no round or question number; its points go to the round it precedes | S8 | unit |
| DUEL-11 | Whole games in every kind of round, mixed or of one theme, adaptive or not, a duel at each ranking, *Next* and *Skip* pressed at random | No question comes twice in a game. The duel's question has the game's levels and the chosen theme. All reach the podium | S8 | unit |
| DUEL-12 | Questions with choices run out: none left; all needed by the next *choose your risk*; all needed by a coming *rising ladder*, alone, then with the *choose your risk* before it; one more than each need. Then rounds of one theme, where the next round's theme is the only one near the adaptive level, and the only other theme with a full round loses a question to the duel | No duel is offered. With one more question it is, and the coming round is whole. Then the duel is on another theme, and the announced round comes whole, with its kind and chosen theme | S8 | unit |
| DUEL-13 | Adaptive difficulty: everybody right at once in a duel, then everybody wrong | The level does not change; the duel's question was the nearest to it | S8 | unit |
| DUEL-14 | The side that asked for the duel disconnects after the ranking, before choosing the theme; in another duel, the opponent does, during the question | The server draws the theme and the duel is played: the one present wins when right. No waiting for an absent phone | G6 | unit |
| DUEL-15 | The admin removes the opponent, then in another game the last player: during the ranking, once the duel is asked for; the intro; the question, once paused; the reveal | Ranking: the last side can pick somebody else; if itself removed, no duel. Intro and question: duel cancelled without points, the next round begins, a paused game stays paused. Reveal: no change for the others | G6 | unit |
| DUEL-16 | Cancel a duel during its reading, question, then reveal; stop the game during a duel, then, in another game, at the question after it; press *Next* while the theme is being chosen | Cancelled: no points nor double, or those of the reveal taken back; the next round begins, no duel comes back at that place. Stopped: the podium, scores unchanged, and no double is announced any more. *Next* draws the theme and goes on | S8, G4 | unit |
| DUEL-17 | Restart the server at the ranking, before and after the duel is asked for; during the theme choice, the rest of the intro, the reading, the question and the reveal | Ranking: the duel can still be asked for, or is kept. Intro and reveal: shown again. Question running: cancelled. Then the round with the chosen theme, scores kept; an action used before the ranking is still for its first question | G6 | unit |
| DUEL-18 | At the end of the ranking: two sides with the same score, one quicker on average; everybody equal; the last one arrived late; the last one absent | The last one is chosen as for the actions again: the slower one; the last of the list; the one above who was there from the start; the one above who is there | S8, S7 | unit |
| DUEL-19 | Fourteen players ahead of the last one, one of them absent | Twelve opponents: those present just ahead, best first | S8 | unit |
| DUEL-20 | Print the timeline of a game with a duel won, one cancelled and a ranking without a duel; then of a duel between a voting team and a lone player | For each duel: who asked, against whom, the theme and who chose it, question, answers, winner, whose next gain is doubled, and score changes sufficient to recompute the scores. The team's answer is next to its votes. What the server prints names nobody | S11 | unit |
| DUEL-21 | Three duels in a game: Ana beats Bob, loses to Cleo, and nobody wins the third, against Bob. One more is cancelled at its reveal | Podium, main screen: 3 duels. Ana: 1 won, 1 lost, 1 without a winner; Bob: 1 lost, 1 without a winner; Cleo: 1 won. No other figure counts the duel answers. The points of each round add up to the score | S6, G3 | unit |
| DUEL-22 | Record every message of a game with a duel, on phones and main screen | Before the reveal, no message to a phone says which choice is right or gives two of the four. The main screen says who of the two has answered, never what or whether it is right. Another phone asking for a duel or choosing the theme is told that it cannot, or changes nothing. An answer with two choices, or typed, is refused | S8, S10 | network |
| DUEL-23 | A duel in French, phones of 320 px, main screen of 1920 × 1080: the last player asks for it and chooses the theme, a third one plays | The button is among the advantages of the last one, above its rank, and opens the list. Both screens say who challenges whom, then who chooses the theme. Main screen: both names large in the intro, question and reveal, marked once they have answered. The phone that asked says that it plays for 200 points, the one challenged that it defends its place, without a promise of points, the third that a right answer doubles its next gain. The four choices are visible without scrolling. Each phone says who won, and both screens whose next gain is doubled; the third phone still says it at the next question, no more at its reveal, where both screens tell the double apart from an action. Nothing overflows at any size | S8, G1, S12 | e2e |
| DUEL-24 | The same screens in English, three teams, the third one having used *double* before | Texts in English; the phones say that the action is not for the duel; that team, right, is told that its *double* is given back, and its button says why it cannot be used. With one vote for each of two choices, the first decides, and the reveal says so | S7, S8 | e2e |
| DUEL-25 | On the setup page, create a game with *Duels* untouched, then switched off | On at first, with a box that explains it and says that it is not in the duration, which does not change. The players' rules mention the duel only when on | S8, G2 | e2e |
| DUEL-26 | A rules file with other values for the duel | The points of the side that asked and the time to choose the theme are those of the file | R, I | unit |
| DUEL-27 | A team of four spreads over the four choices of a duel, the right one tapped first, second, third, then last. Then: two agree on a wrong one, after a right one; one right and three *Pass*; four *Pass*; the only one who was right is removed. The opponent answers nothing. A team not in the duel spreads too | The team wins only when the right choice was tapped first: once out of four. Two agreeing on a wrong one lose. One right with three blank votes wins. Four blank votes, or the member who was right removed: nobody wins. The other team has its next gain doubled only when its first tap was right | S7, S8 | unit |
| DUEL-28 | A duel in French, phones of 320 px: a team of three against a lone player, a team of two not in it. Two of the three tap *Rhin*, one *Danube*, which is right | Before the vote, the phones of both teams say that a team gives one answer: the most voted, then the first vote. The four choices are visible without scrolling below the packs' longest question, portrait and landscape. After voting, the others' votes, live. Reveal: "Raté", the team's answer and the player's. The phones' rules say that a team votes in a duel | S7, S8, G3 | e2e |
| DUEL-29 | 20 s after a question and 90 s between two games: a duel, up to its reveal | The reveal lasts 90 s, and both screens name the next kind of round | S8, G1 | unit |
| DUEL-30 | Actions off, then on. Cleo and a team not in the duel are right. At the next question: right at 2 s; right, a member wrong; wrong; silent. Then another question, right | 300 (150 × 2); 150 (75 × 2); −25; 0. The reveal tells it apart from an action, and that it is lost for the last two. The question after is worth its usual points | S8 | unit |
| DUEL-31 | The duel comes before a mini-game; before a *rising ladder* followed by another round, then again with a second duel after the ladder, where the same side is wrong, or right again; before a *rising ladder* that ends the game; just before the last round, doubled | The mini-game is doubled, not the round after it. The ladder is played as usual, and the phones still announce the double, for after it; the first question after it is doubled, and only once whatever the second duel. Nobody is told of a double, nor has one. In the last round the gain is worth four times | S8, S7 | unit |
| DUEL-32 | Cleo uses *double*, Dan *steal*, then both are right in the duel. At its reveal, Cleo tries *double* again, then *steal*. In another game, she has used nothing before it | Her *double* is given back, her phone says so, and can be used after the next question. It is refused at the duel's reveal, *steal* is not. Her next gain is doubled once. Dan's *steal* applies. In the other game, nothing is given back, and *double* is refused too | S8 | unit |
| DUEL-33 | Cleo's gain, doubled by the duel, is stolen; then blocked. Cleo steals at the same question | The thief has half of 200, Cleo the other half. Then nothing is left. She steals half of the target's gain, which is not doubled | S8, S7 | unit |
| DUEL-34 | The question after the duel is cancelled, before its reveal; then at its reveal, where Cleo has used *double* for the next one. The duel is cancelled at its reveal, Cleo having used *double* before it; again, Cleo having used *block* at this reveal | The double is for the question after, each time; her *double* is given back. Nothing is doubled by the duel, and her *double* applies again. She keeps *block*, and *double* stays usable. A *double* that she had again as the last one is not had twice | S8, G4 | unit |
| DUEL-35 | Restart the server at the duel's reveal, at the ranking of a ladder that the double waits for, and during the question that it is for. The admin removes a side whose gain is to be doubled. Open a game saved by the version before, at the reveal of a duel | The double is kept each time. Nothing breaks, and the screens do not name that side any more. The old game goes on, without a double | S8, G6 | unit |

## Categories

A *known* word is in the word lists, an *unknown* one in none of them. Ana, Bob, Cleo and Dan play alone unless
a team is named.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| BAC-01 | Compare with the letter E: "Éléphant", "l'écureuil", "eau", "elan", "Le Havre", "e", "", "un", "Bear"; H: "Le Havre"; T: "The Tick", "the"; O: "œuf" | E: yes for the first four, no for the others. H: yes. T: yes, no. O: yes | R | unit |
| BAC-02 | Draw 300 games of ten rounds of *categories* alone, in French then in English | Two letters per round, five categories each, all ten different. No letter twice in a game; never K Q W X Y Z in French, Q X Y Z in English. Over all games, M comes first more often than U. No category a third time in a game before each came once, unless the letter has too few words for the others | R | unit |
| BAC-03 | A rules file with 19 questions per round of *categories*, in French: two rounds of it, with *sudoku*; then *categories* alone | 19 letters, then one, then none: a sudoku replaces the round that has none. Alone, the podium comes early | R, G6 | unit |
| BAC-04 | Look up in the French lists: "Lion", "lions", "un Lyon" as an animal, "crocodil", "chat" and "chien" as animals then as cities, "Hugo" as a famous person, "Rocky 3" when only "Rocky" is known, a known word of five letters plus one; in the English ones: "berries" when "berry" is known, "the lion" | Known: "Lion", "lions", "crocodil", "chat" and "chien" as animals, "Hugo", "berries", "the lion". The others are not | R | unit |
| BAC-05 | Send four words, six, five empty ones, one of 41 characters, one word and four empty ones; then a second answer | Refused three times, the player can still answer; refused as a message; accepted. The second answer is refused: the first is final | R, G1 | unit |
| BAC-06 | Letter L. Ana and Bob write "Lion", Ana "Lyon" as a city, Bob "Paris" as a city, Cleo nothing, at 2 s and at the limit. Then a question with one word that does not fit, five good words, four good words | Ana 30: 10 + 20; Bob 10; Cleo 0. No speed bonus; no loss or vote for the word that does not fit. Then: wrong, nothing lost; right; partly right | R, S6 | unit |
| BAC-07 | Ana writes the unknown "Lorumpi", Bob "les lorumpis", Cleo "Lorumpy" | One word to judge, seen by Dan alone. Accepted, it gives 10 to each of the three | R | unit |
| BAC-08 | Team of Ana and Bob: the same known word in the first category; Ana alone has one in the second, Bob alone in the third. Cleo has other words | 60 for the team, once: 20 per category, although neither has more than 40. Each phone shows its own words and points | S7, R | unit |
| BAC-09 | Ana and Bob, a team, Cleo and Dan each write an unknown word and a known one | The vote opens after the limit. Ana and Bob judge the words of Cleo and Dan, Cleo those of the team and Dan; never a known word or one of their own side. Those of one's own side are shown apart, as judged by the others. Nothing tells whose the words to judge are, on phones or main screen | R, S10 | unit |
| BAC-10 | Four words to judge. Votes: two for and one against; one for and two against; one for and one against; none. A voter changes from *valid* to *not valid* before the end | Accepted, refused, accepted, accepted. The last vote counts | R | unit |
| BAC-11 | Eight players write five unknown words each, all different; then twelve players; then 300 players | Each of the eight judges the 35 words of the others. Of twelve, each has 40 words to judge, never one's own, and no word has three voters more than another. With 300, the sharing takes less than two seconds of processor | R | unit |
| BAC-12 | A lone player, or a single team, writes unknown words; two sides write only the same unknown word; two sides write only known words | Accepted without a vote: the reveal comes right after the question | R | unit |
| BAC-13 | Vote for a word of one's own side, a word not given to the phone, another question, after the end, or as a player who arrived during the vote | Nothing counts, and the phone is not left waiting | R | unit |
| BAC-14 | During the vote, in separate questions: everybody votes; nobody does anything for ten minutes, then one player has judged every word and the other taps *I have finished*; pause for a minute, resume; *Next*; *Skip* | The reveal comes with the last vote. Without a limit, the vote still waits after ten minutes, and the reveal comes at once with the tap, which the journal has. Pause: words hidden, no vote possible. *Next*: the reveal at once, with the votes given. *Skip*: question cancelled, no score | G1, G4, R | unit |
| BAC-15 | During the vote, Cleo, who has voted once, loses the connection for more than 5 s; Ana and Bob finish. In another question, the admin removes Cleo, who had voted | The reveal comes without Cleo, whose vote counts. Once removed, neither Cleo's votes nor words count | R, G6 | unit |
| BAC-16 | Restart the server while the players write; then during a vote, with votes given, saved by this version or by the one that shared the words out with a limit of 20 s | Question cancelled. The vote waits, paused, with the same words, all to judge again by all the others; once resumed it has no limit, and the points follow the new votes | G6 | unit |
| BAC-17 | Record every message received in a round of *categories* with a vote, with real sockets | Before the reveal, a phone gets only the other players' words it judges, with their category only; nobody is told which words are known. No message holds a word of the lists that nobody wrote | S10, S11 | network |
| BAC-18 | Duration of a round of 2 letters, then 3; the three shortcuts. Start a game with *categories* alone, without theme or pack; then with *true or false* and no theme | 419 s (128 + 2 × 145.5), then 564.5 s. 1, 2 and 3 letters. The first game starts, the second does not | G2, S8 | unit |
| BAC-19 | On a phone: write a word that does not start with the letter, correct it, write "l'", fill two categories, reload, wait for the limit. Another player sends five words | A message under the word at once, and it cannot be sent; no message once corrected, nor for an article alone. The words survive the reload and are sent at the limit | R, G1 | e2e |
| BAC-20 | On three phones, in French, play a question with unknown words; reload one phone in the middle of its votes; finish. Repeat in English | Each phone asks *valid* or *not valid* for the others' words, without a timer, shows its own words apart, and keeps its votes after the reload. The main screen shows the words being judged without a name, no countdown, how many have finished and who is waited for; then, per category, the words with who found them and those refused. Each phone shows its own words and points | R, G3 | e2e |
| BAC-21 | Writing, vote and reveal with long words that start with the widest letter drawn (M in French, W in English), the text of the main screen 0.1 px wider per character, eight players, five categories, at 320, 768 and 1920 px, in both languages; then seven of them lose their connection at the reveal | Nothing overflows sideways, no text is cut, touch targets are at least 48 px high. At 1920 × 1080, the main screen shows everything without scrolling | G3 | e2e |
| BAC-22 | The rules on a phone with *categories* on, then off; with teams, then without | Points of a word alone and shared, no speed bonus, the vote; with teams, the team's best word in each category. Nothing of it when off | G3 | e2e |
| BAC-23 | In an adaptive game, a round of *categories*, all accepted, then one all empty, up to the podium | Level unchanged. Each player has right, partly right, wrong or silent, but nothing counts in the share of right answers, streaks, fastest or hardest question | S8, G3 | unit |
| BAC-24 | The journal and timeline of a question with known, accepted, refused and misfit words | Letter, categories, what each one wrote, words put to the vote and to whom, each vote, what became of each word, who wrote it and the points | S11 | unit |
| BAC-25 | The repository's word lists | One file per category and language, at most 1.5 MB in all, with their licence next to them. Each letter that can be drawn has ten categories with three words or more | R | unit |
| BAC-26 | Load a game saved before this round existed, in the middle of a round | It reaches its podium, without *categories* | G6 | unit |
| BAC-27 | Ana has 60 points in a question she has doubled; Bob has 40, that Cleo steals; again, blocked. Then a doubled last round | 120, and the actions take from Bob what they take in other rounds. In the last round each word is worth twice as much | S7, S6 | unit |
| BAC-28 | *Categories* between other rounds, one theme per round | No theme, and nobody chooses one before it; the last side has its actions again. It never follows itself | S7, S8 | unit |
| BAC-29 | A phone that has not answered a question of *categories*, then its vote: with words to judge that it leaves, then with none | It vibrates five seconds before the end of the question, then when the vote opens, and not again. No vibration in the vote with nothing to judge | G3 | unit |
| BAC-30 | Two rounds of *categories* of one letter, a mini-game between them, unknown words for each letter. Then *Skip* during the vote before the mini-game. Then restart the server during that vote, and during the mini-game | Vote, reveal of its words, ranking, mini-game (without a vote), second letter with its own vote. *Skip* cancels the question; ranking and mini-game follow. After a restart, the vote starts again, or the mini-game is cancelled and the second letter follows | S8, G6 | unit |
| BAC-31 | How many questions a game of *categories* has in all: 2 rounds; 12 rounds, in French, then in English; 4 rounds with *true or false*, which has 10 questions left | 4; about 20, then about 22: the letters that can come; about 16, *categories* replacing the round that lacks questions | S8 | unit |
| BAC-32 | Two rounds of *categories*, a mini-game before the second. At the ranking, the last player asks for a duel. In the vote of the second round, the same player asks for another; restart the server; the duel's opponent is removed | Ranking, duel, mini-game, then the second round, without a theme; the duel's points are kept. The vote shows no duel; the second one is refused. After the restart, the vote starts again, without a duel. It goes on without the removed player and that player's words | S8, G6 | unit |
| BAC-33 | Ana, Bob and Cleo each write an unknown word. Bob's phone goes to sleep before the end of the question; Ana and Cleo leave a word unjudged. Bob comes back | Ana and Cleo, then Bob too, have the two words of the others to judge. Bob is not waited for while away, and is once back. The main screen names those who have not finished, no one away | R, G3 | unit |

## Bonus tokens

Unless stated otherwise, every player is alone, the bonus tokens are on, and rounds have two questions of
*true or false*.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TOKEN-01 | During a round's intro, place a token, twice; take it back, twice; place it again. Try during the reading, question, reveal and ranking. Repeat with the setting off, then absent | 3 tokens at first, 2 once placed, 3 once taken back, never less for a second tap. After the intro, placing and taking back are refused. Without the setting, tokens are refused and no phone hears of them | S8 | unit |
| TOKEN-02 | Ana with a token, Bob without: both right at 2 s, both wrong, both silent; an *estimate* 8 % away at 2 s; the next round, without a token | 113 (112.5) and 75; −25 each; 0; 169 (168.75) and 113 (112.5); the usual points | S8, R | unit |
| TOKEN-03 | The last round, doubled, with a token: right at 5 s, then wrong | 197 (196.875: neither 196 nor 198), then −50 | S8, R | unit |
| TOKEN-04 | In a team of three, one places a token; a second taps too, then wants to take it back; the first takes it back; the second places it, then is removed from the game | One token only; the three phones say who placed it. The second is refused, the first is not. After the removal, another member can take it back | S8, G1 | unit |
| TOKEN-05 | Try during the intro of a mini-game before a round, of a duel, of a *rising ladder* | Refused each time | S8 | unit |
| TOKEN-06 | Four rounds, a token on each of the first three | 2, 1, then none left; refused in the fourth, which is worth its usual points | S8 | unit |
| TOKEN-07 | Two sides out of three place a token: everything the main screen and phones receive, from the intro to the second question's reveal; again with a first question skipped before its reveal | Before the first reveal, only a side's phones know of its token. At that reveal, the main screen names the two, best ranked first; nothing more at the next. With the skip, or after a mini-game and a duel just before the round, it is said at the round's first reveal | S8, G1 | unit |
| TOKEN-08 | With a token: skip both questions; skip one, answer the other; a blind test whose tracks cannot be played any more, after one question; a round played to its end; a round where nobody answers | Given back, spent, given back, spent, given back, which the phone says at the ranking. The points won in the blind test stay multiplied | S8, G1 | unit |
| TOKEN-09 | Ana has a token and is right at 2 s; she has used *double*; then Bob, right too, steals from her | 226, twice her 113. Bob takes 57 (half of 113) | S8, S7 | unit |
| TOKEN-10 | Restart the server during the intro, then during a question, with a token placed; open a game saved before the tokens | The token is still placed, and can be taken back during the intro. The older game goes on without tokens | S8, G6 | unit |
| TOKEN-11 | Print the timeline of a game where a token is placed, taken back, placed again, then given back | Each of these, with author and round; the reveal says whose gain was multiplied. What the server prints names nobody | S11 | unit |
| TOKEN-12 | Finish a game of three rounds with a token on the second | The phone's summary marks only that round. The points of the rounds add up to the score | G3 | unit |
| TOKEN-13 | Send a token's message with a wrong value, from the main screen, from a phone during a question, then during an intro | Nothing changes; an error for the phone during the question; placed during the intro | S8, S10 | network |
| TOKEN-14 | A round with a token in French, phone of 320 px, main screen of 1920 × 1080; then nine players place one | The phone says how many tokens are left and what one does; one tap places it, another takes it back. "×1,5" in the header during the questions. The main screen names the player at the first reveal, then eight of the nine and how many others. Nothing overflows at any size; the main screen does not scroll | G1, S12 | e2e |
| TOKEN-15 | On the setup page, create a game with *Bonus tokens* untouched, then switched on; read the rules on a phone, in English | Off at first, explained in a box. The rules mention the tokens only when on. The duration does not change | S8, G2, G3 | e2e |
| TOKEN-16 | A rules file with one token, which doubles | The numbers are those of the file, on the phone too | R, I | unit |
| TOKEN-17 | Ana with a token, Bob without, answers worth the same: a word of her own in *categories*; the five that fit in *avoid the intruder*, then the intruder; a round of *this one, that one or both*, of *chain of memory* | 30 and 20, the word itself showing 30 on Ana's phone; 150 and 100, then −25 each; in the two others, one and a half times Bob's points, within one point of rounding | S8, R | unit |

## Shared pot

Unless stated otherwise, every player is alone, the shared pot is on, and the round tested is the pot round.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| POT-01 | Start many games of eight rounds of every kind, the last doubled, with three players. Repeat with two players; setting off; setting absent; *estimate* alone. Then games of two rounds, the last doubled or not, and of one round | Exactly one pot round, of *choose your risk*, *true or false* or *four hints*, not always the same; none in the few games that drew none of these kinds before the doubled round. None in the next four. With two rounds, never the second when doubled; otherwise either one. The only round of a game can be one | S8 | unit |
| POT-02 | Seven players in *true or false*: 1, 2, 3, 4, 5, 6, then 7 of them right, some at 0.5 s and some at the limit, the others wrong; then one silent and one wrong | 150, 150, 100, 75, 60, 50 and 43 for each right one, whatever the time, without speed bonus; −25 for the others. Then 0 and −25 | S8, R | unit |
| POT-03 | Three players in *choose your risk*: what phones and main screen show; answer with two choices, typed, then with four. In *four hints*: right at 1 s, right with one letter missing at 30 s, wrong; then two exact answers and one with a letter missing | Four choices at once on both, before the reveal too, never which one is right. The first two answers are refused. In *four hints*, 150 for both, no loss for the wrong one; then 100 for each of the three | S8 | unit |
| POT-04 | A team of three and two lone players. *True or false*: two members right and one wrong, then the reverse. *Choose your risk*: one member right, two wrong; one lone player right too | The team votes: a whole share, then −25. *Choose your risk*: a whole share whatever the wrong answers, 150 for each of the two sides | S8, S7 | unit |
| POT-05 | Seven players right, one with a bonus token; then one alone, with a token | 64 (64.29: not 65) and 43 for the others; then 225 | S8, R | unit |
| POT-06 | Three players right: one has used *double*; then one steals from another; then one blocks another | 200 for the first. The thief wins 50 more, taken from the other. The blocked one wins nothing | S8, S7 | unit |
| POT-07 | The pot is drawn for a round whose kind has no question left; then for one that begins with two sides, the third player joining after it | Both times, the pot moves to a later round; in the first case, the first one of another kind that can be one. Still one per game at most | S8 | unit |
| POT-08 | Skip a pot question at its reveal; restart the server during the round; open a game saved before the shared pot | The shares are taken back. The round is still a pot round. The older game goes on as usual | G4, G6 | unit |
| POT-09 | Everything the screens receive during a pot round | Announced from the intro on, with its points. Nothing says how many are right before the reveal, which gives between how many, and how much each. A mini-game after the round is worth its usual points | S8, G1 | unit |
| POT-10 | The printed timeline of a game with a pot round, and a phone's summary | Which round is the pot, announced at the start; at each reveal, the number of sides right and the share. The summary marks only that round. What the server prints names nobody | S11, G3 | unit |
| POT-11 | A rules file with other values for the pot | The points to share and the limit are those of the file | R, I | unit |
| POT-12 | A pot round of *choose your risk* in French, phones of 320 px, main screen of 1920 × 1080 | Both screens announce "Cagnotte : 300 points à partager" and have the four choices, without scrolling. The reveal says between how many the points were shared. Nothing overflows at any size | G1, S12 | e2e |
| POT-13 | A pot round of *four hints* in English; on the setup page, *Shared pot* untouched, then switched off; read the rules | On at first, explained in a box. No value next to *Send*. The rules mention the pot only when on. The duration does not change | S8, G2, G3 | e2e |
| POT-14 | Start many games of two rounds of *true or false* and *estimate*, the last doubled, with three players, then of two to five rounds with two: the options that the rules on the phones follow, before and after the start | Before the start, the pot is announced. After it, only in the games that have one, never with two players | G3, S8 | unit |

## Mystery star

By default, every player is alone, the star is on, and it is worth 50 points a tile.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| STAR-01 | Many games: three rounds, pictures of every subject and source; two rounds; setting off; setting absent; only posters, dishes, animals, games and Pokémon | A person, a painting or a place, from Commons or a pack's folder, varied, at the level of the game when there is one. Others: the game starts without a star | S8, S9 | unit |
| STAR-02 | Games of 3, 5, 8, 12 and 20 rounds; restart the server during a ranking | Tiles left as in the table: at least one leaves at the first ranking, 10 are gone at the last, none comes back, in a varying order. The restart uncovers nothing | S8, R | unit |
| STAR-03 | Four players, 8 rounds. At the first ranking: the right name, the right one with a letter missing, a wrong one, nothing | No screen says who is right before the ranking ends. Then the star's reveal: 500 for the first two, nothing for the others, no loss; then the next round. The star never comes back, at later rankings or before the podium | S8, G1 | unit |
| STAR-04 | Wrong at the first ranking, then a second name there; right at the second ranking. Also propose an empty name, one of 81 characters, one before the first ranking, one during a question | Second name refused. The phone says the first was wrong during the next intro, not before. 450. The last four are refused and cost no try | S8, G1 | unit |
| STAR-05 | Two team members propose, the first one right; a lone player is right too | The second is refused, and sees the name and its author. 500 once for the team, 500 for the player | S8, S7 | unit |
| STAR-06 | Games of *hidden picture* with few pictures, some with the star's subject under another key | Never the star's picture or subject | S8 | unit |
| STAR-07 | Nobody finds; *Stop* during a ranking with a right name proposed; *Stop* during a question | After the last question, the star and its credit for 10 s, then the podium. After *Stop*, straight to the podium: the right name scores, and the phones' summary names the star | S8, G1, G4 | unit |
| STAR-08 | Everything the screens receive before the star is found, then at its reveal | Neither name, credit, address, file name, nor which tiles will leave. Then the name and the credit | S8, S3 | unit |
| STAR-09 | Request the picture with the game's key; a wrong key; another number; in a game without a star | The file, without its kind or name; then refusals | S8, S10 | network |
| STAR-10 | The server requests an existing Commons picture, twice; one of another site; a redirect; a file that is not a picture; one too heavy; a site that does not answer | Gets the first, asked for once. Never asks the other site. Gets none of the others, without failing | S8, S10 | unit |
| STAR-11 | Picture unavailable before the first ranking; three times in a row, during a round of *hidden picture* with other pictures of the same subjects; after the first ranking | Another, never one already tried nor a picture or subject of that round; no star, the game goes on; nothing changes, the star can still be found | S8 | unit |
| STAR-12 | Restart the server during a ranking with names proposed; during the star's reveal; open a game saved before the star existed; restart without the star's pack | Names kept. The reveal starts again, points given once. The last two go on without a star | G6 | unit |
| STAR-13 | Timeline of a game with a star, and the summary of a phone | Picture and name at the start; each name proposed, by whom, right or not; tiles at each ranking; who won what. In the summary, the star's points are apart from the round's, even if every question of that round, the first or a later one, was skipped. What the server prints names nobody | S11, G3 | unit |
| STAR-14 | A rules file with other star numbers; with zero tiles, or a share of leaving tiles above one | Used; the server refuses to start and names the setting | R, I | unit |
| STAR-15 | Duration of a game with the star: 8 rounds, then 2 | 10 s more for each of the 7 rankings and 10 s for its reveal; nothing more | G2 | unit |
| STAR-16 | In French, phone of 320 px, main screen of 1920 × 1080: a wrong name at the first ranking, a right one at the second; pause while the star is shown | Only missing tiles show the picture; the main screen's page holds neither its address nor its name. The field, then the name sent. Then the whole picture, its name, credit and finder, during the pause too. No scrolling on the main screen, no overflow | S8, G1, S12 | e2e |
| STAR-17 | *Mystery star* on the setup page: a pack with a picture; this pack off; two rounds; the rules; a server without any picture; in English, a game to the podium, star not found | On by default, with an explaining box and a longer duration. The next two: not available, the box says why. In the rules only when on. Absent. The picture before the podium | S8, G2, G3 | e2e |
| STAR-19 | Thirty players with long names, at a ranking, main screen of 1920 × 1080, picture taller than wide; then a theme to choose | The star, its points and the full ranking, without scrolling. The tall picture has three columns of tiles and four rows | G1, S12 | e2e |
| STAR-20 | At the ranking where the star is found, the last side has asked for a duel | The star first, no screen mentioning the duel; then the duel, then the round | S8, G1 | unit |
| STAR-18 | Real site, first two rankings, on a television | The picture is there at the first ranking; its uncovered part is sharp | S9 | manual |

## Rising ladder

By default: 15 questions, two lone players, Ana and Bob. "Climbs" means a right answer. "The team" is
Ana, Bob and Cleo, in this order, against Dan, who plays alone.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LADDER-01 | Ana and Bob both climb to the top, at 2 s | 15 questions of 40 s. Both scores: 0 until the 15th, then 2000, no speed bonus. Then the ranking | R | unit |
| LADDER-02 | Leave at each of the 15 questions, by stopping, then by a mistake | Stopping: 0, 50, 100, 150, 200, 300, 380, 460, 550, 650, 800, 950, 1100, 1300, 1600. Mistake: 0 for the first five questions, 300 for the next five, 800 for the last five | R | unit |
| LADDER-03 | With 500 points before: a mistake at question 2; time runs out at question 3, phone connected, then disconnected | 500: no penalty. Counts as a stop: 600 | R | unit |
| LADDER-04 | Ana falls at question 1, Bob climbs. She then answers right, wrong, nothing; sends a lifeline | She is in the audience: +10, 0, 0. Lifeline refused | R | unit |
| LADDER-05 | Ana stops at question 3, Bob makes a mistake at question 4 | Main screen: Ana's name at the reveal of question 3, Bob's alone at that of question 4. The ranking follows at once | R | unit |
| LADDER-06 | The admin taps *Stop* while Ana holds 100 points of the ladder, Bob having left with 50 | The podium shows 100 and 50 | R | unit |
| LADDER-07 | Last round doubled: Ana stops at question 4; Bob falls at question 6, then answers right in the audience while Cleo climbs | 300; 600, then 620. The phones show these values | S6, R | unit |
| LADDER-08 | Draw 50 ladders from the repository's French packs, then the English ones, in easy and in hard | French: three questions of each level from 1 to 5. English: five of each level from 2 to 4. Never going down, never the same twice, at least eight themes. The game's difficulty changes nothing | R, S13 | unit |
| LADDER-09 | *Skip* question 2 once Bob has used *peek* and Ana has answered; at the reveal of question 2, where Ana fell; at the reveal of question 15 | Replaced by another question of the same level and number. Lifeline given back. Ana climbs again, with her previous score. At the top, points taken back, question 15 asked again | R, G4 | unit |
| LADDER-10 | *50:50* | For this player only, the right choice and the first of `wrong` remain. The two others are refused; the player can still answer | R | unit |
| LADDER-11 | Five players. Ana uses *ask the room* when two others have answered; then the rest answer | She alone sees two answers out of four, then the others live, by choice, her own not counted | R | unit |
| LADDER-12 | Ana peeks at Bob before he answers. Then, in separate games, he answers; stops; lets time run out; answers in the audience; passes in the audience | She sees that he has not answered yet. Then his choice; that he stops; no answer; his choice; no answer | R | unit |
| LADDER-13 | Ana peeks at Bob: everything the server sends to Bob and the main screen, up to the ranking | No trace of a lifeline, its user or its target | R | network |
| LADDER-14 | Ana peeks at Bob, who answers at 39.9 s, received by the server at 41 s | She sees it, and can answer up to 55 s; the reveal follows her answer at once. Bob could not have answered at 40.5 s | R, S5 | unit |
| LADDER-15 | No lifeline, or only *50:50*; *peek* and *ask the room* on the same question; a lifeline, and an answer before the limit | The question ends at 40 s; at 55 s, not 70; at 40 s at the latest | R | unit |
| LADDER-16 | Ana, last one climbing, uses *ask the room*, then *peek*. Her possible *peek* targets with four players, one fallen, then with 40 | Both show the audience. Those who climb are offered first, 30 sides at most | R | unit |
| LADDER-17 | A game with a single player | Only the 50:50 is offered; the others are refused | R | unit |
| LADDER-18 | The same lifeline twice, on the same question, then on the next; one during the reading, during a pause, after having answered; *peek* at oneself, one's own team, somebody unknown | Used once. All others refused, nothing used up | R | unit |
| LADDER-19 | Bob arrives during the ladder | He is in the audience: 10 points per right answer, no lifeline | R, G6 | unit |
| LADDER-24 | Bob and Cleo have voted, not Ana: Dan asks the room, then peeks at the team; then Ana votes like Cleo | Two answers out of three. The peek shows nothing yet: votes are not the team's decision. Then Ana's and Cleo's choice | R | unit |
| LADDER-25 | Two teams, actions on: the last reveal before the ladder, the ladder, its last reveal. The last team before it has the actions again | No action before or during the round; at its last reveal, actions for the next round. Those that the last team has again are kept, and the team last after the ladder has them too | S7, R | unit |
| LADDER-26 | Draw many games: 1, 3 and 8 rounds with the ladder and others; the ladder alone, 8 rounds; the ladder and *true or false*, 14 questions in all | Exactly one ladder, at any place, without a theme or a theme choice before it. A game of one round. No ladder | S8 | unit |
| LADDER-27 | Restart the server during question 3, after a lifeline; then during its reveal | Question 3 replaced, lifeline given back, Ana still holds 100. Then the ladder goes on | G6, R | unit |
| LADDER-28 | The admin removes a team member who has voted; in another game, the last player climbing | That vote no longer counts; the team decides without them. The round ends after the question | S7, G6, R | unit |
| LADDER-29 | Two phones and the main screen, in French. Ana uses the three lifelines, then answers; Bob stops | The four choices on every screen, the ladder on the main one. Each lifeline shows its result, then cannot be tapped again. The reveal tells Ana that she climbs, Bob what he keeps; the main screen tells who left | R, G3 | e2e |
| LADDER-31 | Rules file: 10 questions and an audience at 0 point; then 16 questions with 15 values | The ladder stops at 800. Then the server refuses to start and names the value | S6 | unit |
| LADDER-32 | Time runs out on Ana's phone just after she tapped *peek*, accepted by the server | Her phone does not count as having answered: she can use the extra time | R | network |
| LADDER-33 | In a team holding 200 points, one member votes wrong; another peeks at Dan, then votes to stop at 45 s, as does the last one. In another game, a peek at somebody who stops during their extra time | A stop, not silence: the team keeps 200. The peek shows a stop | R | unit |
| LADDER-34 | Ana's and Cleo's phones pass at the limit; Bob's vote, tapped just before it, reaches the server a second later. Dan has used *peek* on the team | The vote is waited for and counts; until then, Dan sees that the team has not decided | R, S5 | unit |
| LADDER-35 | At the ladder's last reveal, a team uses an action for the next round; the admin taps *Skip* | The question comes again without that action, which is given back | S7, R, G4 | unit |
| LADDER-36 | On a slow network, a player taps a choice that the *50:50* has just removed | Not shown as sent: the player can still answer | R | network |
| LADDER-37 | Two lone players, actions on. The last one has the actions again just before the ladder, not the last round; the other is last after it | Kept after the ladder, and the other player has them too | S7, R | unit |
| LADDER-38 | An action used for a round that ends at once for want of music, a ladder being next. Then a ladder as last round | Given back: nothing is moved in the ladder. Then nobody is told of having the actions again, which would be of no use | S7 | unit |
| LADDER-39 | In the team, Ana and Bob vote right, Cleo wrong. Then Ana is right at 2 s, Bob wrong at 3 s, Cleo passes; then the other way round | The team climbs twice (majority, then first vote), then falls. Until the last vote, the question goes on and the main screen counts no answer for the team; it ends once the last connected member has voted | S7, R | unit |
| LADDER-40 | In a team of three holding 50 points: two vote to stop, one for the right choice; one stops first, the two others choose differently; one chooses right, the two others pass; all pass; nobody says anything, phones connected, then disconnected | Stops with 50, twice. Climbs: a blank vote leaves the choice to the others. Stops with 50, three times | S7, R | unit |
| LADDER-41 | In the team, Bob passes, then tries a lifeline; Ana and Cleo tap *50:50* at the same time; at the next question, Cleo tries it again. Then Ana uses *peek*, and Cleo votes at 50 s | Refused: Bob has voted. Used once, shown on the three phones, not on Dan's. Used up for the whole team. The whole team has the extra time | R | unit |
| LADDER-42 | Ana votes for a choice that Bob's *50:50* then removes, Cleo for one that remains. Ana votes again; in another game, she does not | Ana's vote is given back; her phone says so and offers the two choices left. Cleo's stays. The question waits for Ana; her second vote counts with its own time. Without it, her first does not count | R | unit |
| LADDER-43 | Ana's phone clock is ahead: it has just sent a blank vote at the end of the time when Bob uses *ask the room* | Vote given back, and she can use the extra time | R, S5 | unit |
| LADDER-44 | Bob votes, then is disconnected. In another game, he is disconnected before voting, Ana and Cleo vote and Dan peeks at the team; Bob comes back in time and votes. Then the whole team is disconnected; one member comes back and votes | Bob's vote counts. In the second game, the team has decided without him, and Dan sees it; then Bob's vote counts too, and Dan sees the new decision. Finally, no team decision before the last vote | S7, R, G6 | unit |
| LADDER-45 | The team on phones of 320 px, in French. Ana votes for a wrong choice, Bob uses *50:50*, Ana votes again, Bob votes to stop, Cleo passes | Each phone says: one answer for the team, the most voted, then the first vote. All have the lifelines, *Stop* and *Pass*. Ana is told that her choice has gone. Those who voted see the others' votes live. At the reveal, each phone gives the team's answer and its player's | S7, G3, R | e2e |
| LADDER-46 | Load a game of an older version, saved during a team ladder where members decided in turn; then one saved at a reveal where a team and a lone player had stopped | The question is asked again, and the team votes. The reveal shows both as stopped, and the game goes on | G6, R | unit |
| LADDER-47 | A team that has left the ladder votes right by two votes to one; then wrong; one member votes to stop | 10 points in all, not each. 0. Refused: nothing left to stop | R | unit |

## Music blind test

A *track* is a sound file or an excerpt of Deezer. "Four choices" is worth 100 points, a free answer
150.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| MUSIC-01 | At 2 s: four choices, right, wrong; free answer for a film, right, one letter missing, wrong | 150, −25; 225, 169 (168.75), −25 | S6, R | unit |
| MUSIC-02 | Free answer to a song at 2 s: both parts right; artist alone; title alone, with a wrong artist; both close; artist right, title close; both wrong; only one field filled, wrong | 225; 113 (112.5) twice; 169 (168.75); 197 (196.875); −25 twice | R | unit |
| MUSIC-03 | In a team, one member finds the artist, another both, a third nothing | 169 (225 less a quarter): an answer with one part right is not wrong | S7, R | unit |
| MUSIC-04 | For a song: empty answer, two choices, free answer of one field; for a film: two fields | Refused; the player can still answer | R | unit |
| MUSIC-05 | Everything the phones and the main screen receive before the reveal | Phones: neither the track's origin nor which choice is right. Main screen: no choices | S3, S10, R | unit |
| MUSIC-06 | Tracks without `wrong`, two of the same film; a theme with only three different answers | Four different choices of the same theme, the right one once. The theme is never offered | R | unit |
| MUSIC-07 | The phones are ready, and the main screen has the track loaded 5 s later; then it reports that it cannot play the previous question's; then it is opened again | The reading phase starts once loaded, not before. A late report on another question changes nothing. The reopened screen must load the track too | S5, R | unit |
| MUSIC-08 | Unplayable on the main screen: one track; three in a row; two, twice, with a question played in between; the only track left | Another of the same theme, scores unchanged, actions used kept; the round ends; it goes on, twice | S8, R | unit |
| MUSIC-09 | The main screen says nothing for 10 s; then it has the track, or cannot play it | A pause that says why; then the game resumes alone, with another track in the second case | R | unit |
| MUSIC-10 | Start before the admin's computer folder is chosen, although another kind could be played; restart the server during a blind test with that folder | The game does not start. Scores kept, game paused, tracks still from the folder | S4, S9 | unit |
| MUSIC-11 | File names: a number in front, brackets at the end, several ` - `, underscores, a folder per theme in French and in English, deep folders, another kind of file, a song without ` - ` | The artist, answer and theme of [the format](pack-format.md#a-folder-of-music); the last two are left out | K | unit |
| MUSIC-12 | Start the server with a folder of music; a pack with a `media` folder; a missing file, a path that leaves the folder, both `media` and `deezer`, or none | Tracks in a pack of their own, in both languages; each fault is reported and leaves out only its question | S9, K | unit |
| MUSIC-13 | Request the current track with the game's key, a wrong key, another question's number; send the file names with a wrong key, once the game has started, and more than 500 | The file, then refusals | S9, S10 | network |
| MUSIC-14 | At setup, choose music on this computer and only the blind test; on the main screen, start, choose a folder without music, then one with some; play a question | *Start* waits for the folder; the screen says what it found; music from the opening of the answers, 15 s at most; no file sent to the server | S5, S9, R | e2e |
| MUSIC-15 | Reload the main screen during that round | The game pauses and asks for the folder again; once chosen, it goes on | R | e2e |
| MUSIC-16 | A question of a blind test, its reveal, then a question of another round | No tune or beat during the first; both back in the reveal and the other round | G3 | e2e |
| MUSIC-17 | *Pause* in the middle of an excerpt, then *Resume*; *Next* in the middle of another | The music stops, then goes on from where it was; it stops at the reveal | G4, R | e2e |
| MUSIC-18 | The online blind test with a simulated Deezer; then a Deezer that does not answer | The main screen requests the track and plays its excerpt; the phones contact nobody else. Then the round ends and the game goes on | S9, S10, R | e2e |
| MUSIC-19 | On a phone, answer a song with four choices; the next with two fields, only one right | The result, the right answer "Artist – Title", the points, and the *Flag* button | S3, R | e2e |
| MUSIC-20 | Switch the sound off, then start a blind test; switch it on | The game pauses and says that the sound is off; then it goes on | R | e2e |
| MUSIC-21 | The repository's pack `deezer`, in normal difficulty | A full round in *music*, *films and series* and *video games*, in each language; no track twice, no file address | S9 | unit |
| MUSIC-22 | With the real Deezer, play a round of each theme | Each excerpt is the right one, and starts without waiting | S9 | manual |
| MUSIC-23 | With a pack that knows "The Elder Scrolls V: Skyrim", also called "Skyrim", put the file `games/The Elder Scrolls V Skyrim - Dragonborn.mp3` on the server, then in the admin's folder; type "Skyrim" | Right, in both cases | R, K | unit |
| MUSIC-24 | Import the pack `deezer` from saved answers: a cover, a concert, a remix, a namesake whose name starts the same, a track without an excerpt, the right recording twice | Only the right recording, the best known one; titles not found are left out and named; languages as in the list | S9, K | unit |
| MUSIC-25 | Prepare a library: a title of the list, the same in concert, a file without tags but well named, another song, an unreadable file; again; then with `--all` | One excerpt of 30 s per title, in its theme's folder, under a name that the server reads back; nothing is made twice; `--all` adds the other song; what is missing is listed | K | unit |
| MUSIC-26 | Prepare the anthems from saved answers: a free recording, one whose licence forbids changes, a country with two recordings, a failed download | A pack accepted by the server, in both languages, with only the free ones and their credits; the others are named | S9, K | unit |
| MUSIC-27 | *Next*, four times in a row, while the track loads | Another track each time; the round does not end | R | unit |
| MUSIC-28 | A file of 70 s, one of 40 s, an online track with `start` at 5 s | Heard from 30 s, the beginning, 5 s | R | e2e |
| MUSIC-29 | Choose a folder of 510 tracks | The main screen says that it found 500 | K | e2e |
| MUSIC-30 | The same title online, in the admin's folder under another of its names, and in a pack with files; play until nothing is left. Then a theme with three different titles, one of them under two names | Played once, from a file. The choices never hold two names of one title. The theme is not offered | S9, R | unit |
| MUSIC-31 | Deezer gives the first track's address after the second was asked for; its page does not open the first time; it fails, then *Resume* once it works again | Always the question's excerpt; the next track is asked for again; *Resume* tries again | S9, R | e2e |
| MUSIC-32 | Switch the sound off during the reveal, then go to the next question; reload the main screen in the middle of a question | A pause in both cases, ending alone once the sound is back | R | e2e |
| MUSIC-33 | Many whole rounds of ten songs with the repository's packs, in each difficulty | No choice is a title already played in the game. Among the choices already shown as wrong, the right answer is found as often as by chance, no more, no less. An artist never comes twice alone: four different artists, or in hard two artists twice each | R | unit |
| MUSIC-34 | A theme with songs known only in French and others known everywhere, at levels 1 to 3, some by the same artist. Draw one song's choices many times in easy, normal and hard; then once that artist's other songs have been played | Easy: songs of every other artist. Normal: only those known in the same languages, nearest level first. Hard: always one by the same artist, two by another; then three artists, as in normal | R | unit |
| MUSIC-35 | A theme with four tracks at the game's levels and two at another level; play until nothing is left. Then without those two | Four different choices each time. The two come only once fewer than three unplayed titles are left, before any title already played; then titles already played | R | unit |
| MUSIC-36 | A round that draws from every theme, where a theme's only track cannot be played | One of another theme replaces it | R | unit |

## Clips

*Film clips*, *year of a song* and *what happens next* play a YouTube video on the main screen. In the CI, the
test browser replaces `https://www.youtube.com/iframe_api` with a fake player driven by the test.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| CLIP-01 | A film at 2 s: four choices, right, wrong; free answer, right, wrong | 150, −25; 225, −25 | S6, R | unit |
| CLIP-02 | Everything the phones and the main screen receive before the reveal of a film question | Phones: neither the video nor which choice is right. Main screen: no choices | S3, S10, G3 | unit |
| CLIP-03 | Play a film question | The answers open with the excerpt, which stops after 15 s; meanwhile, no countdown or tune from the application, and the phone already has the two ways to answer and *Pass*. Then the mood of the main screen turns to the phones, and the jingle alone plays until the time is up | S3, R, G3 | e2e |
| CLIP-04 | Measure the player during a film's excerpt, then at the reveal, at 768 and 1920 px | At least 60 px out of the frame at top and bottom, the whole picture inside, over half of the player visible; then the whole player | S9, R | e2e |
| CLIP-05 | The player answers with error 101; three times in a row; then the main screen says nothing for 45 s, and gives up | Another excerpt of the same theme, never a song, scores unchanged; the round ends; a pause, then the game goes on alone with another excerpt | S8, R | unit |
| CLIP-06 | Before a film question, the player "plays" without moving on, and guesses up to one second more: for 20 s; for 60 s; *Resume* during the pause | A message, the player still cropped, then the question; a pause that ends alone; the video is asked for again | S5, R | e2e |
| CLIP-07 | The video's time stops in the middle of the excerpt, then again after it was loaded | A pause, then the excerpt resumes at the same instant; the second time, the question goes on without it | R | e2e |
| CLIP-08 | During an excerpt: *Pause* and *Resume*; *Next*; reload of the main screen; sound off, before the video and in the middle of it | As MUSIC-17, 27, 32 and 20; no player on screen during the pause; in the middle, the video goes on silently | G4, R | e2e |
| CLIP-09 | The player ignores the start it is given | The excerpt still begins at the right instant | R | e2e |
| CLIP-10 | Headers of the main screen, a phone and the home page | YouTube is only allowed on `/host/…`; its request carries a Referer cut down to the domain | S10 | e2e |
| CLIP-11 | A pack with an identifier of 10 characters, or without `youtube` | Question left out and reported, the others played | K | unit |
| CLIP-12 | Import from saved answers: a deleted video, one that cannot be embedded, one of "YouTube Movies", a film with two trailers; titles with a subtitle, a volume, a place in a series, a working title | Only the right videos, one per film; the released title, never the series name or the place in it alone | S9, K | unit |
| CLIP-13 | Clips without `wrong`; play until nothing is left. Many games with three questions on one video | Four different films each time, never a song; no film twice. One of the three per game, each asked in some game | R | unit |
| CLIP-14 | A phone never says that it is ready, and the main screen has the video after 8 s | Starts at once: the phones only have their 3 s | S5, R | unit |
| CLIP-15 | A mini-game between two rounds of clips: the second round's first video is reported unplayable during its intro; then the main screen says nothing for 45 s. Three failures in a row after a mini-game. A duel, then a mini-game, before a round of clips | From the end of the question to that of the mini-game, the main screen has no video to play, then the next one to load. Another clip replaces it, scores unchanged; the pause that ends alone. The round ends. The duel, on a question of *choose your risk*, the mini-game, then the clips | S8, R | unit |
| CLIP-16 | In a last round that counts double, with a [bonus token](spec.md#bonus-tokens): right at 2 s, then wrong; a token on a round where no video can be played | 450 in each of the three kinds; −50, and 0 for a year. The token comes back | S6, S8 | unit |
| CLIP-17 | In a team of three, two give the same wrong answer, then one is right at 2 s; a team whose two members are wrong. Then, with actions, a *double* for the first side and a *steal* against it | 75 and −25, or 150 and 0 for a year: no vote. The actions apply as to any question | S7 | unit |
| CLIP-18 | Whole games with every kind of round but the *rising ladder*, short, then long, with mini-games, duels, tokens, shared pot and mystery star | 3, 3 and 3 clips of each kind, then 9, 8 and 8. No video twice, never two rounds of clips in a row, no shared pot on clips, no video under a mini-game | S8, R | unit |
| CLIP-19 | *Film clips* on a theme with a sub-theme of 20 films and 8 others; keep only the others, then only the sub-theme | Clips and choices come only from those that are on | S8, R | unit |
| CLIP-20 | The script that YouTube's script asks for is blocked, once | Another excerpt, whose video is played | R | e2e |
| CLIP-21 | A video that ends before its excerpt does | No pause: the question goes on | R | e2e |
| CLIP-22 | Switch the sound off while a video is being prepared; switch it on | The question waits for the sound, then starts with the ready video | R | e2e |
| CLIP-23 | Two main screens: the sound goes from one to the other between two film questions | At the second reveal, only the one with the sound has a video | R | e2e |
| CLIP-24 | Click on the player and give it the focus, in the three kinds: while it is being prepared, during the excerpt, at the reveal | Out of reach, except while the video of a year, whose title is no secret, is being prepared: an advertisement can be skipped | S9, R | e2e |
| CLIP-25 | The three phases of a film and of a year on a screen of 844×390, then 1024×500 | The player at least 200 px high, no sideways overflow; from 1280×720, all is there without scrolling | S9, R | e2e |
| CLIP-26 | A mini-game between two rounds of film questions; a duel between two rounds of songs with a year | Meanwhile, no player on the main screen and none prepared; the next video is then loaded as usual | G4, R | e2e |
| CLIP-27 | A film and a *what happens next* in a team, with a bonus token and actions, on phones of 320×568 | Token, choices, team-mates and actions all readable; the four choices without scrolling | S12, R | e2e |
| YEAR-01 | Gaps of 2, 4, 8, 16 and 17 years, answered at the limit | 100, 75, 50, 25, 0 | R | unit |
| YEAR-02 | Play a question of *year of a song* | The whole player, title included; no countdown, only the jingle at the end of the excerpt | S9, R | e2e |
| YEAR-03 | Import a video with a year in its title; a song with several years of release; one that other dates contradict | All left out | K | unit |
| YEAR-04 | In a team, one member has the right year, another is 30 years off | 100 at the limit: no wrong answer | S7, R | unit |
| WITNESS-01 | The phases of a question cut 22 s after its start, then of one cut after 9.5 s; answer right at 2 s, and wrong | Reading lasts until the cut, then the answers open; 150, −25 | S6, R, G1 | unit |
| WITNESS-02 | Everything the phones and the main screen receive before the reveal of a *what happens next* question | No view says which choice is right | S3, S10, R | unit |
| WITNESS-03 | The screens during the excerpt of a question, then after it | The text and the choices are on no screen, then on both. The player is cropped, then stops at the cut and leaves the screen, its next image never shown | S3, R, G1 | e2e |
| WITNESS-04 | A pack with a question without `start`, `cut` or `end`, one without three `wrong`, one cut 7.9 or 45.1 s after its start, one whose sequel lasts 1.9 or 30.1 s | All left out and reported; 8, 45, 2 and 30 s are played | K | unit |
| WITNESS-05 | *Next* during the excerpt | The answers open | G4, R | unit |
| WITNESS-06 | Everybody has answered a question whose sequel lasts 11 s | 13 s of sequel, 2 of them before the cut, on the main screen; until its end no view says which choice is right nor changes a score, and an answer is refused; then the reveal, with its whole break | R, G1 | unit |
| WITNESS-07 | During the sequel: *Next*; *Skip*; *Pause* for 30 s, then *Resume*; the main screen cannot play the video; the server restarts | The reveal; the question cancelled; the time left unchanged; the reveal at once; the question cancelled and the game paused | G1, G4 | unit |
| WITNESS-08 | The screens during the sequel, then at the reveal | The video goes on from 2 s before the cut, whole, with its sound and nothing else heard, up to `end`; the phones show the player's own answer, without the right one. Then the answer on both screens | R, G1 | e2e |
| CLIP-90 | Real YouTube, on the television: one round of each kind of clip, with an ad blocker, then without | The title is never visible in *film clips*, nor in *what happens next* before the sequel; nothing after the cut is seen or heard before the answers are in; the picture is sharp; an advertisement changes no score | S9, R | manual |

## Avoid the intruder

Six propositions: five that fit and the intruder.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LIST-01 | At the limit, with 100 points before: the five that fit; three of them; one; the intruder with the five others; the intruder alone; a pass | +100, +60, +20, -25, -25, 0. Right, partly right twice, wrong twice, none | S6, R | unit |
| LIST-02 | The five that fit at 2 s, then at 13.5 s; three of them at 2 s | 150, 125, 90 | S6, R | unit |
| LIST-03 | The propositions on the phones and the main screen, over whole rounds | 6 questions of 25 s. Same order on all screens. The intruder takes each of the six places at some time. Before the reveal, nothing tells how many fit or which one does not | G3, R | unit |
| LIST-04 | Send a proposition twice, a place that does not exist, no proposition; the message holds seven places | Refused; the player can still answer | R | unit |
| LIST-05 | On a phone of 320 px, tap three propositions, tap one of them again, send. A second player taps two, reloads the page and waits. A third touches nothing | Taps shown by more than a colour. *Send* needs at least one proposition tapped. The second player finds the two taps again, sent at the limit. The third passes. No overflow, all propositions visible | G1, R | e2e |
| LIST-06 | The reveal | The five that fit, the intruder apart, with how many players tapped each; on the phone, which of its taps were right | G3 | e2e |
| LIST-07 | In a team, at the limit: three right ones and five right ones; five right ones and somebody with the intruder; two members with the intruder | 100; 75; -25, once | S7 | unit |
| LIST-08 | Every list of the repository's packs | Six propositions of 40 characters at most, different whatever their case and accents; the text does not hold the intruder. At least 200 lists made from Wikidata in each language, of at least 12 templates, and 60 more in French, written by hand. A full round in each difficulty, in at least five themes | S9, S13, K | unit |
| LIST-09 | Import lists from saved answers of Wikidata | Five propositions given by the source for the statement, and an intruder of the same nature that it does not give. An item tied by the source to the statement in any way is never its intruder. The same import gives the same lists | S9, K | unit |
| LIST-10 | A player with four right propositions out of five in two questions, then all in a third; the podium. Two players tap the same propositions in another order | Partly right twice, then right; the game's share of right answers ignores the partly right ones. The journal gives the propositions in clear | G3, S11 | unit |

## This one, that one or both

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| PAIR-01 | With 100 points before: right at 2 s, 5 s and 8 s; wrong; a pass. With each of the three answers as the right one, and with 60 points set in the rules | 75, 63 (62.5), 50, -25, 0; 90, 75, 60, -25, 0 | S6, R | unit |
| PAIR-02 | A round in a game that draws from every theme, then in one of one theme | 8 questions of 8 s, all of the same group. The introduction gives every screen the two options, before any question. The three choices keep the same order: first option, second one, both | R | unit |
| PAIR-03 | Two rounds with two groups of 12 in the packs, then a third; one group of 12 and one of 5, in a theme each, in rounds of one theme; 20 and 5 in the same theme, restarting the server after a round | The two groups, one each, then another kind of round. Only the large group's theme is offered; once played, the small group gives a round of 5. The large one first again; the group played before the restart does not come back | S8, R | unit |
| PAIR-04 | Set 12 questions, then 13 | Created; refused | S8 | network |
| PAIR-05 | In easy, a group whose questions are all of level 5, and everybody right at once in an adaptive game | The group is played. The level rises, and the round's questions stay those of the group, without repetition | S8, R | unit |
| PAIR-06 | A team of three: right at 6 s and at 7 s, *both* wrong at 1 s; two wrong and one right; three different answers, the right one first; one right and two *Pass*; three *Pass* | 58 (58.3): the majority, with the time of its first vote. -25, once. 75: the first vote decides. 75. 0. Each phone of the team and the main screen give the team's answer | S7, G3 | unit |
| PAIR-07 | Phone of 320 px and main screen of 1920 px, in French: the introduction, a question answered with *both*, the reveal | The two options at the introduction, on both. Three large buttons, the third "Les deux". The reveal shows how many chose each. No overflow | G3, R | e2e |
| PAIR-08 | Every group of the repository's packs | In a group: the same two options, 12 different questions, at least three of each answer, and no text naming a right option when the answer is a single one. At least 25 groups in French and 8 in English | S9, S13, K | unit |
| PAIR-09 | A question with one option, three options, the same option twice, another answer than `a`, `b` or `both`, without `subtheme`; a pack where two questions of a group have different options | All refused; a correct one is accepted | K | unit |

## Chain of memory

A chain of six questions, in normal, unless a case says otherwise.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| CHAIN-01 | All right at 2 s; all right at the limit; two swapped; four right, two empty; six wrong, with 100 points before; a pass | 180; 180 (no speed bonus); 120; 120; 0, no penalty; 0 | S6, R | unit |
| CHAIN-02 | Right answers in other cases, without accents, with an article, with one letter missing in "Danube", with an accepted variant | 30 points each, each marked right on the phone | R | unit |
| CHAIN-03 | A round in easy, normal, hard; in an adaptive game at level 1.5, 2, 3, 3.5 | 5, 6, 7 questions; 25, 30, 35 s without answers, then 50, 60, 70 s to answer. Adaptive: 5, 6, 6, 7 questions. The ranking comes after a single chain | R, S8 | unit |
| CHAIN-04 | Send the answers during the questions; once they are over | Refused as too early, the player can still answer; taken | R, S5 | unit |
| CHAIN-05 | Send five texts, seven texts, six empty ones, six of 80 characters | Refused three times; taken | R | unit |
| CHAIN-06 | On a phone of 320 px and the main screen, follow the questions; type the answers, go back and change the second one, send. A second player types two answers, reloads the page and waits for the limit | Both show the same questions one by one, without any field, then only numbers: no question is left on any screen. The change counts. The second player's two answers are still there, and sent at the limit | G1, R | e2e |
| CHAIN-07 | Reveal | Each question with its answer on both screens; on the main one, how many players had each; on the phone, what was typed and which were right | G3 | e2e |
| CHAIN-08 | In a team, one member has three right answers, another five; then one has five, another all wrong | 150 both times | S7 | unit |
| CHAIN-09 | Pause during the third question, then resume; *Next* during the fourth one | The third question again, for the time it had left; the answers open at once, with all their time | G4, R | unit |
| CHAIN-10 | Read every chain of the repository's packs | Seven different questions with short answers, no two the same once typed. At least 40 chains in French, 15 in English | S9, S13, K | unit |
| CHAIN-11 | Play it in a *short*, then a *long* game; ask the server for two chains | One chain each time; refused | S8 | network |
| CHAIN-12 | A refused answer at the third place, another at the fifth; flag the question | The review file holds the flag, once, with all the answers of the player in their order | G5 | unit |
| CHAIN-13 | Data sent to phones and main screen in a whole round before the reveal; the journal | Questions, never an answer; questions, expected answers and each player's, in clear | S10, S11 | unit |
| CHAIN-14 | Check a chain of six questions, of eight, one without an answer, with a question of 101 characters, with an answer of 41 | All refused; a correct one is accepted | K | unit |
| CHAIN-15 | On a phone, the rules of a game in teams with *avoid the intruder*, *this one, that one or both* and the *chain of memory*; of the chain alone, without teams | Mistakes cost points in the first two, not in the chain; speed counts, except in the chain; in teams, one answer by majority in *this one, that one or both*, and mistakes lower the gain in *avoid the intruder* only. Chain alone: neither speed nor the price of a mistake | G3, S6, S7 | e2e |
| CHAIN-16 | Play whole games of a *chain of memory* and *true or false*, with mini-games and duels on | Every mini-game drawn comes, at times before a chain. After the reading of a chain, its answers are always typed next | S8, R | unit |
| CHAIN-17 | Three rounds of *true or false*, then a chain. Ana is quicker, and has the whole chain after a long time; Bob has all of it but one answer | The summary leaves the chain out of the share of right answers and the average times: Ana is the fastest | G3 | unit |

## Adverts

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| AD-01 | Files in folders `pubs`, `Publicités`, `adverts` and `ads`, at any depth, with a slogan after the brand, a number in front; one without a letter in its name | The theme *adverts* and the brand alone; left out | R, K | unit |
| AD-02 | With adverts of six brands, two of them for the same one, play a blind test on this theme, in French, then in English | "Quelle marque ?", "Which brand?". Four different brands of the folder, the right one once. Each brand asked for once. A small spelling mistake is accepted. No phone receives the file name, nor which choice is right | R, S3 | unit |
| AD-03 | The same with three brands, in four files; the admin's folder with four brands; with three | The theme is never offered, a game with nothing else does not start; it starts; it does not | R, S9 | unit |
| AD-04 | Look for adverts in the repository | No *adverts* question in its packs, no sound file | S9 | unit |
| AD-05 | In the setup, look for *Publicités*; tick *Ma musique est sur cet ordinateur*; untick it; tick it again. Keep this theme only, choose a folder on the main screen, play a question on a phone of 320 px | Absent; there and ticked; absent; there. The option's box says how to name the files, the main screen how many adverts it found. "Quelle marque ?" and four brands; nothing overflows | R, G2 | e2e |

## Hidden picture

A *picture* is a file of a pack, an address, or a film poster. The main screen says when it is "loaded".

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| PICT-01 | Right at 0, 9.9, 10, 20, 25, 30 s; at 5 s with one letter missing, wrong, nothing; right at 12 s in a doubled round | 100, 100, 70, 40, 10, 10; 75, 0, 0; 140. Never a speed bonus | S6, R | unit |
| PICT-02 | A rules file with only another limit; with instants that do not start at 0, that go down, or that reach the limit | The instants keep their rhythm; the server refuses to start and names the setting | R | unit |
| PICT-03 | In a team, one member is right at 5 s and another wrong; nobody is right | 75; 0, no loss | S7, R | unit |
| PICT-04 | Answer with two choices, four choices, an empty text, a text, another text | Refused three times; kept; changes nothing | R | unit |
| PICT-05 | Data sent to phones and main screen, before and at the reveal | Before: no address, credit or answer on phones; only the address on the main screen, not the answer nor the credit. At the reveal: answer and credit everywhere, picture on the main screen only | S3, S10, R | unit |
| PICT-06 | The main screen has the picture 5 s after the phones are ready; the same with a phone that never says so; it cannot load one; three in a row; it says nothing for 10 s, then has it | The reading phase starts then, both times; another picture of the same theme comes, no score changes; the round ends; the game is paused, says why, and resumes alone | S8, R | unit |
| PICT-07 | Load a pack with pictures by address, by file with its credit, by film; with an address in `http`, on another host, or on an allowed host with a name and a port; a file missing, without credit, or out of its folder; two sources at once, none, an unknown effect | The first ones are played; each fault is reported and leaves out only its question | S9, K | unit |
| PICT-08 | Load a pack with questions on posters, without a key; with one | Not counted at setup nor drawn, nothing reported; counted and drawn | S9, I | unit |
| PICT-09 | With a simulated TMDB, ask the server for the picture of the running question with the game's key; with a wrong key, with another question's number; for the same film again; when TMDB refuses, does not answer, or gives something else than a poster | The poster's address, in the game's language; refusals; TMDB is asked once per film; "not found". The TMDB key is in no answer, journal or line printed by the server | S9, S10, I | network |
| PICT-10 | Ask for a pack's file in the same way; read the pages' security header, with and without the TMDB key | The file, then refusals; pictures allowed only from the server and the four hosts, and from TMDB with a key only | S9, S10 | network |
| PICT-11 | Play a picture on a main screen 1920 px wide, then 768 px wide | Nothing before the answers open; then a blur of the same share of the width on both, at least 5 % at the start, which only goes down; at the reveal, the clear picture, the answer and its credit. The page never holds the address nor the file name. Phones have the field of the answer and *Pass* as soon as the answers open; they ask nothing to any other site | S10, G3, R | e2e |
| PICT-12 | The same on a screen that asks for less motion | The blur goes down in four steps | R | e2e |
| PICT-13 | Play a silhouette | A black shape until the last five seconds, then its colours, also at the reveal | R | e2e |
| PICT-14 | The site of the pictures does not answer; *Pause* in the middle of a picture, then *Resume*; reload the main screen in the middle of another one, and at its reveal | The round ends, the game goes on; the blur stays as it was during the pause, then goes on; the picture is back, as blurred as it should be, and the question has not stopped | R | e2e |
| PICT-15 | Open the setup with and without a TMDB key | The sentence that TMDB asks for, at the bottom of the page, with the key only | S9 | e2e |
| PICT-16 | Read the journal after a picture was shown and another one replaced | Which picture was asked, which one replaced it, and why | S11 | unit |
| PICT-17 | Check the repository's pack `pictures` | In each language: at least 60 personalities, paintings, monuments, animals, dishes, films, video games and Pokémon; a full round in each difficulty without a key; no answer twice for the same subject; no file; a credit for every Commons picture; a Pokémon's level never lower in a later generation | S9, K | unit |
| PICT-18 | Import pictures from saved Wikidata answers with an item without a French name, one without a picture, a drawing, a Pokémon of each generation, an item twice | Only items with both names and a photo, once each; their other names are accepted; the generation is the sub-theme | S9, K | unit |
| PICT-19 | With a real TMDB key and the real sites, play a round of each subject on a television | Each picture is the right one, hard to read at first, and starts without waiting | S9 | manual |
| PICT-20 | Look for the pictures of `pictures` taken out because their answer can be read on them: the Metropolitan Museum, the Allianz Arena, the Stade de France, the Statue of Unity, the Prado (the name of Velázquez on its statue), the doughnut, Nutella, the nougat, the mulled wine, the Toblerone, *The Death of Marat*, *Where Do We Come From? What Are We? Where Are We Going?*, *The Night Café*, *When Will You Marry?*, Neil Armstrong and Usain Bolt | In no language of the pack, and in its `skip` list: an import does not bring them back | S9, K, R | unit |
| PICT-21 | Look at each picture added to our packs, enlarged where there may be a sign, after a text recognition | The answer, or a part that gives it away, can be read on none. By hand: the recognition misses small signs, and the site limits the requests | K, R | manual |
| PICT-22 | Play the logo of a brand | The blur only goes down, and is 6 % of the width at least until the reveal, where the logo is clear | R | e2e |
| PICT-23 | Read the hidden pictures of the pack `decades` | All are logos, played as the one of a brand | S9, R | unit |

## Your own media

A *file* is named after the identifier of a question that plays or shows something online.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| OWN-01 | Start the server with a folder of videos: one for each of four films, at any depth, one for a *what happens next*, one that matches no question, one of another format | The five questions leave their pack for *My videos*, in both languages; the instants count from the start of the file; the two others are reported | S9 | unit |
| OWN-02 | The same with pictures: of Steam, of a game, a poster without a key of TMDB, one named after a question that plays a sound | In *My pictures*, and no address is left for the main screen; the last one is reported | S9 | unit |
| OWN-03 | Without the folders; with each of the four variables that names a missing folder, then a file; with a folder in the data folder | Nothing changes, nothing is reported; the server starts without them, the log names each variable once; the folder is read | S9, I | unit |
| OWN-04 | A pack with videos in its `media` folder; with `youtube` too, with neither, a missing file, a path out of the folder | Played, at the instants of the file; each fault is reported and leaves out only its question | S9, K | unit |
| OWN-05 | Cut the films of a library: named by file, by folder, in another language, the sequels in a folder named after a film that is wanted, an extra in the folder of another, an unreadable one, one too short; again | One excerpt per film found, under the name that the server reads; the others and what is not a film are listed; nothing is made twice | S9 | unit |
| OWN-06 | Copy the pictures online: one, a page in place of a picture, a poster with and without a key, a free one, a site that refuses twice | The pictures alone, the free one only when asked for; after two refusals, nothing more is asked | S9 | unit |
| OWN-07 | Play a film, then a *what happens next*, from files | The video plays its excerpt, the scene then its sequel, and YouTube is never contacted | S9, S10 | e2e |
| OWN-08 | Ask for the video of the running question with the game's key, a wrong key, a phone's, another question's number; ask what the setup needs | The file, then refusals; the phones learn nothing of it; only the pack that still plays from YouTube says so | S10 | network |
| OWN-09 | Name a folder of videos without the permission to read it; one with such a folder inside | The server starts without it, and the log says why; only the files of the one inside are missing, and the log names it | S9, I | unit |
| OWN-10 | Open the setup of a server that could not read two of its folders; that has a pack of its own media; that has no such folder | A warning names them, *Mes médias sont sur le serveur* is greyed and disabled, and the game can still be created; the button switches these packs on and off together; no button | S9, I | e2e |

## Which video game

A *picture* is a screenshot, an artwork or a logo; a *sound* is a music or a sound of the game.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| GAME-01 | Answer at 2 s with four choices, right then wrong; typed, right then wrong; nothing | 150, −25, 225, −25, 0 | S6, R | unit |
| GAME-02 | Data sent to phones and main screen, before and at the reveal of a picture, then of a sound | Before: no address, track number, or which choice is right on phones; the picture or the track, never both, on the main screen, and neither choices nor credit. At the reveal: answer and choices everywhere, the credit if any | S10, R | unit |
| GAME-03 | Play until nothing is left, with a game that comes as a screenshot, a logo and a music, another one under two names, and songs, films and hidden pictures of the same theme | Four different games each time, never a song, a film or the answer of a hidden picture; no game twice; each of the three clues comes in some game | R | unit |
| GAME-04 | A picture, then a sound, cannot be loaded; three in a row | Another game of the same theme each time, no score changes; the round ends | R | unit |
| GAME-05 | Load a pack with a picture by address, by file with its credit, a sound by number, by file; with a logo with a track, a music with an address, no source, two, an unknown clue, an address on another host, a file without credit | The first ones are played; each fault is reported and leaves out only its question | S9, K | unit |
| GAME-06 | Check the repository's pack `which-game` | In each language, at least 100 screenshots, 40 artworks, 40 logos, 40 musics; the same questions in both; a full round in each difficulty; no clue twice, no file, answers of 40 characters at most; no track that the blind test also plays | S9, K | unit |
| GAME-07 | Play a screenshot, then a logo, on the main screen and a phone | The screenshot is clear as soon as the answers open; the logo is blurred, less and less, by 4 % of the width at least until the reveal, where it is clear. The main screen's page has neither choices nor address. The phone gives four choices or a free answer, and *Pass*, as soon as the answers open. At 1280 × 720 and 1920 × 1080, the reveal needs no scrolling | S10, G3, R | e2e |
| GAME-08 | Play a music | The main screen plays it once the answers open, for 15 s, without a picture; phones can answer from the first second | G3, R | e2e |

## Music, pictures and videos

A *welcomed* question is one with a music, a picture or a video that comes in the round of another kind. *Own*
questions are those of the kind of the round. An engine test whose settings do not speak of them has none.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| MEDIA-01 | Rounds of 1, 2, 3, 4, 6, 8, 10 and 20 questions of *choose your risk*; 4 of *four hints*; 5 of *estimate*, many times each | Welcomed: 0, 0, 1, 1, 2, 2, 3, 5; 1; 1. Never the first question, nor two in a row. The number of questions does not change, nor the kind of the round, and every other question is its own | S8 | unit |
| MEDIA-02 | Many rounds of every kind that asks questions, with every support on, and only that kind switched on | *Choose your risk* welcomes musics, film clips, games to find and clear pictures, all of them in time; *four hints* only hidden pictures; *estimate* only years of songs. The others, a shared pot, a *rising ladder* and a duel have only their own questions | S6, S8 | unit |
| MEDIA-03 | Switch off *music and sounds*, then *pictures*, then *videos*, then all three, with every kind of round on, then *choose your risk* alone | No question of that support in any round, of its own kind or welcomed: musics, and the games to find by a sound; hidden and clear pictures, and the games to find by a picture or a logo; film clips, years of songs and *what happens next*. The kinds made of it alone never come; *which video game* does while one of its two supports is on | S8 | unit |
| MEDIA-04 | Keep these questions in their own rounds; load a game saved before these settings, in the middle of a round | Each round has only its own questions; the rounds of music, pictures and videos still come. The game goes on | S8 | unit |
| MEDIA-05 | In *choose your risk*: a music, a film clip, a game and a clear picture, each right at 2 s with four choices then typed, and wrong with four choices; in *four hints*, a hidden picture right at 12 s; in *estimate*, the exact year of a song | The points, limit and ways to answer of the round that each comes from: 150, 225, −25 for each of the four, within 25 or 30 s; 70, without bonus; 150 at 2 s for the year. The team rule is that of this round too | S6, S8, R | unit |
| MEDIA-06 | What both screens receive in a round that welcomes, before and at the reveal, with a round of every theme then of one | The name and number of the round, unchanged, and the kind of the question; its theme when the round has none | S8 | unit |
| MEDIA-07 | Data sent to phones and main screen for a clear picture, before and at the reveal; the picture of the question asked of the server with the key of the game | Before: no address, credit, or which choice is right on phones; only the address on the main screen, neither choices, answer nor credit. At the reveal: answer, choices and credit everywhere, the picture on the main screen only. The file of a pack is given | S3, S10, R | unit |
| MEDIA-08 | Clear pictures drawn from: people and paintings of one theme, a silhouette, a brand, a film poster; fewer than four different answers to the same question and theme | The wrong choices answer the same question, in the same theme; three different ones. The silhouette is shown in its colours. Neither the brand nor the poster ever comes, nor a question without four answers | R | unit |
| MEDIA-09 | Play until nothing is left, with *hidden picture*, *which video game*, *choose your risk* and *four hints*, and the same picture as a hidden one and as a game to find | No picture twice, clear or hidden; no music, clip or game twice, in its own round or not | S8, R | unit |
| MEDIA-10 | Rounds of one theme; a sub-theme and a theme switched off; the difficulty easy then hard; an adaptive game whose level moves in the middle of a round | Each welcomed question has the theme of its round; none of what is off; only the levels of the difficulty. The questions drawn again keep as many welcomed ones, at the same places; an answer is quick, for the level, by the limit of its own kind | S8 | unit |
| MEDIA-11 | Just enough pictures for the round of *hidden picture* to come; just enough in one theme, with rounds of one theme; twice as many; a last round | None is welcomed before that round, which is whole; none of that theme; some are; some are | S8 | unit |
| MEDIA-12 | No question of any support fits; fewer own questions than the round wants | An ordinary round; a shorter one, with one question in four at most welcomed | S8 | unit |
| MEDIA-13 | In *choose your risk*, the main screen cannot load a music, then the one that replaces it, then a third; none of that kind is left; no own question is left either; a clear picture is late on the main screen | Another of its kind twice, then an ordinary question, and the round goes on with as many questions; no score changes. An ordinary question at once, which was not in the round. The round goes on with one less. The reading phase waits for the picture | S8 | unit |
| MEDIA-14 | The difficulty of the questions of a round of *choose your risk* that welcomes two | It only rises among its own questions, and the welcomed ones are where they disturb it least | S8 | unit |
| MEDIA-15 | Restart the server during the round intro, before a clear picture, and at its reveal; flag it, then a music, in *choose your risk*; read the journal and the count of answers of each question | The round has the same questions at the same places; the reveal is the same. The flag and the count are those of the picture in its pack | S11 | unit |
| MEDIA-16 | In a round of *choose your risk*, right in its own questions and wrong in the welcomed ones; the same in *estimate* with the year of a song | In the summary, all are in the figures of the best kind of round under the name of the round | G3 | unit |
| MEDIA-17 | The folder of the admin is announced with *choose your risk* alone and these questions welcomed; with the sound switched off; with these questions in their own rounds | The game waits for the folder, then plays its tracks; it does not wait, both times | S8 | unit |
| MEDIA-18 | Ask for a duel with exactly the questions that the next round of *choose your risk* needs, welcomed ones apart; with one more. The same when it is not the first round of its kind, which needs a full round of its own questions; when it has the shared pot; in rounds of one theme; before a *rising ladder* that comes after it | Refused; accepted, with an ordinary question, and the round after it is whole. So it is each time | S8 | unit |
| MEDIA-19 | Play whole games with the packs of the repository, every kind on: 1, 4, 8, 20 rounds, every theme mixed and one theme per round, in French and English; then each support off | The share, the places, no repetition and the supports off of the cases above, in every round. As many questions as the setup announces as exact | S8 | unit |
| MEDIA-20 | Ask the server for a game with each list of supports, none of them, an unknown one, one twice; with and without the switch for the other rounds | Created, except for the unknown one and the double | S8 | network |
| MEDIA-21 | On the setup page, switch off each support, then the other rounds, on a computer and on a phone of 320 px; *choose your risk* alone; create the game | The kinds made of it alone are shown as those without questions, and the counts and durations follow. Each of the four has its box. The own music is offered as long as a music can come; the sentence on YouTube is there as long as a video can. The game is created with these settings | S8, S10, G2 | e2e |
| MEDIA-22 | Play *choose your risk* with a clear picture and a music, then with two film clips, on real screens | Both screens say what kind of question each one is, and the name of the round. The picture is clear as soon as the answers open; the page of the main screen has neither its address nor the choices. The music plays, and so does each clip, even after an ordinary question, which has no video. The phones give four choices or a free answer, and *Pass*. After it, an ordinary question is as usual | S8, R | e2e |
| MEDIA-23 | Play *four hints* with a hidden picture, on real screens | The picture is blurred, less and less, and its kind is said; the phone has the field of the answer. The next question shows its hints | S8, R | e2e |
| MEDIA-24 | Read the rules on a phone with *choose your risk* alone, these questions welcomed, then not | The penalties and the bonus of speed name the kinds that can come; then, only the round | G3 | e2e |
| MEDIA-25 | A music comes in *choose your risk*: a duel has doubled the next gain of a player who is right, and another one steals it. In rounds of one theme, the last side puts such a round in the place of *fun with flags*, then chooses its theme | The gain of the music is doubled, and half of it stolen. The round has its two welcomed questions, of that theme | S7, S8 | unit |
| MEDIA-26 | In *choose your risk*, welcome what comes from folders of the server: films, people, posters | The films and the people come, clear, from their files, and nothing is asked online. A poster never comes | S8, S9, R | unit |
| MEDIA-27 | The same with a film, on real screens | The video plays from its file, in its question only, and YouTube is never contacted | S8, S10 | e2e |

## Fun with flags

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| FLAG-01 | Right at 2 s and at the limit, wrong, nothing; right at 2 s in a doubled round | 150, 100, −25, 0; 300 | S6, R | unit |
| FLAG-02 | Draw hundreds of rounds in each difficulty and language | 8 questions, at least four of the five forms, never the same form twice in a row; four different choices, the right one once; the levels of the difficulty | R | unit |
| FLAG-03 | Play 20 rounds of 20 questions in each difficulty | No question twice. In the first two rounds, no country is the answer twice | S8, R | unit |
| FLAG-04 | Wrong choices of many questions, in easy, normal, hard, then at three levels of an adaptive game | Easy: countries as well known, within one level. Normal: same part of the world, or look-alikes. Hard: closer flags than in easy, on average. Never two flags that cannot be told apart, nor that differ only by colours in a question without colours. Adaptive: the level decides, not the difficulty | R | unit |
| FLAG-05 | Compare each question on a detail with the data of the four flags | Only the right one has the colour or symbol, or only it lacks it; no flag in doubt. No flag of plain bands without its colours | R | unit |
| FLAG-06 | Data sent to phones and main screen for each form, before and at the reveal | Before: no country name or code when flags are the choices, nor of the flag shown. At the reveal: the names, each with its flag | S10, R | unit |
| FLAG-07 | Ask the server for the flags of the running question; of a place that does not exist, of another game, of a question not yet asked; for the colours of a flag shown in grey, before and after the reveal | The drawings, without a name or code; "not found"; the colours only after the reveal | S10, R | network |
| FLAG-08 | Check the data of the flags | 194 states, each with a name in both languages and a drawing without text, link or script, 160 kB at most; origin and licence written next to them | S9 | unit |
| FLAG-09 | Check the written questions | At least 40, in both languages, each with a source, four different choices, and the lengths of the pack format | R, K | unit |
| FLAG-10 | Start a game with this kind alone, without a pack nor a theme; with *true or false* too, which has no question; with *true or false* that has fewer questions than the rounds need | It is played, nobody chooses a theme; it does not start; the questions first, then flags for the rest | S8, R | unit |
| FLAG-11 | Restart the server during a question on flags | Scores kept, game paused, the round goes on with its next question | S4 | unit |
| FLAG-12 | In an adaptive game, everybody is right at once, five times; then wrong, six times | The next questions get harder, then easier. Never the same form twice in a row | S8 | unit |
| FLAG-13 | Play each form in French on phones 320 px wide and a main screen 1920 px wide | Flags on every screen when the answers open; choices fit on the phone without scrolling; at the reveal, flags next to the names; nothing overflows | G3, R | e2e |
| FLAG-14 | Two teams: one of three, right at 2 s, then two members wrong in the same way; one of two, both wrong | 75: no vote, the best answer lowered twice by a quarter; −25 once | S7, R | unit |

## Typed answers

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TYPED-01 | Expected "L'Étoile": type "etoile", "ÉTOILE !", "l etoile". "Cœur de pirate": "coeur-de-pirate". "Danube" with the variant "Duna": "duna". "Tom et Jerry": "Tom Jerry". "Curriculum vitæ": "curriculum vitae". "Pomme": the word after each of le, la, les, l', un, une, des, du, the, a, an | All exact, all the points, in *four hints* too | R, K | unit |
| TYPED-02 | Expected "24 ans": type "24", "25". Expected "Rocky 2": type "Rocky 3", "Roky 2" | Exact, wrong; wrong (digits must be exact), close | R | unit |
| TYPED-03 | Expected "Nil" (3 letters): "Nl". Expected "Danube" (6): "Danub", "Dannube", "Danybe", "Danueb", "Danb". Expected "Budapest" (8): "Budpst", "Bdpst" | Wrong. Four close (letter missing, added, replaced, swapped), then wrong (two errors). Close (two errors), wrong (three) | R | unit |
| TYPED-04 | Expected "Iran", wrong choice "Irak": type "Irak", "Iraq", "Irn" | Wrong (it is the wrong choice), wrong (as near to both), close (nearer to the right one) | R | unit |
| TYPED-05 | Send an empty answer, or spaces only | Not taken as an answer: no penalty, the player can still answer | R, S6 | unit |
| TYPED-06 | Type an answer of 80 characters | Taken like any other | R | unit |

## Course of the game

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| FLOW-01 | In French, teams off, without the programme, which has its own cases: setup, two players join, one round of each kind, up to the podium | Phones offer no team. Intro (kind, theme and rule, the same everywhere), reading, question, reveal, ranking and podium come in order on all screens. Final scores = sum of the points shown | G1, S8 | e2e |
| FLOW-02 | The same journey, without the programme either, with teams, the interface in English | Same phases. The podium shows the first three, then the full ranking, teams included; each phone, its rank and score | G1, S7 | e2e |
| FLOW-03 | Without a mystery star, from the first round, nobody touches anything until the end of the last round | Intro 8 s, reading 3 s, question up to its limit, reveal 60 s, ranking 120 s. After the last round, no theme is offered and the podium stays | G1 | unit |
| FLOW-04 | Everybody connected has answered or passed at 4 s; one connected player never answers | The reveal comes at once; between the limit and 3 s after it | G1 | unit |
| FLOW-05 | A phone is lost at 10 s, with an answer given at 9 s not yet delivered; the others have all answered at 12 s. Without its return; with its return at 17 s | No longer waited for after 5 s (at 15 s), then 3 s more, reveal at 18 s; the answer is accepted, counted as 14 s, 3 s at most being put down to the network | G1, S5 | unit |
| FLOW-06 | A player joins during a question, in a game with teams | They play from the next question, alone, from zero; no team is offered | S4, G6 | network |
| FLOW-07 | Draw many games of 8 rounds with the three kinds and several themes; with one kind; with one theme | Each kind at least once, *choose your risk* 3 or 4 times, never the same kind or theme twice in a row; the single kind, or theme, is repeated | S6, S8, R | unit |
| FLOW-08 | Play a game that uses most of a small pack, then a second one | No question twice in a game; a round that lacks questions is shorter. The second game can use them again | S8, G6 | unit |
| FLOW-15 | A kind has no question left when its round comes; later, no kind has any | Another kind switched on takes its place; the podium comes, before the number of rounds planned | G6 | unit |
| FLOW-09 | One whole round of each kind | *Choose your risk*: 8 questions of 25 s, difficulty never going down. *True or false*: 10 of 10 s. *Four hints*: 4 of 35 s. Levels not sorted in the last two | R | unit |
| FLOW-10 | End of a round. Without teams, a late arrival has the lowest score; with teams, a lone player is below the last team; the phones of the last player, or of the whole last team, are disconnected | The theme is chosen by the last of the players present at the start; by the lone player; by the one just above, a team being there as long as one of its phones is | S7 | unit |
| FLOW-11 | A player alone taps a theme on their phone; in another game, a member of the last team | Up to three themes, only there. The main screen shows the choice; the next round has this theme | S7, G1 | e2e |
| FLOW-12 | Two members of the last team tap two different themes; nobody chooses before the end of the ranking, or the admin taps *Next* before that | The first tap decides, the second is refused. The choice stays open as long as the ranking; then the app picks one of the offered themes and the game goes on | S7 | unit |
| FLOW-13 | Read the themes offered; when a single one is possible, or nobody is connected | Each is switched on, differs from the last theme, and has enough questions for the next kind; the theme is settled at once, nobody is waited for | S7 | unit |
| FLOW-14 | A phone joins during a question, in a game with teams, then waits for the next question | It says that they will play alone, from zero, then that they play the next one; then it can answer | S4, G6 | e2e |
| FLOW-16 | Draw many games of 16, 18 and 28 rounds with the sixteen kinds offered other than *rising ladder*; of 17, 19 and 29 with the small sudoku of older settings too; of 4 and 5 with as many kinds, some with many themes, others with few | Each kind at least once, sudoku never more often than another, nor *categories* than a kind that has questions. Never the same engine twice in a row; these share one: *choose your risk*, *true or false*, *fun with flags* and *this one, that one or both*; *four hints* and *hidden picture*; *film clips*, *year of a song* and *what happens next* | S8, R | unit |
| FLOW-19 | With the repository's packs, draw many games of 3, 8, then 10 rounds with the sixteen kinds offered other than *rising ladder* | Only different kinds, never the same engine twice in a row. Every kind comes in some games, not in others; with 10 rounds, those that have questions come in more than half of the games. *Categories* and *fun with flags* come less often than each of them, but more than half as often | S8 | unit |
| FLOW-20 | The same game as FLOW-03, with 5 s after a question and 300 s between two games; then with the second break only, at 30 s | These times; then 60 s and 30 s | S8, G1 | unit |
| FLOW-21 | 20 s after a question and 90 s between two games: a round, its ranking, then a mini-game. Restart the server 60 s into the break after the mini-game | 20 s; 90 s; 90 s. After the restart, 90 s again | S8, G1 | unit |
| FLOW-17 | One whole round of each new kind | *Estimate*: 5 questions of 25 s. *Timeline*: 4 of 45 s. *Sudoku*: 3 of 60 s. *Film clips*: 6 of 30 s. *Which video game*: 8 of 30 s. *Year of a song*: 5 of 25 s. *What happens next*: 5 of 20 s | R | unit |
| FLOW-18 | One full game with the nine kinds, the sudoku of older settings among them, other than *rising ladder*, *music blind test* (MUSIC-14 to MUSIC-20), *hidden picture* (PICT-11 to PICT-14), *fun with flags* (FLAG-13), *categories* (BAC-19 to BAC-21) and the clips (CLIP-03, YEAR-02, WITNESS-03), two phones, in French | Every phase works on all screens; nothing overflows | S12, G1 | e2e |
| PLAN-01 | Start a game of four rounds with mini-games: French, teams, the last round doubled. Look at the main screen and a phone, in light then dark mode. Then tap *Next* | Both list the four rounds and the three mini-games in the order in which they come, each with its rule in a few words; on the main screen only, that of the teams too; the last round is marked as doubled. Then the intro of the first round | G1 | e2e |
| PLAN-02 | Start with a break between two games of 15 s, then of 300 s; then with `phases.plan` at 0. Nobody touches anything | The programme lasts 15 s, 120 s; then there is none, the game starts with the intro | G1 | unit |
| PLAN-03 | Read the programme of a game with a pot round and a mystery star, then those of the following rankings | Every step in the order in which it is played. Nothing says which round is the pot, nor who the star is | G1 | unit |
| PLAN-04 | A kind runs out of questions during the game: read the main screen at the rankings | The kind really played, then the one that replaces it, are in the place of the one planned | G1 | unit |
| PLAN-05 | During the programme: pause and resume, join, restart the server, then stop. Open a game saved without a programme, in the middle of a round | Time kept; the newcomer plays alone, from zero; the programme again, paused; the podium. The older game goes on, and its rankings show the rounds | G1, G6 | unit |
| PLAN-06 | 20 rounds and ten mini-games, 1920 × 1080, with teams; then the ranking of the first round | Everything visible without scrolling, no text cut; same for the sequence at the ranking | G1 | e2e |
| PLAN-07 | The rule of the teams announced for each kind of round and for the mini-games | One answer by majority in *true or false*, *this one, that one or both* and the *rising ladder*; the best word per category in *categories*; the best result as it is in *estimate*, *year of a song*, *timeline*, *chain of memory* and the mini-games; the best answer, lowered by the wrong ones, in the others | G1, S7 | unit |
| PLAN-08 | Read the top bar of both screens in every phase of a game with a mini-game and a duel, pauses included | *Round n/N* everywhere, next to the question, *Mini-game* or *Duel*; on the programme, the number of rounds | G3 | e2e |
| READY-01 | Three players, journal read at the end; two, then the third, say that they are ready: at the programme, a reveal, the reveal of a mini-game, a ranking and the reveal of a duel | Nothing with two; the next phase comes at once with the third. Nobody is ready on the new page. The journal says it each time | G1 | unit |
| READY-02 | One of three is lost, the two others are ready; then nobody is connected | The game goes on 5 s after the loss, as at the end of a question; then it waits for the end of the break | G1 | unit |
| READY-03 | Say ready, take it back, the others being ready; say ready for the page before; say it during a question and a pause; then resume | Not ready; refused each time. Ready before the pause, one still is after it, and the game goes on once resumed | G1 | unit |
| READY-04 | All are ready at a ranking while a theme, the name of a star and a duel are open | As with *Next*: the theme is drawn, the star found is shown, no duel takes place | G1, S7 | unit |
| READY-05 | Two phones at a reveal: one taps *I'm ready*, takes it back, taps again, then the other | The main screen shows both names, each with its mark and its colour, and the count; the phones have the count. Then the next question | G1 | e2e |
| READY-06 | 30 players, a few of them ready | The main screen gives the count and five names of those who are not, and how many others | G1 | e2e |
| READY-07 | 51 players; one says that they are ready | Only their phone and the main screen are told | G1 | unit |
| PACE-01 | At the programme, at 20 s of 120: 60 s between two games. During a reveal of 60 s, at 20 s: 90 s after a question; then 10 s. During a ranking of 120 s with a star, at 30 s: 60 s between two games | The programme ends at 60 s in all. The reveal ends at 90 s in all; then at once. The ranking ends at 70 s in all, 10 s more for the star. The following breaks have these lengths. The journal has each change | G4, S8 | unit |
| PACE-02 | Change both breaks during a pause at a reveal, then resume; change them during a question; restart the server | The time already spent counts, not the pause; the question is not touched; the breaks are kept | G4 | unit |
| PACE-03 | Ask for 4 s, 301 s, or a text; ask from a phone | Refused, nothing changes | G4, S10 | network |
| PACE-04 | On the main screen, open *Pace* at a reveal, and shorten, then lengthen both breaks | The same lines as in the setup; the time left follows | G4 | e2e |
| FLOW-22 | In rounds of one theme, *fun with flags*, *categories*, then a kind with questions in a single theme come next. The last of three, or a member of the last team, chooses another round; before, somebody ahead tries, and a round that is not offered; after, a team-mate taps another one | The planned round and one or two others, each of another kind. Refused before, no effect after. The two rounds change places, in the programme of the main screen too: the game keeps the same rounds. Then the last side chooses among the themes of the round chosen, if it has several | S7, G1 | unit |
| FLOW-23 | Draw many games with every kind of round, one theme per round, the last one doubled, with mini-games and duels; the last side chooses at random at each ranking. Then plans where the only other round would follow one of its kind, here, after it or at the place of the other; where it is a *rising ladder*, comes next to one, or is the last one, doubled | As many rounds of each kind as planned. Never the same kind twice in a row unless the plan had it there. The ladder, the last round when doubled and the mini-games never move. With nothing else to offer, no round to choose | S7 | unit |
| FLOW-24 | The shared pot is the planned round, then the one chosen, then neither | It moves with its round, and no screen says so | S7, S8 | unit |
| FLOW-25 | Few questions with choices are left. A duel is asked for, then the round is to be chosen; the round that needs them is chosen first; the other way round, a round that leaves some takes the place of one that needs them. Then a *choose your risk* planned after a *rising ladder* that needs all of them | The round that would leave none for the duel is not offered any more, and the planned one stays when it was the only other one. Then no duel is offered. Then one is. Then *choose your risk* does not come before the ladder | S7, S8 | unit |
| FLOW-26 | A round to choose: the ranking ends, *Next*, or everybody is ready, without a choice; the round is chosen, not its theme; nobody is last; a player alone in the game | The planned round comes. The app draws the theme of the chosen one. Nobody last: no choice. Alone, the player chooses | S7, G1 | unit |
| FLOW-27 | Restart the server at a ranking where a round is to be chosen, once it is chosen, then once its theme is; during the duel and the mini-game that follow. Open a game saved at a ranking before these choices existed | The same rounds are offered to the same side; what was chosen stays, and is played once the duel and the mini-game are over. The older game goes on | S7, G6 | unit |
| FLOW-28 | Before a round to choose, the questions of the planned kind, then those of a later one, have run out | The kind that really comes is offered as the planned one. The later round is not offered | S7 | unit |
| FLOW-29 | With a mystery star, actions, and a theme to choose: phone of the last side at the ranking, 320 × 568, 360 × 640 and 390 × 664, without touching anything; then scroll to *Ask for a duel* | *You are last: your advantages* comes first, above the rank and the star: its title and its first button are visible, and nothing covers them. Then the duel, then the actions. The button of the duel can be tapped once scrolled to, not covered by *I'm ready* | G1 | e2e |
| FLOW-30 | At the same ranking, main screen of 1920 × 1080 and the other phones, in French; the last one chooses the theme, then asks for a duel. In English, the last side is a team | They name the last side, and say in one line that it can choose the theme, ask for a duel and use its actions again; what is done leaves the line, and its result is shown. On the phones of the last side it stays in the card. The main screen does not scroll | G1, S12 | e2e |
| FLOW-31 | *Fun with flags* planned next, other rounds after it: the last one chooses another round, then its theme, in French on a phone of 320 px | The card offers the rounds, the planned one marked; the main screen lists them and says who chooses. Both then announce the chosen round and its rule, and the card offers its themes. Nothing overflows | S7, G1, S12 | e2e |
| FLOW-32 | Over the network, at a ranking with a round to choose: a phone that is not last sends a choice; the last one sends a kind that does not exist, a theme, then one of the rounds offered | Only the last one has an effect | S7, S10 | network |
| FLOW-33 | The admin removes the last side while a round is to be chosen, then while a theme is | The planned round stays, or the theme is drawn, at once: no screen waits for a side that has left. Nobody is said to be last | S7 | unit |
| FLOW-34 | Ana is last at a ranking, then first at the next one, where Bob is last; at a third one, nobody is connected | The screens name Ana, then Bob, then nobody | S7 | unit |

## Sub-themes

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| THEME-01 | A theme declares two sub-themes: one by two texts, one by a Wikidata template. In French the first has 20 questions, the second 19, and 3 others have no sub-theme; in English, the other way round | French offers the first, the 22 others are the rest; English offers the second. A text matches whatever its capitals and accents. A theme that declares none, or has all its questions in one sub-theme, has nothing to separate. A group of *this one, that one or both* with a sub-theme's name and 20 questions is in the rest | S8, K | unit |
| THEME-02 | Switch one sub-theme off; keep only one; only the rest; switch all off. Each time, play whole games with every kind of round, *rising ladder* included | Questions come from every sub-theme that is on, never from one that is off. With all off, the theme never comes, and a game with it alone cannot start | S8 | unit |
| THEME-03 | Blind test: a theme with a sub-theme of 20 tracks, 20 other ones, and files in the admin's folder. Keep the sub-theme only; the rest only | Only tracks of the sub-theme are played and offered as choices; only the other tracks and the files are played, no title of the sub-theme is offered | S8, R | unit |
| THEME-04 | Load a game saved without this setting, and create one without it | Every sub-theme comes | S8 | unit |
| THEME-05 | Ask the server what the setup needs; create a game with two sub-themes off; with a number instead of a list; with a name of 200 characters | Each count of questions names its sub-theme, none in a theme without any; every question is counted once, except those on posters without a TMDB key, and those of *this one, that one or both* by group; created, with the setting in the journal; refused twice | S8 | network |
| THEME-06 | Read the repository's list of themes | Identifiers unique in their theme, none is `rest`, each with a French and an English name. No text in two sub-themes of a theme. Each text and template exists in a pack. At least ten themes offer sub-themes in French, five in English | S8, K | unit |
| THEME-07 | On a phone of 320 px, unfold *films and series* with a finger, take one sub-theme away, then all but another one; fold it. The same with the keyboard alone, on a computer. Create the game | Every sub-theme can be reached, 48 px high on the phone; nothing overflows. The chip says how many are on, its numbers follow, and it is neither ticked nor unticked. The game has these sub-themes off, no other | S8, G2 | e2e |
| THEME-08 | Take a sub-theme away, then tap the theme, twice; tick a single sub-theme of the theme now off; untick it; take one away, then tap *All*; take one away, then change the language of the questions | All on, then the theme off; only that sub-theme on; the theme off; all on; all on | S8, G2 | e2e |
| THEME-09 | With the repository's packs, keep one of the twelve pop culture sub-themes at a time; play three rounds of each kind, one by one, with mixed themes and with one theme per round | *Harry Potter* and *The Lord of the Rings* are in *geek culture*. Each sub-theme is offered. Every kind gives a game with questions of that sub-theme only, shorter when it has too few of that kind for three rounds; except the blind test, the hidden picture, *avoid the intruder*, *this one, that one or both*, the *chain of memory* and the kinds that the server draws | S8 | unit |

## Draw of the questions

A *family* is the template of a question made from Wikidata, else its `subtheme`; a question without
either is alone in its own.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| DRAW-01 | Read the family of `wikidata/wd-border-…`, `wikidata/wd-manga-line-…`, of a question with a `subtheme`, of two questions without | The template (`border`, `manga`), the subtheme, two different ones | S8 | unit |
| DRAW-02 | Draw 10 questions among 50 of one family, 4 of a second, 2 of a third and 1 alone; 5 among 3 of one family and 2 of another; 4 of a single family; a round of *choose your risk* | 3 or 4 of each of the first two families, 2 of the third and the one alone, no family following itself; no family following itself; four questions all the same; difficulty never going down | S8 | unit |
| DRAW-03 | Rounds of one theme, with a theme whose *true or false* questions all come from one template, another whose questions share a single `subtheme`, and two varied ones; the first theme alone | The first is never drawn nor offered, the three others are; it is played | S8 | unit |
| DRAW-04 | A round of ten questions from three themes; the same when one of the three has a single question; read the views during a question and at its reveal | Four, three and three questions, never the same theme twice before each has come; over three rounds of two questions, two of each theme. The small theme gives its question, the others share the rest. The round has no theme; the question has its own, on both screens and at the reveal | S8, G3 | unit |
| DRAW-05 | A game that draws from every theme, with two teams and actions; go to the ranking, then to the next round | No theme is offered, nobody chooses; the last team has its actions again; the next round starts without a theme | S7, S8 | unit |
| DRAW-06 | With the repository's packs, in French, many rounds of *true or false* from every theme; of *choose your risk* on *geography* alone | At most one question on borders per round of ten; at most one on capitals made from Wikidata per round of eight | S8 | unit |
| DRAW-07 | Set 3 questions of *choose your risk* and leave *true or false* alone; set 15 with two themes of 20 questions and one of 12, in rounds of one theme; play a *rising ladder* in the same game | Rounds of 3 and of 10; only the two large themes are offered; the ladder has 15 questions | S8 | unit |
| DRAW-08 | Load a game saved before these settings, in the middle of a round, and go on | It keeps rounds of one theme, chosen by the last one, and the numbers of the rules | S8 | unit |
| DRAW-09 | A blind test from two themes; a track of the first cannot be played; then the last one of a theme | Choices are always of their question's theme. The other track is of the same theme; then of the other one | R | unit |
| DRAW-10 | Create a game with the settings of the setup page, on two phones in two teams; play a round of *true or false* | The intro names no theme; each question shows its own, on the main screen and the phones. No theme is chosen at the ranking, nor mentioned in the phones' rules. Nothing overflows | S8, G3 | e2e |
| DRAW-11 | From the setup page, tick *one round = one theme*, and play a round | The intro names the theme, and the last one chooses the next | S8 | e2e |
| DRAW-12 | Draw thousands of small rounds, from one to three themes of one to three families each, after a question already asked or not | No family follows itself when some order avoids it | S8 | unit |
| DRAW-13 | Six rounds of two kinds, one with three questions in all, then three more than a full round; the same with rounds of one theme; ten rounds of three kinds, one with a single short round; that kind alone with three | It has one round, of three questions, then full; the other kind takes its other rounds, all full. With three kinds, never the same twice in a row. Alone, it is played, once | S8 | unit |
| DRAW-14 | In a theme, keep a single sub-theme whose 30 questions share one family; keep one with four families. Play rounds of that theme alone, then with two other themes | Full rounds, no question twice. The four families take turns and none follows itself. With the two others, the theme comes as often as each of them | S8 | unit |
| DRAW-16 | A kind left without a full round gives its place to another one, between two rounds of other kinds, with three kinds, then four, then two | Never the kind of the round before or after, as long as another one has a full round | S8, R | unit |

## Adaptive difficulty

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| ADAPT-01 | Limit of 20 s, level 2. Ten players: 7 right in 10 s on average; 7 right in 10.1 s; 6 right at 1 s; 3 right; 4 right; 6 right, 2 partly right, at 1 s; 7 close at 1 s; 3 right and 7 who have passed; 7 right at 1 s and 3 connected silent; 6 right at 1 s and 4 connected silent; 3 right at 1 s, the 7 others away; nobody | 2.5; 2; 2; 1.5; 2; 2.5; 2.5; 1.5; 2.5; 2; 2.5; 2 | S8 | unit |
| ADAPT-02 | Start in easy, normal, hard; then 10 rises, 20 falls | 1.5, 2, 3.5. The level stops at 3, 5, 5, then at 1, 1, 2 | S8 | unit |
| ADAPT-03 | A pool with every level; everybody is right at once, question after question; then wrong | The very next question, and the next rounds, are nearer to the new level; then the opposite | S8 | unit |
| ADAPT-04 | The level rises during a round that draws from several themes and families | No question twice, the same length, and the rules of the draw still hold, with the questions already asked | S8 | unit |
| ADAPT-05 | Skip a question at its reveal after a rise, after a fall, at a bound; skip one before its reveal | The level is the one before; the question that the phones already have is kept, not those after it. The last skip changes nothing | S8, G4 | unit |
| ADAPT-06 | Play a *rising ladder* and a *sudoku*, all right at once; the same with the option off, with *true or false*; load a game saved before the option | The level does not move, and no mention is shown. In the last two cases, no level, and only questions of the usual levels | S8 | unit |
| ADAPT-07 | Restart the server after a rise | The level is kept | S8, S4 | unit |
| ADAPT-08 | In *normal*, a theme with questions of levels 1 to 3 and another of level 5 only, in rounds that draw from both; in rounds of one theme | The second only comes once the level is 4 or more, or the first has nothing left; it is not offered while the first has a full round | S8 | unit |
| ADAPT-09 | On screen, a question that everybody gets right at once, one that nobody does, the last one of the game | The main screen says that the difficulty rises, falls, then nothing. The phones never say it. Nothing overflows | S8, G3 | e2e |
| ADAPT-10 | A blind test with excerpts of every level; the first cannot be played | Its replacement is at the level of the moment | S8, R | unit |

## Main screen and reveal

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SCREEN-01 | Go through every phase, from the lobby to the podium, a pause included | The QR code is always visible. During a question, also the round and question numbers, players and teams, question, choices (*true or false*), timer, ranking and admin buttons | S1, G3 | e2e |
| SCREEN-02 | One player out of three has answered | The main screen shows 1/3. Without a team, no screen tells who answered, nor what | G3 | e2e |
| SCREEN-03 | Seven different typed answers, with "Danube" and "danube" among them | The reveal lists five at most, the most frequent first, spellings grouped with their count | G3 | unit |
| SCREEN-04 | Close the main screen during a question of text, reopen it during the reveal | The game went on; the current phase is shown | G6 | network |
| SCREEN-05 | Watch the main screen during a reveal, then during the countdown of *Resume*; the same when its idea of the server's time is 0.4 s late | The time left goes down second by second, and never starts above the length of the phase | G3, G4 | e2e |
| SCREEN-06 | Two lone players answer right and wrong, then two members of a team answer; phones at the reveal | Each shows the time of its own answer, and the points that speed brought, if any. Neither for a player who passed | S5, G3 | e2e |
| SCREEN-07 | A player and both members of a team leave during the game; read the main screen's rankings, beside a question and between two rounds, then the podium | "Bob *(absent)*", in red, with a space, in italics; in English, "Bob *(away)*". The same after the team's name, and on the podium | G3 | e2e |

## Recap

The summary shown at the podium. Questions are *choose your risk* with four choices unless said
otherwise, and everybody answers in time.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| RECAP-01 | Two *choose your risk* questions and an *estimate*. Ana: right, right, exact. Bob: wrong, right, 10 % away. Cleo: passed, wrong, silent | 3 questions, 7 answers. 60 % right: 3 of the 5 answers given in *choose your risk*. On the phones, right, partly, wrong, silent: Ana 3, 0, 0, 0; Bob 1, 1, 1, 0; Cleo 0, 0, 1, 2 | G3 | unit |
| RECAP-02 | Six questions of *choose your risk*. Ana is right 6 times in 4 s, Bob 3 times in 2 s then wrong, Cleo twice in 1 s then passes, Dan 6 times in 5 s; the same with Bob right in 4 s | Fastest: Bob, 2.0 s, Cleo having too few right answers; Ana and Bob share it, 4.0 s | G3 | unit |
| RECAP-03 | Ten questions. Ana gives 10 answers, 9 right; Bob 5, all right, then passes; Cleo 4, all right, then passes. Then Bob passes from the fifth one | Most accurate: Bob, 100 % of 5; then Ana, 90 % of 10 | G3 | unit |
| RECAP-04 | Ana: right 3 times, wrong, right once, misses an *estimate*, right 3 times, wrong; Bob: never right more than twice in a row. Then nobody is right more than twice in a row; four players are right everywhere | Longest streak: Ana, 4; none; none | G3 | unit |
| RECAP-05 | Four players, three rounds. Dan is last, then third, then first, the others lose places; the best climb is of one place; everybody has zero after the first round, and the last of the list wins | Comeback: Dan, from 4th to 1st; none; none | G3 | unit |
| RECAP-06 | The Reds double a gain of 100, the Greens steal 75 from the Blues, an attack is lost, a double won at a duel moves 150; the game has no action; its best one is cancelled with its question | Best action: the Reds, +100: what a duel doubles is not an action; none; the next one | S7, G3 | unit |
| RECAP-07 | A team: Ana is right 3 times, last each time, Bob twice, first, Cleo never; Ana and Bob are both right 3 times, Bob always first; all members are equal | Best: Ana, with answers that counted: Ana 1, Bob 2, Cleo 0; Bob; nobody | G3 | unit |
| RECAP-08 | Four questions, found by 4, 2, 1 and 1 of 4 players, one of whom passes in the last, and an *estimate* that everybody misses; all found by 2; only two questions | Easiest: the first, 4 out of 4; hardest: the third, 1 out of 4, with the right answer. Neither, in the last two cases | G3 | unit |
| RECAP-09 | Three rounds; the admin adds 100 to Ana during the second, and 50 to Bob at the podium; Cleo arrives during the second. Then a game of a single round; one whose first round is skipped from end to end | Ana's line and rounds include the 100 in the second round, Bob's the 50 in the last; each line ends at the final score, and each phone's rounds add up to its score. Cleo starts from zero at the end of the first round. Then no line; each phone's rounds still add up to its score | G3 | unit |
| RECAP-10 | A *rising ladder*: Ana falls at the 4th question, then finds one in the audience; Bob climbs 5 and the admin stops the game | The answers count as right or wrong, and in the streaks. No average time, fastest or best question. Points of the round are those kept: 10 for Ana, 300 for Bob | G3 | unit |
| RECAP-11 | In a team on the *rising ladder*, Ana and Bob vote for the right choice; Ana alone does, first, and Bob for a wrong one; Bob is first with a wrong one | Answers counted for the team: both; Ana's; nobody's | G3 | unit |
| RECAP-12 | A question right for Ana is cancelled at its reveal, another during its answers; a third is answered by no phone | None counts, anywhere: number of questions, answers, streak, hardest question, silences | G3 | unit |
| RECAP-13 | Bob is removed during the game, Dan at the podium; a team loses a member, another all of them after an action | The summary names no removed player or team; the number of answers does not change. A team left with one member has no best one | G3 | unit |
| RECAP-14 | Restart the server at the podium; in the middle of a game; load a game saved before the summary existed, at its second round and at its podium | The same summary; a complete one at the end; the podium comes, with a summary that lacks the scores of the rounds already played | G3, G6 | unit |
| RECAP-15 | At the podium of a game with two teams and two lone players, read what each phone receives; then the admin closes the game | The table of members of the own team, none for a lone player. Only the actions that the own team, or the lone player, used or suffered. The summary is still there once closed | G3 | network |
| RECAP-16 | 300 players, 20 rounds, at the podium. Every screen asks for its view, several times | The summary is computed once, and again when the admin corrects a score | G3 | unit |
| RECAP-17 | Stop a game before its first question is revealed | The podium alone, on every screen | G3 | e2e |
| RECAP-18 | Three rounds, two teams and two lone players, with an action, in French. Main screen in 1920 × 1080, at 320 and at 768 px; then with the longest questions and names of 16 characters | Podium, full ranking, figures, lines with the names and scores at their ends, awards, hardest and easiest questions, all visible at 1920 × 1080 without scrolling. At 320 and 768 px, nothing overflows sideways nor is cut | G3 | e2e |
| RECAP-19 | In the same game, the phone of a member of a team, then of a lone player, at 320 and 390 px; the admin closes the game | Rank, score, own answers, points by round; the team's table with the best member marked by more than a colour, the actions with the points moved. No table for the lone player. Still there once closed | G3 | e2e |
| RECAP-20 | Ana and Bob in a team, Cleo alone: three *choose your risk*, three *estimates* and two *four hints* of a doubled last round. Ana is right in one of the first, partly right in all the *estimates*, right in both *four hints*; Bob is quicker in the first of these | Best kind of Ana: *estimate*, a half against a third; *four hints* has too few questions. Best question of each: the one of *four hints* where their own answer counted, 200 points, told by its last hint. A player who never answered has neither | G3 | unit |
| RECAP-21 | Everybody has two right answers out of four; Ana is right 8 times out of 8, Bob 3 times in 3 but quicker, Cleo 6 times in 6; each of a team's three members is right alone once, as quickly; two actions move as many points; five teams each have a best member; a close answer | No fastest nor most accurate; Ana has both, Bob having less than half of that count, Cleo fewer answers; no best member; the first action; the first four teams; it counts as right | G3 | unit |
| RECAP-22 | Ana is right 3 times out of 5 in *choose your risk*, 2 out of 3 in *four hints*. A question all find and one nobody finds; Dan arrives; again one of each. Dan climbs from the 4th place to the 2nd, and Cleo, whom Dan overtook, is removed | Best kind of Ana: *four hints*, the higher share. The easiest and the hardest are those asked to more phones, Dan's included. No comeback: without Cleo, Dan climbed one place | G3 | unit |

## Admin controls

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| ADMIN-01 | *Pause* during a question, then *Resume* | Question hidden on all screens, answers locked. After a 3 s countdown, the timer continues from where it was | G4 | e2e |
| ADMIN-02 | Four choices: pause at 10 s for one minute, resume, right answer 2 s after the unlock. A player who answered before the pause tries again | Counted as 12 s, 128 points. The other player's first answer is kept, the second refused | G4 | unit |
| ADMIN-03 | *Pause* for 30 s, then *Resume*: during the reveal, then during the choice of the next theme | The reveal stays on screen; the next question waits for *Resume*. The theme is not settled meanwhile, and can still be chosen for the time that was left to the ranking | G4 | unit |
| ADMIN-04 | *Next* during the intro, question, reveal and ranking | Each phase ends at once, the following one starts | G4 | e2e |
| ADMIN-05 | *Skip* a question after right and wrong answers | All scores return to those before the question; the next one comes | G4 | e2e |
| ADMIN-06 | *Players*: add 50 points to a player, then take 1,000 away | New score and rank on main screen and phone: +50, then 0, never below | S3, S6 | e2e |
| ADMIN-07 | *Players*: rename a player; then try a nickname already taken; then their own with an extra accent | New name everywhere, score kept. Taken name refused, their own accepted | S3, G6 | e2e |
| ADMIN-08 | *Players*: remove a player who answered the running question; they join again with the QR code | Their phone leaves the game, they leave the ranking, the question continues for the others. They return as a new player, from zero | G4 | e2e |
| ADMIN-09 | *Stop*, then cancel; *Stop*, then confirm | Nothing changes, then the podium is shown | G4 | e2e |
| ADMIN-10 | Create a game without touching the sound, play a question to the reveal, go to the podium. Same on a main screen with sound switched off | The button says the sound is on. Sound at the start, throughout the question (each tick and each tock higher than the previous one), at the reveal and podium; none on the other screen. Phones never play sound | G3, G4 | e2e |
| ADMIN-11 | Open the main screen in a second tab of the browser that created the game; pause there | Both are paused. Sound stays on in the first, off in the second until switched on there | G3, G4 | e2e |
| ADMIN-12 | Close the game from the podium | Phones say the game is over; nobody can join any more | S2, G1 | e2e |
| ADMIN-13 | *Skip* during the reveal, after right and wrong answers | The question's points are taken back, for teams too; the next question comes | G4 | unit |
| ADMIN-14 | Open the main screen's address in a browser that did not create the game | It says the game was created elsewhere, and shows neither the game nor admin buttons. The game continues | S3, G4 | e2e |
| ADMIN-15 | Press space twice on the main screen during a question. Same with a third press during the second one's countdown; after clicking *Next*; after closing *Players* with the mouse | Paused, then resumed; the third press pauses again | G4 | e2e |
| ADMIN-16 | *Pause*, then *Next*; *Pause* at the reveal, then *Skip*; *Pause*, then *Stop* | The game continues, not paused, the first two times; then the podium, not paused | G4 | unit |
| ADMIN-17 | List the countdown beats for questions of 10, 25 and 60 s | One every 2 s above 10 s left, one per second down to 5 s, then two per second, none at 0. Their pitch rises at each beat, always from the same lowest to the same highest value | G3 | unit |
| ADMIN-18 | Listen to an intro, a question, its reveal and a round ranking; pause during the question and the reveal | Beats in all four. The question's share no timbre with the three others, which have the same one. None during pauses | G3 | e2e |
| ADMIN-19 | In a browser that plays nothing before a click, open the main screen and click the sound button; repeat with a click elsewhere, then with space on the button. Open a second tab while the first is still silent and give it the sound; then click in the first, not on its button, and in a third, on its button | Each time, the button says a click is needed, then that the sound is on. The second tab does not start switched off. The first is then switched off; the third has the sound | G3 | e2e |
| ADMIN-20 | A lone player and a team of two; one member leaves in the lobby. Start, *Pause* during a question; the member returns, the lone player leaves. *Resume*, then *Pause* during the reveal | Lobby: the absent member is in red, followed by *(absent)*, on the team's card. Pause: the main screen lists the three players, the absent one first and marked the same way, the others not, team members with their team's badge; the list updates without a tap. Gone after *Resume*. Reveal: shown along with it | G3, G4 | e2e |
| ADMIN-21 | 40 players, 1920 × 1080 screen; *Pause* during the reveal | Answer and admin buttons visible without scrolling the page | G3, G4 | e2e |

## Flags

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| CLAIM-01 | *Flag* twice during question 3 | Question 2 is flagged at the first tap. Both times, the button says *Flagged*, nothing opens, no reason is asked. The game continues; one flag in the file | G4, G5 | e2e |
| CLAIM-02 | *Flag* before the first reveal, then during the reveal of question 3 | Nothing is flagged, nothing breaks; then question 3 is, as the last one revealed | G4, G5 | unit |
| CLAIM-04 | Reveal after a right, a close, a wrong tapped and a refused typed answer, a pass and silence; each player flags | One and the same flag for all, in the review file with what each had answered, or nothing for the last two. No score changes | S3, G5 | unit |
| CLAIM-09 | After a game with a flag of the admin, one of a player whose typed answer was refused, played questions and one skipped at the reveal, run the review file command | The file holds the flags (identifier, pack, date, and the answer of the player) and each question's success rate: unchanged by the flags, without the skipped question, close answers as successes, several games added up. An older flag of the same question keeps its reason; the answers thought right in an older version are still there. No nickname | S10, G5, I | e2e |
| CLAIM-13 | The data folder comes from the version where the admin accepted answers and flags had no answer | Answers accepted and flags written then are in the review file, with the new flags | G5 | unit |
| CLAIM-14 | Estimate and timeline: one answer worth all the points, one a part, one nothing; then a sudoku, flagged by the admin | One success out of three for each question. Sudoku: no success rate; its flag holds the grid | G5 | unit |
| CLAIM-15 | At a reveal, a player who was right taps the flag button on their phone twice, another, whose typed answer was refused, once. Check the main screen, the next question, the review file | The button is named *Flag*, on the main screen too, and it is the only one: no "I was right". The phone says *Flagged* and thank you, asks nothing else. The main screen shows nothing of it, no score changes. The phone has no button during the question. Two flags in the file, no nickname | S3, G5 | e2e |
| CLAIM-16 | Two players and the admin flag the same question. The first player's page, from the version that asked for a reason, sends one, then another, then flags again. The server restarts; the second player sends a reason the same way. The question is skipped. A player sends the request during a question, and before the first reveal | Three flags: the first with its last reason, the others without. After the restart, phones still show their flag, and the reason goes to the second player's. Flags survive the skip. Nothing for the last two requests | G5 | unit |
| CLAIM-17 | Two games: in the first, two players flag one question, one of them after a refused typed answer, and the admin another; in the second, written by the version that had *I was right*, a player taps it for the first question. Print the first game, then run the journal command with `--flags`; then again in a folder without any flag | The timeline has a line per flag: who, the question, its text, what had been answered. `--flags` lists each question once, the most flagged first, with its text, then each game, date, player and answer. Without any, it says so | G5, I | unit |

## Leaving and coming back

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| BACK-01 | Reload the page during a question, before answering, then after | Same player and score, nothing to type. Before: can answer in the time left. After: the answer is still shown, cannot be changed | S4, G6 | e2e |
| BACK-02 | A team member goes offline for 30 s, then returns | The phone reconnects alone, as quickly after the fifth cut as the first, with the same player, team and score. Missed questions scored 0 for this player | S4, S12 | network |
| BACK-03 | Read the recovery code in the player's menu, enter it on another phone with a space in the middle | The other phone has the same player, score and team | S4 | e2e |
| BACK-04 | Four choices: a phone asleep at the start wakes at 10 s and answers right 3 s later | The phone counts 3 s, since the question appeared. The server counted 13 s and accepts at most 3 s less: 10 s, 133 points | S5, G6 | network |
| BACK-05 | All phones disconnected for 29 s, then 31 s, during a question; then for a whole break, every page hidden | The game continues, then pauses by itself. The break ends as usual, then the game is paused | G6 | unit |
| BACK-06 | Restart the server in the lobby | Players and teams are still there; the game can start | G6 | network |
| BACK-07 | Restart the server during a question already answered by some | Phones reconnect alone. The question is cancelled, scores are those before it. The game stays paused until the admin resumes | S12, G6 | network |
| BACK-08 | Adjust a score, flag a question, then restart the server during a reveal | The revealed question's points, the adjusted score and the flag are kept | S4, G6, I | network |
| BACK-09 | A phone's network vanishes without closing the connection (tunnel, airplane mode), then returns; same on the server's side | The phone notices alone within 10 s and reconnects. The server stops waiting for a phone it no longer hears | S4, G6 | network |
| BACK-10 | Cut, then restore the network of a phone and of the main screen; then restart the server | Both say the connection is lost, then find the game again without a tap | S4, G6 | e2e |
| BACK-11 | Before a question, a phone is locked, its page hidden; its connection is even cut and remade meanwhile. Everybody else is ready, then has answered | The question starts without waiting for it. Once visible again, the page shows the question with the time left | S5, G6 | e2e |
| BACK-12 | Restart the server just after a player joined; during a reveal; a round ranking (before, then after the last side chose a theme, then after a draw); the podium; after the game is closed | Player, question's points, phase or podium are restored. The last side can still choose among the same themes; its choice, or the draw, is kept. The closed game does not return | S4, G6 | unit |
| BACK-13 | A game is open in two tabs of one phone; one is closed. Then the hidden one loses and regains its connection while the other is on screen | The player is still there, and waited for | G6 | network |
| BACK-14 | A phone returns with a player who no longer exists | It gets the nickname form, not a dead screen | S4, G4 | network |

## Difficult networks

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| NET-01 | 20 simulated players play a full game, some with 300 ms of delay and 5 % of loss | Podium reached, all 20 ranked, every acknowledged answer counted once | S12 | network |
| NET-02 | An answer is on its way when the admin pauses, and arrives during the countdown of *Resume* | It is kept, with the time of the tap | G4 | network |
| NET-03 | A phone and a main screen on a good network stay a minute without any action | Neither is ever cut off | S12 | network |

## Question packs

"Our packs" are those of the repository. Imports from Wikidata use saved answers.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| PACK-01 | Check our packs against the JSON Schemas | No error; identifiers unique in each pack, every theme exists. OpenQuizzDB, The Trivia API and the WWTBM dataset have their own packs, with attribution and the source's licence: CC BY-SA, CC BY-NC, none stated | S9, S13, K | unit |
| PACK-02 | Check questions with 140 or 141 characters of text, 200 or 201 of explanation, difficulty 0, 1, 5 or 6, an unknown status, no identifier, two wrong choices, three hints, a text as the answer of a `truefalse` | 140, 200, 1 and 5 accepted; all others refused | K | unit |
| PACK-03 | Put a valid pack folder, an invalid one and a zipped one in `packs` of the data folder, then restart | The valid one can be chosen and played. No invalid question is ever played; the log names the faulty pack | K, I | network |
| PACK-04 | A pack has French and English questions with the same identifiers, and the three statuses | Only the language chosen at setup is used; all statuses can be drawn | S9, G3, K | unit |
| PACK-05 | `PACKS_DIR` names a folder, a git clone, with a new pack, a pack named like one of ours, and a new theme. Then another folder of packs cannot be read. Then the one named does not exist | The new pack is played, the other replaces ours, the theme exists, nothing else is reported. Then the log names the folder. Then the server starts without it, and the log names the folder | S9, K, I | unit |
| PACK-06 | Import from each source, from a saved answer of its site, into a new folder | Every question follows the format, in the right theme, with the source's licence, attribution and right answer. Dates are exact to the year. The right answer is never among the wrong choices, nor in the text of a *who* question | S9, K | unit |
| PACK-07 | Correct one imported question, remove two others, add the text of one and the identifier of the other to `skip`, import again | The correction stays, removed questions do not return, none comes twice. The licence is the source's | S9, K | unit |
| PACK-08 | Import questions that are too long, lack three wrong choices, have the same choice twice or a wrong choice that would pass for the right answer when typed, or are in the pack under another identifier | Left out and counted, with the reason | S9, K | unit |
| PACK-09 | Import twice from a site that fails once, then answers. Import from a site whose page has changed | The first import tries again, the second asks the site nothing. A refusal or changed page stops the import with the address, and writes nothing | S9, K | unit |
| PACK-10 | Check an estimate with an answer of 0, a text as answer, a tolerance of 0; a timeline with four items, the same value twice, the same label twice, no `direction` | All refused; a correct one of each accepted | K | unit |
| PACK-11 | Count our estimate and timeline questions, in each language, in normal difficulty | A full round of each in at least five themes, *geek culture* among them | S9, S13 | unit |
| PACK-12 | Import estimates and timelines from Wikidata | The value is the source's; five items in the right order, far enough apart; two timelines of one theme with the same text are both kept | S9, K | unit |
| PACK-13 | Import timelines, then again when the source has regrouped their items, one new group having only new items | Only that group is added; the first ones stay | K | unit |
| PACK-14 | Name a pack folder `sudoku` and play its questions | Played like any other pack's, not taken for grids | K, R | unit |
| PACK-15 | Import into a new folder, again with nothing new, then with a new question, each time at another date | The pack's date: first import's, unchanged, third import's. An import takes the date of its newest download. A pack with a nonexistent date is left out and named. Our packs taken from another site have a date | S9, K | unit |
| PACK-16 | Keep the *Pokémon* theme alone, in French, with our packs; count the *choose your risk* questions in easy, normal and hard | At least a full round in each. No Pokémon is the answer of two questions | S8, S13 | unit |
| PACK-17 | Import geography statements from Wikidata, with a value on each side of every margin: two rivers, two mountains, two areas, two populations, two cities on nearly the same parallel, then on nearly the same meridian; a country on the equator, one only touching it, one with two continents, one on the Caspian Sea only | Each statement says what the source says, true or false. Nothing is written when the gap is under the margin or the source has several values. Same statements and answers in both languages; each false one gives the truth | S9, K | unit |
| PACK-18 | Count our geography *true or false*, in each language | At least 250, from at least 10 templates, none giving over a quarter of them; 45 to 55 % true, 35 to 65 % in each template. No statement twice | S9, S13 | unit |
| PACK-19 | Import capitals from Wikidata, with countries far apart and others nearby; check ours | Wrong choices are countries nearby. Wellington's are in Oceania, Tbilisi's around the Caucasus | S9, S13 | unit |
| PACK-20 | Import a question whose answer is far longer than the choices nearby, from a source with others as long | At least one wrong choice is nearly as long. In the pack made from Wikidata, the right answer is more than 1.6 times as long as every wrong one in at most 2 % of questions | S9, S13 | unit |
| PACK-21 | List the *true or false* of each theme made from Wikidata | At least two templates for science, history, books, films, music, geek culture and technology; at least one for video games, myths, celebrities and sport | S9, S13 | unit |
| PACK-22 | Count our *film clips*, *year of a song* and *what happens next* questions, in each language, in easy, normal and hard | At least a full round of each | S9, S13 | unit |
| PACK-23 | Keep one theme alone in French among animals, nature, biology, astronomy, science, conspiracy theories and Warhammer; count the questions of *choose your risk*, *true or false*, *four hints*, *estimate*, *timeline*, *avoid the intruder*, *this one, that one or both* and *chain of memory* | At least a full round of the first four in normal difficulty, one question of each other kind, three sub-themes per theme. No statement of these themes is asked twice in the packs | S9 | unit |
| PACK-24 | With our packs, in French, keep the theme *Années 1990* alone, then *Années 2000*, and count the questions of *choose your risk*, *true or false*, *four hints*, *estimate*, *timeline* and *hidden picture* in easy, normal and hard. Then count the questions of each of their sub-themes, all levels together | Both offer series, films, adverts, brands, logos, games, toys and video games. A full round at least of each kind in each difficulty. Each sub-theme has 20 questions at least, some of each kind; only *logos* has hidden pictures | S8, S13 | unit |
| PACK-25 | With our packs, in French, list the sub-themes of *Jeux vidéo*, then keep *Warcraft* alone and count its questions. List the questions written from the show *Le Tunnel* | *Warcraft* is offered beside *Blizzard*, with 20 questions at least, and a full round of *choose your risk* and of *true or false* in normal difficulty. Every question of the show's Warcraft episode is in it, groups of *this one, that one or both* aside, which stay in *Jeux vidéo*. Each question of the show links to its moment in the video, and each statement has an explanation; 45 to 55 % of its statements are true, 35 to 65 % at each level | S8, S13 | unit |

## Interface

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| UI-01 | Every phase, main screen and phone, at 320, 768, 1920 and 3840 px, in French and English | Nothing overflows sideways, no text is cut | S12, G3 | e2e |
| UI-02 | A 320 px phone, portrait then landscape, each kind of question, rounds that draw from every theme | All answers visible without scrolling; touch targets at least 48 px high and wide | G3 | e2e |
| UI-03 | On real phones over HTTPS, type an answer, then leave the phone untouched for a whole round | Field and send button stay above the keyboard. The screen stays on | G3, G6 | manual |
| UI-04 | The main screen opened on a phone | Side column below the question; QR code still visible, smaller | G3 | e2e |
| UI-05 | Browser in French, English, then German; use the switch; questions in French | French, English, then one of the two. The switch changes this device only and survives a reload. Questions stay in French | G3 | e2e |
| UI-06 | System in light, then dark mode, on the main phases | The page follows; an automatic check finds no contrast below AA | G3 | e2e |
| UI-07 | View the choices without colours; then the system asks for reduced motion | Each choice has a letter and its own shape. No animation plays | G3 | e2e |
| UI-08 | Play a full game in the last two versions of Chrome, Firefox, Edge, Safari and Samsung Internet, and on iOS 16.4 | Every phase works | S11 | manual |
| UI-09 | Join a game in a browser that can keep the screen on | The page asks for it, and again when it returns to the front | G6 | e2e |
| UI-10 | On a phone, read the nickname page; then, in a game of two rounds including *four hints*, open *Rules* in the lobby, during a question, at the reveal and the podium | Same rules everywhere: speed, except in *four hints*; price of a mistake and in which rounds; last round doubled; teams (best answer, mistakes, a single one by majority in *true or false*); the last of the ranking; actions (effect of each, a thief must score, one at a time, free, once per game each, again at each round for the last, somebody ahead). The game continues behind | S3, G3 | e2e |
| UI-11 | Read the rules in a game with only *four hints*, without teams, actions or double round; with teams, no actions; with actions, no teams; with one round, the last one doubled; with another penalty and share stolen in the rules file | Only that points fall with time; the teams, without the actions or having them again; the actions, not a word about teams; nothing about the last round; the file's values | G3 | e2e |
| UI-12 | Read the rules in a game with *true or false* and the *rising ladder*, in teams with actions; then without actions; then *true or false* and *fun with flags*; then the ladder alone, without teams | Ladder: no speed bonus, a mistake brings back to the last safe level, stopping keeps the points, no actions. Both rounds: one answer per team, the most voted, the first vote decides a tie, passing leaves the choice to the others; no mention of a best answer or a quarter less. Then nothing about actions. Then, for the flags, a team where nobody is right loses points once. Then neither speed nor teams | G3 | e2e |
| UI-13 | Play a round on the main screen and two phones, one arriving during a question, with a pause and a choice of theme, in light and dark mode | One background while answers are open, another from intro to opening, during the pause, at the reveal and ranking. No phone says in words to look at a screen. The late phone has the second background until the next question. Lobby and podium have neither | S3, G3 | e2e |
| UI-14 | On a phone that can vibrate, answer a question; pause and resume the next one before, then after answering | Two pulses of at least 200 ms when answers open, and again when they reopen before the answer; none after it, during that question. A browser that cannot vibrate plays as usual | G3 | e2e |
| UI-15 | A 25 s question that one player answers and another does not, with a pause after the vibration of the last seconds; a 10 s question; a phone that only opens 4 s before the end; an attack; a theme to choose | One long pulse 5 s before the end for who has not answered, not repeated after the pause, which is followed by the opening's two pulses; none for the other player or the 10 s question. The late phone has the opening only. The attack is felt as three pulses, once. The theme to choose is felt as an opening, once. Each pulse lasts at least 200 ms | G3 | unit |
| UI-16 | Lou steals from a team, nobody answers; check all phones' vibrations at the reveal | Three pulses on the team's phones, although the attack is lost. None on Lou's or any other | G3 | e2e |
| UI-17 | On the phone in the lobby, switch *Vibrations* off, reload, play a question, switch it on in the menu. Then open a phone that cannot vibrate, and Firefox on Android | On by default. Off after the reload, no vibration. Switched on, it vibrates at once, then at the next question. No switch on the last two; Firefox sends to Chrome, in the lobby too | G3 | e2e |
| UI-18 | In a real browser that can vibrate, check its reply to the page when answers open: *true or false*, then the blind test, whose question waits for its music | The page asks for the vibration at each opening, and the browser accepts: nothing the server sends forbids it | G3 | e2e |
| UI-19 | A 15 s question: one phone answers, another does not | Before the end, the second vibrates a second time, longer; the first does not | G3 | e2e |
| UI-20 | Open the home page, the setup and the join page | At the bottom of each, "source:" and the logo of GitHub, at least 48 px to tap, which opens the repository in another tab | G2 | e2e |
| UI-21 | On a phone, touch the field of an *estimate* while it is locked, let the answers open, touch it again; then with a keyboard that takes its room | Locked, the field does not take the focus; open, it does at the first touch, and keeps what is typed. The phone tells the server that no keyboard came, then that it has | G3 | e2e |
| UI-22 | Each kind of round, and each clue of *which video game*: how long the main screen has something to look at | A film or a song with a year: the excerpt. A hidden picture or a logo: two thirds of the time. A screenshot or an artwork: 8 s. Nothing for a sound, a music and the other kinds | G3 | unit |
| UI-23 | In *true or false*, *fun with flags* and *choose your risk*, look at the phone's buttons when the answers open, then after a pause taken later; choose a risk | Each time, for half a second more, neither an answer nor *Pass* can be tapped; then all can | G3 | e2e |
| UI-24 | Open the page to join a game in Firefox on Android; stay, reload, then open another game; join from another browser | A window says that the phone can vibrate in Chrome, with a link that opens the page there. Once per game; the message and the link stay on the page. Nothing in another browser | G3 | e2e |
| UI-25 | Eight kinds of rounds, on a usual phone and on the smallest one, upright and on its side: where the answers, the fields and *Pass* are while the question is read, then once the answers open | The same places. While it is read, neither *Pass* nor the timer is seen | G3 | e2e |

## Sound

See also ADMIN-10, 17 and 18 for the [countdowns](#admin-controls), MUSIC-16 for the silence of a blind test.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SOUND-01 | List the notes of the beats of questions of 10, 25 and 60 s | Two alternating pitches, tick then tock, at least a third apart; each tick higher than the previous tick, each tock than the previous tock. A low pulse on each beat | G3 | unit |
| SOUND-02 | List the same notes in the last ten seconds, then in the last five | No tension before. Then a heartbeat, two pulses per beat, and a tension higher and stronger at each beat; stronger still in the last five, without a gap between beats | G3 | unit |
| SOUND-03 | Compare the notes of the two countdowns and of the jingles | The countdown between two questions has no timbre in common with a question's, and has neither pulse nor tension. The intermission jingle is softer than the opening one, with another timbre. No square wave; each note is filtered | G3 | unit |
| SOUND-04 | Let one question's time run out; answer the next early; pause and resume the third | Opening jingle each time, and again when the third resumes. "Time's up" at the end of the first only. Intermission jingle at each reveal | G3 | e2e |
| SOUND-05 | In the lobby, tap *Test the sound*, with the sound off; set the volume to a quarter; reload; start, with a song, then a clip | The sound comes on and the jingle, a few beats and the one of the reveal are heard. The volume is kept after the reload, and applies to the sounds of the application, to the song and to the clip. The test is not offered once the game has started, the volume is | G3 | e2e |

## Safety and privacy

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SEC-01 | Record every message received by a phone and by the main screen, in a full game with every kind | Before the reveal, no screen gets the value of an estimate, the values or right order of a timeline, the solution of a sudoku, the intruder of a list, which of the two options is right, or an answer of a chain. No phone is told which choice is right (it does hold the choices of *choose your risk* and *rising ladder*, but the right one's place or order says nothing) or the answer to *four hints*; the main screen gets no choice in *choose your risk*. A phone never gets another player's key or recovery code | S10, S12, G3 | network |
| SEC-02 | Send each admin command without the game's key, with a wrong one, with another game's, then from a player's connection | All refused; the game does not change | S3, S10 | network |
| SEC-03 | Read the database after a game | Nicknames, teams, answers and times; no IP address | S10 | network |
| SEC-04 | Record the pages' requests in a full game | All go to the game's own server, except the main screen's to Deezer (MUSIC-18), YouTube (CLIP-10) and the picture sites (PICT-10) | S10 | e2e |
| SEC-05 | Join as `<b>Léa</b>` | Shown as typed, as plain text, on every screen | S10 | e2e |
| SEC-06 | Send broken, unknown and oversized messages to the server | Refused; server and game continue for the others | S10 | network |
| SEC-07 | Open 401 connections from one address, then more than 1000 from several. Open one that says nothing, one that names no existing game, one that stops answering | The 401st is refused; other addresses still connect. Beyond 1000, all are refused; a freed place can be reused. The last three are closed, the first two of them after 10 s; a phone waiting on the nickname form is not | S10 | network |
| SEC-10 | Many refused connections leave at once, without reading the answer; others never close their side | The server and its games continue, it keeps nothing open for them and still stops cleanly | S10 | network |
| SEC-11 | Create games and connect with a different visitor-given address each time: behind one proxy, two, none. Then from several IPv6 addresses of one home | Limits follow the address added by the first trusted proxy, or the real one without a proxy. The IPv6 ones count as one | S10, I | network |
| SEC-12 | Another site shows the application inside its own page | The browser refuses, for every page, main screen included | S10 | network |
| SEC-13 | One connection tries wrong codes in a row: of a game, a recovery, an admin | Closed after ten | S10 | network |
| SEC-14 | Request a question's music file repeatedly from one address, then from another | Refused past 60 in a minute, with or without the key; the other address still gets it | S10 | network |
| SEC-08 | From one address, create 11 games in an hour, then an 11th open one an hour later, while somebody is connected to each. Then ask for a 51st game when: somebody is connected to each of the 50; one has no player and nobody connected; that one was created less than a minute ago; two with players were left more than a day after their creation; it was left sooner | The 11th is refused both times, not from another address. Then: refused; the empty game is replaced; refused; the oldest is replaced, and does not return after a restart; refused. A refusal does not count among the 10 of the hour | S10 | network |
| SEC-09 | Ask the server for the review file through the network | There is none | S10, G5 | network |

## Installation and rules file

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| OPS-01 | Build the image and start it with the Compose file | It answers on port 8080 and becomes healthy; the home page opens, a WebSocket connects on `/ws` | I | ci |
| OPS-02 | Create a game with a player, then recreate the container with the same volume | Game and player are still there | I | ci |
| OPS-03 | Start with no setting, then with a `PUBLIC_URL` that does not start with `http` | It starts. Then it stops with a clear message | I | network |
| OPS-04 | `rules.json` in the data folder holds `{ "phases": { "reveal": 15 } }`. Then it is invalid JSON, or holds a negative time, or a text instead of a number | The reveal lasts 15 s, other values are the defaults. Then the server refuses to start and names the fault | S6, I | unit |
| OPS-05 | A closed game is 29, then 31 days old, another is still in use. Then the same with `KEEP_DAYS=1` and 2 days | Kept, then deleted with its players and answers, even without a restart; the one in use stays. Deleted | S10, I | unit |
| OPS-06 | Pull the published image on an amd64 and an arm64 machine. Behind the HTTPS proxy, leave a phone ten minutes in the lobby, then start | Both start. The phone is still connected and gets the first question | S11, I | manual |
| OPS-07 | Start it with `compose.traefik.yaml` added. From the container, connect to the Internet and to the server | It becomes healthy. It has no port on the server; every connection out fails | I | ci |
| OPS-08 | At server start, one saved game is damaged, another dates from a version without an admin key | It starts, says which games it left out; the others are there | G6, I | network |
| OPS-09 | Update the server, then reopen the page on a phone that knew the older version | The new version is shown: the page itself is always asked again | I | network |
| OPS-10 | `rules.json` still has the time to choose a theme, `phases.themeChoice`, of an earlier version | The server starts, with the other values of the file | I | unit |

## Desktop application

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| DESK-01 | Start the application with no setting, create a game in its window, then join at the address shown, as a phone does | The address is the one of the computer on its network, not `127.0.0.1`; the player appears in the window | S11 | desktop |
| DESK-02 | The computer has several networks. Choose the last address of the menu while a game is on screen | The page shows that address, and the menu too | S11 | desktop |
| DESK-03 | Close the window with a game under way, then start again | The application stops. The home page offers the game, and its player is still there | S11 | desktop |
| DESK-04 | Start while another program of the computer has port 8080, for itself only. Create a game, quit, and start again with that port still taken | The window shows the application, on another port. The same one the second time, and the window still has the admin buttons of the game | S11 | desktop |
| DESK-05 | Start it a second time | The second one stops at once; the window of the first comes to the front | S11 | desktop |
| DESK-06 | Open a link to another site, then leave the page for another site. Then a page of another site asks for a permission, then for full screen | Each opens in the browser, and the window does not change. Refused, then granted | S11 | desktop |
| DESK-07 | Install the published file on Windows, on a Mac and on Linux, allow it through the firewall, and play with a phone on the same wifi, *film clips* included | The installation follows [install.md](install.md); the phone joins, the clips play | S11, I | manual |
| DESK-08 | A computer has a wifi, a cable, an interface that no network answered, a VPN, a virtual machine and containers. The way to the Internet is unknown, then by cable, then by the VPN | Wifi and cable come first, the one that leads to the Internet before the other; then the VPN and the virtual ones; never the interface without a network | S11 | unit |
| DESK-09 | Start with a faulty pack in the data folder | `problems.txt`, in that folder, names it | S11, I | desktop |
| DESK-10 | Quit while the first page still loads | It stops, without an error | S11 | desktop |

## Versions

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| REL-01 | Merge, one version each time: the first title, then `fix`, `docs`, `chore`, `feat`, `feat!`, a `fix` whose description announces a `BREAKING CHANGE`, and a title without a type | 0.1.0, 0.1.1, 0.1.2, 0.1.3, 0.2.0, 0.3.0, 0.4.0, 0.4.1 | S11 | unit |
| REL-02 | Several merges since the last version: read the notes | All of them, sorted by type, breaking changes first, without their descriptions, and none from before | S11 | unit |
| REL-03 | Open pull requests whose titles follow the rule, among them those of Dependabot, or not | Accepted. Refused | S11 | unit |
| REL-04 | Merge a pull request, then look at the releases | A new tag on that merge, its notes, and five files to install: one for Windows, two for macOS, two for Linux | S11 | manual |

## Demo

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| DEMO-01 | `npm run demo` plays a game with simulated players, then opens a tier list and a tournament | It ends without an error, with a picture of each screen, those of the README among them, and the page that browses them | S11 | ci |

## Journal

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LOG-01 | Play a whole game alone with every kind of round and the last one doubled, then one in teams with actions and a ladder. In both, the admin adjusts a score and cancels a question after its reveal. Then stop a ladder midway. Read only the journals | They give each player's answers in clear, with their time, each question with its choices and right answer, and the points. Scores recomputed from the first game's answers, and from the changes written in the second, match the podium. The points kept from the ladder are written | S11 | unit |
| LOG-02 | In a game: join, create a team, move, rename, remove, leave for more than 5 s and return, choose a theme or let the app draw it, use an action, use a lifeline, pause, resume, go on, adjust, flag, fail to play an excerpt, stop, close; ask for an action that is refused; let a new game replace an empty one | Each has its line: who did it, on what or whom, why it was refused | S11 | unit |
| LOG-03 | Answer after the reveal, after the limit, before the opening, with a choice not offered, then twice | Each has a line with the answer and why it does not count, except the repeated one, written only at `debug` | S11 | unit |
| LOG-04 | Play with `LOG_LEVEL` at `off`, absent, `debug`, then `loud` | No file, nothing of the game printed. The game's events, without connections. With connections, hidden pages, loaded questions, phases and invalid messages. The server refuses to start and names the setting | S11, I | network |
| LOG-05 | Play at `debug` with a recovery, and an address given by the proxy. Search the journal and the server's output. Then ask the server for the file through the network | No admin or player key, recovery code or address. The output has no nickname, team name or answer, but has the main steps. The network does not give the file | S10, S11 | network |
| LOG-06 | Type a nickname and an answer holding line breaks, quotes, a false event, terminal commands and marks that reverse the text. Read the file, then print the timeline | One valid line per event, no false event. No control character in the file or terminal, but the text stays readable | S11 | unit |
| LOG-07 | Journals last written 29 and 31 days ago, at server start, then while it runs. Then with `KEEP_DAYS=1` and 2 days, then with `LOG_LEVEL=off` | The older one is deleted each time, the other stays. Deleted, at `off` too. No other file of the folder is touched | S10, S11, I | unit |
| LOG-08 | The journal cannot be written | The game continues to its podium; the server says so once | S11 | unit |
| LOG-09 | Two games had the same code, the older one's file was cut mid-line. Run the command without a code, with that code in lower case, then with a code no game had | The list of games, most recent first. The timeline of the more recent of the two: time, who, what; admin commands are under *admin*, whoever they concern. A clear message and a failure | S11, I | network |
| LOG-10 | Restart the server mid-game. Then another game gets the same code | The rest of the game is in the same file, which says it restarted. The other game has its own file | S11 | unit |
| LOG-11 | A game exceeds a journal's size limit. Then all the journals exceed theirs | It stops writing, and its last line says so. The oldest are deleted. Limits: 80 MB for one, 500 MB for all | S11 | unit |
| LOG-12 | Create an adaptive game that draws from every theme, with 3 *true or false* questions per round; everybody is right at once, then the admin cancels that question; go to the ranking. Then print the timeline | The settings, those three included. No theme for the round, one per question. A line when the level rises, from 2 to 2.5, and one when it comes back, each with the round's questions. The ranking says who has the actions again, and no theme. The timeline says all of it | S8, S11 | unit |
| LOG-13 | Three games write at the same time, until their journals together exceed the overall size limit | The oldest writing makes room while they are played, without waiting for the next day or game | S11 | unit |
| LOG-14 | A phone says which device it is, that its browser has refused to vibrate, then that the keyboard was missing; it repeats it 2,000 times. A main screen says where its clip begins. Read the browser and the system from the names of ten browsers | One line for each, with the player and the question, and in the timeline. No more than 1,000 from one connection. No name of a phone model | S10, S11 | network |
| LOG-15 | In rounds of one theme, the last side chooses another round, then nobody does at the next ranking. Then print the timeline | Who could choose, among which rounds; who chose which one, its former place, the new order of the rounds, and where the shared pot has gone; then that the planned round was kept | S11 | unit |

## By hand

Before a real game, on the real server, with one iPhone, one Android phone (one on wifi, the other
on 4G) and a computer connected to the big screen.

1. On the computer, open the site and create a game: nothing else is asked. Six rounds, one of each
   kind, with teams on. The estimated duration must be believable.
2. Scan the QR code with each phone's camera, from where the players will sit. Join with a nickname;
   first try the other phone's, which must be refused.
3. Create a team on one phone, join it from the other. Move a player from the main screen.
4. In the lobby, switch *Vibrations* off then on, on the Android phone: it must be felt in the hand;
   if not, check its silent mode and settings. The iPhone cannot vibrate, and has no switch. Start.
   Read the question from the back of the room. Both phones must unlock together, the Android one
   must vibrate, the main screen must not show the choices of *choose your risk*.
5. Type an answer on each phone. Field and send button must stay above the keyboard. Type one
   mistake on purpose: it must still score, a little less.
6. Give an answer that will be refused, tap *Flag*. The phone says thank you; the score does not
   change.
7. Lock the iPhone for 30 seconds, then put the Android phone in airplane mode for 30 seconds. Both
   must return alone, with their team and score. Left alone, neither goes to sleep.
8. Use *Pause*, *Resume*, *Next*, *Skip*, *Flag* and *Sound* once each. Listen to the big screen with
   your eyes closed: can you tell how much time is left?
9. Restart the container during a question. Phones must reconnect, scores must be kept, the game
   must wait for *Resume*.
10. Choose the next theme from the phone of the last of the ranking, finish the game, check the podium
    against the phones. Find your flag and the answer of step 6 in the review file.
