# Your own media

Some questions play or show something that this repository may not hold: songs, scenes of films,
film posters, pictures of video games. By default the main screen takes them online, from Deezer,
YouTube, TMDB, Steam and the like. Files of yours, in folders of the server, can take their place:

| Folder | Variable | With Docker Compose | What it holds |
| --- | --- | --- | --- |
| Music | `MUSIC_DIR` | `my-music` | Sounds, named after what they are: see [music.md](music.md) |
| Videos | `VIDEOS_DIR` | `my-videos` | One file per question of a round of clips |
| Pictures | `PICTURES_DIR` | `my-pictures` | One file per question with a picture online |

With Docker Compose, each one is optional: uncomment its line in `compose.yaml`. The setup then has
a button, *My media are on the server*, that switches them all on or off.

They are read at startup: restart the application after a change, **between two games**. A game
under way loses the questions that have just moved to *My videos* or *My pictures*, and may end
early. Git ignores the folders.

**What you put there is up to you**, its rights included. Anyone who can create a game on the server
can get these files, whole: keep them short, and the server out of reach of the public, or ask the
rights holders.

## Videos and pictures

A file has the identifier of its question as its name, at any depth of the folder:

```text
my-videos/yt-ByXuk9QqQkk.mp4        the question yt-ByXuk9QqQkk of the pack youtube-films
my-pictures/steam-70-screenshot.jpg the question steam-70-screenshot of the pack which-game
```

- Videos are `mp4`, `m4v` or `webm`; pictures, `jpg`, `jpeg`, `png` or `webp`. The browser of the
  main screen must be able to play them: H.264 and AAC in an `mp4` work everywhere.
- The question leaves its pack for *My videos* or *My pictures*, in every language. Nothing of it is
  asked online any more. To play without YouTube at all, switch its packs off at setup and keep *My
  videos*. A round of *film clips* then needs at least four films.
- A video holds **the excerpt alone**, from its first second. For *what happens next*, it starts
  with the scene and goes on to the end of the sequel. Longer than a minute, the excerpt of the two
  other kinds is taken at 30 % of it.
- A poster no longer needs a key of TMDB.
- The log counts the files that match no question, and names one.

A question of your own, rather than one of the repository, goes in a [pack](pack-format.md) with its
`media` folder.

## Filling the folders

It takes a clone of the repository and Node 26. Files already there are kept, so that the commands
can be run again. What was not found is listed in `missing.txt`, with the name that each file must
have.

```sh
npm run media -- films /path/to/films   # needs ffmpeg; into my-videos
npm run media -- pictures               # into my-pictures
```

- `films` looks for the titles of *film clips* in a library of films, from the names of the files
  and of their folders (`Alien (1979).mkv`), and cuts 30 seconds at 30 % of each one. The library is
  only read. The name of a folder only counts when it holds a single video. Two films of the same
  title are not told apart: watch the excerpts once. To choose another scene, cut it by hand under
  the same name.
- `pictures` copies the pictures of Steam and PokéAPI, and the film posters when `TMDB_KEY` is set
  (`--lang en`: the English ones), one a second. Those of Wikimedia are free and stay online;
  `--all` copies them too. Read the terms of each site first.
- Nothing downloads the videos of YouTube: its terms forbid it. For the year of a song and *what
  happens next*, the files are yours to make, from what you own.

```sh
ffmpeg -ss 1:02:10 -t 30 -i film.mkv -map 0:v:0 -map 0:a:0 -vf scale=1280:-2 -pix_fmt yuv420p \
  -c:v libx264 -c:a aac -ac 2 -movflags +faststart my-videos/<identifier>.mp4
```

## A folder elsewhere, or on the network

Each folder can be anywhere the application can read, on the server or on a NAS. **Giving access to
it is up to the administrator of the server**: mounting it, its permissions, and a NAS that is on.
The application mounts nothing. It starts without a folder that it cannot read:

| The folder | What happens |
| --- | --- |
| Was never set up | Nothing: the questions are played online |
| Was named by a variable, and is missing at startup; or cannot be read | The game is played without it. The setup shows a warning and, when no other folder has files, its button is disabled. The log names the folder and says why. Restore the access, then restart the application |
| Is empty | Nothing either. When no folder has files, the button is disabled, without a warning |
| Has a folder inside that cannot be listed | Only the files of that one are missing, and the log names it |
| Disappears while the application runs | Its questions are replaced by others, and the round ends after three failures in a row. While a network folder does not answer, the whole application can freeze |

For a NAS with Docker Compose, mount it on the server first, then give its parent folder to the
container and name the folders inside. The application then starts with the NAS off, and the missing
folders give the warning:

```sh
# /etc/fstab; soft: an error after a while, rather than an endless wait
192.0.2.10:/volume1/quiz /mnt/nas/quiz nfs nolock,soft,ro,nofail,_netdev 0 0
```

```yaml
services:
  quiz:
    environment:
      MUSIC_DIR: /media/quiz/music
      VIDEOS_DIR: /media/quiz/videos
      PICTURES_DIR: /media/quiz/pictures
    volumes:
      # rslave: a mount made later on the server is seen by the container
      - /mnt/nas:/media:ro,rslave
```

An NFS volume declared in `compose.yaml` is simpler, but Docker then refuses to start the container
while the NAS is off: no warning, no game.

The mount is made by the server, not by the container: it also works with
[no way out](install.md#behind-traefik-with-no-way-out).
