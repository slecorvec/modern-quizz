# Acceptance tests

This book says what the application must do, case by case. It is written from the
[specification](spec.md) only, never from the code, so that it can prove the code wrong. The
automated tests are built from it, and the owner uses it by hand before a real game.

**The rule:** a change of behaviour first changes the case here, then the test. The title of a
test starts with the identifier of its case, for example `[TEAM-03] ...`.

- **Identifier**: the prefix of the area, then a number. A number is never reused: a dropped case
  leaves a gap, a new case goes at the end of its table.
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
| `manual` | A person, with real devices |

**In scope:** stage 1 of the [delivery steps](spec.md#12-delivery-steps), the music blind test and the
hidden picture: the Live game with *music blind test*, *hidden picture*, *fun with flags*,
*avoid the intruder*, *this one, that one or both*, *chain of memory*, *choose your risk*, *true or
false*, *four hints*, *estimate*, *timeline*, *categories* and *rising ladder*, the mini-games, *small sudoku* among them, the duels, simple teams, and the actions.

**Out of scope:** film clips, Open mode.

Unless a case says otherwise, the values are those of the default rules, the last round is not
doubled, and a time is counted from the moment the answers unlock. "At the limit" means an answer
sent exactly at the limit, which is still in time. A network delay is a round trip.

## Setup

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SETUP-01 | From the home page, create a game. Close the tab, open the home page again, then go back to the game | Neither a password nor a name is asked. The home page offers the way back, and the browser is still the admin | S3, G2 | e2e |
| SETUP-02 | Look at the setup before touching anything | 8 rounds, normal difficulty, teams, actions, mini-games and duels on, last round doubled, every kind of round on but the *rising ladder*. The *small sudoku* is not among the kinds, and *fun with flags* and *categories* are said to have no theme. Teams, actions, mini-games, duels, last round doubled, each theme, each kind of round (under the name of its show), and packs can be set; the packs are folded in one line, which says how many are on; unfolded, each one shows its licence and the attribution of its source; the question language too, when the packs offer several | S6, S8 | e2e |
| SETUP-03 | Compute the duration of one round of each kind | *Choose your risk* 277 s, *true or false* 228 s, *four hints* 180 s, *estimate* 182 s (181.75), *timeline* 210 s, *sudoku* 197 s, *rising ladder* 668 s, *music blind test* 341 s (340.5), *hidden picture* 165 s, *fun with flags* 217 s, *avoid the intruder* 214 s (213.5), *this one, that one or both* 175 s, *chain of memory* 96, 108 and 121 s (95.5, 108, 120.5) in easy, normal and hard. Four, two and two of the first three: 1,924 s, about 32 minutes | G2 | unit |
| SETUP-04 | Keep only *true or false*, without mini-games, then change the number of rounds from 8 to 4 | The displayed duration changes at once, from about 30 minutes to about 15 | G2 | e2e |
| SETUP-05 | Draw questions in easy, normal, then hard | Only levels 1 and 2, then 1 to 3, then 3 to 5 | S8 | unit |
| SETUP-06 | Switch off one kind, one theme and one pack; choose settings that leave another kind without questions; draw whole games | None of the four ever appears, in the rounds or in the themes offered | S8 | unit |
| SETUP-07 | Switch off every kind, or every theme, or choose English, then switch off the only pack that has English questions | The game cannot start, and the screen says why, although *categories* needs no question | S8 | e2e |
| SETUP-08 | Create two games on the same server and play both | Two different four-letter codes. Players, questions and scores never mix | S11 | network |
| SETUP-09 | Arrive on the site for the first time | Two choices only: create a game, or join one | S1, G2 | e2e |
| SETUP-10 | Ask the server for a game of 20 rounds, then of 21 | Created, then refused | S8 | network |
| SETUP-11 | Create a game with a browser that refuses to keep data | It says why it cannot; no game is created | G2 | e2e |
| SETUP-12 | Choose French questions, then English ones, with the packs of the repository, and play a game with every kind | All the questions are in the language chosen, whatever the language of each device | S8, G3 | unit |
| SETUP-13 | Create a game with the settings of an older setup page: *sudoku* as the only kind of round, no theme, no pack, and nothing about mini-games | It is created and starts, with a round of sudokus as before | S8 | e2e |
| SETUP-14 | Open the setup with every pack of the repository, in a window of 1600 × 760, in French and in English | The whole page is visible without scrolling, the line of the packs and sources included. Folded, this line says how many packs are on, and nothing of them is visible | G2 | e2e |
| SETUP-15 | Unfold the line of the packs, then look at where the duration and the sources are, on a computer and on a phone | The duration is on the line of the number of rounds, at the top. The attribution of each source comes after everything else, with the date on which its questions were extracted; a pack without attribution has no line there | S9, G2 | e2e |
| SETUP-16 | Look at the setup before touching anything; add a question to *true or false*, then take two away; switch the kind off, then on; tap *short*, *long*, then *medium*; create the game with *true or false* alone at 3 questions, and start it | *One round = one theme* is off, the adaptive difficulty on. Each kind switched on has its number of questions, 10 for *true or false*, except the *rising ladder* and the *chain of memory*, which have none to set. The number changes, and so does the duration; a kind switched off shows none, and finds its number again. The three shortcuts set them all: 5, 15, then 10 for *true or false*. The round has 3 questions | S8, G2 | e2e |
| SETUP-17 | On the setup page, put the mouse on an option, a level of difficulty, a kind of round, a theme and a pack; reach some of them with the keyboard, then press Escape; tap one with a finger, on a phone; look at the box at the edges of a screen of 320 px | A box explains each of them, the rule for the kind, and is the description of the control for a screen reader. It goes away with the mouse, the focus or Escape. The tap switches the option at once, and no box opens. The box never leaves the screen, and the one of an element never prevents a click on the next one | G2 | e2e |
| SETUP-18 | Ask the server for a game with 1, then 20 questions of *true or false*; with 0, 21, 1.5; with a number for the *rising ladder*; without any number | Created twice; refused four times; created | S8 | network |
| SETUP-19 | Compute the duration of a round of *true or false* of 5 questions, then of one of *four hints* when only *true or false* has been changed | 125.5 s (23 + 5 × 20.5), then 180 s. The one of a *rising ladder* never changes | G2 | unit |
| SETUP-20 | Compute the numbers of the three shortcuts with the default rules, then with a rules file where *true or false* has 16 questions and *four hints* 1 | Short: 4, 5, 2, 3, 2, 5, 2, 2, 4, 1, 3 and 4 for *choose your risk*, *true or false*, *four hints*, *estimate*, *timeline*, *blind test*, *sudoku*, *hidden picture*, *fun with flags*, *categories*, *avoid the intruder* and *this one, that one or both*. Medium: 8, 10, 4, 5, 4, 10, 3, 4, 8, 2, 6, 8. Long: 12, 15, 6, 8, 6, 15, 5, 6, 12, 3, 9, 12. None for the *rising ladder* nor the *chain of memory*. Then 8, 16, 20 for *true or false*, and 1, 1, 2 for *four hints* | S8 | unit |
| SETUP-21 | Compute how many questions a game has in all, with plenty of questions: 4 rounds of *true or false* in short, medium and long; 2 rounds of *true or false* and *four hints*; 1 round of the same two; 3 rounds of the *rising ladder* and *true or false*; then *true or false* with 12 questions left in all, in rounds that draw from every theme and in rounds of one theme, for 4 rounds and for 3; then 4 rounds of *true or false*, with enough questions left for one round, and *four hints*; then *this one, that one or both*, with three groups of 12 questions in two themes, for 3 rounds and for 4, and 2 rounds with *chain of memory*; then groups of 4, for 4 rounds with *true or false* | 20, 40 and 60; 14; about 7; 35; about 12 each time; about 22, *four hints* taking the place of the round that lacks questions; 24, about 24, since a group is played once, and 9, a chain counting for one; about 34, since only one round is short. "About" is said when the draw or a lack of questions can change the number, and only then | S8 | unit |
| SETUP-22 | Play whole games with the packs of the repository: every kind, one or some; 1, 3, 8 and 20 rounds; the three shortcuts; in rounds that draw from every theme and in rounds of one theme | A number announced as exact is the number of questions asked | S8 | unit |
| SETUP-23 | Look at *short*, *medium* and *long* on the setup page, in French and in English, before touching anything; then keep two kinds and two rounds; then one round and one theme; then no theme | Each button has its number of questions, before any tap, about since there are more kinds than rounds. The three follow at once, with an "≈" when the draw of the kinds decides. Without a question to ask, no number is left | S8, G2 | e2e |

## Lobby

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LOBBY-01 | A phone opens the address of the QR code and enters a nickname | The code is already filled in, no account is asked. The nickname appears on the main screen without reloading | S1, G2 | e2e |
| LOBBY-02 | Read the QR code of the main screen | It holds `PUBLIC_URL` and the code of the game. Without `PUBLIC_URL`, it holds the address the main screen was opened with | S11, I | e2e |
| LOBBY-03 | Nicknames of 1, 16 and 17 characters, empty, made of spaces or of invisible characters; then "LEA" when "Léa" is in the game | 1 and 16 are accepted. The others are refused, "LEA" as already taken | G2, G6 | unit |
| LOBBY-04 | On a phone, enter a taken nickname, then a free one | A clear message, the form stays usable, and the second try joins | G6 | e2e |
| LOBBY-05 | At the same instant, two phones send the same nickname; later, two phones ask for the last place of a team | One succeeds, the other is refused, each time. Never two players with the same name, nor six in a team | S4, G2 | network |
| LOBBY-06 | Enter a game code that does not exist, the code of a closed game, then a wrong recovery code | A clear message each time; no player is created or taken over | S2, S4, S11 | e2e |
| LOBBY-07 | Start with no player, then with one | Impossible with none. With one, the game starts and can be played to the podium | G2 | unit |
| LOBBY-08 | On the home page, join with the code of a game typed in lower case, then with a code that does not exist | The nickname is asked for that game. A clear message, with the way back to the home page | G2, S11 | e2e |
| LOBBY-09 | A game has 300 players; one more joins | Refused as full; nobody leaves | S11 | unit |

## Teams

"Four choices" is worth 100 points, 150 with the full speed bonus. The share of a team is its best
answer × (1 − 0.25 × wrong answers), one quarter at least, rounded once.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TEAM-01 | A player creates a team, a second one joins it from their phone | The main screen and all phones show the team with both names, live | G2 | e2e |
| TEAM-02 | Team names of 1, 16 and 17 characters, empty, and "Les Bleus" when "les bleus" exists, "Zèbres" when "ZEBRES" does | 1 and 16 are accepted; the others are refused | G2, G6 | unit |
| TEAM-03 | A team of four gets a fifth member. A sixth one tries, then the admin moves somebody there | The fifth is in. Both others are refused and nobody changes place | G2 | unit |
| TEAM-04 | A member of a team joins another one before the start. After the start, try to create, join or change a team | They are in the new team only. After the start everything is refused, for the admin too: teams are frozen | S7, G2 | unit |
| TEAM-05 | In the lobby, the admin moves a player to another team | The change shows on the main screen and on the player's phone | G2 | e2e |
| TEAM-06 | Start with two full teams, a team of one member, and a player without a team | One ranking of four lines, sorted by score. The single member plays alone, under their nickname. Members are not ranked one by one | S7, G2 | unit |
| TEAM-07 | Ten teams in the lobby | Each one has a colour and a symbol, and no two teams have the same pair | G2 | unit |
| TEAM-08 | Nobody wrong: one member right with four choices at 2 s, the others silent or *Pass*. Then one right with two choices at 2 s (75), one typed right at the limit (150) | 150 both times. Silence costs nothing, and the best answer counts, not the first nor the sum | S7 | unit |
| TEAM-09 | Four choices at 2 s: one right, one wrong. Then one right, two wrong | 113 (112.5 rounded), then 75 | S7 | unit |
| TEAM-10 | Four members tap the four different choices, the right one at 2 s, then at the limit. Then, in a team of five, one typed answer right at 2 s and four wrong | 38 (150 × 0.25 = 37.5), 25, then 56 (225 × 0.25 = 56.25): the floor is one quarter, not zero | S7 | unit |
| TEAM-11 | Three members wrong, nobody right. The team has 100 points, then 10 | It loses 25 once: 75. With 10 points it goes to 0 | S7 | unit |
| TEAM-12 | One close typed answer at the limit (112.5), one member wrong, then two | 84 (84.375), then 56 (56.25) and not 57: the member's points are not rounded first, and a close answer is not a wrong one | S7, R | unit |
| TEAM-13 | *Four hints*: one member right at the first hint, one wrong. Then two wrong, nobody right | 75, then 0: no loss in this round | S7 | unit |
| TEAM-14 | Last round doubled: four members tap the four choices, the right one at 2 s. Then one wrong, nobody right | 75 (37.5 × 2, rounded once), then −50 | S6, S7 | unit |
| TEAM-15 | Every member of a team is disconnected during a question | The team scores 0 for it, without a loss, and stays in the ranking with its score | G6 | unit |
| TEAM-16 | Two browsers in one team answer, one right then one wrong, in *choose your risk* and in *true or false* | At the reveal, each phone shows its own answer, the points of the team, its score and its rank. The second phone says wrong in *choose your risk*, and right in *true or false*, like the answer of the team | G1, S7 | e2e |
| TEAM-17 | In the lobby, the admin renames a team, then gives it a name already taken | The new name shows on the main screen and on the phones. The taken one is refused | G2, G6 | e2e |
| TEAM-18 | In the lobby, the only member of a team leaves it, or is removed by the admin. Create another team; then a phone that still shows the old one joins it | The empty team is gone, its name can be used again, and no two teams look the same. Nothing happens for the late tap | G2 | unit |
| TEAM-19 | In a team of four, in each kind of round: Ana answers, Bob passes, Cleo and Dan have done nothing. Then Cleo answers; then the reveal | Cleo and Dan are sent nothing of it, nor is a lone player or the other team. Ana and Bob see each other's answer in clear, *passed*, and the two others waiting; then Cleo's. For a timeline, a sudoku, an *avoid the intruder*, a *chain of memory* and *categories*, the answer is not sent, only that there is one. Nothing any more at the reveal | S7, G3 | unit |
| TEAM-20 | Record what the server sends when Bob answers after Ana, his team-mate, while Cleo, of the same team, has not answered; another team and a lone player, who have answered, are there too | Ana is sent what Bob answered. Neither Cleo, nor the other team, nor the lone player is sent anything | S7, G3 | network |
| TEAM-21 | In a team of three, on the phones: the first one answers, then the second one passes, then the third one answers | The phone of the first one shows its own answer and *waiting* twice, then *passed*, live. That of the third one shows nothing of the others before it has answered. The words are in the language of the phone | S7, G3 | e2e |
| TEAM-30 | One team and two lone players, the team being first, then second, then last, at three round rankings | The last lone player chooses the theme and gets the free actions, twice; then the team does: it counts as one player | S7 | unit |
| TEAM-31 | At a round ranking, only the first of the ranking is connected, or only the first and somebody who arrived after the start; it had free actions. Then only the second of three is connected. Then a single player, and a single team, alone in the game | Nobody is last: the theme is drawn at once, nobody has a free action, and nobody is told to choose. Then the second one is the last. Then the player and the team choose | S7 | unit |
| TEAM-32 | A player alone in a game of two rounds, at the round ranking | Their phone asks for the next theme, without saying that they are last | S7 | e2e |

## Actions

Unless a case says otherwise: three teams of two members, first Reds, then Blues, then Greens, hence
full prices of 50, 40 (37.5 rounded up) and 25. "Right" is a right answer with four choices given at
the limit, 100 points. A team that is not mentioned does not answer. An action is bought during a
reveal, for the next question.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| ACTION-01 | *Double*, at 25 points, from a team with 200: right, wrong, silent. Then one member right and one wrong (75) | 375 (200 − 25 + 100 + 100), 150 (no loss is doubled), 175. Then 325 (200 − 25 + 75 + 75) | S7 | unit |
| ACTION-02 | *Steal* by Blues (200 points) from Reds (300): both right; Blues wrong; Reds wrong; Reds silent and Blues right; Blues silent and Reds right | Blues 310 and Reds 350. Blues 135, Reds 400. Blues 260, Reds 275. Blues 260, Reds 300. Blues 160, Reds 400 | S7 | unit |
| ACTION-03 | *Block* by Blues (200 points) against Reds (300): both right; Blues silent and Reds right; Blues right and Reds wrong; Blues wrong and Reds right | Blues 260 and Reds 300. Blues 160, Reds 300. Blues 260, Reds 275. Blues 135, Reds 300 | S7 | unit |
| ACTION-04 | Reds (300) double, Greens (100) steal from them, all right. Then the same with *block* instead of *steal* | Reds 350 (300 − 50 + 200 − 100), Greens 275 (100 − 25 + 100 + 100). Then Reds 250, Greens 175 | S7 | unit |
| ACTION-05 | Greens (100) steal from Blues (200), who steal from Reds (300), all right. Then Greens block Blues instead | Reds 350, Blues 260 (200 − 40 + 100 + 50 − 50), Greens 225: half of 100 is stolen, not half of 150. Then Blues 210: their own gain is cancelled, not what they steal; Reds 350, Greens 175 | S7 | unit |
| ACTION-06 | A thief is right; the gain of the target is 75 (one wrong member), then 38 | The thief wins 38 (37.5 rounded) and the target loses 38; then 19 each | S7 | unit |
| ACTION-07 | Last round doubled: Reds double and are right, Blues steal from them and are right. Look at the prices | Reds' own gain is 200, 400 once doubled; Blues steal 200 and have 200 of their own. The prices are 50 and 40, as in any round | S6, S7 | unit |
| ACTION-08 | Prices of the first action with two teams, three, four, then six | 50, 25. 50, 40, 25. 50, 45, 35, 25. 50, 45, 40, 35, 30, 25 | S7 | unit |
| ACTION-09 | A team that stays second buys *double*, *steal*, then *block*, at three questions running; the second of four teams too | 40 each time, then 45 each time: the price does not rise | S7 | unit |
| ACTION-10 | A lone player is ahead of all teams, another one between two teams. Look at the prices and at the targets | They count like teams: 50, 45, 40, 35 and 25 in the order of the ranking, and each side can attack all those ahead of it | S7 | unit |
| ACTION-11 | Look at the targets offered to each team; Blues and Greens have the same score, Blues being quicker on average. Send an attack against a team behind, against itself, and against an unknown one | Nobody for Reds, who can still double; Reds for Blues; Reds and Blues for Greens. The three attacks are refused and nothing is paid | S7 | unit |
| ACTION-12 | A team with 24 points at a price of 25, then with 25 | It cannot buy, and nothing changes. Then it can; if it is right it has 200 with *double* | S7 | unit |
| ACTION-13 | Two members of a team tap two different actions. Then one tries another one after having bought | The first tap decides. Only that one is paid and applied | S7 | unit |
| ACTION-14 | Blues attack Reds, then Greens try to steal from Reds, then steal from Blues | The second attack on Reds is refused with a message and nothing is paid. The third one is accepted | S7 | unit |
| ACTION-15 | Try to buy in the lobby, during the intro, the reading, the question and the ranking, then during the last reveal of the game | Nothing is offered and everything is refused. During the last reveal of any other round, the action is accepted and applies to the first question of the next round | S7, G6 | unit |
| ACTION-16 | A game of a single player; of a single team; with two teams and lone players, and without teams, actions switched off at setup; once removals have left a single team, which had free actions | No action is offered, nor any free action; everything is refused | S7, S8, G2 | unit |
| ACTION-17 | Blues attack Reds. Read everything the server sends to every other screen until the reveal, main screen included | No score changes, and nothing tells who has bought, nor what, nor against whom. The phones of both Blues show the action, its price, its target and the nickname of the buyer | S7 | network |
| ACTION-18 | *Skip* during a question for which actions were bought, right answers already given. Then *Skip* at its reveal, once stakes, *double* and *steal* have moved points, for a team left at 0 by a loss too, and for a target that had only 40 points before the question | All scores are what they were before the question. The cancelled actions can be bought again | S7, G4 | unit |
| ACTION-19 | *Skip* at the reveal, after actions were bought for the next question | These still apply to the next question | S7, G4 | unit |
| ACTION-20 | *Stop* during a question for which an action was bought | The podium shows the scores before the stake, and no phone announces the action any more | S7 | unit |
| ACTION-21 | Restart the server during a reveal, after an action was bought; then during a question for which one was bought; then during a ranking | The action is saved as soon as it is bought: it is kept, applies to the next question, and cannot be bought twice. Then it is cancelled and the stake is not paid. The free actions of the last team are kept | S7, G6 | unit |
| ACTION-24 | A round ends. With teams, the last one, whose phones are connected; then with a lone player behind it; then with all the phones of the last team disconnected | The last team gets free actions, and only it; then the lone player, and nobody else; then the team just above | S7 | unit |
| ACTION-25 | The last team, at 0 points before the round, uses *double* for nothing at the second reveal of the round. Look at the third one, where it has points; it buys *double* again | It cost nothing. *Steal* and *block* are still free, *double* is at the price of its rank, and can be bought once. An attack on a team behind is refused, as without a free action | S7 | unit |
| ACTION-26 | Free actions are not used before the next ranking, where another team is last. That one uses *double* on a question that is skipped, before then after the reveal. In another game, the last team uses *double* at the last reveal of a round, gets its actions again at the ranking, then the question is skipped | They are lost, and the other team has the three of them. Then *double* can be used again, still free. Then the team has one of each, not two | S7 | unit |
| ACTION-27 | The admin takes points away from a team after it bought an action, down to less than the stake, or to 0; or puts its target behind it | It pays what it has, never going below 0, then gets the points of the question. The reveal shows what was paid, even 0, never that it was free. The attack still applies | S7 | unit |
| ACTION-28 | The admin removes the buyer of an action, then one after the other, all the members of a team that has bought an action; then of the target of an attack; then of a target, during the reveal that shows the attack | The rest of the team still sees who bought. Without a team, the action no longer applies, and nothing breaks at the reveal. The attacker pays nothing, can use the same action again, free if it was, or another one during the same reveal. The attack is no longer shown, and the reveal goes on, *Skip* included | G6 | unit |
| ACTION-29 | A game with teams: buy *double* on a phone, *steal* on a second one after choosing the target, let both teams answer | Before buying, each phone shows the price and what each action does. Then the whole team sees it. At the reveal, the main screen tells who did what to whom and the points moved; each phone shows what its team's score has changed by, stake included, and the scores match | S7, G3 | e2e |
| ACTION-30 | A phone whose team cannot pay; the leader's phone; a phone that attacks a team already attacked | No action can be tapped: each one says how many points it needs. The leader's attacks cannot either: nobody is ahead. A message says that the team is already under attack, and another action can be bought. When nobody answers, the main screen tells that both attacks were lost, with their stakes | S7 | e2e |
| ACTION-37 | During the reveal, a double tap on *Steal*, the second one landing on a target; then a tap on the target | Nothing is bought by the double tap, and the target is asked with the price. Then the action is bought | G3 | e2e |
| ACTION-31 | Look at the setup; switch teams off, then on. Create a game with actions off | Actions are on, and can be switched off. Without teams they are still offered. The phones offer no action | S8 | e2e |
| ACTION-32 | Reds buy *double* at the last reveal of a round. Look at the phones of the last team at the round ranking, then at the first reveal of the next round, where they block Reds, who answer right | The phones of Reds show their action during the ranking and the intro. The last team is told that it has free actions. The three actions are then shown as free, and once *block* has been used, it is not free any more, while the other two are. The main screen tells the points blocked, and that it was free | S7, G1 | e2e |
| ACTION-33 | Two members tap at the same instant; two teams attack the same one at the same instant | One action is bought by the team. One attack is accepted, the other refused | S7 | network |
| ACTION-34 | An action is tapped at the price of 40, but a correction of the admin has just raised it to 50, or has put the target behind; or has lowered it to 25 | It is refused with a message and nothing is paid. The last one is accepted, for 25 | S7 | unit |
| ACTION-35 | A game with other values in the rules file: price, share of the last team, step, share stolen. Then with a step of 0, and with more than the whole gain stolen. Then with `growth`, which older versions had | They are applied. Then the server refuses to start and names the value. Then it starts, and the price does not rise | S6 | unit |
| ACTION-36 | A game saved during a reveal by the version before the actions is opened by this one | It goes on with its players, teams and scores, without any action | S7, G6 | unit |
| ACTION-38 | Without teams: Ana (300), Bob (200) and Cleo (100). Bob steals from Ana, Cleo blocks Bob, all right; Ana then doubles. In other games, a wrong thief, a wrong target | Prices of 50, 40 and 25. Ana 350, Bob 210 (200 − 40 + 100 + 50 − 100), Cleo 175. Each phone shows its own change, stake included. Then Ana's *double* is applied. An attack is lost as between teams | S7 | unit |
| ACTION-39 | One team (300) and two lone players, Lou (200) and Max (100). Lou steals from the team, Max blocks Lou; then the team, now second, attacks Lou; a member taps after another | Everybody is offered an action; a lone player is named by their nickname, without a badge. The attacks apply both ways, and the first tap of the team decides | S7 | unit |
| ACTION-40 | 40 lone players with different scores: look at the targets of the 2nd, the 31st and the last; attack the first one from the last | 1, 30, and 30: those just ahead, the best one first. The attack is refused, one on a target offered is accepted | S7 | unit |
| ACTION-41 | Without teams, after Bob has attacked Ana: *Skip* during the question, then at the reveal; restart the server during the reveal; remove Bob; remove Ana | The scores come back. The action is kept by the restart. Without the buyer it no longer applies; without the target it is given back, and Bob can buy again | S7, G4, G6 | unit |
| ACTION-42 | Without teams, a round ends: look at who has free actions; the last player, at 0 points, uses one at the next reveal, on a question then skipped, and again | Only the last player has them. It costs nothing, does not prevent from buying the same one later, and is given back by *Skip* | S7 | unit |
| ACTION-43 | One team and two lone players, whose second one has too few points: look at each phone at the reveal, then buy from a lone player against the team | Right after the result, *Actions against the other players*, on every phone. The one who cannot pay is told so. The lone player sees what was bought, then at the next reveal what it did and what their score has changed by; the phones of the team see that they were attacked | S7, G3 | e2e |
| ACTION-44 | 40 lone players at different scores: the last one opens the list of targets, at 320, 768 and 1920 px. Then nine of them buy *double*, and look at the main screen | 30 targets, nothing sticks out, each one at least 48 px high. The main screen tells eight actions, and that there is one more | S7, G3, S12 | e2e |
| ACTION-45 | A game saved during a reveal by the version where only teams could act: two teams and a lone player, one attack bought, the single free action of that version for one of the teams | The attack applies and has been used, the team has the three actions for free, and the lone player can act | S7, G6 | unit |
| ACTION-46 | 40 lone players, all of them buy *double*: read what a phone receives at the reveal; look at who is told of a purchase, alone, then in a team | A phone gets the actions that concern it only. Nobody but the side that has bought is told | S7, S11 | unit |
| ACTION-47 | Blues, second, buy *steal*; look at the next question, at the next round where they are still second, and at the last one. Greens buy *steal* too. A member of Blues sends *steal* all the same. Then without teams | *Steal* is shown as already used until the end of the game, on the phones of the whole side, and is refused; nothing is paid. *Double* and *block* can still be bought, once each. Each side has its own rights: Greens could buy it | S7 | unit |
| ACTION-48 | Greens have paid for *double* in the first round and are last at its ranking, then at the next one, then not at the third. They use their three free actions in the second round, then in the third | The three are free, *double* included. All free again after the second ranking. *Steal* and *block* used for nothing do not count: they can still be bought once each in the fourth round, *double* cannot | S7 | unit |
| ACTION-49 | *Skip* a question for which Blues paid for *steal* and Greens used *block* for nothing; at its reveal, then during it. The admin removes the target of a *steal* that was paid for. *Stop* | *Steal* and *block* can be used again, at the same conditions; what was used for other questions stays used | S7, G4, G6 | unit |
| ACTION-50 | Restart the server after Blues have used *double*, paid, and Greens *steal*, free. Open a game saved by the version whose price rose at each use, where a team had bought *double* twice | What was used stays used, what is free stays free. In the old game, *double* is already used and the others can be bought | S7, G6 | unit |
| ACTION-51 | At the last reveal of a rising ladder, the team that had free actions before it uses one; another team is last at the ranking | It keeps the two others for the round that comes, and the other team has three | S7, R | unit |
| ACTION-52 | On a phone in French at 320 px then in English: a side that has already used *double*, is second, and has enough points; the leader; the last one, with free actions | Each of the three buttons says its state: price, *free*, already used, nobody ahead. Those that are not possible cannot be tapped, nothing sticks out, and each one is at least 48 px high | S7, G3, S12 | e2e |

## Fair response time

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TIME-01 | Two phones, 20 and 800 ms of network delay, tap the same choice at the same time after the unlock | Their points differ by 2 at most | S5, S12 | network |
| TIME-02 | Phones whose clocks are wrong by several minutes, ahead or behind | The question unlocks at the same instant for all, within 0.3 s, and the points are not affected | S5 | network |
| TIME-03 | All phones are ready before a question. Then one connected phone never says it is ready | The question starts without waiting, then after 3 s at most | S5 | unit |
| TIME-04 | Four choices, right. Claimed 2 s when the server has counted 8 s; then claimed 10 s when it has counted 6 s | Counted as 5 s, 143 points (at most 3 s below the server's time); then as 6 s, 141 points (never above it) | S5 | unit |
| TIME-05 | Four choices, right, limit of 25 s. Claimed 24 s and received at 27.9 s; claimed 24 s and received at 28.1 s; claimed 25.4 s and received at 26 s | Accepted as 24.9 s, 100 points; refused (more than 3 s late); refused (given after the limit). A refusal has no penalty | S5 | unit |
| TIME-06 | During the reading phase, an answer arrives 1.1 s before the unlock, another one 0.9 s before | The first is refused, and the player can still answer after the unlock. The second counts as given at the unlock | S5, G1 | unit |
| TIME-07 | The answer or its acknowledgement is lost; or the phone is cut off for 2 s just after the tap | The phone sends again until acknowledged, and at once when its connection is back. The answer is counted, once, and never for the next question | S5 | network |

## Scoring

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SCORE-01 | Right at 2, 13.5 and 25 s, with four choices, then with two. Also at 0 s with four | 150, 125, 100, then 75, 63 (62.5), 50. At 0 s: 150, as at 2 s | S6, R | unit |
| SCORE-02 | Typed answer at 2, 13.5 and 25 s, exact, then close | 225, 188 (187.5), 150, then 169 (168.75), 141 (140.625), 113 (112.5) | S6, R | unit |
| SCORE-03 | *True or false*, right at 2, 6 and 10 s | 75, 63 (62.5 rounded), 50 | R | unit |
| SCORE-04 | A wrong answer with two choices, four choices, typed, and in *true or false*, with 100 points. Then with 10 points, then with 0 | 75 each time, whatever the answer time. Then 0 and 0: a score is never negative | S6, R | unit |
| SCORE-05 | A player does nothing, another taps *Pass*, a third one picks a risk but never answers | 0 points for all three, no penalty | S6, G1 | unit |
| SCORE-06 | Last round doubled, on then off: two choices right at 13.5 s, then a wrong answer. Then a game of one round, with it on | On: +125 (62.5 × 2, rounded once), then −50, in the last round only. Off: +63, then −25. One round: nothing is doubled | S6 | unit |
| SCORE-07 | Two players have the same score; their right answers took 4 s and 6 s on average | The one at 4 s is ahead. The time of wrong answers does not count. Somebody without any right answer is behind both, and the time of a skipped question does not count. In a team, the time is that of the answer that scored, the quickest one if several are worth the same. In an estimate, a quick answer worth a part of the points gives no time, one worth them all does | G6 | unit |
| SCORE-08 | Read what the phone receives at the reveal: four choices right at 2, 13.5 and 25 s; the same doubled at 2 s; a wrong answer at 3 s; *Pass*; the first hint of *four hints* at 5 s; an estimate worth 75 at 2 s. In a team at 2 s, one right with four choices, one wrong; then an answer claimed at 2 s when the server has counted 8 s | A bonus of 50, 25, 0; 100; 0 with a time of 3 s; no time and no bonus; 5 s and no bonus; 38 (113 − 75). Then 38 for both members (113 − 75), each with their own time; then 5 s, the time kept by the server | S5, G3 | unit |
| SCORE-09 | A team right with four choices at 2 s (150, of which 50 for speed): it doubles; it is blocked; half of its gain is stolen; it doubles and is stolen. The team that blocks or steals is right at 2 s too | The bonus shown is 100, nothing, 25, 50. The other team sees the bonus of its own answer only, 50 each time | S5, S7, G3 | unit |

## Choose your risk

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| RISK-01 | A phone reaches the question; the player takes the typed answer, types it and sends it | First, two choices, four choices or a typed answer, with 50, 100 and 150 points, and no choice visible. Then a text field only. The answer is shown again at the reveal | S6, R | e2e |
| RISK-02 | Take two choices | The right answer and the first entry of `wrong` (the decoy), nothing else | K | unit |
| RISK-03 | Take four choices after 10 s, try to change for two, then tap the right one 3.5 s later | The change is refused. Counted as 13.5 s, 125 points: deciding is part of the time | R | unit |
| RISK-04 | A question with `typed: false` | Only two and four choices are offered; a typed answer is refused by the server | R, K | unit |
| RISK-05 | Look at the main screen during the question, then at the reveal | No choice before the reveal. Then the four choices with their counts, then the typed answers | G3 | e2e |
| RISK-06 | Collect where the right answer stands over 100 questions | Every one of the four places is used; a question has the same letters on all screens | G3 | unit |

## True or false

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TF-01 | Answer on a phone, watch the main screen up to the reveal | Both show the statement and two answers. After the tap the phone accepts no other. The reveal shows the right answer, the explanation if any, and how many chose each one | G1, G3 | e2e |

## One answer for the team

In *true or false*, unless a case says otherwise: the value is 50 points, the limit 10 s. The votes of the
*rising ladder* are in [its own table](#rising-ladder).

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| VOTE-01 | A team of three: right at 6 s, wrong at 1 s, right at 8 s. Then right at 6 s, by the three of them | 63 both times (50 × 1.25 = 62.5): the majority, with the time of its first vote, and nothing less for the member who was wrong | S7 | unit |
| VOTE-02 | A team of three with 100 points: right at 1 s, wrong at 2 s, wrong at 3 s. Then with 10 points | It loses 25 once: 75. With 10 points it goes to 0 | S7 | unit |
| VOTE-03 | A team of two: right at 2 s and wrong at 3 s, then wrong at 2 s and right at 3 s. Then right at 3 s, on a slow phone whose vote reaches the server after a wrong one given at 4 s. Then a team of four: wrong at 1 s and at 9 s, right at 2 s and at 3 s | 75, then −25: the first vote decides. Then 72 (71.875): the first given, not the first received. Then −25: the first vote of all, not the quickest pair | S7 | unit |
| VOTE-04 | A team of three: right at 2 s and two *Pass*; then wrong and two *Pass*; then three *Pass*; then nobody, phones connected, then disconnected | 75, −25, 0, 0, 0: a blank vote leaves the choice to the others | S7 | unit |
| VOTE-05 | Doubled last round: a team of two is right at 2 s, wrong at 3 s. Then, with actions, that team doubles while another one steals from it | 150. Then the actions apply to the gain of the team, 75: it is doubled, and the thief takes half of the 150 | S6, S7 | unit |
| VOTE-06 | In a team, Ana is right and first three times, Bob wrong; then Ana is wrong and first, Bob right. Look at the summary; then at the level of an adaptive game where every team is right by its first vote and half of the players are wrong | Right answers: Ana 3, Bob 1. Answers that counted: Ana 3, Bob 0. Longest streak: Ana, 3. The level does not move: it follows the vote of each player | S7, S8, G3 | unit |
| VOTE-07 | Look at the phones and at the main screen at the reveal: a team that is wrong by two votes to one, another one that says nothing, and a lone player | The three phones of the team say that it is wrong and what it has answered; each one keeps its own answer, and how each mate did. Nothing answered by the other team. No answer of a team for the lone player. The main screen counts the players for each answer, and says what the first team has answered, not that of the lone player | G3 | unit |
| VOTE-08 | In a team of three, Ana votes wrong and first, then Bob right. In turn: the admin removes Ana; Ana is disconnected; Cleo, away when the two others have voted, comes back before the end and votes right. Somebody joins during the question | The vote of Ana does not count any more: right. It counts: wrong. That of Cleo counts: right. Who has just joined has no say in it | S7, G6 | unit |
| VOTE-09 | Read the journal and the timeline of a question that a team loses by two votes to one, then of a *rising ladder* that it leaves by voting to stop | Each vote, with its time, those to stop included, and the answer of the team with what it changed | S7, S11 | unit |
| VOTE-10 | Cancel a question at its reveal, after a team was right by majority; load a game that an older version saved at the reveal of a question where a team was right and wrong | The points are taken back. Then the reveal shows the verdict of each player, as before, and the game goes on with votes | G4, G6 | unit |
| VOTE-11 | A team of three and a lone player, in French, on phones of 320 px: two tap *false*, one *true*, which is right | Before the vote, the phones of the team say that there is one answer for it, the majority, then the first vote; not that of the lone player. After it, the votes of the others, live. At the reveal, "Raté", what the team has answered and what the player has, also when they differ; the main screen says what the team has answered. Nothing overflows | S7, G3 | e2e |
| VOTE-12 | A member of a team votes, then reloads the page; another one, who has not voted, reloads it too | The first one finds their vote and those of the mates again, and cannot vote twice. The second one is sent no vote, and can still vote | S4, S7, G3 | network |

## Four hints

A new hint appears at 0, 6, 14 and 22 s. It lowers the value 3 seconds after it appears.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| HINT-01 | Watch a question on a phone and on the main screen | One hint at the start, then one at 6, 14 and 22 s, hardest first. The earlier ones stay on screen | R | e2e |
| HINT-02 | Exact answer at 1, 5.9, 8.9, 9.1, 16.9, 17.1, 24.9, 25.1 and 35 s | 100, 100, 100, 75, 75, 50, 50, 25, 25. No speed bonus | S6, R | unit |
| HINT-03 | Close answer while the value is 100, 75, 50, then 25 | 75, 56, 38, 19 | R | unit |
| HINT-04 | A wrong answer, then a second try | 0 points, no penalty; the second try is refused | R | unit |
| HINT-05 | A rules file with other instants for the hints; one that changes the limit to 70 s, then to 14 s, without the instants; then instants that do not start at 0, that do not go up, the last one at the limit, or three of them | They are applied, for the display and for the value. Then the default ones, stretched to 12, 28 and 44 s, then shortened to 2.4, 5.6 and 8.8 s. Then the server refuses to start and names the value | S6, R | unit |

## Estimate

The right value is 200 metres, unless the case says otherwise: full points up to a gap of 10.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| EST-01 | At the limit, answer 200, 210, 190, 210.1, 220, 240, 280, 280.1, then 0 | 100, 100, 100, 75, 75, 50, 25, 0, 0. No penalty for the last two, even with 100 points before | S6, R | unit |
| EST-02 | At 2 s, then 13.5 s: a gap of 0, then of 20 | 150, 125, then 113 (112.5), 94 (93.75) | S6, R | unit |
| EST-03 | The answer is the year 1789 with a tolerance of 2: answer 1791, 1792, 1793, 1797, 1805, 1806 at the limit | 100, 75, 75, 50, 25, 0 | R, K | unit |
| EST-04 | In a team: 200, 220 and 1000 at the limit. Then 1000 alone | 100: the far one does not lower the best. Then 0, no loss | S7 | unit |
| EST-05 | On a phone, type "1 234,5", "1,234", "12.5", "0,125", "abc", "-5", then nothing | Understood as 1234.5, 1234, 12.5, 0.125, then not a number three times: nothing can be sent | R | unit |
| EST-06 | A question with a unit and a clue; one player sends a number, another one types a number without sending it and reloads the page, a third one types nothing | The unit is next to the field, the clue below the question, on the main screen too. The phone shows the number it understood. At the limit the second number is sent, the third player passes | G1, G3, R | e2e |
| EST-07 | Seven players answer; look at the reveal | The right value with its unit, and the five closest answers with their nicknames, the closest first, the quickest first when equal, even if its answer was received later. Before the reveal, no screen has the value | G3, S10 | unit |

## Timeline

Five items. An order is worth 20 points for each item at its exact place.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LINE-01 | At the limit: the right order, two neighbours swapped, the first item moved to the end, the reverse order | 100, 60, 0, 20 (the middle one). No penalty, even with 100 points before | S6, R | unit |
| LINE-02 | The right order at 2 s and at 23.5 s; two items swapped at 2 s | 150, 125, 90 | R | unit |
| LINE-03 | Look at the first order of 100 questions, on the phones and on the main screen | The same on all screens, never the right one | G3, R | unit |
| LINE-04 | Send an order with an item twice, with four items, with six, with a place that does not exist | Refused; the player can still answer | R | unit |
| LINE-05 | Drag an item, then tap another one and its new place, then send. A second player moves an item, reloads the page and waits. A third one touches nothing | The order follows. *Send* is only possible once an item has moved. At the limit, the order of the second one is sent, the third one passes | G1, R | e2e |
| LINE-06 | Look at the reveal | The right order with its values, and how many players placed each item; on the phone, which of its items were well placed, and how many | G3 | e2e |
| LINE-07 | In a team: three items placed, then the five, both at the limit | 100 | S7 | unit |
| LINE-08 | Read the two ends in every `direction` of the packs, in both languages, then in sentences of another form | "Du plus ancien au plus récent" gives "Le plus ancien" and "Le plus récent", "De la plus courte à la plus longue" gives "La plus courte" and "La plus longue", "From the oldest to the newest" gives "The oldest" and "The newest". Every sentence of the packs has two ends. The others give none | R | unit |
| LINE-09 | Look at a timeline on the phone while ordering, on the main screen, then at the reveal on both; then the same with a `direction` that has no ends | The first end is above the first place and the second one below the last, on each of them. Then the sentence instead | R | e2e |

## Small sudoku

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SUDOKU-01 | Draw 200 grids in easy or normal, then 50 in hard | 4 × 4 with 10 cells to fill, then 6 × 6 with 20. Rows, columns and blocks (2 × 2, then 3 wide and 2 high) hold each number once, and there is a single solution | R | unit |
| SUDOKU-02 | 4 × 4, at 2 s: all right; one cell wrong; three right and the others empty; everything wrong | 150, 90, 30, 0. No bonus without a complete right grid, no penalty | R | unit |
| SUDOKU-03 | 6 × 6 at the limit: 7 right cells out of 20 | 35 | R | unit |
| SUDOKU-04 | Send a grid with a given cell changed, with a 5 in a 4 × 4, of another size, or empty | Refused; the player can still answer | R | unit |
| SUDOKU-05 | Fill cells and erase one on a phone, reload the page, then wait for the limit. Another player fills the whole grid and sends it | The cells are still there after the reload. At the limit the unfinished grid is sent. The reveal shows the solved grid and how many finished it; the phone shows how many cells were right | G1, G3 | e2e |
| SUDOKU-06 | Play a game with sudoku rounds between others, up to the podium | A sudoku has no theme; no theme is chosen before it, but the last team gets its free actions. The theme after it differs from the one before it | S6, S7, S8 | unit |
| SUDOKU-07 | Restart the server during the reveal of a sudoku, then during the next one | The same solved grid is shown again. The running one is cancelled, and the round goes on with its last grid | G6 | unit |
| SUDOKU-08 | In a team, at 2 s: a grid all right, and one with every cell wrong | 150: the wrong one does not lower it | S7 | unit |

The cases above also hold for the sudoku as a kind of round, in the games and settings of older versions.

## Mini-games

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| MINI-01 | Draw the mini-games of thousands of games of 1 to 20 rounds, of 1 to 20 questions, some with a *rising ladder* | Each type once at most. One per round at most, in every round that can have one until no type is left. Before a round: never the first one of the game. Inside a round: never of a *rising ladder*, nor of one question, always between two of its questions, in its second third. As many before a round as inside one, to within one, when every round leaves the choice | R, S8 | unit |
| MINI-02 | Draw each mini-game thousands of times, in easy, normal and hard | Every item has exactly one right answer, found again from what the player sees by a program that shares nothing with the one that drew it. No two rules give two different next numbers, offered or not. The numbers of items, cells and taps are those of the rules. The choices of an item all differ. The same key gives the same game | R | unit |
| MINI-03 | Look at what tells the right answer from the others, in the same drawings; compute the four colours of *colour or word* as seen by somebody who sees no red, no green or no blue | A shape or a direction, never a colour alone. The four colours stay far apart for each of them | S8 | unit |
| MINI-04 | *Mental arithmetic*, at 2 s: 10 right; 5 right and the others wrong; 5 right and the others missing; none right; then 10 right at the limit. *Memory grid*: all the cells, in another order | 150, 50, 50, 0, 100; 150 | R | unit |
| MINI-05 | In a team, one member has all right, another nothing right, a third passes. A score of 0, then of 40, and nothing right | 150 for the team: nobody lowers it. The scores stay at 0 and 40 | R, S7 | unit |
| MINI-06 | Send an answer that is empty, longer than the game, with a choice that does not exist, with the same cell twice, or of another kind of question | Refused; the player can still answer | R | unit |
| MINI-07 | A mini-game inside a round of 4 questions, the only one and then the last of two, doubled | It has its own intro, with its name, then a reading, a question, a reveal. The round goes on where it was: all its questions are played, and their numbers do not change. The mini-game is not doubled, the questions after it still are, and it has neither theme nor number | S8 | unit |
| MINI-08 | A mini-game between two rounds of one theme each | The ranking announces it, with the next kind of round, and the last side chooses the theme as usual. The mini-game comes, then the round with the theme chosen, whose number is the next one | S7, S8 | unit |
| MINI-09 | Adaptive difficulty: everybody has all right, at once, in a mini-game | The level does not change. The question after it is at the level that the questions before it have given | S8 | unit |
| MINI-10 | Cancel a mini-game during its reading, its question, then its reveal, inside a round and before one | The game goes on after it, and it never comes back. At the reveal its points are taken back, and the question already on the phones is kept | S8 | unit |
| MINI-11 | Restart the server in each phase of a mini-game, inside a round and before one, and in the question after it | At its intro or its reveal, it is shown again. While it is being played, it is cancelled. Then the game goes on where it was, with its scores and the theme chosen. It never comes back | G6 | unit |
| MINI-12 | Buy *double* and *steal*, then *block* in another game, at the reveal before a mini-game that everybody has right, and buy again after it; the same, but cancel the mini-game | They apply to the mini-game. The phones say that they are for a mini-game. Each one is then used up, the others are not. Nothing is paid when it is cancelled | S7 | unit |
| MINI-13 | A mini-game just before a *rising ladder*, with actions | They can be bought at the last reveal before it, and apply to it. At its own reveal, nothing can be bought for the ladder | S7 | unit |
| MINI-14 | Play many whole games of every kind of round, with every mini-game, pressing *Next* and *Skip* at random | Every game reaches the podium. No type of mini-game ever comes twice, nor comes back after it was cancelled. Every round that is not skipped has its questions | R, S8 | unit |
| MINI-15 | Reach the podium after mini-games won by one player, with an action bought on one of them; then after mini-games only | The summary counts none of their answers, right, wrong or silent, nor names one as the best question or the best round. Their points are in those of the round they are in, or come before. The action is listed. With mini-games only, there is no summary | S6 | unit |
| MINI-16 | A mini-game inside a *music blind test* round, then inside a *hidden picture* round | The main screen is told of the next excerpt or picture at the reveal of the mini-game, not before, and the round goes on once it can play it | S8 | unit |
| MINI-17 | Load a game saved by a version without mini-games, in a round of *sudoku*, and settings that do not speak of them; draw the mini-games when *sudoku* is among the kinds | Both go on to the podium without any mini-game. The sudoku never comes both as a round and as a mini-game | S11 | unit |
| MINI-18 | Record the messages of the phones and of the main screen during every mini-game, one answer at a time | No phone receives the key, the seed or the solution of a mini-game before its reveal. The main screen follows how many answers each side has given, the most advanced member speaking for a team, never how many are right; at the reveal, it has the right answers and the points | S8, S10 | network |
| MINI-19 | Compute the duration of 4 rounds of *true or false*, then of 1 round, with and without mini-games; of 20 rounds; with a single mini-game left by the rules file | One mini-game more per round, each worth 21 s and three quarters of the average limit, 44 s: 54 s. Never more than there are types | G2 | unit |
| MINI-20 | A rules file with a limit of 0 for a mini-game, then of 0.5, then other limits for all | It never comes; refused; the limits apply | R, I | unit |
| MINI-21 | Each mini-game in hard, on a phone of 320 px and a main screen, in French: one player has all right, the other passes | The intro says its name and its rule on both screens, with an example on the main one. Nothing of it is on the phone before the answers open. All that can be tapped is visible without scrolling, portrait and landscape, and at least 48 px high and wide. The answer is sent by itself after the last item; the main screen shows how far each side is, then the right answers and the ranking of the interlude. The game goes on with question 2. Nothing overflows, no number is cut in two lines, and the main screen never scrolls in 1920 × 1080 | S8, S12, G1, G3 | e2e |
| MINI-22 | On the setup page, look at *Mini-games*, then switch them off, and create a game each time | On at first, with a box that explains it, and counted in the duration. The rules shown to the players speak of them only when they are on | S8, G2 | e2e |
| MINI-23 | Answer some items, reload the page, then wait for the limit. In a memory grid, then in *repeat after me*, pause while it is being shown, resume; tap one, then reload | The items answered are still there, and are sent at the limit, with a part of the points. They are shown again after the pause, and not after the reload | G1, G6 | e2e |
| MINI-24 | Tap twice, very quickly, on the same place of two items that follow each other | Only one item is answered | G3 | e2e |
| MINI-25 | Look at the screens of a mini-game in light and in dark mode | An automatic check finds no contrast below AA | G3 | e2e |
| MINI-26 | Print the timeline of a game with a mini-game inside a round and one before a round; flag one | Where each one is planned, then a line for each, its right answers and those of the players. The review file has the key that draws it again, and no success rate for it | S8, S11 | unit |
| MINI-27 | A mini-game planned after the third question of a round that turns out to have three questions, then one | It comes after the second one; then not at all, and the game goes on | S8 | unit |
| MINI-28 | Ten players in a mini-game | The main screen shows eight of them: those furthest ahead, then those with the most points | G1 | unit |
| MINI-29 | Two rounds of one question, with actions, in French; look at the reveal and at the ranking before a mini-game | The ranking of both screens announces the mini-game before the next round. The phones say that an action is for the mini-game that comes next | S7, G1 | e2e |

## Duels

Unless a case says otherwise, every player is alone, the last one asks for the duel, and "right" means the
right one of the four choices.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| DUEL-01 | Three players, 300, 200 and 100 points, at the end of a round: look at the three phones, and again before the round is over; the second one, then the third one ask for a duel against the first; then the third one asks for another | Only the last one is offered a duel, at the ranking only, against the two others, the best one first. The second one is refused. The duel is accepted once, and cannot be changed. The ranking still ends 15 s after it began | S8 | unit |
| DUEL-02 | The setting off, then absent; a player alone; the players ahead all disconnected; nobody asks for a duel; the last ranking of the game | No duel is offered, then none is played: the next round begins. After the last round comes the podium | S8 | unit |
| DUEL-03 | The last side asks for a duel, then chooses the next theme, in rounds of one theme; the same in the other order | Both are kept: the duel, then the round with the theme chosen | S8 | unit |
| DUEL-04 | The opponent chooses a theme at 2 s, then at 9 s of another duel; somebody else tries first; nobody chooses; a single theme is left | The question is of that theme. The intro ends at 8 s, then at 12 s. The others are refused. At 10 s the server draws a theme, shown for 3 s. A single theme is given at once, and the intro lasts 8 s. In rounds of one theme, the three never hold the one of the next round while there are three others | S8, R | unit |
| DUEL-05 | Ana, last, challenges Bob. Both right, Ana in 3 s and Bob in 4 s; the reverse; the slower one first to reach the server; at the same time; one right and the other wrong; both wrong; both silent | 200 points for the first by the time measured, 0 for the other. At the same time, 200 for Ana. The one who is right alone wins 200. Nobody wins otherwise, and nobody loses anything | S8 | unit |
| DUEL-06 | In the same duel, Cleo and Dan are not in it: right at 2 s, right at the limit, wrong, silent; a third side, a team, has one member right and one wrong; then all wrong | 150, 100, 0 and 0. The team has 75 % of the gain of its best member, then 0 | S8, R | unit |
| DUEL-07 | Two teams in a duel: in Reds, the first answer is wrong, the second one right in 5 s, the third one right in 3 s; in Blues, right in 4 s, then *Pass*. Then Reds are right by two votes in 5 s and 6 s, after a wrong one at 1 s. Another member taps after the first one has asked for the duel, then after the first one has chosen the theme | Reds win 200: the majority, with the time of its first vote, 3 s. Then Blues win: 4 s against 5 s, not 1 s. The first tap decides, both times | S8, S7 | unit |
| DUEL-08 | Before the ranking, one side buys *double*, another one *block* against it; the last side, which has its free actions, asks for a duel; everybody is right in the duel, then in the next question. Then the same, the duel being cancelled | Nothing is paid nor doubled in the duel, and no action is listed at its reveal. The phones say, from the last reveal of the round to the duel, that an action does not apply to it. They all apply to the next question. At the reveal of the duel, the last side can use a free action, for that question | S8, S7 | unit |
| DUEL-09 | A mini-game planned before the same round; then a *rising ladder* as the next round | Ranking, duel, mini-game, round. Before the ladder too, and all the sides then climb | S8 | unit |
| DUEL-10 | The next round is the last one, doubled; look at the numbers of the rounds and of the questions | The duel is not doubled: 200 points. The round after it is. The duel has neither a round number nor a question number, and its points are in those of the round that it comes before | S8 | unit |
| DUEL-11 | Whole games in rounds of every kind, mixed or of one theme, adaptive or not, with a duel at each ranking, *Next* and *Skip* pressed at random | No question comes twice in a game. The question of a duel has the levels of the game, and the theme chosen. Every game reaches the podium | S8 | unit |
| DUEL-12 | The questions with choices run out: none is left; the next *choose your risk* needs all of them; a *rising ladder* to come needs all of them; one more than that | No duel is offered; offered in the last case, and the round to come is whole | S8 | unit |
| DUEL-13 | Adaptive difficulty: everybody is right at once in a duel, then everybody wrong | The level does not change, and the question of the duel was the nearest to it | S8 | unit |
| DUEL-14 | The opponent disconnects after the ranking, before choosing the theme; then the side that asked for it does, during the question | The server draws the theme, and the duel is played: the one who is there wins when right. An absent phone is not waited for | G6 | unit |
| DUEL-15 | The admin removes the opponent, then in another game the last player: during the ranking, once the duel is asked for; during the intro; during the question, once paused; during the reveal | At the ranking, the last side can pick somebody else; removed itself, there is no duel. In the intro and the question, the duel is cancelled without any point and the next round begins; the game stays paused if it was. At the reveal, nothing changes for the others | G6 | unit |
| DUEL-16 | Cancel a duel during its reading, its question, then its reveal; stop the game during a duel; press *Next* while the opponent chooses | No points, or those of the reveal taken back; the next round begins, and no duel comes back at that place. Stopped, the podium comes with the scores as they were. *Next* draws the theme and goes on | S8, G4 | unit |
| DUEL-17 | Restart the server at the ranking, before and after the duel is asked for; during the choice of the theme, the rest of the intro, the reading, the question and the reveal | At the ranking, the duel can still be asked for, or is kept. In the intro and at the reveal, it is shown again. While the question is running, it is cancelled. Then the round with the theme chosen comes, with the scores kept, and an action bought before the ranking is still for its first question | G6 | unit |
| DUEL-18 | Two sides with the same score at the end of the ranking, one of them quicker on average; everybody equal; the last one arrived late; the last one absent | The last one is the same as for the free actions: the slower one; the last of the list; the one above who was there from the start; the one above who is there | S8, S7 | unit |
| DUEL-19 | Fourteen players ahead of the last one, one of them absent | Twelve opponents: those just ahead who are here, the best one first | S8 | unit |
| DUEL-20 | Print the timeline of a game with a duel won, a duel cancelled and a ranking without a duel; then of a duel between a team that votes and a lone player | Who asked for each duel, against whom, the theme and who chose it, the question, the answers, the winner; what the scores changed by is enough to find them again. The answer of the team is told, next to the votes. What the server prints names nobody | S11 | unit |
| DUEL-21 | Three duels in a game: Ana wins one against Bob, loses one against Cleo, and nobody wins the third one, against Bob; one more is cancelled at its reveal | At the podium, the main screen says 3 duels. Ana: 1 won, 1 lost, 1 without a winner; Bob: 1 lost, 1 without a winner; Cleo: 1 won. The answers to the duels are in none of the other figures. The points of each round add up to the score | S6, G3 | unit |
| DUEL-22 | Record every message of a game with a duel, on the phones and on the main screen | Before the reveal, no message to a phone says which choice is right, nor gives two of the four. The main screen says who of the two has answered, never what nor whether it is right. Another phone that asks for a duel or chooses the theme is told that it cannot, or changes nothing. An answer with two choices, or typed, is not accepted | S8, S10 | network |
| DUEL-23 | A duel in French, on phones of 320 px and a main screen of 1920 × 1080: the last player asks for it, the opponent chooses the theme, a third one plays | The button is below the ranking and opens the list. Both screens say who challenges whom. Both names are large on the main screen during the intro, the question and the reveal, and marked once they have answered. The two phones say that they play the duel, the third one that it plays for normal points. The four choices are visible without scrolling. Each phone says who has won. Nothing overflows at any size | S8, G1, S12 | e2e |
| DUEL-24 | The same screens in English, two teams, with an action bought before | The texts are in English, and the phones say that the action is not for the duel. With one vote for each of two choices, the first one decides, and the reveal says so | S7, S8 | e2e |
| DUEL-25 | On the setup page, look at *Duels*, then switch them off, and create a game each time | On at first, with a box that explains it and says that it is not in the duration, which does not change. The rules shown to the players speak of the duel only when it is on | S8, G2 | e2e |
| DUEL-26 | A rules file with other values for the duel | The points and the time to choose the theme are those of the file | R, I | unit |
| DUEL-27 | A team of four spreads over the four choices of a duel, the right one being tapped first, second, third, then last; then two of them agree on a wrong one, after a right one; then one is right and three *Pass*; then four *Pass*; then the only one who was right is removed. Its opponent answers nothing. A team that is not in the duel spreads too | It only wins when the right choice was tapped first: once out of four. The agreement on a wrong one loses. One right with three blank votes wins. Four blank votes: nobody wins. Without the one who was right: nobody wins. The other team has the points of its right answer, lowered by the wrong ones | S7, S8 | unit |
| DUEL-28 | A duel in French on phones of 320 px: a team of three against a lone player, a team of two not being in it. Two of the three tap *Rhin*, one *Danube*, which is right | Before the vote, the phones of the team say that there is one answer for it, the majority, then the first vote; not the other phones. The four choices are visible without scrolling below the longest question of the packs, portrait and landscape. After it, the votes of the others, live. At the reveal, "Raté", what the team has answered and what the player has. The rules on the phones say that a team votes in a duel that it plays | S7, S8, G3 | e2e |

## Categories

In these cases, *known* is a word of the word lists and *unknown* a word that none of them has. Ana, Bob,
Cleo and Dan play alone unless a team is named.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| BAC-01 | Compare with the letter E: "Éléphant", "l'écureuil", "eau", "elan", "Le Havre", "e", "", "un", "Bear"; with H: "Le Havre"; with T: "The Tick", "the"; with O: "œuf" | Yes for the first four, no for the others; yes; yes, no; yes | R | unit |
| BAC-02 | Draw 300 games of ten rounds of *categories* alone, in French then in English | Two letters per round with five categories each, ten different ones in the round. Never the same letter twice in a game; never K Q W X Y Z in French, Q X Y Z in English. Over all the games, M comes first more often than U. No category comes a third time in a game before each one came once, unless the letter has too few words for the others | R | unit |
| BAC-03 | A rules file with 19 questions per round of *categories*, in French; two rounds of it, with *sudoku*; then *categories* alone | 19 letters, then one, then none: a sudoku replaces the round that has none. Alone, the game goes to the podium early | R, G6 | unit |
| BAC-04 | Look up in the French lists: "Lion", "lions", "un Lyon" as an animal, "crocodil", "chat" and "chien" as animals then as cities, "Hugo" as a famous person, "Rocky 3" when only "Rocky" is known; in the English ones: "berries" when "berry" is known, "the lion" | Known: "Lion", "lions", "crocodil", "chat" and "chien" as animals, "Hugo", "berries", "the lion". The others are not | R | unit |
| BAC-05 | Send four words, six, five empty ones, one of 41 characters, one word and four empty ones; then a second answer | Refused three times and the player can still answer; refused as a message; accepted, then refused: the first one is final | R, G1 | unit |
| BAC-06 | Letter L. Ana and Bob write "Lion", Ana "Lyon" as a city, Bob "Paris" as a city, Cleo nothing. They answer at 2 s and at the limit. Then a question with one word that does not fit, five good words, four good words | Ana 30: 10 + 20; Bob 10; Cleo 0. No speed bonus, no loss for the word that does not fit, which is not put to the vote. Wrong, and nothing lost; right; partly right | R, S6 | unit |
| BAC-07 | Ana writes the unknown "Lorumpi", Bob "les lorumpis", Cleo "Lorumpy" | One word to judge, that Dan alone sees. Accepted, it is worth 10 to each of the three | R | unit |
| BAC-08 | In the team of Ana and Bob: the same known word in the first category; Ana alone has one in the second, Bob alone in the third. Cleo has other words | 60 for the team, once: 20 per category, although neither has more than 40. Each phone shows its own words with their points | S7, R | unit |
| BAC-09 | Ana and Bob, a team, Cleo and Dan each write an unknown word and a known one | After the limit, the vote opens. Ana and Bob see the words of Cleo and Dan, Cleo those of the team and Dan, never the words of their own side nor a known one. No name and nothing that tells whose they are, on the phones and on the main screen | R, S10 | unit |
| BAC-10 | Four words to judge. Votes: two for and one against; one for and two against; one for and one against; none. Then a voter changes from *valid* to *not valid* before the end | Accepted, refused, accepted, accepted. The last vote counts | R | unit |
| BAC-11 | Eight players write five unknown words each, all different; then three players | Nobody has more than ten words to judge, nor one of their own. Of the 40 words, each has two voters: none has three while another has one. With three, each of the 15 words has two voters | R | unit |
| BAC-12 | Alone in the game, or a single team, write unknown words. Then two sides write the same unknown word, and nothing else. Then two sides only write known words | Accepted, without a vote, each time: the reveal comes right after the question | R | unit |
| BAC-13 | Vote for a word of one's own side, for a word that the phone was not given, for another question, after the end, or as a player who arrived during the vote | Nothing counts, and the phone is not left waiting | R | unit |
| BAC-14 | During the vote: everybody votes. Then in another question: pause for a minute, resume, let the time run out. Then *Next*. Then *Skip* | The reveal comes with the last vote. The words are hidden during the pause, nothing can be voted, and the time left is the same after it; the reveal comes at 20 s. The reveal comes at once, with the votes given. The question is cancelled and scores nothing | G1, G4, R | unit |
| BAC-15 | During the vote, Cleo, who has voted once, loses the connection for more than 5 s; Ana and Bob finish. Then, in another question, the admin removes Cleo, who had voted | The reveal comes without Cleo, whose vote counts. Removed, neither the votes nor the words of Cleo count any more | R, G6 | unit |
| BAC-16 | Restart the server while the players write; then during a vote that has started, with votes given | The question is cancelled. The game waits in the vote, paused, with the same words, all to judge again; once resumed, it lasts 20 s, and the points are those of the new votes | G6 | unit |
| BAC-17 | Record every message received in a round of *categories* with a vote, with real sockets | Before the reveal, no phone is sent a word of another player but those it judges, with their category only; nobody is told which words are known. No message holds a word of the lists that nobody wrote | S10, S11 | network |
| BAC-18 | Compute the duration of a round of 2 letters, then 3; the three shortcuts. Start a game with *categories* alone, without a theme nor a pack; then with *true or false* and no theme | 191.5 s (23 + 2 × 84.25), then 275.75 s. 1, 2 and 3 letters. It starts; it does not | G2, S8 | unit |
| BAC-19 | On a phone: write a word that does not start with the letter, correct it, write "l'", fill two categories, reload the page, wait for the limit. Another player sends five words | A message under the word at once, and it cannot be sent; no message once corrected, nor for an article alone. The words are there after the reload, and are sent at the limit | R, G1 | e2e |
| BAC-20 | On three phones, play a question with unknown words, in French; reload one phone in the middle of its votes; finish. Then do the same in English | Each phone asks *valid* or *not valid* for the words of the others, and shows the votes already given after the reload. The main screen shows the words being judged without a name, then, for each category, the words with who found them and those refused. Each phone shows its own words with their points | R, G3 | e2e |
| BAC-21 | Writing, vote and reveal with long words, eight players and five categories, at 320, 768 and 1920 px, in both languages | Nothing overflows sideways, no text is cut, touch targets are 48 px high at least. At 1920 × 1080, the main screen shows everything without scrolling | G3 | e2e |
| BAC-22 | Read the rules on a phone with *categories* on, then off; with teams, then without | Points of a word alone and shared, no speed bonus, the vote; the best word of the team in each category. Nothing of it when it is off | G3 | e2e |
| BAC-23 | A round of *categories*, all accepted, then one all empty, in an adaptive game, up to the podium | The level does not move. Right, partly right, wrong or silent for each player, but nothing in the share of right answers, the streaks, the fastest nor the hardest question | S8, G3 | unit |
| BAC-24 | A question with known, accepted, refused and misfit words; read the journal and its timeline | The letter and the categories, what each one wrote, the words put to the vote and to whom, each vote, what became of each word with who wrote it and the points | S11 | unit |
| BAC-25 | Read the word lists of the repository | One file per category and language, 1.5 MB in all at most, with their licence next to them. Each letter that can be drawn has ten categories with three words or more | R | unit |
| BAC-26 | Load a game saved before this round existed, in the middle of a round | It goes on to its podium, without *categories* | G6 | unit |
| BAC-27 | Ana has 60 points in a question for which she has doubled, Bob 40, that Cleo steals or blocks. Then a doubled last round | 120, and the actions take from Bob what they take in the other rounds. Each word is worth twice as much in the last round | S7, S6 | unit |
| BAC-28 | Play *categories* between other rounds, one theme per round | It has no theme, nobody chooses one before it, and the last side gets its free actions. It never follows itself | S7, S8 | unit |
| BAC-29 | Follow a phone through a question of *categories* that it has not answered, then through its vote: with words to judge that it leaves, then with none | It vibrates when the vote opens and five seconds before its end, as for a question. Not in the vote when it has nothing to judge | G3 | unit |
| BAC-30 | Two rounds of *categories*, with a mini-game between the two letters of the first one, and another before the second one; unknown words for each letter. Then *Skip* during the vote before the mini-game. Then restart the server during that vote, and during the mini-game | The vote, then the reveal of its words, then the mini-game, which has no vote; then the second letter with its own vote, its reveal, the ranking, the other mini-game and the second round. *Skip* cancels the question and goes on with the mini-game. After a restart, the vote starts again, or the mini-game is cancelled and the second letter follows | S8, G6 | unit |
| BAC-31 | Compute how many questions a game of *categories* has in all: 2 rounds; 12 rounds, in French, then in English; then 4 rounds with *true or false*, which has 10 questions left | 4; about 20, then about 22: the letters that can come; about 16, *categories* taking the place of the round that lacks questions | S8 | unit |
| BAC-32 | Two rounds of *categories*, with a mini-game before the second one. At the ranking, the last player asks for a duel. In the vote of the second round, the same player asks for another; restart the server; the opponent of the duel is removed | The ranking, the duel, the mini-game, then the second round, without a theme; the points of the duel are kept. The vote shows no duel, and the second one is refused. After the restart, the vote starts again, without a duel. The vote goes on without the player removed, nor the words of that player | S8, G6 | unit |

## Rising ladder

Unless a case says otherwise: a ladder of 15 questions, two lone players, Ana and Bob. "Climbs" means a
right answer. A team is made of Ana, Bob and Cleo, in this order, against Dan, who plays alone.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LADDER-01 | Ana climbs to the top while Bob climbs with her, both at 2 s | 15 questions of 40 s. The score of both stays at 0 until the 15th, then is 2000: no speed bonus. Then the ranking | R | unit |
| LADDER-02 | Leave the ladder at each of the 15 questions, by stopping, then by a mistake | Stopping gives 0, 50, 100, 150, 200, 300, 380, 460, 550, 650, 800, 950, 1100, 1300, 1600. A mistake gives 0 for the first five questions, 300 for the next five, 800 for the last five | R | unit |
| LADDER-03 | With 500 points before the round, a mistake at question 2; a time that runs out at question 3, phone connected, then disconnected | 500: no penalty. Then it is a stop: 600 | R | unit |
| LADDER-04 | Ana makes a mistake at question 1, Bob climbs. Ana then answers right, wrong, nothing; sends a lifeline | She is in the audience: +10, 0, 0. The lifeline is refused | R | unit |
| LADDER-05 | Ana stops at question 3 and Bob makes a mistake at question 4 | The main screen names Ana at the reveal of question 3, and Bob alone at that of question 4. The ranking comes just after | R | unit |
| LADDER-06 | The admin taps *Stop* while Ana holds 100 points of the ladder, Bob having left it with 50 | The podium shows 100 and 50 | R | unit |
| LADDER-07 | Last round doubled: Ana stops at question 4, Bob falls at question 6, then answers right in the audience while Cleo climbs | 300, then 600 and 620. The values shown on the phones are those | S6, R | unit |
| LADDER-08 | Draw 50 ladders from the French packs of the repository, then from the English ones, in easy and in hard | French: three questions of each level from 1 to 5. English: five of each level from 2 to 4. Never going down, never twice the same, at least eight themes. The difficulty of the game changes nothing | R, S13 | unit |
| LADDER-09 | *Skip* question 2 once Bob has used *peek* and Ana has answered. Then at the reveal of question 2, where Ana fell. Then at the reveal of question 15 | Another question of the same level takes its place, with the same number. The lifeline is given back. Ana climbs again, with her score of before. At the top, the points are taken back and question 15 is asked again | R, G4 | unit |
| LADDER-10 | *50:50* | Two choices remain for this player only: the right one and the first of `wrong`. One of the two others is refused, and the player can still answer | R | unit |
| LADDER-11 | Five players. Ana uses *ask the room* when two others have answered, then the others answer | She sees two answers out of four, then the others as they come, by choice. Her own does not count. Nobody else sees them | R | unit |
| LADDER-12 | Ana peeks at Bob before he answers; then he taps his answer. In other games he stops; he lets the time run out; he is in the audience and answers; he is in the audience and passes | She sees that he has not answered yet, then his choice; then that he stops; then that he gave no answer; then his choice; then that he gave no answer | R | unit |
| LADDER-13 | Ana peeks at Bob. Read everything the server sends to Bob and to the main screen, up to the ranking | Nothing tells that a lifeline was used, nor by whom, nor on whom | R | network |
| LADDER-14 | Ana peeks at Bob, who answers at 39.9 s, his answer reaching the server at 41 s | She sees it, and can answer up to 55 s. The reveal comes as soon as she has. Bob could not have answered at 40.5 s | R, S5 | unit |
| LADDER-15 | Nobody has used a lifeline, or only *50:50*; then *peek* and *ask the room* on the same question; then a lifeline used and an answer given before the limit | The question ends at 40 s; at 55 s, not 70; at 40 s at the latest | R | unit |
| LADDER-16 | Ana is the last one climbing: she uses *ask the room*, then *peek*. With four players, one of them fallen, then with 40 players, look at whom she can peek at | Both show the audience. Those who climb are offered first, 30 sides at most | R | unit |
| LADDER-17 | A game with a single player | Only the 50:50 is offered; the others are refused | R | unit |
| LADDER-18 | Use the same lifeline twice, on the same question, then on the next one; one during the reading, during a pause, after having answered; *peek* at oneself, at one's own team and at somebody unknown | Used once. All the others are refused, and nothing is used up | R | unit |
| LADDER-19 | Bob arrives during the ladder | He is in the audience: 10 points per right answer, no lifeline | R, G6 | unit |
| LADDER-24 | Dan asks the room, then peeks at the team, when Bob and Cleo have voted and not Ana; then Ana votes like Cleo | Two answers out of three. Then nothing yet: these votes are not what the team has decided. Then the choice of Ana and Cleo | R | unit |
| LADDER-25 | Two teams with actions on: look at the last reveal before the ladder, at the ladder, and at its last reveal. The last team before it has free actions | Nothing to buy before the round nor during it. At the last reveal, actions can be bought for the next round. The free actions are still there, and the team that is last after the ladder has them too | S7, R | unit |
| LADDER-26 | Draw many games of 1, 3 and 8 rounds with the ladder and others; then the ladder alone with 8 rounds; then the ladder and *true or false* with 14 questions in all | Exactly one ladder, at any place, without a theme; no theme is chosen before it. Then a game of one round. Then no ladder | S8 | unit |
| LADDER-27 | Restart the server during question 3, after a lifeline, then during its reveal | Question 3 is replaced, the lifeline is given back, and Ana still holds 100. Then the ladder goes on | G6, R | unit |
| LADDER-28 | The admin removes a member of a team who has voted, then, in another game, the last player who was climbing | The vote of the one removed does not count any more, and the team decides without them. Then the round ends after the question | S7, G6, R | unit |
| LADDER-29 | Two phones and the main screen, in French: the main screen shows the ladder. Ana uses the three lifelines, then answers; Bob stops | The four choices are on every screen. Each lifeline shows its result, then can no longer be tapped. The reveal tells Ana that she climbs, Bob what he keeps; the main screen tells who left | R, G3 | e2e |
| LADDER-31 | Set in the rules file 10 questions and an audience at 0 point; then 16 questions with 15 values | The ladder stops at 800. Then the server refuses to start and names the value | S6 | unit |
| LADDER-32 | The time runs out on Ana's phone when she has just tapped *peek*, and the server has accepted it | Her phone does not count as having answered: she can use the extra time | R | network |
| LADDER-33 | In a team holding 200 points, one member votes for a wrong choice; another one peeks at Dan, then votes to stop at 45 s, as the last one does. In another game, somebody who uses the extra time stops during it, seen by a peek | It is a stop, not silence: the team keeps 200. The peek says that the target stops | R | unit |
| LADDER-34 | The phones of Ana and Cleo pass at the limit; the vote of Bob, tapped just before the limit, reaches the server a second later. Dan has used *peek* on the team | It is waited for and counts; until then, Dan is told that the team has not decided | R, S5 | unit |
| LADDER-35 | At the last reveal of the ladder, a team buys an action for the next round; the admin taps *Skip* | The question is asked again without that action, which is given back | S7, R, G4 | unit |
| LADDER-36 | On a slow network, a player taps a choice that the *50:50* has just removed | The phone does not show it as sent: the player can still answer | R | network |
| LADDER-37 | Two lone players with actions on. The last one gets free actions just before the ladder, which is not the last round; then the other one is last after it | They are still there after the ladder, and the other player has them too | S7, R | unit |
| LADDER-38 | An action is bought for a round that ends at once, for want of music, and a ladder comes next. Then a ladder is the last round of the game | The action is given back: nothing is paid nor moved in the ladder. Then nobody is told of a free action, which could not be used | S7 | unit |
| LADDER-39 | A team of Ana, Bob and Cleo against Dan. Ana and Bob vote right and Cleo wrong. Then Ana is right at 2 s, Bob wrong at 3 s, and Cleo passes; then the other way round | The team climbs both times: the majority, then the first vote given. Then it falls. Before the last vote the question goes on and the main screen counts no answer for the team; it ends as soon as the last connected member has voted | S7, R | unit |
| LADDER-40 | In a team of three holding 50 points: two vote to stop and one for the right choice; one stops first, the two others choose differently; one chooses right and the two others pass; all pass; nobody says anything, phones connected, then disconnected | It stops with 50 twice. Then it climbs: a blank vote leaves the choice to the others. Then it stops with 50, three times | S7, R | unit |
| LADDER-41 | In a team, Bob passes, then tries a lifeline; Ana and Cleo tap *50:50* at the same time; at the next question, Cleo tries it again. Then Ana uses *peek*, and Cleo votes at 50 s | Refused for Bob, who has voted. Used once, shown on the three phones and not on that of Dan. Then used up for the whole team. The extra time is for the whole team | R | unit |
| LADDER-42 | Ana votes for a choice that the *50:50* of Bob then removes, and Cleo for one that remains. Ana votes again; in another game, she does not | The vote of Ana is given back, her phone says so and offers the two choices left; that of Cleo stays. The question waits for Ana, whose second vote counts with its own time. Without it, her first vote does not count | R | unit |
| LADDER-43 | The clock of Ana's phone is ahead: it has just sent a blank vote at the end of the time when Bob uses *ask the room* | Her vote is given back, and she can use the extra time | R, S5 | unit |
| LADDER-44 | Bob votes, then is disconnected. In another game Bob is disconnected without having voted, Ana and Cleo vote and Dan peeks at the team; Bob comes back in time and votes. Then the whole team is disconnected, and one member comes back and votes | The vote of Bob counts. In the second one, the team has decided without him, and Dan sees it; then the vote of Bob counts too, and Dan sees what the team decides with it. Then the team has decided nothing before that vote | S7, R, G6 | unit |
| LADDER-45 | A team of three on phones of 320 px, against Dan, in French. Ana votes for a wrong choice, Bob uses *50:50*, Ana votes again, Bob votes to stop, Cleo passes | Each phone says that there is one answer for the team, the majority, then the first vote. Everybody has the lifelines, *Stop* and *Pass*. Ana is told that her choice has gone. Whoever has voted sees the votes of the others, live. At the reveal, each phone says what the team has answered, and what its player has | S7, G3, R | e2e |
| LADDER-46 | Load a game saved by an older version during a ladder in teams, whose members decided in turn; then one saved at the reveal of a question where a team and a lone player had stopped | The question is asked again, and the team votes. Then the reveal says that both have stopped, and the game goes on | G6, R | unit |
| LADDER-47 | A team that has left the ladder votes right by two votes to one, then wrong; one of its members votes to stop | 10 points in all, not for each. Then 0. Refused: there is nothing to stop any more | R | unit |

## Music blind test

A *track* is a sound file or an excerpt of Deezer. "Four choices" is worth 100 points, a free answer
150.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| MUSIC-01 | Right answer at 2 s with four choices; the same wrong; free answer for a film, right, then with one letter missing, then wrong | 150, −25, 225, 169 (168.75), −25 | S6, R | unit |
| MUSIC-02 | Free answer to a song at 2 s: both parts right; the artist alone; the title alone, with a wrong artist; both close; the artist right and the title close; both wrong; only one field filled, wrong | 225; 113 (112.5) twice; 169 (168.75); 197 (196.875); −25 twice | R | unit |
| MUSIC-03 | In a team, one member finds the artist, another one both, a third one nothing | 169 (225 less a quarter): an answer with one part right is not wrong | S7, R | unit |
| MUSIC-04 | Send an empty song, two choices, or a free answer of one field to a song; then two fields for a film | Refused each time, and the player can still answer | R | unit |
| MUSIC-05 | Look at everything the phones and the main screen receive, before the reveal | No phone receives where the track comes from, nor which choice is right. The main screen has no choices | S3, S10, R | unit |
| MUSIC-06 | Tracks without `wrong`, two of the same film; then a theme with three different answers only | Four different choices, all of the same theme, the right one once. The theme is never offered | R | unit |
| MUSIC-07 | The phones are ready, and the main screen says that the track is loaded 5 s later; then that it cannot play the one of the question before; then the main screen is opened again | The reading phase starts then, not before. A late word about another question changes nothing. The main screen just opened must load the track too | S5, R | unit |
| MUSIC-08 | The main screen cannot play a track; then three in a row; then two, twice, with a question played in between; then the only track left | Another one of the same theme comes, no score has changed and the actions bought are kept; then the round ends; then it goes on, twice | S8, R | unit |
| MUSIC-09 | The main screen says nothing for 10 s; then it has the track; or it cannot play it | The game is paused, and says why; then it resumes alone, with another track in the second case | R | unit |
| MUSIC-10 | Start before the folder of the admin's computer is chosen, although another kind could be played; then restart the server during a blind test with that folder | The game does not start. Scores kept, game paused; the tracks are still those of the folder | S4, S9 | unit |
| MUSIC-11 | Read names of files: with a number in front, brackets at the end, several ` - `, underscores, a folder per theme in French and in English, deep folders, another kind of file, a song without ` - ` | The artist, the answer and the theme of [the format](pack-format.md#a-folder-of-music); the last two are left out | K | unit |
| MUSIC-12 | Start the server with a folder of music, with a pack that has a `media` folder, then with a file missing, a path that leaves the folder, both `media` and `deezer`, or none | The tracks are in a pack of their own, in both languages; each fault is reported, and leaves out its question only | S9, K | unit |
| MUSIC-13 | Ask the server for the current track with the key of the game, with a wrong key, with the number of another question; then send the names of the files with a wrong key, once the game has started, and more than 500 | The file, then refusals | S9, S10 | network |
| MUSIC-14 | At setup, say that the music is on this computer, and keep only the blind test; on the main screen, start, choose a folder without music, then one with some; play a question | *Start* waits for the folder; the screen says what it found; the music is heard from the opening of the answers, for 15 s at most; no file is sent to the server | S5, S9, R | e2e |
| MUSIC-15 | Reload the main screen during that round | The game pauses and asks for the folder again; once chosen, it goes on | R | e2e |
| MUSIC-16 | Listen to a question of a blind test, to its reveal, then to a question of another round | Neither tune nor beat during the first one; both are back in the reveal and in the other round | G3 | e2e |
| MUSIC-17 | *Pause* in the middle of an excerpt, then *Resume*; *Next* in the middle of another one | The music stops, then goes on from where it was; it stops at the reveal | G4, R | e2e |
| MUSIC-18 | Play the online blind test, with a simulated Deezer; then with a Deezer that does not answer | The main screen asks for the track and plays its excerpt; the phones ask nothing to anybody else. Then the round ends and the game goes on | S9, S10, R | e2e |
| MUSIC-19 | On a phone, answer a song with four choices; the next one with two fields, only one right | The result, the right answer "Artist – Title" and the points; *I was right* is offered for the second one | S3, R | e2e |
| MUSIC-20 | Switch the sound off, then start a blind test; switch it on | The game pauses and says that the sound is off; then it goes on | R | e2e |
| MUSIC-21 | Check the pack `deezer` of the repository, in normal difficulty | A full round in *music*, *films and series* and *video games*, in each language; no track twice, no address of a file | S9 | unit |
| MUSIC-22 | With the real Deezer, play a round of each theme | Each excerpt is the right one, and starts without waiting | S9 | manual |
| MUSIC-23 | With a pack that knows "The Elder Scrolls V: Skyrim", also called "Skyrim", put the file `games/The Elder Scrolls V Skyrim - Dragonborn.mp3` on the server, then in the folder of the admin; type "Skyrim" | Right, in both cases | R, K | unit |
| MUSIC-24 | Import the pack `deezer` from saved answers that hold a cover, a concert, a remix, a namesake whose name starts the same, a track without an excerpt, and the right recording twice | Only the right recording, the best known one; a title that is not found is left out and named; the languages are those of the list | S9, K | unit |
| MUSIC-25 | Prepare a library that holds a title of the list, the same in concert, a file without tags but well named, another song and a file that cannot be read; again; then with `--all` | One excerpt of 30 s per title, in the folder of its theme, under a name that the server reads back; nothing is made twice; `--all` adds the other song; what is missing is listed | K | unit |
| MUSIC-26 | Prepare the anthems from saved answers: a free recording, one under a licence that forbids changes, a country with two recordings, a download that fails | A pack that the server accepts, in both languages, with the free ones only and their credits; the others are named | S9, K | unit |
| MUSIC-27 | *Next*, four times in a row, while the track loads | Another track each time; the round does not end | R | unit |
| MUSIC-28 | Play a file of 70 s, one of 40 s, and an online track with `start` at 5 s | Heard from 30 s, from the beginning, and from 5 s | R | e2e |
| MUSIC-29 | Choose a folder of 510 tracks | The main screen says that it found 500 | K | e2e |
| MUSIC-30 | The same title online, in the folder of the admin under another of its names, and in a pack with files; play until nothing is left. Then a theme with three different titles, one of them under two names | Played once, from a file. The choices never hold two names of the same title. The theme is not offered | S9, R | unit |
| MUSIC-31 | Deezer gives the address of the first track after the second one was asked for; its page does not open the first time; it fails, then *Resume* once it works again | The excerpt is always the one of the question; the next track is asked for again; *Resume* tries again | S9, R | e2e |
| MUSIC-32 | Switch the sound off during the reveal, then go to the next question; reload the main screen in the middle of a question | The game pauses in both cases, then resumes alone once the sound is back | R | e2e |
| MUSIC-33 | Play a whole round of ten songs with the packs of the repository, in each difficulty, many times | No choice is ever a title already played in the game. Among the choices already shown as wrong ones, the right answer is found no more and no less often than chance would. An artist never comes twice alone: four different artists, or in hard two artists twice each | R | unit |
| MUSIC-34 | A theme with songs only known in French and others known everywhere, at levels 1 to 3, some by the same artist. Draw the choices of the same song many times in easy, normal and hard; then once that artist's other songs have been played | Easy: the songs of every other artist come. Normal: only those known in the same languages, the nearest level first. Hard: always one by the same artist and two by another one; then three artists, as in normal | R | unit |
| MUSIC-35 | A theme with four tracks at the levels of the game and two others at another level; play until nothing is left. Then the same without the two others | Four different choices each time. The two others only come once fewer than three unplayed titles are left, before any title already played; then titles already played | R | unit |

## Avoid the intruder

Six propositions, five that fit and the intruder.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LIST-01 | At the limit, with 100 points before: the five that fit; three of them; one; the intruder with the five others; the intruder alone; a pass | +100, +60, +20, -25, -25, 0. Right, partly right twice, wrong twice, none | S6, R | unit |
| LIST-02 | At 2 s, then at 13.5 s, the five that fit; at 2 s, three of them | 150, 125, 90 | S6, R | unit |
| LIST-03 | Play whole rounds, and look at the propositions on the phones and on the main screen | 6 questions of 25 s. The same order on all screens. The intruder is at each of the six places at one time or another. Before the reveal, nothing tells how many fit nor which one does not | G3, R | unit |
| LIST-04 | Send a proposition twice, a place that does not exist, no proposition; the message holds seven places | Refused; the player can still answer | R | unit |
| LIST-05 | On a phone of 320 px, tap three propositions, tap one of them again, send. A second player taps two, reloads the page and waits. A third one touches nothing | The taps are shown by more than a colour. *Send* is only possible once something is tapped. The second one finds the two taps again, and they are sent at the limit. The third one passes. Nothing overflows, and all the propositions are visible | G1, R | e2e |
| LIST-06 | Look at the reveal | The five that fit, the intruder apart, with how many players tapped each one; on the phone, which of its taps were right | G3 | e2e |
| LIST-07 | In a team, at the limit: three right ones and five right ones; five right ones and somebody with the intruder; two members with the intruder | 100; 75; -25, once | S7 | unit |
| LIST-08 | Read every list of the packs of the repository | Six propositions of 40 characters at most, different whatever their case and accents; the text does not hold the intruder. At least 200 lists made from Wikidata in each language, of at least 12 templates, and 60 written in French. A full round in each difficulty, in at least five themes | S9, S13, K | unit |
| LIST-09 | Import lists from saved answers of Wikidata | Five propositions that the source gives for the statement, and an intruder of the same nature that it does not give. An item that the source ties to the statement in any way is never its intruder. The same import gives the same lists | S9, K | unit |
| LIST-10 | A player with four right propositions out of five in two questions, then all of them in a third one; look at the podium. Two players tap the same propositions in another order | The answers are partly right twice, then right; the share of right answers of the game does not count them. The journal gives the propositions in clear | G3, S11 | unit |

## This one, that one or both

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| PAIR-01 | The right answer at 2 s, 5 s and 8 s; a wrong one, with 100 points before; a pass. The same with each of the three answers as the right one, and with 60 points set in the rules | 75, 63 (62.5), 50, -25, 0; 90, 75, 60, -25, 0 | S6, R | unit |
| PAIR-02 | Play a round in a game that draws from every theme, then in one of one theme | 8 questions of 8 s, all of the same group. The introduction of the round gives the two options to every screen, before any question. The three choices are in the same order at each question: the first option, the second one, both | R | unit |
| PAIR-03 | Two rounds with two groups of 12 in the packs, then a third one; then with one group of 12 and one of 5, in a theme each, in rounds of one theme; then with 20 and 5 in the same theme, restart the server after a round | The two groups, one each, then another kind takes the place. Then only the theme of the large group is offered; once it is played, the small group gives a round of 5. The large one first again. The group played before the restart does not come back | S8, R | unit |
| PAIR-04 | Set 12 questions, then 13 | Created; refused | S8 | network |
| PAIR-05 | In easy, with a group whose questions are all of level 5, and everybody right at once in an adaptive game | The group is played. The level rises, and the questions of the round stay those of the group, without a repetition | S8, R | unit |
| PAIR-06 | A team of three: right at 6 s and at 7 s, *both* wrong at 1 s; two wrong and one right; three different answers, the right one first; one right and two *Pass*; three *Pass* | 58 (58.3): the majority, with the time of its first vote. -25, once. 75: the first vote decides. 75. 0. Each phone of the team says what the team has answered, and so does the main screen | S7, G3 | unit |
| PAIR-07 | On a phone of 320 px and on a main screen of 1920 px, in French: the introduction, a question answered with *both*, the reveal | The two options at the introduction, on both. Three large buttons, the third one says "Les deux". The reveal shows how many chose each. Nothing overflows | G3, R | e2e |
| PAIR-08 | Read every group of the packs of the repository | The same two options in a group, 12 different questions, at least three of each answer, and no text that names a right option when the answer is a single one. At least 25 groups in French and 8 in English | S9, S13, K | unit |
| PAIR-09 | Check a question with one option, three options, the same option twice, another answer than `a`, `b` or `both`, without `subtheme`; a pack where two questions of a group have different options | Every one is refused, and a correct one is accepted | K | unit |

## Chain of memory

A chain of six questions, in normal, unless a case says otherwise.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| CHAIN-01 | The six right answers at 2 s, then at the limit; two of them swapped; four right and two empty; six wrong, with 100 points before; a pass | 180 twice: no speed bonus. 120; 120; 0, no penalty; 0 | S6, R | unit |
| CHAIN-02 | Right answers in other cases, without accents, with an article, with one letter missing in "Danube", with an accepted variant | 30 points each, and each place marked right on the phone | R | unit |
| CHAIN-03 | A round in easy, normal, hard; then in an adaptive game whose level is 1.5, 2, 3, 3.5 | 5, 6, 7 questions; 25, 30, 35 s without answers, then 50, 60, 70 s to answer. Then 5, 6, 6, 7. The ranking comes after a single chain | R, S8 | unit |
| CHAIN-04 | Send the answers during the questions; then once they are over | Refused as too early, and the player can still answer. Then taken | R, S5 | unit |
| CHAIN-05 | Send five texts, seven texts, six empty ones, six of 80 characters | Refused three times; taken | R | unit |
| CHAIN-06 | On a phone of 320 px, and on the main screen, follow the questions; then type the answers, go back to the second one and change it, send. A second player types two answers, reloads the page and waits for the limit | The same question on both, one after the other, without any field. Then the numbers only: no question is left on any screen. The change counts. The second player finds the two answers again, and they are sent at the limit | G1, R | e2e |
| CHAIN-07 | Look at the reveal | On both screens, each question with its answer; on the main one, how many players had each; on the phone, what was typed and which were right | G3 | e2e |
| CHAIN-08 | In a team, one member with three right answers and another one with five; then one with all wrong ones beside them | 150, then 150 | S7 | unit |
| CHAIN-09 | Pause during the third question, then resume; then *Next* during the fourth one | The third question again, for the time it had left. Then the answers open at once, with all their time | G4, R | unit |
| CHAIN-10 | Read every chain of the packs of the repository | Seven different questions, with a short answer each. No two answers of a chain are the same once typed. At least 40 chains in French and 15 in English | S9, S13, K | unit |
| CHAIN-11 | Play it in a *short*, then in a *long* game; ask the server for two chains | One chain each time; refused | S8 | network |
| CHAIN-12 | A refused answer at the third place, another at the fifth; tap "I was right" | The review file holds both texts with their place, once. No button when nothing was refused | G5 | unit |
| CHAIN-13 | Look at what the phones and the main screen receive in a whole round, before the reveal, then at the journal | The questions, never an answer. The journal gives the questions, the answers expected, and those of each player in clear | S10, S11 | unit |
| CHAIN-14 | Check a chain of six questions, of eight, one without an answer, with a question of 101 characters, with an answer of 41 | Every one is refused, and a correct one is accepted | K | unit |
| CHAIN-15 | On a phone, read the rules of a game in teams with *avoid the intruder*, *this one, that one or both* and the *chain of memory*; then of a game with the chain alone, without teams | A mistake costs points in the first two, not in the chain. Speed counts, except in the chain. In teams, one answer by majority in *this one, that one or both*, and mistakes lower the gain in *avoid the intruder* only. Then neither the speed nor the price of a mistake | G3, S6, S7 | e2e |
| CHAIN-16 | Play whole games of a *chain of memory* and *true or false*, with mini-games and duels on | Every mini-game that was drawn comes. A mini-game comes before a chain at times, never between its questions and its answers: the phase after the reading of a chain is always the one where its answers are typed | S8, R | unit |

## Hidden picture

A *picture* is a file of a pack, an address, or the poster of a film. "Loaded" is said by the main screen.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| PICT-01 | Right answer at 0, 9.9, 10, 20, 25 and 30 s; the same at 5 s with one letter missing, then wrong, then nothing; right at 12 s in a doubled round | 100, 100, 70, 40, 10, 10; 75, 0, 0; 140. Never a speed bonus | S6, R | unit |
| PICT-02 | A rules file with another limit alone; then with instants that do not start at 0, that go down, or that reach the limit | The instants keep their rhythm; then the server refuses to start and names the setting | R | unit |
| PICT-03 | In a team, one member is right at 5 s and another one wrong; then nobody is right | 75, then 0: no loss | S7, R | unit |
| PICT-04 | Answer with two choices, four choices, an empty text, then a text, then another one | The first three are refused, the fourth is kept, the last one changes nothing | R | unit |
| PICT-05 | Look at everything the phones and the main screen receive, before and at the reveal | Before: no phone receives an address, a credit or the answer, and the main screen only has the address, not the answer nor the credit. At the reveal: the answer and the credit everywhere, the picture on the main screen only | S3, S10, R | unit |
| PICT-06 | The main screen has the picture 5 s after the phones are ready; then it cannot load one; then three in a row; then it says nothing for 10 s, then has it | The reading phase starts then. Another one of the same theme comes, no score has changed; then the round ends; then the game is paused, says why, and resumes alone | S8, R | unit |
| PICT-07 | Load a pack with pictures: by address, by file with its credit, by film; then with an address in `http`, on another host, or on an allowed host with a name and a port, a file that is missing, without credit, or out of its folder, two sources at once, none, an unknown effect | The first ones are played; each fault is reported, and leaves out its question only | S9, K | unit |
| PICT-08 | Load a pack with questions on posters, without a key, then with one | Without: they are not counted at setup nor drawn, and nothing is reported. With: they are | S9, I | unit |
| PICT-09 | With a simulated TMDB, ask the server for the picture of the running question with the key of the game, with a wrong key, with the number of another question; for the same film again; then when TMDB refuses, does not answer, or gives something else than a poster | The address of the poster, in the language of the game, then refusals; TMDB is asked once per film; then "not found". The key of TMDB is in no answer, no journal and no line printed by the server | S9, S10, I | network |
| PICT-10 | Ask for the file of a pack in the same way; read the security header of the pages, with and without the key of TMDB | The file, then refusals. The pages may only load pictures from the server and the three hosts, and from TMDB with a key only | S9, S10 | network |
| PICT-11 | Play a picture on a main screen 1920 px wide, then 768 px wide | Nothing before the answers open; then a blur of the same share of the width on both, at least 5 % at the start, which only goes down; the clear picture at the reveal, with the answer and its credit. The page never holds the address nor the name of the file. The phones say to look at the main screen, and ask nothing to any other site | S10, G3, R | e2e |
| PICT-12 | The same on a screen that asks for less motion | The blur goes down in four steps | R | e2e |
| PICT-13 | Play a silhouette | A black shape until the last five seconds, then its colours; in colours at the reveal | R | e2e |
| PICT-14 | The site of the pictures does not answer; then *Pause* in the middle of a picture, then *Resume*; then reload the main screen in the middle of another one, and at its reveal | The round ends and the game goes on. The blur stays as it was during the pause, then goes on. After the reload, the picture is back, as blurred as it should be, and the question has not stopped | R | e2e |
| PICT-15 | Open the setup with and without a key of TMDB | The sentence that TMDB asks for is at the bottom of the page with the key only | S9 | e2e |
| PICT-16 | Read the journal of a game after a picture was shown, and another one replaced | Which picture was asked, by which one it was replaced, and why | S11 | unit |
| PICT-17 | Check the pack `pictures` of the repository | In each language: at least 60 personalities, paintings, monuments, animals, dishes, films, video games and Pokémon; a full round in each difficulty without a key; no answer twice for the same subject; no file; every picture of Commons has a credit; the level of a Pokémon never goes down from one generation to a later one | S9, K | unit |
| PICT-18 | Import the pictures from saved answers of Wikidata that hold an item without a French name, one without a picture, a drawing, a Pokémon of each generation, and an item twice | Only the items with both names and a photo, once each; the other names are accepted; the generation is the sub-theme | S9, K | unit |
| PICT-19 | With a real key of TMDB and the real sites, play a round of each subject on a television | Each picture is the right one, hard to read at the start, and starts without waiting | S9 | manual |

## Fun with flags

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| FLAG-01 | Right answer at 2 s and at the limit, wrong, nothing; right at 2 s in a doubled round | 150, 100, −25, 0; 300 | S6, R | unit |
| FLAG-02 | Draw hundreds of rounds in each difficulty, in each language | 8 questions, at least four of the five forms, never the same form twice in a row; four different choices, the right one once; the levels are those of the difficulty | R | unit |
| FLAG-03 | Play 20 rounds of 20 questions in each difficulty | No question comes twice. In the first two rounds, no country is the answer twice | S8, R | unit |
| FLAG-04 | Look at the wrong choices of many questions, in easy, normal and hard | Easy: countries as well known, within one level. Hard: closer flags than in easy, on average. Never two flags that cannot be told apart, nor two that only differ by their colours in a question without colours | R | unit |
| FLAG-05 | For each question on a detail, compare with the data of the four flags | Only the right one has the colour or the symbol, or only it has not; no flag in doubt. No flag of plain bands without its colours | R | unit |
| FLAG-06 | Look at everything the phones and the main screen receive for each form, before and at the reveal | Before: neither the name nor the code of a country when flags are the choices, nor that of the flag shown. At the reveal: the names, each with its flag | S10, R | unit |
| FLAG-07 | Ask the server for the flags of the running question, of a place that does not exist, of another game, of a question not yet asked; for the colours of a flag shown in grey, before and after the reveal | The drawings, without a name or a code; then "not found"; the colours only after the reveal | S10, R | network |
| FLAG-08 | Check the data of the flags | 194 states, with a name in both languages and a drawing each; no text, no link and no script in a drawing, 160 kB at most; the origin and the licence are written next to them | S9 | unit |
| FLAG-09 | Check the written questions | 40 at least, in both languages, with a source each, four different choices, and the lengths of the format of the packs | R, K | unit |
| FLAG-10 | Start a game with this kind alone, without a pack nor a theme; then with *true or false* too, which has no question | It is played, and nobody chooses a theme; then the game does not start | S8, R | unit |
| FLAG-11 | Restart the server in the middle of a question on flags | Scores kept, game paused, the round goes on with its next question | S4 | unit |
| FLAG-12 | An adaptive game: everybody is right at once, five times; then everybody is wrong, six times | The questions to come get harder, then easier | S8 | unit |
| FLAG-13 | Play each form in French on phones 320 px wide and a main screen 1920 px wide | The flags are there when the answers open, on every screen; the choices fit on the phone without scrolling; at the reveal, the flags are next to the names; nothing overflows | G3, R | e2e |
| FLAG-14 | Two teams: one of three, right at 2 s, then two members wrong in the same way; one of two, both wrong | 75: no vote, the best answer lowered twice by a quarter; −25 once | S7, R | unit |

## Typed answers

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| TYPED-01 | Expected "L'Étoile": type "etoile", "ÉTOILE !", "l etoile". Expected "Cœur de pirate": type "coeur-de-pirate". Expected "Danube" with the variant "Duna": type "duna". Expected "Tom et Jerry": type "Tom Jerry". Expected "Curriculum vitæ": type "curriculum vitae". Expected "Pomme": type it after each of le, la, les, l', un, une, des, du, the, a, an | All exact, all the points, in *four hints* too | R, K | unit |
| TYPED-02 | Expected "24 ans": type "24", then "25". Expected "Rocky 2": type "Rocky 3", then "Roky 2" | Exact, wrong; wrong (digits must be exact), close | R | unit |
| TYPED-03 | Expected "Nil" (3 letters): "Nl". Expected "Danube" (6): "Danub", "Dannube", "Danybe", "Danueb", "Danb". Expected "Budapest" (8): "Budpst", "Bdpst" | Wrong. Four close ones (letter missing, added, replaced, swapped), then wrong (two errors). Close (two errors), wrong (three) | R | unit |
| TYPED-04 | Expected "Iran", wrong choice "Irak": type "Irak", "Iraq", "Irn" | Wrong (it is the wrong choice), wrong (as near to both), close (nearer to the right one) | R | unit |
| TYPED-05 | Send an empty answer, or spaces only | Not taken as an answer: no penalty, and the player can still answer | R, S6 | unit |
| TYPED-06 | Type an answer of 80 characters | Taken like any other | R | unit |

## Course of the game

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| FLOW-01 | In French, teams off: setup, two players join, one round of each kind, up to the podium | Phones offer no team. Intro (kind, theme and rule, the same everywhere), reading, question, reveal, ranking and podium come in order on all screens. The final scores are the sum of the points shown | G1, S8 | e2e |
| FLOW-02 | The same journey with teams, the interface in English | Same phases. The podium shows the first three, then the full ranking, teams included; each phone shows its rank and score | G1, S7 | e2e |
| FLOW-03 | Nobody touches anything, up to the end of the last round | Intro 8 s, reading 3 s, question up to its limit, reveal 10 s, ranking 15 s. After the last round, no theme is offered and the podium stays | G1 | unit |
| FLOW-04 | Everybody connected has answered or passed at 4 s. Then one connected player never answers | The reveal comes at once; then between the limit and 3 s after it | G1 | unit |
| FLOW-05 | A phone is lost at 10 s, with an answer given at 9 s not yet delivered; the others have all answered at 12 s. Play once without its return, once with its return at 17 s | Alone: no longer waited for after 5 s (at 15 s), then 3 s more, reveal at 18 s. With its return: the answer is accepted, counted as 14 s | G1, S5 | unit |
| FLOW-06 | A player joins during a question, in a game with teams | They play from the next question, alone, from zero; no team is offered | S4, G6 | network |
| FLOW-07 | Draw many games of 8 rounds with the three kinds and several themes, then with one kind, then with one theme | Each kind at least once, never the same twice in a row, *choose your risk* 3 or 4 times. The same theme never comes twice in a row. A single kind is repeated, and so is a single theme | S6, S8, R | unit |
| FLOW-08 | Play a game that uses most of a small pack, then a second one | No question comes twice in the same game, and a round that lacks questions is shorter. The second game can use them again | S8, G6 | unit |
| FLOW-15 | A kind has no question left when its round comes; later, no kind has any | Another kind switched on takes its place. Then the podium comes, before the number of rounds planned | G6 | unit |
| FLOW-09 | Play one whole round of each kind | *Choose your risk*: 8 questions of 25 s, difficulty never going down. *True or false*: 10 of 10 s. *Four hints*: 4 of 35 s. Levels are not sorted in the last two | R | unit |
| FLOW-10 | End of a round. Without teams, a late arrival has the lowest score. With teams, a lone player is below the last team. Then the phones of the last player, or of the whole last team, are disconnected | The last of the players present at the start chooses the theme; then the lone player. Then the one just above, a team being there as long as one of its phones is | S7 | unit |
| FLOW-11 | A player alone taps a theme on their phone; in another game, a member of the last team | Up to three themes, only there. The main screen shows the choice, and the next round has this theme | S7, G1 | e2e |
| FLOW-12 | Two members of the last team tap two different themes. Then nobody chooses within 10 s; or the admin taps *Next* before that | The first tap decides, the second is refused. Then the app picks one of the offered themes and the game goes on | S7 | unit |
| FLOW-13 | Look at the themes offered; then when a single one is possible, or when nobody is connected | Each one is switched on, differs from the last theme, and has enough questions for the next kind. Then the theme is settled at once, and nobody is waited for | S7 | unit |
| FLOW-14 | A phone joins during a question, in a game with teams, then waits for the next question | It says that they will play alone, from zero, then that they play the next one; then it can answer | S4, G6 | e2e |
| FLOW-16 | Draw many games of 12, 14 and 23 rounds with the twelve kinds offered other than *rising ladder*; the same with the small sudoku of older settings, for 13, 15 and 24 rounds; then of 4 and 5 rounds with as many kinds, some with many themes and others with few | Each kind at least once, sudoku never more often than another one, nor *categories* than a kind that has questions. Two consecutive rounds never have the same engine: *choose your risk*, *true or false*, *fun with flags* and *this one, that one or both* never follow each other, nor do *four hints* and *hidden picture* | S8, R | unit |
| FLOW-19 | Draw many games of 8 rounds with the twelve kinds offered other than *rising ladder*, with the packs of the repository | Eight different kinds, never the same engine twice in a row. Every kind comes in some games and is left out of others; those that have questions come in more than half of the games, *categories* and *fun with flags* less often than each of them | S8 | unit |
| FLOW-17 | Play one whole round of each new kind | *Estimate*: 5 questions of 25 s. *Timeline*: 4 of 45 s. *Sudoku*: 3 of 60 s | R | unit |
| FLOW-18 | One full game with the nine kinds, the sudoku of older settings among them, other than *rising ladder*, *music blind test* (MUSIC-14 to MUSIC-20), *hidden picture* (PICT-11 to PICT-14), *fun with flags* (FLAG-13) and *categories* (BAC-19 to BAC-21), two phones, in French | Every phase works on all screens, and nothing overflows | S12, G1 | e2e |

## Sub-themes

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| THEME-01 | A theme declares two sub-themes: one by two texts, one by a template of Wikidata. In French the first one has 20 questions, the second one 19, and 3 others have no sub-theme; in English it is the other way round | In French the first one is offered and the 22 others are the rest; in English the second one. A text matches whatever its capitals and accents. A theme that declares none, or whose questions are all in a single sub-theme, has nothing to separate. A group of *this one, that one or both* that has the name of a sub-theme and 20 questions is in the rest | S8, K | unit |
| THEME-02 | Switch one sub-theme off; keep only one; keep only the rest; switch all of them off. Each time, play whole games with every kind of round, *rising ladder* included | No question of a sub-theme that is off is ever asked; those that are on come. With all of them off, the theme never comes, and the game cannot start when it is alone | S8 | unit |
| THEME-03 | Blind test: a theme with a sub-theme of 20 tracks, 20 other ones, and files in the folder of the admin. Keep the sub-theme only, then the rest only | The first game plays and offers as choices the tracks of the sub-theme only. The second one, the other tracks and the files, and never offers a title of the sub-theme | S8, R | unit |
| THEME-04 | Load a game saved without this setting, and create one without it | Every sub-theme comes | S8 | unit |
| THEME-05 | Ask the server what the setup needs; create a game with two sub-themes off, then with a number instead of a list, then with a name of 200 characters | Each count of questions names its sub-theme, and none in a theme that has none; every question is counted once, those on posters aside without a key of TMDB, and those of *this one, that one or both* by group. Created, and the journal has the setting; refused twice | S8 | network |
| THEME-06 | Read the list of themes of the repository | The identifiers are unique in their theme, none is `rest`, and each has a French and an English name. No text belongs to two sub-themes of a theme. Each text and each template exists in a pack. At least ten themes offer sub-themes in French, five in English | S8, K | unit |
| THEME-07 | On a phone of 320 px, unfold *films and series* with a finger, take one sub-theme away, then all but another one; fold it. Then do the same with the keyboard alone, on a computer. Create the game | Every sub-theme can be reached and is 48 px high on the phone, and nothing overflows. The chip says how many are on, its numbers follow, and it is neither ticked nor unticked. The game that is created has these sub-themes off, and no other | S8, G2 | e2e |
| THEME-08 | Take a sub-theme away, then tap the theme, twice; tick a single sub-theme of the theme that is now off, then untick it; take one away, then tap *All*; again, then change the language of the questions | All on; the theme off; only that sub-theme on; the theme off; all on; all on | S8, G2 | e2e |
| THEME-09 | With the packs of the repository, keep a single one of the twelve pop culture sub-themes, then play three rounds of each kind, one by one, with mixed themes and with one theme per round | *Harry Potter* and *The Lord of the Rings* are in *geek culture*. Each sub-theme is offered; every kind but the blind test, the hidden picture, *avoid the intruder*, *this one, that one or both*, the *chain of memory* and those that the server draws gives a whole game, and only asks questions of that sub-theme | S8 | unit |

## Draw of the questions

A *family* is the template of a question made from Wikidata, else its `subtheme`; a question without
either is alone in its own.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| DRAW-01 | Look at the family of `wikidata/wd-border-…`, `wikidata/wd-manga-line-…`, of a question with a `subtheme`, of two questions without | The template (`border`, `manga`), the subtheme, then two different ones | S8 | unit |
| DRAW-02 | Draw 10 questions among 50 of one family, 4 of a second one, 2 of a third one and 1 alone; then 5 among 3 of one family and 2 of another; then 4 of a single family; then a round of *choose your risk* | 3 or 4 of each of the first two families, 2 of the third one and the one alone. No family follows itself in the first two cases. The third case has four questions all the same. In the last one, the difficulty never goes down | S8 | unit |
| DRAW-03 | Rounds of one theme, with a theme whose *true or false* questions all come from one template, another whose questions share a single `subtheme`, and two varied ones; then the first theme alone | The first one is never drawn nor offered, the three others are. Alone, it is played | S8 | unit |
| DRAW-04 | A round that draws from three themes, ten questions; then with one of the three that has a single question; then look at the views during a question and at its reveal | Four, three and three questions, and never the same theme twice before each has come; over three rounds of two questions, two of each theme. The small theme gives its question, the others share the rest. The round has no theme; the question has its own, on both screens and at the reveal | S8, G3 | unit |
| DRAW-05 | A game that draws from every theme, with two teams and actions; go to the ranking, then to the next round | No theme is offered and nobody chooses; the last team has its free actions; the next round starts without a theme | S7, S8 | unit |
| DRAW-06 | With the packs of the repository, in French, many rounds of *true or false* that draw from every theme; many rounds of *choose your risk* on *geography* alone | At most one question on borders per round of ten. At most one question on capitals made from Wikidata per round of eight | S8 | unit |
| DRAW-07 | Set 3 questions of *choose your risk* and leave *true or false* alone; set 15 with two themes of 20 questions and one of 12, in rounds of one theme; play a *rising ladder* in the same game | Rounds of 3 and of 10. Only the two large themes are offered. The ladder has 15 questions | S8 | unit |
| DRAW-08 | Load a game saved before these settings, in the middle of a round, then go on | It goes on with rounds of one theme, chosen by the last one, and the numbers of the rules | S8 | unit |
| DRAW-09 | A blind test that draws from two themes; a track of the first one cannot be played; then the last one of a theme | The choices are always of the theme of their question. The other track is of the same theme; then of the other one | R | unit |
| DRAW-10 | Create a game with the settings of the setup page, on two phones in two teams, and play a round of *true or false* | The intro names no theme. Each question shows its own, on the main screen and on the phones. No theme is chosen at the ranking, and the rules on the phones do not speak of it. Nothing overflows | S8, G3 | e2e |
| DRAW-11 | From the setup page, tick *one round = one theme*, and play a round | The intro names the theme, and the last one chooses the next | S8 | e2e |
| DRAW-12 | Draw the questions of thousands of small rounds, among one to three themes of one to three families each, after a question already asked or not | No family follows itself in any round where some order avoids it | S8 | unit |
| DRAW-13 | Six rounds of two kinds, one of which has three questions in all, then three more than a round; the same with rounds of one theme; then that kind alone with three | It has one round, of three questions, then full; the other kind takes its other rounds, all full. Alone, it is played, once | S8 | unit |
| DRAW-14 | In a theme, keep a single sub-theme whose 30 questions share one family, then one that holds four families; play rounds of that theme alone, then with two other themes | Full rounds, without a question twice. The families of the second one take turns and none follows itself. With the two others, the theme comes as often as each of them | S8 | unit |

## Adaptive difficulty

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| ADAPT-01 | Limit of 20 s, level 2. Ten players: 7 right in 10 s on average; 7 right in 10.1 s; 6 right at 1 s; 3 right; 4 right; 6 right, 2 partly right, at 1 s; 7 close at 1 s; 3 right and 7 who have passed; 7 right at 1 s and 3 connected silent; 6 right at 1 s and 4 connected silent; 3 right at 1 s, the 7 others away; nobody | 2.5; 2; 2; 1.5; 2; 2.5; 2.5; 1.5; 2.5; 2; 2.5; 2 | S8 | unit |
| ADAPT-02 | Start in easy, normal, hard; then 10 rises, 20 falls | 1.5, 2, 3.5. The level stops at 3, 5, 5, then at 1, 1, 2 | S8 | unit |
| ADAPT-03 | A pool with every level; everybody is right at once, question after question; then everybody is wrong | The very next question is nearer to the new level, and so are the next rounds. Then the opposite | S8 | unit |
| ADAPT-04 | The level rises during a round that draws from several themes and families | No question comes twice, the round keeps its length, and the rules of the draw still hold, with the questions already asked | S8 | unit |
| ADAPT-05 | Skip a question at its reveal after a rise, then after a fall, then at a bound; skip a question before its reveal | The level is the one before, and the question that the phones already have is kept, not those after it. The last skip changes nothing | S8, G4 | unit |
| ADAPT-06 | Play a *rising ladder* and a *sudoku*, all right at once; then the same with the option off, with *true or false*; then load a game saved before the option | The level does not move, and no mention is shown. No level in the last two cases, and only questions of the usual levels | S8 | unit |
| ADAPT-07 | Restart the server after a rise | The level is kept | S8, S4 | unit |
| ADAPT-08 | In *normal*, a theme with questions of levels 1 to 3 and another of level 5 only, in rounds that draw from both, then in rounds of one theme | The second one only comes once the level is 4 or more, or when the first one has nothing left. In rounds of one theme, it is not offered while the first one has a full round | S8 | unit |
| ADAPT-09 | On screen, a question that everybody gets right at once, then one that nobody does, then the last one of the game | The main screen says that the difficulty rises, then falls, then nothing. The phones never say it. Nothing overflows | S8, G3 | e2e |
| ADAPT-10 | A blind test with excerpts of every level; the first one cannot be played | The one that replaces it is at the level of the moment | S8, R | unit |

## Main screen and reveal

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SCREEN-01 | Go through every phase, from the lobby to the podium, a pause included | The QR code is always visible. During a question the screen also has the round and question numbers, players and teams, question, choices (*true or false*), timer, ranking and admin buttons | S1, G3 | e2e |
| SCREEN-02 | One player out of three has answered | The main screen shows 1/3. Without a team, nothing tells who answered, nor what, on any screen | G3 | e2e |
| SCREEN-03 | Seven different typed answers, with "Danube" and "danube" among them | The reveal lists five at most, the most frequent first, spellings grouped with their count | G3 | unit |
| SCREEN-04 | Close the main screen during a question, reopen it during the reveal | The game went on. The reopened screen shows the current phase | G6 | network |
| SCREEN-05 | Watch the main screen during a reveal, then during the countdown of *Resume*. The same when its idea of the server's time is 0.4 s late | The time left is shown, and goes down second by second. It never starts above the length of the phase | G3, G4 | e2e |
| SCREEN-06 | Two lone players answer right and wrong, then two members of a team answer; look at the phones at the reveal | Each phone shows the time of its own answer, and the points that speed brought when there are some. A player who passed has neither | S5, G3 | e2e |
| SCREEN-07 | A player and both members of a team leave during the game; look at the rankings of the main screen, beside a question and between two rounds, then at the podium | "Bob *(absent)*", in red, with a space, in italics; in English, "Bob *(away)*". The same after the name of the team, and on the podium | G3 | e2e |

## Recap

The summary shown at the podium. The questions are *choose your risk* with four choices unless said
otherwise, and everybody answers in time.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| RECAP-01 | A game of two *choose your risk* questions and an *estimate*, Ana, Bob and Cleo: right, wrong, passed; then right, right, wrong; then exact, 10 % away, silent. Look at the podium | 3 questions, 7 answers. 60 % right: the 3 right ones of the 5 answers given in *choose your risk*. On the phones, right, partly, wrong, silent: Ana 3, 0, 0, 0; Bob 1, 1, 1, 0; Cleo 0, 0, 1, 2 | G3 | unit |
| RECAP-02 | Six questions of *choose your risk*. Ana is right 6 times in 4 s, Bob 3 times in 2 s then wrong, Cleo twice in 1 s then passes, Dan 6 times in 5 s. Then the same with Bob right in 4 s | Fastest: Bob, 2.0 s; Cleo has too few right answers. Then Ana and Bob share it, 4.0 s | G3 | unit |
| RECAP-03 | Ten questions. Ana gives 10 answers, 9 right; Bob 5, all right, then passes; Cleo 4, all right, then passes. Then Bob passes from the fifth one | Most accurate: Bob, 100 % of 5. Then Ana, 90 % of 10 | G3 | unit |
| RECAP-04 | Ana: right 3 times, wrong, right once, misses an *estimate*, right 3 times, wrong. Bob: never right more than twice in a row. Then nobody is right more than twice in a row; then four players are right everywhere | Longest streak: Ana, 4. Then none. Then none either | G3 | unit |
| RECAP-05 | Four players, three rounds. Dan is last, then third, then first; the others lose places. Then a game where the best climb is of one place; then one where everybody has zero after the first round, and the last of the list wins | Comeback: Dan, from 4th to 1st. Then none. Then none | G3 | unit |
| RECAP-06 | Reds, Blues and Greens. The Reds double a gain of 100, the Greens steal 75 from the Blues, an attack is lost. Then the game has no action; then its best one is cancelled with its question | Best action: the Reds, +100. Then none. Then the next one | S7, G3 | unit |
| RECAP-07 | A team: Ana is right 3 times, last each time; Bob twice, first; Cleo never. Then Ana and Bob are both right 3 times, Bob always first; then all the members are equal | The best is Ana. The answer that counted: Ana 1, Bob 2, Cleo 0. Then Bob. Then nobody | G3 | unit |
| RECAP-08 | Four questions, found by 4, 2, 1 and 1 of 4 players, one of whom passes in the last; an *estimate* that everybody misses. Then all found by 2; then only two questions | Easiest: the first, 4 out of 4. Hardest: the third, 1 out of 4, with the right answer. Then neither, twice | G3 | unit |
| RECAP-09 | Three rounds; the admin adds 100 to Ana during the second one, and 50 to Bob at the podium; Cleo arrives during the second one. Then a game of a single round | Ana's line and rounds include the 100 in the second round, Bob's the 50 in the last, and each line ends at the final score. The rounds of each phone add up to its score. Cleo starts from zero at the end of the first round. Then there is no line | G3 | unit |
| RECAP-10 | A *rising ladder*: Ana falls at the 4th question, then finds one in the audience; Bob climbs 5 and the admin stops the game | The answers count among the right and wrong ones, and in the streaks. No average time, no fastest, no best question. The points of the round are those kept: 10 for Ana, 300 for Bob | G3 | unit |
| RECAP-11 | In a team on the *rising ladder*, Ana and Bob vote for the right choice; then Ana alone does, first, and Bob for a wrong one; then Bob is first with a wrong one | Both answers counted for the team the first time, that of Ana the second time, nobody's the third time | G3 | unit |
| RECAP-12 | A question right for Ana is cancelled at its reveal, another one during its answers; a third one is answered by no phone | None counts, anywhere: number of questions, answers, streak, hardest question, silences | G3 | unit |
| RECAP-13 | Bob is removed during the game, Dan at the podium; a team loses a member, another one all of them after an action | Nobody removed is named in the summary, nor is a removed team; the number of answers does not change. A team left with one member has no best one | G3 | unit |
| RECAP-14 | Restart the server at the podium, then in the middle of a game; load a game saved before the summary existed, at its second round and at its podium | The same summary. Then a complete one at the end. Then the podium comes, with a summary that lacks the scores of the rounds already played | G3, G6 | unit |
| RECAP-15 | At the podium of a game with two teams and two lone players, read what each phone receives; then the admin closes the game | The table of members is that of the own team, and is absent for a lone player. The actions are those that the own team, or the lone player, bought or suffered; no phone receives the others. The summary is still there once the game is closed | G3 | network |
| RECAP-16 | 300 players, 20 rounds, at the podium. Every screen asks for its view, several times | The summary is computed once, and once more when the admin corrects a score | G3 | unit |
| RECAP-17 | Stop a game before its first question is revealed | The podium alone, as before, on every screen | G3 | e2e |
| RECAP-18 | A game of three rounds, two teams and two lone players, with an action, in French. Look at the main screen in 1920 × 1080, at 320 and at 768 px; then with the longest questions and names of 16 characters | Podium, full ranking, figures, lines with the names and scores at their ends, awards, hardest and easiest questions, all visible at 1920 × 1080 without scrolling. At 320 and 768 px, nothing overflows sideways nor is cut | G3 | e2e |
| RECAP-19 | In the same game, look at the phone of a member of a team, then of a lone player, at 320 and 390 px. Then the admin closes the game | Rank, score, own answers, points by round; the table of the team with the best member marked by more than a colour, the actions with stake and points. No table on the other one. Still there once closed | G3 | e2e |
| RECAP-20 | Ana and Bob in a team, Cleo alone: three *choose your risk*, three *estimates* and two *four hints* of a doubled last round. Ana is right once in the first, partly right in all the second ones, right in both of the last; Bob is quicker in the first of these | Best kind of Ana: *estimate*, a half against a third; *four hints* has too few questions. Best question of each: the one of *four hints* where their own answer counted, 200 points, told by its last hint. A player who never answered has neither | G3 | unit |
| RECAP-21 | At the limits of the awards. Everybody has two right answers out of four. Then Ana is right 8 times out of 8, Bob 3 times in 3 but quicker, Cleo 6 times in 6. Then each of the three members of a team is right alone once, as quickly. Then two actions of different prices move as many points. Then five teams each have a best member. Then a close answer | No fastest nor most accurate. Then Ana has both: Bob has less than half of that count, Cleo fewer answers. Then no best member. Then the cheaper action. Then the first four teams. Then it counts as right | G3 | unit |
| RECAP-22 | Between close results. Ana is right 3 times out of 5 in *choose your risk*, then 2 out of 3 in *four hints*. Then a question all find and one nobody finds; Dan arrives; again one of each. Then Dan climbs from the 4th place to the 2nd, and Cleo, whom Dan overtook, is removed | Best kind of Ana: *four hints*, the higher share. Then the easiest and the hardest are those asked to more phones, Dan's included. Then no comeback: without Cleo, Dan climbed one place | G3 | unit |

## Admin controls

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| ADMIN-01 | *Pause* during a question, then *Resume* | The question disappears from all screens and answers are locked. Resuming counts down 3 s, then the timer goes on from where it was | G4 | e2e |
| ADMIN-02 | Four choices: pause at 10 s for one minute, resume, then a right answer 2 s after the unlock. A player who had answered before the pause tries again | Counted as 12 s, 128 points. The first answer of the other one is kept, the second refused | G4 | unit |
| ADMIN-03 | *Pause* during the reveal, wait 30 s, *Resume*. The same while the next theme is being chosen | The reveal stays on screen, and the next question comes only after resuming. The theme is not settled meanwhile, and the time left to choose is kept | G4 | unit |
| ADMIN-04 | *Next* during the intro, the question, the reveal and the ranking | Each phase ends at once and the following one starts | G4 | e2e |
| ADMIN-05 | *Skip* a question after right and wrong answers | All scores are what they were before the question; the next question comes | G4 | e2e |
| ADMIN-06 | *Players*: add 50 points to a player, then take 1,000 away | The new score and rank show on the main screen and on the phone: +50, then 0, never below | S3, S6 | e2e |
| ADMIN-07 | *Players*: rename a player, then give them a nickname already taken, then their own with an accent more | The new name shows everywhere, the score is kept. The taken one is refused, their own is not | S3, G6 | e2e |
| ADMIN-08 | *Players*: remove a player who had answered the running question, who then joins again with the QR code | Their phone leaves the game and they leave the ranking. The question goes on for the others. They come back as a new player, from zero | G4 | e2e |
| ADMIN-09 | *Stop*, then cancel; *Stop*, then confirm | Nothing changes, then the podium is shown | G4 | e2e |
| ADMIN-10 | Create a game, touch nothing about the sound, play a question to the reveal and go to the podium. The same on a main screen where the sound is switched off | The button says that the sound is on. A sound at the start, all along the question, each tick and each tock higher than the one before, at the reveal and at the podium; none on the other screen. Phones never play a sound | G3, G4 | e2e |
| ADMIN-11 | Open the main screen in a second tab of the browser that created the game; pause there | Both are paused. The sound stays on in the first one, and is off in the second one until switched on there | G3, G4 | e2e |
| ADMIN-12 | Close the game from the podium | Phones say the game is over, and nobody can join any more | S2, G1 | e2e |
| ADMIN-13 | *Skip* during the reveal, after right and wrong answers | The points of the question are taken back, for teams too; the next question comes | G4 | unit |
| ADMIN-14 | Open the address of the main screen in a browser that did not create the game | It says that the game was created elsewhere, and shows neither the game nor any admin button. The game goes on | S3, G4 | e2e |
| ADMIN-15 | Press the space bar on the main screen during a question, twice. The same after a click on *Next*, and after closing *Players* with the mouse | The game is paused, then resumed | G4 | e2e |
| ADMIN-16 | *Pause*, then *Next*; *Pause*, then *Stop* | The next phase runs, not paused; the podium is shown, not paused | G4 | unit |
| ADMIN-17 | List the beats of the countdown for questions of 10, 25 and 60 s | One every 2 s above 10 s left, one per second down to 5 s, then two per second, none at 0. The rise that sets their pitch goes up at each one, from the same lowest value to the same highest one | G3 | unit |
| ADMIN-18 | Listen to an intro, a question, its reveal and a round ranking; pause during the question and during the reveal | Beats during the four of them. Those of the question have no timbre in common with the three others, which share the same one. No beat during the pauses | G3 | e2e |
| ADMIN-19 | Open the main screen in a browser that plays nothing before a click, then click on the sound button; do it again with a click elsewhere, then with the space bar on the button. Open a second tab while the first one is still silent, and give it the sound; then click in the first one, elsewhere than on its button, and in a third one on its button | The button says that a click is needed, then that the sound is on, each time. The second tab does not start switched off. The first one is then switched off; the third one has the sound | G3 | e2e |
| ADMIN-20 | A lone player and a team of two; one member of the team leaves in the lobby. Start, then *Pause* during a question. They come back, and the lone player leaves. *Resume*; then *Pause* during the reveal | In the lobby the one who left is in red and followed by *(absent)*, on the card of the team. During the pause, the main screen lists the three players, the absent one first, the members of the team with its badge. The absent one is marked the same way, the others are not; then the list follows, without a tap. It is gone after *Resume*. During the reveal it is there with the reveal | G3, G4 | e2e |
| ADMIN-21 | 40 players, on a screen of 1920 × 1080; *Pause* during the reveal | The answer and the admin buttons are on screen, without scrolling the page | G3, G4 | e2e |

## Flags and "I was right"

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| CLAIM-01 | *Flag* during question 3, once, then again | Question 2 is flagged at the first tap. The button says *Flagged*, nothing opens and no reason is asked, both times. The game goes on, and the file has one flag | G4, G5 | e2e |
| CLAIM-02 | *Flag* before the first reveal, then during the reveal of question 3 | Nothing is flagged and nothing breaks; then question 3 is, as the last one revealed | G4, G5 | unit |
| CLAIM-03 | A typed answer is refused; the player taps *I was right* | The phone says thank you, and that it serves to improve the questions; the button is gone. No score changes, and the main screen shows nothing to decide | S3, G5 | e2e |
| CLAIM-04 | Look at the reveal after a right, a close, a wrong tapped and a refused typed answer | Only the refused typed answer has the *I was right* button | G5 | unit |
| CLAIM-09 | After a game with a flag, an *I was right*, played questions and one skipped at the reveal, run the command that gives the review file | It holds the flags (identifier, pack, date), the answers thought right (question, text, date) and the success rate of each question: *I was right* does not change it, the skipped question does not count. Several games add up, a close answer is a success, and an older flag of the same question keeps its reason. No nickname | S10, G5, I | e2e |
| CLAIM-12 | A player taps *I was right* twice, two others who typed the same thing tap it once, and one who was right sends the request anyway; then the question is skipped | Three traces of this question, with what each one typed, none for the last player. They stay after the skip. No score changes | S3, G5 | unit |
| CLAIM-13 | The data folder comes from the version where the admin accepted the answers | The answers accepted then are in the review file, with the new ones | G5 | unit |
| CLAIM-14 | Estimate and timeline: one answer worth all the points, one worth a part, one worth nothing; then a sudoku, that the admin flags | One success out of three for each question. No success rate for the sudoku; its flag holds the grid | G5 | unit |
| CLAIM-15 | At a reveal, a player who was right flags the question on their phone and taps the button again; another one flags it once. Look at the main screen, then at the next question, then at the review file | The button is named *Flag*, on the main screen too. The phone says *Flagged*, and asks nothing else. The main screen shows nothing of it and no score changes. The button is not there during the question. Two flags in the file, without a nickname | S3, G5 | e2e |
| CLAIM-16 | Two players and the admin flag the same question. The page of the first player is still that of the version that asked for a reason: it sends one, then another one, then flags again. The server restarts, and the second player sends a reason in the same way. The question is skipped. A player sends the request during a question, and before the first reveal | Three flags, the first one with its last reason, the two others without any. After the restart the phones still show their flag, and the reason goes to that of the second player. They stay after the skip. Nothing for the last two requests | G5 | unit |

## Leaving and coming back

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| BACK-01 | Reload the page during a question, before answering, then after | Same player, same score, nothing to type. The question can be answered with the time left; once given, the answer is still shown and cannot be changed | S4, G6 | e2e |
| BACK-02 | A member of a team goes offline for 30 s, then comes back | The phone reconnects alone, as quickly after the fifth cut as after the first, with the same player, team and score. The questions missed scored 0 for this player | S4, S12 | network |
| BACK-03 | Open the player's menu, read the recovery code, enter it on another phone, with a space in the middle | The other phone has the same player, score and team | S4 | e2e |
| BACK-04 | A phone asleep at the start wakes up at 10 s and answers right 3 s later, four choices | The phone counts 3 s, since the question appeared. The server has counted 13 s and accepts 3 s less at most: 10 s, 133 points | S5, G6 | network |
| BACK-05 | All phones are disconnected for 29 s, then for 31 s | The game goes on, then is paused by itself | G6 | unit |
| BACK-06 | Restart the server in the lobby | Players and teams are still there, and the game can start | G6 | network |
| BACK-07 | Restart the server during a question already answered by some | Phones reconnect alone. The scores are those before the question, which is cancelled. The game waits, paused, until the admin resumes | S12, G6 | network |
| BACK-08 | Adjust a score and flag a question, then restart the server during a reveal | The points of the revealed question, the adjusted score and the flag are kept | S4, G6, I | network |
| BACK-09 | The network of a phone vanishes without closing the connection (tunnel, airplane mode), then comes back; the same for the server's side | The phone notices alone within 10 s and reconnects. The server stops waiting for a phone it no longer hears | S4, G6 | network |
| BACK-10 | Cut the network of a phone and of the main screen, then bring it back; then restart the server | Both say that the connection is lost, then find the game again without a tap | S4, G6 | e2e |
| BACK-11 | A phone is locked, its page hidden, before a question; its connection is even cut and made again meanwhile. Everybody else is ready, then has answered | The question starts without waiting for it. When the page is visible again, it shows the question with the time left | S5, G6 | e2e |
| BACK-12 | Restart the server just after a player has joined, during a reveal, a round ranking, the podium, then after the game is closed | The player, the points of the question, the phase or the podium are found again. The closed game does not come back | S4, G6 | unit |
| BACK-13 | A game is open in two tabs of the same phone; one is closed. Then the hidden one loses its connection and finds it again while the other is on screen | The player is still there, and waited for | G6 | network |
| BACK-14 | A phone comes back with a player who no longer exists | It gets the nickname form, not a dead screen | S4, G4 | network |

## Difficult networks

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| NET-01 | 20 simulated players play a full game, some with 300 ms of delay and 5 % of loss | The podium is reached. All 20 are ranked, and every acknowledged answer is counted once | S12 | network |
| NET-02 | An answer is on its way when the admin pauses, and arrives during the countdown of *Resume* | It is kept, with the time of the tap | G4 | network |
| NET-03 | A phone and a main screen on a good network stay a minute without any action | Neither is ever cut off | S12 | network |

## Question packs

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| PACK-01 | Check every pack of the repository against the JSON Schemas | No error; identifiers are unique in each pack and every theme exists. The questions of OpenQuizzDB, of The Trivia API and of the WWTBM dataset are in their own packs, with attribution and the licence of the source: CC BY-SA, CC BY-NC, and none stated | S9, S13, K | unit |
| PACK-02 | Check questions with 140 or 141 characters of text, 200 or 201 of explanation, difficulty 0, 1, 5 or 6, an unknown status, no identifier, two wrong choices, three hints, a text as the answer of a `truefalse` | 140, 200, 1 and 5 are accepted; every other one is refused | K | unit |
| PACK-03 | Put a valid pack folder, an invalid one and a zipped one in `packs` of the data folder, then restart | The valid one can be chosen and played. No invalid question is ever played, and the log names the faulty pack | K, I | network |
| PACK-04 | A pack has French and English questions with the same identifiers, and the three statuses | The game uses only the language chosen at setup; all statuses can be drawn | S9, G3, K | unit |
| PACK-05 | `PACKS_DIR` names a folder with a new pack, a pack named like one of the repository, and a new theme. The folder is a git clone. Then the folder cannot be read. Then it does not exist | The new pack is played, the other replaces the one of the repository, the theme exists, and nothing else is reported. Then the log names the folder. Then the server refuses to start and names the folder | S9, K, I | unit |
| PACK-06 | Import from each source, from a saved answer of its site, into a new folder | Every question follows the format, in the right theme, with the licence and attribution of the source, and the right answer is the one of the source. A date is exact to the year. The right answer is never among the wrong choices, nor in the text of a *who* question | S9, K | unit |
| PACK-07 | Correct one imported question, remove two others and add the text of one and the identifier of the other to `skip`, then import again | The correction stays, the removed questions do not come back, no question comes twice. The licence is the one of the source | S9, K | unit |
| PACK-08 | Import questions that are too long, without three wrong choices, with the same choice twice, with a wrong choice that would pass for the right answer when typed, or that the pack holds under another identifier | They are left out and counted, with the reason | S9, K | unit |
| PACK-09 | Import twice from a site that fails once, then answers. Import from a site whose page has changed | The first import tries again, the second asks the site nothing. A refusal or a changed page stops the import with the address, and writes nothing | S9, K | unit |
| PACK-10 | Check an estimate with an answer of 0, a text as answer, a tolerance of 0; a timeline with four items, with the same value twice, with the same label twice, without `direction` | Every one is refused, and a correct one of each is accepted | K | unit |
| PACK-11 | Count the estimate and timeline questions of the repository's packs, in each language and in normal difficulty | A full round of each in five themes at least, *geek culture* among them | S9, S13 | unit |
| PACK-12 | Import estimates and timelines from Wikidata, from saved answers | The value is the one of the source; five items in the right order, far enough apart; two timelines of the same theme with the same text are both kept | S9, K | unit |
| PACK-13 | Import timelines, then again when the source has regrouped their items, one of the new groups having only new items | Only the group with new items is added; the first ones stay | K | unit |
| PACK-14 | Name a pack folder `sudoku` and play its questions | They are played like those of any other pack, not taken for grids | K, R | unit |
| PACK-15 | Import into a new folder, then again without anything new, then with a new question, each time at another date | The date of the pack is that of the first import, still that one, then that of the third. The date given to an import is that of its newest download. A pack whose date does not exist is left out and named. The packs of the repository taken from another site have a date | S9, K | unit |
| PACK-16 | Keep the *Pokémon* theme alone, in French, with the packs of the repository, and count the questions of *choose your risk* in easy, normal and hard | A full round at least in each. No Pokémon is the answer of two questions | S8, S13 | unit |
| PACK-17 | Import the statements of geography from Wikidata, from saved answers with a value on each side of every margin: two rivers, two mountains, two areas, two populations, two cities on nearly the same parallel, then on nearly the same meridian, a country on the equator, one that only touches it, a country with two continents, one on the Caspian Sea only | Each statement says what the source says, true or false. Nothing is written when the gap is under the margin, or when the source has several values. Both languages have the same statements with the same answers, and each false one gives the truth | S9, K | unit |
| PACK-18 | Count the *true or false* of geography in the packs of the repository, in each language | 250 at least, from 10 templates at least, none of which gives more than a quarter of them; from 45 to 55 % are true, and from 35 to 65 % in each template. No statement comes twice | S9, S13 | unit |
| PACK-19 | Import capitals from Wikidata, from a saved answer with countries far from one another and others nearby; look at those of the repository | The wrong choices are countries nearby. Those of Wellington are in Oceania, those of Tbilisi around the Caucasus | S9, S13 | unit |
| PACK-20 | Import a question whose answer is far longer than the choices nearby, from a source that has others as long | A wrong choice at least is nearly as long. In the pack made from Wikidata, the right answer is more than 1.6 times as long as every wrong one in 2 % of the questions at most | S9, S13 | unit |
| PACK-21 | List the *true or false* of each theme made from Wikidata | Science, history, books, films, music, geek culture and technology have two templates at least; video games, myths, celebrities and sport have one | S9, S13 | unit |

## Interface

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| UI-01 | Every phase, main screen and phone, at 320, 768, 1920 and 3840 px, in French and in English | Nothing overflows sideways, no text is cut | S12, G3 | e2e |
| UI-02 | A phone of 320 px, portrait then landscape, on each kind of question, in rounds that draw from every theme | All answers are visible without scrolling, and each touch target is at least 48 px high and wide | G3 | e2e |
| UI-03 | On real phones over HTTPS, type an answer, then leave the phone untouched for a whole round | The field and the send button stay above the keyboard. The screen stays on | G3, G6 | manual |
| UI-04 | The main screen opened on a phone | The side column is below the question; the QR code is still visible, smaller | G3 | e2e |
| UI-05 | Browser in French, in English, then in German; use the switch; questions in French | French, English, then one of the two. The switch changes this device only and survives a reload. The questions stay in French | G3 | e2e |
| UI-06 | System in light, then in dark mode, on the main phases | The page follows; an automatic check finds no contrast below AA | G3 | e2e |
| UI-07 | Look at the choices without colours; then the system asks for reduced motion | Each choice has a letter and its own shape. No animation plays | G3 | e2e |
| UI-08 | Play a full game in the last two versions of Chrome, Firefox, Edge, Safari and Samsung Internet, and on iOS 16.4 | Every phase works | S11 | manual |
| UI-09 | In a browser that allows it, join a game | The page asks to keep the screen on, and asks again when it comes back to the front | G6 | e2e |
| UI-10 | On a phone, read the page that asks for a nickname, then in a game of two rounds with *four hints* among them, open *Rules* in the lobby, during a question, at the reveal and at the podium | The same rules everywhere: speed, except in *four hints*, price of a mistake and in which rounds, last round doubled, teams (best answer, mistakes, a single one by majority in *true or false*), the last of the ranking, actions (effect of each one, a thief must score, one at a time, once per game each, free ones for the last, stake lost, price, somebody ahead). The game goes on behind | S3, G3 | e2e |
| UI-11 | Read them in a game with only *four hints*, without teams, actions nor double round; then with teams but without actions; then with actions but without teams; then in a game of one round, with the last one doubled; then with another penalty and another share stolen in the rules file | Only that the points fall with time; then the teams, without the actions nor the free one; then the actions, without a word about teams; then nothing about the last round; then the values of the file | G3 | e2e |
| UI-12 | Read the rules in a game with *true or false* and the *rising ladder*, in teams with actions; then without actions; then with the ladder alone, without teams | The ladder has no speed bonus, a mistake brings back to the last safe level, stopping keeps the points; no actions there. In both rounds, one answer for the team: the majority wins, the first vote decides when equal, and passing leaves the choice to the others; nothing is said of a best answer nor of a quarter less. Then nothing about actions. Then neither the speed, nor the teams | G3 | e2e |
| UI-13 | Go through a round on the main screen and on two phones, one of which arrives during a question, with a pause and a choice of theme, in light and in dark mode | One background while the answers are open, another one from the intro to the opening, during the pause, at the reveal and at the ranking. On the phone, "Look at the big screen" with the second one only, in both languages, but neither for who chooses the theme nor while the game is about to resume. The late one has the second mood until the next question. The lobby and the podium have neither | S3, G3 | e2e |
| UI-14 | On a phone that can vibrate, answer a question; pause and resume the next one before, then after answering | Two pulses of 200 ms or more when the answers open, and again when they open again before the answer. None after it, nor at another moment. A browser that cannot vibrate plays as usual | G3 | e2e |
| UI-15 | Follow a question of 25 s that a player answers and that another one does not, with a pause after the vibration of the last seconds; then a question of 10 s; then a phone that only opens 4 s before the end; then an attack | One long pulse at 5 s from the end for who has not answered, once even after the pause, which is followed by the two pulses of the opening; none for the other one, nor for the question of 10 s. The late phone has the opening only. Each pulse lasts 200 ms at least | G3 | unit |
| UI-16 | Lou steals from a team, and nobody answers; look at the vibrations of all the phones at the reveal | Three pulses on the phones of the team, although the attack is lost. None on the one of Lou, nor on another one | G3 | e2e |
| UI-17 | Look at the phone in the lobby: switch *Vibrations* off, reload the page, play a question, switch it on in the menu. Then open a phone that cannot vibrate, and Firefox on Android, which says that it can | On by default. Off after the reload, and no vibration. Switched on, it vibrates at once, then at the next question. No switch on the last two | G3 | e2e |
| UI-18 | In a real browser that can vibrate, look at what it answers to the page when the answers open: *true or false*, then the blind test, whose question waits for its music | The page asks for the vibration at each opening, and the browser accepts it: nothing in what the server sends forbids it | G3 | e2e |
| UI-19 | A question of 15 s: one phone answers, another one does not | Before the end, the second one vibrates a second time, longer, and the first one does not | G3 | e2e |

## Sound

The [countdowns](#admin-controls) are also in ADMIN-10, 17 and 18, the silence of a blind test in MUSIC-16.

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SOUND-01 | List the notes of the beats of questions of 10, 25 and 60 s | Two pitches in turn, tick then tock, a third apart at least; each tick is higher than the tick before, each tock than the tock before. A low pulse on each beat | G3 | unit |
| SOUND-02 | List the same ones in the last ten seconds, then in the last five | No tension before. Then a heartbeat, two pulses per beat, and a tension higher and stronger at each beat; stronger still in the last five, without a gap between two beats | G3 | unit |
| SOUND-03 | Compare the notes of the two countdowns and of the jingles | The countdown between two questions has no timbre in common with that of a question, neither pulse nor tension. The jingle of the intermission is softer than that of the opening, with another timbre. No square wave, and each note is filtered | G3 | unit |
| SOUND-04 | Let the time of a question run out; answer the next one early; pause and resume the third one | The jingle of the opening each time, and again when the third one resumes. "Time's up" at the end of the first one only. The jingle of the intermission at each reveal | G3 | e2e |

## Safety and privacy

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| SEC-01 | Record every message received by a phone, and by the main screen, in a full game with every kind | Before the reveal, no screen is sent the value of an estimate, the values or the right order of a timeline, the solution of a sudoku, the intruder of a list, which of the two options is right, or an answer of a chain. No phone is told which choice is right (it does hold the choices of *choose your risk* and *rising ladder*, and the place or order of the right one says nothing), nor sent the answer to *four hints*, and the main screen gets no choice in *choose your risk*. A phone never gets the key or recovery code of another player | S10, S12, G3 | network |
| SEC-02 | Without the key of the game, with a wrong one, with the key of another game, then from a player's connection: send each admin command | All refused, and the game does not change | S3, S10 | network |
| SEC-03 | Read the database after a game | Nicknames, teams, answers and times; no IP address | S10 | network |
| SEC-04 | Record the requests of the pages in a full game | All go to the game's own server | S10 | e2e |
| SEC-05 | Join as `<b>Léa</b>` | The name is shown as typed, as plain text, on every screen | S10 | e2e |
| SEC-06 | Send broken, unknown and oversized messages to the server | Refused; the server and the game go on for the others | S10 | network |
| SEC-07 | Open 201 connections from one address, then more than 1000 from several. Open one that says nothing, one that names no existing game, and one that stops answering | The 201st is refused, and other addresses still connect. Beyond 1000, all are refused; a place freed can be taken again. The last three are closed, the first two after 10 s. A phone that waits on the nickname form is not | S10 | network |
| SEC-10 | Many refused connections leave at once, without reading the answer; others never close their side | The server and its games go on, it keeps nothing open for them, and it still stops cleanly | S10 | network |
| SEC-11 | Create games and connect with a different address given by the visitor each time: behind one proxy, behind two, and with none. Then from several IPv6 addresses of the same home | The limits follow the address added by the first of the trusted proxies, or the real one when there is none. The IPv6 ones count as one | S10, I | network |
| SEC-12 | Another site shows the application inside its own page | The browser refuses | S10 | network |
| SEC-13 | One connection tries wrong codes one after the other: of a game, of a recovery, of an admin | It is closed after ten | S10 | network |
| SEC-14 | Ask for the music file of a question again and again from one address, then from another | Refused past 60 in a minute, with or without the key; the other address still gets it | S10 | network |
| SEC-08 | From one address, create 11 games in an hour, then an 11th open one an hour later, while somebody is connected to each. Then ask for a 51st game when somebody is connected to each of the 50, when one has no player and nobody connected, when that one was created less than a minute ago, when two with players were left more than a day after their creation, and when it was left sooner | The 11th is refused both times, not from another address. Then refused; the empty game is replaced, unless it is a minute old or less; the oldest is replaced, and does not come back after a restart; refused. A refusal does not count among the 10 of the hour | S10 | network |
| SEC-09 | Ask the server for the review file through the network | There is none | S10, G5 | network |

## Installation and rules file

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| OPS-01 | Build the image and start it with the Compose file | It answers on port 8080 and becomes healthy; the home page opens and a WebSocket connects on `/ws` | I | ci |
| OPS-02 | Create a game with a player, then recreate the container with the same volume | The game and the player are still there | I | ci |
| OPS-03 | Start with no setting, then with a `PUBLIC_URL` that does not start with `http` | It starts. Then it stops with a clear message | I | network |
| OPS-04 | `rules.json` in the data folder holds `{ "phases": { "reveal": 15 } }`. Then it is not valid JSON, or holds a negative time, or a text instead of a number | The reveal lasts 15 s and the other values are the default ones. Then the server refuses to start and names the fault | S6, I | unit |
| OPS-05 | A closed game is 29, then 31 days old, and another one is still in use. Then the same with `KEEP_DAYS=1` and 2 days | Kept, then deleted with its players and answers, without a restart too; the one in use stays. Deleted | S10, I | unit |
| OPS-06 | Pull the published image on an amd64 and an arm64 machine. Behind the HTTPS proxy, leave a phone ten minutes in the lobby, then start | Both start. The phone is still connected and gets the first question | S11, I | manual |
| OPS-07 | Start it with `compose.traefik.yaml` added. From the container, connect to the Internet and to the server | It becomes healthy. It has no port on the server, and every connection out fails | I | ci |
| OPS-08 | One of the saved games is damaged when the server starts, another one dates from a version without a key for the admin | It starts, says which games it left out, and the others are there | G6, I | network |
| OPS-09 | Update the server, then open the page again on a phone that knew the older version | The new version is shown: the page itself is always asked again | I | network |

## Journal

| ID | Situation and action | Expected result | Spec | Level |
| --- | --- | --- | --- | --- |
| LOG-01 | Play a whole game alone with every kind of round and the last one doubled, then one in teams with actions and a ladder. In both, the admin adjusts a score and cancels a question after its reveal. Then stop a ladder in its middle. Read the journals only | It gives each answer of each player in clear, with its time, each question with its choices and right answer, and the points. The scores computed again from the answers of the first game, and from the changes written in the second, are those of the podium. The points kept from the ladder are written | S11 | unit |
| LOG-02 | In a game: join, create a team, move, rename, remove, leave for more than 5 s and come back, choose a theme or let the app draw it, buy an action, use a lifeline, pause, resume, go on, adjust, flag, tap *I was right*, fail to play an excerpt, stop, close; ask for an action that is refused; let a new game take the place of an empty one | Each one has its line, with who did it, on what or whom, and why it was refused | S11 | unit |
| LOG-03 | Answer after the reveal, after the limit, before the opening, with a choice that is not offered, then twice | Each one but the second of the two has a line with what was answered and the reason why it does not count. The repeated one is only written at `debug`: phones repeat themselves | S11 | unit |
| LOG-04 | Play with `LOG_LEVEL` at `off`, absent, `debug`, then `loud` | No file, and nothing of the game printed. The events of the game, without the connections. With the connections, hidden pages, loaded questions, phases and invalid messages. The server refuses to start and names the setting | S11, I | network |
| LOG-05 | Play at `debug` with a recovery, and with an address given by the proxy. Search the journal and what the server prints. Then ask the server for the file through the network | No key of the admin or of a player, no recovery code, no address. Nothing printed holds a nickname, a team name or an answer, but the main steps are there. The network does not give the file | S10, S11 | network |
| LOG-06 | Type a nickname and an answer that hold line breaks, quotes, a false event, terminal commands and marks that reverse the text. Read the file, then print the timeline | One line per event, each of them valid, and no false event. No control character, in the file nor on the terminal, but the text can still be read | S11 | unit |
| LOG-07 | Journals last written 29 and 31 days ago, at the start of the server, then while it runs. Then with `KEEP_DAYS=1` and 2 days, then with `LOG_LEVEL=off` | The older one is deleted each time, the other one stays. Deleted, at `off` too. No other file of the folder is touched | S10, S11, I | unit |
| LOG-08 | The journal cannot be written | The game goes on to its podium, and the server says so once | S11 | unit |
| LOG-09 | Two games had the same code, and the file of the older one was cut in the middle of a line. Run the command without a code, with that code in lower case, then with a code that no game had | The list of the games, the most recent first. The timeline of the most recent of the two: time, who, what; the commands of the admin are under *admin*, whoever they concern. A clear message and a failure | S11, I | network |
| LOG-10 | Restart the server in the middle of a game. Then another game gets the same code | The rest of the game is in the same file, and says that it restarted. The other game has its own file | S11 | unit |
| LOG-11 | A game goes past the size limit of a journal. Then all the journals go past theirs | It stops writing, and its last line says so. The oldest ones are deleted | S11 | unit |
| LOG-12 | Create an adaptive game that draws from every theme, with 3 questions of *true or false* per round; everybody is right at once, then the admin cancels that question; go to the ranking. Then print the timeline | The settings, with the three new ones. No theme for the round, one for each question. A line when the level rises, from 2 to 2.5, and one when it comes back, each with the questions of the round. The ranking says who gets the free actions, and no theme. The timeline says all of it | S8, S11 | unit |
| LOG-13 | Three games write at the same time, until their journals together pass the size limit of the whole | The oldest writing makes room while they are played, without waiting for the next day or the next game | S11 | unit |

## By hand

To do before a real game, on the real server, with one iPhone, one Android phone and a computer
connected to the big screen. One phone on the wifi, the other on 4G.

1. Open the site on the computer and create a game: nothing else is asked. Six rounds, one of each
   kind, with teams on. Check that the estimated duration is believable.
2. Scan the QR code with the camera of each phone, from where the players will sit. Join with
   a nickname; try the nickname of the other one first, which must be refused.
3. Create a team on one phone, join it from the other. Move a player from the main screen.
4. In the lobby, switch *Vibrations* off then on, on the Android phone: it must be felt in the hand. If
   it is not, look at its silent mode and its settings. The iPhone cannot vibrate, and has no switch.
   Start. Read the question from the back of the room. Check that both phones unlock together, that the
   Android one vibrates, and that the main screen does not show the choices of *choose your risk*.
5. Type an answer on each phone. The field and the send button must stay above the keyboard. Type
   one mistake on purpose: it must still score, a little less.
6. Give an answer that will be refused, and tap *I was right*. The phone says thank you, and the
   score does not change.
7. Lock the iPhone for 30 seconds, then switch the Android phone to airplane mode for 30 seconds.
   Both must come back alone, with their team and score. Left alone, neither goes to sleep.
8. Use *Pause*, *Resume*, *Next*, *Skip*, *Flag* and *Sound* once each. Listen to the sound from the
   big screen: with your eyes closed, can you tell how much time is left?
9. Restart the container during a question. The phones must reconnect, the scores must be kept, and
   the game must wait for *Resume*.
10. Choose the next theme from the phone of the last of the ranking, finish the game, and check the podium
    against the phones. Get the review file and find your flag and the answer of step 6 in it.
