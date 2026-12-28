# Installing

The application is one container and one data volume. It needs an HTTPS address that the
phones can reach: without HTTPS, everything works except keeping the screens awake.

## With Docker Compose

1. Copy [`compose.yaml`](../compose.yaml) to the server, with a `.env` file next to it:

   ```sh
   ADMIN_SECRET=a-long-password-for-the-hosts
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

4. Open `https://quiz.example.org/admin` on the computer connected to the big screen.

## Settings

| Variable | Default | Role |
| --- | --- | --- |
| `ADMIN_SECRET` | required | Password of the hosts, 8 characters or more. |
| `PUBLIC_URL` | address of the main screen | Address written in the QR code. |
| `KEEP_DAYS` | `30` | Days before a game nobody touches any more is deleted. |

The port on the server is changed in `compose.yaml`. Without Docker, `PORT` sets it.

## Data

The volume `/data` holds:

- `quiz.sqlite`: running games, flagged questions and success rates. A restart in the middle of
  a game keeps the scores and pauses the game.
- `packs/`: your own packs, one folder each ([format](pack-format.md)), read at startup.
- `rules.json`, optional: the values to change among those of
  [`shared/rules.json`](../shared/rules.json), for example
  `{ "phases": { "reveal": 15 } }`, read at startup.

With a folder of the server instead of a named volume, give it to the user of the container:
`chown -R 1000:1000 <folder>`.
