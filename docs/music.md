# Music of the blind test

No sound file is in this repository. The app takes its music from three places, which can be mixed:

| Source | What it takes | What to know |
| --- | --- | --- |
| Pack *Deezer (en ligne)* | Nothing to prepare: about 200 titles in English, 280 in French | The main screen needs the Internet. The [terms of Deezer](https://www.deezer.com/legal/cgu) reserve its excerpts for its own widget |
| A folder on the server | Files in `my-music`, or a pack with its own `media` folder | Anyone who can create a game on the server hears them: prefer excerpts |
| A folder on the computer of the admin | *My music is on this computer* at setup, then the choice of the folder on the main screen | The files never leave that computer. After a reload, the folder has to be chosen again |

## Without Deezer

The pack *Retrouve le jeu vidéo* (`which-game`) also plays its excerpts: do the same with it. Switch the
pack off at setup for one game. To remove it for good, delete `packs/deezer` and build
the image again, or hide it from the image in `compose.yaml`:

```yaml
    volumes:
      - ./empty:/app/packs/deezer:ro
```

An empty folder has no `pack.json`: the log says that this pack was left out, and nothing else
changes.

## From music you own

The command below looks for the titles of the online blind test in a folder of music (Navidrome,
Jellyfin, Plex, ripped CDs…), from the tags of the files. It cuts an excerpt of 30 seconds of each
one, at an even volume, into `my-music`. The library is only read.

It takes Node 26 and [ffmpeg](https://ffmpeg.org), on any computer that sees the files:

```sh
git clone https://github.com/slecorvec/modern-quizz && cd modern-quizz
npm run music -- library /path/to/music
```

Or with Docker alone, from the clone:

```sh
docker run --rm -v "$PWD:/app" -v /path/to/music:/music:ro -w /app node:26-alpine \
  sh -c "apk add --no-cache ffmpeg && node tools/music.ts library /music"
```

- `--out <folder>`: somewhere else than `my-music`.
- `--lang en`: the English titles of films, and no song known in France only.
- `--all`: every other song of the library too, by its tags.
- `my-music/missing.txt` then lists the titles that were not found.

An excerpt already there is kept: the command can be run again after each addition. To cut one
elsewhere, make it by hand under the same name:

```sh
ffmpeg -ss 62 -t 30 -i song.flac -b:a 128k "my-music/songs/Artist - Title.mp3"
```

## National anthems

```sh
npm run music -- anthems
```

This makes a pack in `my-packs/anthems`, in both languages, from the recordings of Wikimedia Commons
that are in the public domain or under CC BY or CC BY-SA. Their authors are in its `CREDITS.txt`.
The question goes to the theme *geography*. It takes about a quarter of an hour, on purpose: one
request at a time. With Docker Compose, restart the application afterwards.

## Adverts

*Which brand?* is asked from a folder named `pubs` (or `publicites`, `adverts`, `ads`): in `my-music` on the server, or in the folder
chosen on the main screen. One file per advert, named after the brand; what follows the hyphen is only for you:

```text
my-music/pubs/Brand.mp3
my-music/pubs/Other Brand - The slogan.mp3
```

- Four different brands at least: the wrong choices are the other brands of the folder. With fewer, the theme is not played.
- Only the first 15 seconds are heard. An advert often says its brand: cut the file before that.
- The sound of a video that you have, from its 3rd second and for 12 seconds:

  ```sh
  ffmpeg -ss 3 -t 12 -i advert.mp4 -vn -af loudnorm=I=-16:TP=-1.5 -b:a 128k "my-music/pubs/Brand.mp3"
  ```

- The music, the voices and the pictures of an advert belong to their authors and to the brand. The repository ships none:
  keep yours at home, among family, and out of a public server.

In the setup, the theme is called *Publicités* (*Adverts*). It is there when the server has some, or once *Ma musique est sur
cet ordinateur* is ticked. Its questions are mixed with the other themes of the blind test; tick *Une manche = un seul
thème* (*One round = one theme*) for whole rounds of adverts.

## To complete the list

| Source | Good for | Terms |
| --- | --- | --- |
| Your CDs, ripped with [abcde](https://abcde.einval.com) or [Exact Audio Copy](https://www.exactaudiocopy.de) | Everything | Private copy |
| [Qobuz](https://www.qobuz.com), [Bandcamp](https://bandcamp.com), iTunes Store | Songs, soundtracks, video games | Bought as files, without DRM |
| [Wikimedia Commons](https://commons.wikimedia.org), [Musopen](https://musopen.org) | Anthems, classical music | Free licences |

Music from YouTube, Spotify or Deezer cannot be downloaded: their terms forbid it. A game open to
the public needs the agreement of the rights holders (in France, SACEM and SPRE), whatever the
source.

## On the server

With Docker Compose, put the excerpts in `my-music`, next to `compose.yaml`, and uncomment its line
there. Then:

```sh
docker compose up -d     # the first time
docker compose restart   # after another change
```

The log names the files that were left out. Five hundred excerpts take about 250 MB.

`MUSIC_DIR` can also be a folder elsewhere, or on a NAS, whose access is
[up to the administrator](own-media.md#a-folder-elsewhere-or-on-the-network).
