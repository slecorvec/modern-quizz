# Installing

The application is one container and one data volume. It needs an HTTPS address that the
phones can reach: without HTTPS, everything works except keeping the screens awake.

## With Docker Compose

1. Copy [`compose.yaml`](../compose.yaml) to the server, with empty `my-packs` and
   `my-music` folders and a `.env` file next to it:

   ```sh
   PUBLIC_URL=https://quiz.example.org
   ```

2. Start it:

   ```sh
   docker compose up -d
   ```

   From a clone of the repository, `docker compose up -d --build` builds the image instead of
   downloading it.

3. Point the HTTPS reverse proxy at `127.0.0.1:8080`. It must let WebSockets through on `/ws`.
   With [Caddy](https://caddyserver.com), nothing else is needed:

   ```text
   quiz.example.org {
     reverse_proxy 127.0.0.1:8080
   }
   ```

   With nginx:

   ```nginx
   location / {
     proxy_pass http://127.0.0.1:8080;
     proxy_http_version 1.1;
     proxy_set_header Host $host;
     proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
     proxy_set_header Upgrade $http_upgrade;
     proxy_set_header Connection "upgrade";
     proxy_read_timeout 1h;
   }
   ```

4. Open `https://quiz.example.org` on the computer connected to the big screen, and create a game.

There is no password: anyone who reaches the address can create a game, and is the admin of that game
only. The server [limits](spec.md#10-privacy-and-safety) the games and the connections. To keep the
site to yourself, protect it in the reverse proxy.

## Behind Traefik, with no way out

On a server that holds other services, [`compose.traefik.yaml`](../compose.traefik.yaml) locks the
application up: only Traefik reaches it, and it reaches only Traefik, not the Internet, nor the
server, nor the machines around it. It also limits the requests of each address, and keeps the
cookies of the domain away from it, such as the session of a single sign-on. It takes Docker 28 or
later, and Traefik in a container of the same server.

1. Copy both files, with empty `my-packs` and `my-music` folders and this `.env` next to them:

   ```sh
   QUIZ_HOST=quiz.example.org
   TRAEFIK_ENTRYPOINT=websecure
   COMPOSE_FILE=compose.yaml:compose.traefik.yaml
   ```

   `TRAEFIK_ENTRYPOINT` is the name of the HTTPS entry point of your Traefik.

2. Start it, then connect Traefik to its network, without a restart:

   ```sh
   docker compose up -d
   docker network connect quiz traefik
   ```

   Declare the `quiz` network, as `external`, in the Compose file of Traefik too: otherwise the
   connection is lost the next time that container is recreated.

If another proxy stands in front of Traefik, every phone has the address of that proxy, and shares
its limits: tell Traefik to trust it (`forwardedHeaders.trustedIPs`), set the `depth`, and set
`PROXIES=2` in the `.env` file.

## Settings

| Variable | Default | Role |
| --- | --- | --- |
| `PUBLIC_URL` | address of the main screen | Address written in the QR code. |
| `PACKS_DIR` | none | One more folder of [question packs](pack-format.md). Compose sets it. |
| `MUSIC_DIR` | `music` in the data folder | Folder of [music](music.md) for the blind test. Compose sets it. |
| `TMDB_KEY` | none | Key of TMDB, for the [film posters](#film-posters). Without it, there are no questions on posters. |
| `KEEP_DAYS` | `30` | Days before a game nobody touches any more is deleted. |
| `LOG_LEVEL` | `info` | What the [journal of the games](#journal-of-the-games) holds: `off`, `info` or `debug`. |
| `PROXIES` | `1` | Reverse proxies between the phones and the server. `0` without any: the address given by the visitor is then ignored. |

The port on the server is changed in `compose.yaml`. Without Docker, `PORT` sets it.

An update keeps the games under way, except those created before version 1.2 of the
[specification](spec.md), when a password made the admin: finish them first.

## Your own questions

Put your packs, one folder each ([format](pack-format.md)), in the `my-packs` folder next to
`compose.yaml`, then `docker compose restart`. The log says which questions were left out, and why.

## Your own music

Put the files of the blind test in the `my-music` folder next to `compose.yaml`, under
[names that say what they are](pack-format.md#a-folder-of-music), then `docker compose restart`.
[music.md](music.md) says where to find them, and how to do with or without Deezer.

## Without YouTube

The rounds *film clips*, *year of a song* and *what happens next* play videos of YouTube, in the browser of
the main screen, which then needs to reach it and trusts its script ([privacy](spec.md#10-privacy-and-safety)).
Switch their packs off at setup for one game. To remove
them for good, delete `packs/youtube-films`, `packs/youtube-years` and `packs/youtube-next`, and
build the image again, or hide them from the image in `compose.yaml`:

```yaml
    volumes:
      - ./empty:/app/packs/youtube-films:ro
      - ./empty:/app/packs/youtube-years:ro
      - ./empty:/app/packs/youtube-next:ro
```

The log says that these packs were left out, and nothing else changes.

## Film posters

The hidden pictures can be film posters. They come from [TMDB](https://www.themoviedb.org), which asks
for a key. It is free for a use that earns nothing:

1. Create an account on the site, then open *Settings*, *API*, and ask for a key as a developer. The
   form asks what it is for: a private quiz.
2. Copy either the *API key* or the *API read access token*: both work.
3. Put it in the `.env` file next to `compose.yaml`, readable by you alone (`chmod 600 .env`), on a
   line `TMDB_KEY=…`, then `docker compose up -d`.

The server sends the key to TMDB only: it is in no journal and on no screen. The browser of the main
screen then loads the poster from `image.tmdb.org`. The sentence that TMDB asks for appears at the bottom
of the setup page.

The server needs a way out to `api.themoviedb.org`. The one of `compose.traefik.yaml` has none, on
purpose: leave the key out there, or give it a network with a way out.

## The mystery star without a way out

The server itself fetches the picture of the *mystery star* from `upload.wikimedia.org`. The one of
`compose.traefik.yaml` cannot, on purpose: after three failures the game goes on without a star. There,
use pictures of your own in the `media` folder of a pack (`my-packs`), or leave the setting off.

## Data

The volume `/data` holds:

- `quiz.sqlite`: running games, flagged questions and success rates. A restart in the middle of
  a game keeps the scores and pauses the game.
- `logs/`: the [journal](#journal-of-the-games) of each game, deleted after `KEEP_DAYS`.
- `packs/`: your own packs, one folder each ([format](pack-format.md)), read at startup.
- `rules.json`, optional: the values to change among those of
  [`shared/rules.json`](../shared/rules.json), for example
  `{ "phases": { "reveal": 15 } }`, read at startup.

The review file, with the flagged questions, what was answered to them and the success rates, comes out of it
with:

```sh
docker compose exec -T quiz node server/review.ts > review.json
```

With a folder of the server instead of a named volume, give it to the user of the container:
`chown -R 1000:1000 <folder>`.

## Journal of the games

Everything that happens in a game is written in a file of its own: who joined, the questions, who
answered what and when, the points, the actions, the commands of the admin
([details](spec.md#journal)). List the games, then print the last one that had a code:

```sh
docker compose exec -T quiz node server/timeline.ts
docker compose exec -T quiz node server/timeline.ts ABCD
```

The questions flagged in these games, the most flagged first, with who did it and what they had answered:

```sh
docker compose exec -T quiz node server/timeline.ts --flags
```

Without Docker: `npm run journal`, `npm run journal -- --flags`, then `npm run journal -- ABCD`. The
times are those of the server's time zone: UTC in the container, unless its `TZ` variable says otherwise.

The files are `logs/<date>-<code>-<number>.jsonl` in the data folder, with one JSON object per line, for
`jq` and the like. `LOG_LEVEL=debug` in the `.env` file adds the connections and the phases, to
understand a network problem; `off` writes nothing.

`docker compose logs -f` follows the main steps of the games live, without any nickname or answer: Docker
keeps them for longer than `KEEP_DAYS`.
