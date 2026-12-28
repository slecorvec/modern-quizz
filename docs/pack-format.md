# Pack format

How questions are stored. The principles are in the
[specification](spec.md#9-question-packs); the JSON Schema written with the code is the
reference for machines.

```text
my-pack/
  pack.json            title, author, licence, attribution, version
  questions.fr.json    { "questions": [ ... ] }
  questions.en.json    optional, same identifiers
  media/               optional, shared by all languages
```

Packs of the repository are in `packs/`; the host's own packs go in the `packs` folder
of the data volume and are read at startup. Zipped packs are not read yet: unzip them.

## Common fields

| Field | Required | Content |
| --- | --- | --- |
| `id` | yes | Unique in the pack, never reused: flags refer to it |
| `type` | yes | See below |
| `theme` | yes | A theme identifier |
| `subtheme` | no | Free text |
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
| `choice` | Choose your risk | `answer`, `accept`, `wrong` (three; the first is the decoy with two choices), `typed` (optional) |
| `truefalse` | True or false | `answer` (boolean) |
| `hints` | Four hints | `hints` (four, hardest first), `answer`, `accept` |
| `estimate` | Estimate | `answer` (number above zero), `unit`, `tolerance`, `clue` (optional) |
| `order` | Timeline | `direction` (sentence), `items`: five `label` + `value`, in the right order |
| `audio` | Music blind test | `media`, `start`, `artist`, `title`, `accept` for each, `wrong` (three, optional) |
| `picture` | Hidden picture | `media`, `reveal` (`tiles` or `blur`), `answer`, `accept`, `credit` |
| `clip` | Film clips | `media`, `answer`, `accept`, `wrong` (three), `credit` |

- `accept` lists other right answers (initials, usual name, surname alone, original title).
  Small typing errors are not listed: the [tolerance](round-types.md#typed-answers) covers them.
- `wrong` in `audio` holds "Artist - Title" labels. When it is absent, as for sound files simply
  dropped in a folder, the app takes them from the other tracks.
- `typed`: `false` when the question cannot be answered without seeing its choices.
- `tolerance` is the gap, in the unit, worth full points. Default: 5 % of the answer. A date needs
  its own, for example 2 (years), because 5 % of 1789 is 89 years.
- `items` must have five different values, shown at the reveal.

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

## Themes

The first themes are: general knowledge, video games, films and series, geek culture, music,
history, geography, science and mathematics, food, literature and comics, technology, myths and
legends, celebrities. They are a data file with a French and an English label; adding a theme needs
no code.
