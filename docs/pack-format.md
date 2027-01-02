# Pack format

How questions are stored. The principles are in the
[specification](spec.md#9-question-packs); the JSON Schema written with the code is the
reference for machines.

```text
my-pack/
  pack.json            title, author, licence, attribution, version, extracted
  questions.fr.json    { "questions": [ ... ] }
  questions.en.json    optional, same identifiers
  media/               optional, shared by all languages
```

Packs are read at startup from three places, all in the same format:

1. `packs/`, in the repository;
2. the `packs` folder of the data folder;
3. the folder of the `PACKS_DIR` variable, optional: a folder next to the application, for example
   the clone of a repository of questions. With Docker Compose it is `my-packs`, next to
   `compose.yaml`.

A pack replaces the one of the same name in the places before it. Any of these folders can hold a
`themes.json` that adds themes. Zipped packs are not read yet: unzip them.

## Importing questions

```sh
npm run import                              # every source, into data/packs: for `npm start`
npm run import -- --out my-packs            # with Docker Compose, which does not read data/packs
npm run import -- wikidata --out my-packs   # one source
```

It takes a clone of the repository, Node 26 and `npm ci`. Restart the application to play the new
questions.

| Source | Language | Licence |
| --- | --- | --- |
| `deezer` | French and English | 0BSD: only the list of titles, see [music.md](music.md) |
| `youtube-films` | French and English | CC0: facts of Wikidata and identifiers of videos, for *film clips* |
| `youtube-years` | French and English | CC0: the same, for *year of a song* |
| `video-games` | French and English | 0BSD: the list of games, for the pack `which-game`; pictures of Steam, excerpts of Deezer |
| `openquizzdb` | French | CC BY-SA 4.0 |
| `trivia-api` | English | CC BY-NC 4.0: no commercial use |
| `pictures` | French and English | CC0 for the questions; the pictures stay where they are, each under its own licence |
| `wikidata` | French and English | CC0 |
| `wikidata-lists` | French and English | CC0: the lists of *avoid the intruder*, added to the `wikidata` pack |
| `wwtbm` | French | None stated by the authors of the dataset |

An import only adds: the questions already in the pack stay as they are, corrections included, and
those of its `skip` list never come back. A new timeline only holds items that no timeline of the
pack asks to put in order already. A new pack starts with the questions of the repository's
pack, which it replaces: to get the repository's again, with its later corrections, delete the
folder. The answers of the sites are kept in `data/import`, so an interrupted import resumes; delete
this folder to ask again. OpenQuizzDB takes about ten minutes, on purpose: one request at a time.

The items of `pictures` are chosen by hand, in `tools/sources/pictures.txt`; the Pokémon are the best
known ones of each generation. Those of `which-game` are in `tools/sources/video-games.txt`. `node tools/pictures.ts` asks each address of the pack whether it still
answers with an image, in a quarter of an hour, and prints those that do not.

To add a source, write a module in `tools/sources/` that turns its data into questions, with the
licence of the source, and name it in `tools/import.ts`.

`pack.json` holds `title`, `author` and `licence`, then optionally `attribution` (shown at setup),
`version`, `extracted` (date on which the questions were taken from their source, `2026-12-28`, shown
at setup: an import that adds questions sets it to the day of its newest download) and `skip` (identifiers or texts of the questions that
an import must leave out).

## Common fields

| Field | Required | Content |
| --- | --- | --- |
| `id` | yes | Unique in the pack, never reused: flags refer to it |
| `type` | yes | See below |
| `theme` | yes | A theme identifier |
| `subtheme` | no | Free text. Questions that share one are [spread out](spec.md#draw-of-the-questions); some are [offered at setup](#themes) |
| `difficulty` | yes | 1 (very easy) to 5 (expert) |
| `text` | yes | 140 characters at most |
| `explanation` | no | Shown at the reveal, 200 characters at most |
| `source` | no | Link or reference |
| `origin`, `licence` | no | Only when they differ from the pack's |
| `status` | yes | `unverified`, `checked` (automatic check) or `validated` (human) |

All statuses are played. A question found wrong is corrected or removed from the pack.

## Fields by type

| Type | Used by | Fields |
| --- | --- | --- |
| `choice` | Choose your risk, rising ladder | `answer`, `accept`, `wrong` (three; the first is the decoy with two choices), `typed` (optional) |
| `truefalse` | True or false | `answer` (boolean) |
| `hints` | Four hints | `hints` (four, hardest first), `answer`, `accept` |
| `estimate` | Estimate | `answer` (number above zero), `unit`, `tolerance`, `clue` (all three optional) |
| `order` | Timeline | `direction` (sentence, 60 characters at most; "Du plus … au plus …" or "From the … to the …" names the two ends on the screens), `items`: five `label` (40) + `value` (20), in the right order |
| `audio` | Music blind test | `media` or `deezer`, `start` (optional), `answer`, `accept`, `artist` and `acceptArtist` (songs), `wrong` (three, optional) |
| `list` | Avoid the intruder | `fits`: five labels (40) that fit the text; `intruder`: one (40) that does not |
| `pair` | This one, that one or both | `options`: two labels (30), `answer`: `a`, `b` or `both`; `subtheme` is required: it names the group |
| `chain` | Chain of memory | `steps`: seven `text` (100) + `answer` (40) + `accept` (optional), in the order asked; `text` is the title of the chain |
| `picture` | Hidden picture | `file`, `url` or `tmdb`, `effect` (`blur` by default, `silhouette` or `brand`), `answer`, `accept`, `credit` |
| `clip` | Film clips | `youtube` or `media`, `start` (optional), `answer`, `accept`, `wrong` (three, optional) |
| `game` | Which video game | `shows` (`screenshot`, `artwork`, `logo`, `music` or `sound`), `answer`, `accept`, `wrong` (three, optional); then `file` or `url`, and `credit`, for a picture, as in `picture`; `media` or `deezer`, and `start` (optional), for a music or a sound, as in `audio` |
| `year` | Year of a song | `youtube` or `media`, `start` (optional), `answer` (year, 1000 to 2100), `tolerance` (optional, 2 by default) |
| `witness` | What happens next | `youtube` or `media`, `start`, `cut`, `end`, `answer`, `wrong` (three): see [below](#writing-a-what-happens-next-question) |

- `accept` lists other right answers (initials, usual name, surname alone, original title).
  Small typing errors are not listed: the [tolerance](round-types.md#typed-answers) covers them.
- `answer` in `audio` is the title of the song, with its `artist`; without `artist`, it is what the
  text asks for: a film, a series, a game, a country.
- `youtube` is the identifier of a video of YouTube, its 11 characters. It is played online, never
  downloaded. `media` is the name of a video of the `media` folder of the pack instead (`mp4`,
  `m4v`, `webm`): one of them, not both. Every instant is in seconds of that video.
- `start` of a `clip` or `year` with `media`, when absent, is the beginning of a file of a minute at
  most.
- `start` of a `clip` or `year`, when absent, is 30 % of the duration that the player gives: the end of
  a trailer often shows its title.
- `wrong` in `clip` or `game`, when absent, is taken from the others of the same type and theme.
- `media` is the name of a file of the `media` folder of the pack; `deezer`, the number of a track
  of Deezer, whose excerpt is then played online. One of them, not both. `start` is in seconds.
- A `picture` has one source, and one only:
  - `file`, the name of a file of the `media` folder of the pack, for a picture under a free licence. It
    needs a `credit`: author and licence, shown at the reveal;
  - `url`, an address in `https` that the main screen loads during the game. The code allows four hosts
    (`shared/pictures.ts`): `upload.wikimedia.org`, `thumb.wikimedia.org`, `raw.githubusercontent.com`
    and `shared.akamai.steamstatic.com`. `credit` is optional, and expected for Wikimedia Commons;
  - `tmdb`, the number of a film at TMDB, for its poster. Without
    [a key](install.md#film-posters), the question does not exist.
- A `picture` must not show its answer in writing, whole or in part (sign, poster, inscription), unless
  its `effect` is `brand`: take the question out in each language, and put its `id` in `skip`. To check one, run a text
  recognition on an enlarged copy, then look at it, enlarged where there may be a sign: it misses the small ones.
  Checked so, on 2027-01-02: every picture of Wikimedia in our packs, except the `brand` logos.
- `effect`: `silhouette` needs a picture with a transparent background; `brand` is for a logo, which often holds
  its name: it gets clearer, but is never clear before the reveal.
- `wrong` in `audio` holds "Artist – Title" labels for a song. When it is absent, the app
  [takes them](round-types.md#music-blind-test) from the other tracks of the same theme.
- `typed`: `false` when the question cannot be answered without seeing its choices.
- `tolerance` is the gap, in the unit, worth full points. Default: 5 % of the answer. A date needs
  its own, for example 2 (years), because 5 % of 1789 is 89 years.
- `unit` follows the number on every screen; a year has none.
- `fits` and `intruder` must be six different labels. The text is a statement or a category ("Pays d'Afrique").
- Questions of `pair` with the same `theme` and the same `subtheme` make a *group*: the same `options`, in
  the same order, at least 8 questions, 12 at most. A group is played alone in its round.
- `steps` of a `chain` are very easy, each with a single short answer. The easy game asks the first five,
  the normal one six. The `difficulty` is not used, nor is that of `pair`: 1 and any level will do.
- `items` must have five different labels and values, shown at the reveal.

```json
{
  "id": "geo-0042",
  "type": "choice",
  "theme": "geography",
  "difficulty": 2,
  "text": "Quel fleuve traverse Budapest ?",
  "answer": "Danube",
  "accept": ["Duna"],
  "wrong": ["Rhin", "Elbe", "Oder"],
  "explanation": "Il sépare les anciennes villes de Buda et de Pest.",
  "status": "unverified"
}
```

## Writing a what happens next question

No import writes them: each one comes from somebody who watched the video.

1. Choose a scene that many people know, or that is clear without its film. The video must be on an official
   channel, and allow other sites to play it: YouTube lets its owner forbid it, and the game then replaces the
   question. Some videos are blocked in some countries.
2. Note three instants, in seconds of the video, decimals allowed:
   - `start`, where the scene begins;
   - `cut`, where it stops, 8 to 45 seconds later: just **before** the strong moment. The player can stop a
     quarter of a second late: nothing of the answer may be seen or heard by then;
   - `end`, where the sequel stops, 2 to 30 seconds after `cut`, and a few seconds before the end of the video,
     where YouTube proposes others.
3. Ask what happens after `cut`, in a sentence that gives nothing away. The `answer` is clearly seen or heard
   between `cut` and `end`; the three `wrong` are plausible, or funny, and do not happen there.
4. Watch the scene again, from `start` to `end`, before setting the `status`.

The name of the film goes in the `explanation`, shown with the answer. The fields, with a made-up video
identifier:

```json
{
  "id": "next-0001",
  "type": "witness",
  "theme": "screen",
  "difficulty": 2,
  "text": "Le héros ouvre enfin le coffre : que trouve-t-il ?",
  "youtube": "XXXXXXXXXXX",
  "start": 42,
  "cut": 61.5,
  "end": 73,
  "answer": "Un autre coffre, plus petit",
  "wrong": ["De l'or", "Rien du tout", "Un chat qui dort"],
  "explanation": "Le Trésor du film : il y a sept coffres, l'un dans l'autre.",
  "status": "validated"
}
```

## A folder of music

Sound files simply put in a folder become questions, on the server (the `music` folder of the data
folder, or that of the `MUSIC_DIR` variable; with Docker Compose it is `my-music`) as on the
computer of the admin. The name of a folder, at any depth, says what is asked:

| Folder | Theme | Name of the files |
| --- | --- | --- |
| `songs`, `chansons`, `musique`, or any other | Music | `Artist - Title.mp3` |
| `films`, `movies`, `series` | Films and series | `Film - Anything.mp3` or `Film.mp3` |
| `games`, `jeux`, `jeux-video` | Video games | `Game - Anything.mp3` or `Game.mp3` |
| `anthems`, `hymnes` | Geography | `Country - Anything.mp3` or `Country.mp3` |
| `pubs`, `publicites`, `adverts`, `ads` | Adverts | `Brand - Anything.mp3` or `Brand.mp3` |

- The formats are those that the browser of the main screen plays: `mp3`, `m4a`, `aac`, `ogg`,
  `oga`, `opus`, `flac`, `wav`.
- The number of the track at the start (`01 - Queen - Innuendo.mp3`) and what is between brackets at
  the end are left out. A song needs a hyphen between spaces in its name: without it, the file is
  ignored, and counted as such.
- On the computer of the admin, 500 files at most are used, drawn at random. On the server, the
  folder is read at startup.
- A title that a pack knows too, such as `The Elder Scrolls V Skyrim - Dragonborn.mp3`, also accepts
  the other names of that pack: "Skyrim".

[music.md](music.md) says where to find music, and which command cuts the excerpts. Videos and
pictures have their folders too, with other names: see [own-media.md](own-media.md).

## Themes

The first themes are: general knowledge, video games, films and series, geek culture, music,
history, geography, science and mathematics, animals, nature, biology, astronomy, food, literature and
comics, technology, myths and legends, conspiracy theories, celebrities, sport, Pokémon, Warhammer, the 1990s,
the 2000s, adverts. They are a data file with a French and an English label; adding a theme needs no code.

A theme can declare `subthemes`, which the setup offers from 20 questions on
([rules](spec.md#sub-themes)):

```json
{
  "id": "screen",
  "fr": "Films et séries",
  "en": "Films and series",
  "subthemes": [
    { "id": "star-wars", "fr": "Star Wars", "en": "Star Wars", "from": ["Star Wars", "Héros de « Star Wars »"] },
    { "id": "directors", "fr": "Réalisateurs", "en": "Directors", "from": ["wd-director"] }
  ]
}
```

- `from` lists what belongs to the sub-theme: texts of `subtheme`, compared whatever their capitals,
  accents and punctuation, or `wd-` and the name of a template of the `wikidata` pack.
- The `subtheme` of a `pair` question names its group: it belongs to no sub-theme.
- An `id` is unique in its theme, and never `rest`. When two sub-themes name the same text, the first one
  has it.
