<div align="center">

# Nexus Portal

**One calm page for everything your home server runs.**

![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-16-4169E1?logo=postgresql&logoColor=white)

<a href="docs/demo/nexus-portal.mp4"><img src="docs/demo/nexus-portal.webp" alt="Nexus Portal in action: the robot waves, Ctrl K finds a film, a light is switched on, containers update, a service goes down and comes back" width="100%"></a>

[Watch the demo in full quality](docs/demo/nexus-portal.mp4) · [Quick start](#quick-start) · [Documentation](docs/README.md)

</div>

Nexus Portal is a self-hosted home page. It opens your apps, watches your
services and containers, and shows your home next to them. The interface is in
French; the documentation is in English. The home lab in these pictures is made
up.

## The state of things, in one sentence

The page opens on what matters: everything works, or which service doesn't
answer. Processor, memory and disk sit underneath, then your apps with their
live line: what is playing, what is downloading, what is due today.

<img src="docs/screenshots/home.webp" alt="Home page: everything works, Nexy waves" width="100%">

### Nexy, the robot that shows how your server is doing

Nexy follows your pointer, enjoys being stroked and keeps itself busy. It also
means something: its collar turns red when a service is down, a light on its
chest is an update waiting, dust on its shell is disk space to reclaim. Click it
for the details, its journal and its goals.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/outage.webp" alt="A service is down: the page names it and the robot's collar turns red"></td>
<td width="50%"><img src="docs/screenshots/robot.webp" alt="The robot's sheet: services, updates, cleanup, load, time without outage"></td>
</tr>
</table>

## A quick tour

<table>
<tr>
<td width="50%" valign="top">

### <kbd>Ctrl</kbd>+<kbd>K</kbd> finds it
Apps, pages, container actions, files in Nextcloud and kDrive, film requests on
Jellyseerr, web results.

<img src="docs/screenshots/palette.webp" alt="Command palette with a film to request, a file and a web result">

</td>
<td width="50%" valign="top">

### Right-click does the rest
Open, copy, SSH, restart the container, read its logs, write a comment, delete
(and undo).

<img src="docs/screenshots/menu.webp" alt="Right-click menu on a service">

</td>
</tr>
</table>

### Your home, next to your apps

Home Assistant widgets: a value with its 24 h curve, rooms, doors and presences,
lights with brightness and colour, scripts.

<img src="docs/screenshots/maison.webp" alt="Maison page with Home Assistant widgets" width="100%">

### Your server, under control

Processor, memory and disk, image updates with rollback, Docker cleanup,
start / stop / restart, and a history of every action.

<img src="docs/screenshots/system.webp" alt="Système page with container updates and cleanup" width="100%">

<table>
<tr>
<td width="72%" valign="top">

### Dark when you want it
One click, or the setting of your device.

<img src="docs/screenshots/dark.webp" alt="Home page in dark mode">

</td>
<td width="28%" valign="top">

### In your pocket
Installs as an app.

<img src="docs/screenshots/mobile.webp" alt="Nexus Portal on a phone">

</td>
</tr>
</table>

These pictures show the *Clair* style. A new installation starts with
*Standard*: pick *Clair* in Administration → Thème.

## Features

**Home page**
- Links grouped in folders (sidebar tree, drag and drop), several display styles
  (cards, list, icons, bento, text), favourites dock, recent links.
- Hover cards: site preview for external links; live data, uptime, container
  load and last action for your services.
- Right-click menu on tiles and sidebar links, with comments and one-click
  delete you can undo.
- GitHub repositories shown by repository and owner (with their avatar), in
  their own folder.
- Link check (on demand and daily): fills missing icons and descriptions,
  cleans address-only names, flags dead links.
- Status bar: services online, CPU / RAM / disk, weather — or your own Home
  Assistant sensors in its place.
- Health checks every 30 s with uptime history; outages and recoveries show in a
  "Dynamic Island" style notification; slow services say « lent ».
- Docker label discovery: containers labelled `nexus.name` / `nexus.url` get a
  tile automatically.
- Light and dark, nine other styles and a style studio to make your own; lite
  mode for slower devices.

**Command palette (Ctrl K)**
- Links, folders, pages and actions (restart a container, SSH, theme…).
- Files from Nextcloud and kDrive, Jellyseerr requests (Enter twice to request a
  film or a series), web results through SearXNG.

**System**
- Host and per-container CPU / RAM, start / stop / restart.
- Image updates (pull + recreate, compose dependencies first, rollback on
  failure) and Docker cleanup.
- Action history: links, containers, updates, cleanups, Home Assistant
  commands, Nextcloud actions, Jellyseerr requests — deleted links can be
  restored from it.

**Integrations** (Admin → Intégrations; credentials stay on the server)

| Service | What you get |
| --- | --- |
| qBittorrent | Speeds, torrents in progress on its tile |
| Jellyfin | Who is watching what |
| Sonarr / Radarr | Today's releases, queue |
| Jellyseerr | Pending requests; search and request from Ctrl K |
| Nextcloud | Free space, activity, pending upgrade alert; files in Ctrl K; a few `occ` maintenance actions |
| kDrive (Infomaniak) | Free space; files in Ctrl K |
| Home Assistant | Sensors page, widgets (value + 24 h curve, rooms, states, controls incl. light colours), status bar readout |

**Files** — Nextcloud and kDrive side by side: a tree in the sidebar and a full
page with breadcrumb, sorting, search anywhere, new folders and uploads (drag and
drop, or the camera / photo library on a phone; 100 MB per file).

## Quick start

Requirements: Docker with Compose.

```bash
git clone <this repository> nexus-portal && cd nexus-portal
cp .env.example .env                  # set DB_PASSWORD at least
cp backend/.env.example backend/.env  # optional: OpenWeather key
docker compose up -d --build
```

Then open `http://<server>` (nginx, port 80). The backend runs its database
migrations on start; a few example links are created the first time.

Ports used by default: 80 / 443 (nginx), 2443 (frontend, directly), 5010
(backend API), 5011 (Postgres). Change them in `docker-compose.yml` if needed.

## Configuration

| Variable (`.env`) | Purpose |
| --- | --- |
| `DB_PASSWORD` | Postgres password |
| `ALLOWED_HOSTS` | Public host names the dev server answers to (`./front.sh dev` only, e.g. `.example.com`) |
| `CORS_ORIGINS` | The same addresses with their scheme, for API calls (e.g. `https://portal.example.com`) |
| `SEARXNG_URL` | SearXNG for web search in Ctrl K (optional) |
| `JELLYFIN_URL`, `JELLYFIN_API_KEY` | Legacy Jellyfin statistics routes (optional) |
| `OPENWEATHER_API_KEY` (`backend/.env`) | Weather in the status bar |

Everything else (integrations, your name for the greeting, SSH target, theme)
is set from the Admin page.

**Integration tips**
- Use LAN addresses (`http://192.168.1.10:8096`): a public subdomain behind an
  access proxy (Cloudflare Access, Authelia…) answers API calls with its login
  page.
- Nextcloud: create an app password (Personal settings → Security). For the
  server figures, set a token for the serverinfo app:
  `occ config:app:set serverinfo token --value <token>`.
- kDrive: create an API token with the *drive* scope in the Infomaniak Manager;
  the drive number is the one after `/drive/` in its web address. Nothing can
  be added at the drive's root, only inside its folders (e.g. *Private*).
- SearXNG: add `json` to `search.formats` in its `settings.yml`, and let the
  backend reach it (same Docker network, see the commented `networks` block in
  `docker-compose.yml`).
- Uploads above 100 MB are refused (Cloudflare's free-plan limit per request);
  raise `MAX_UPLOAD` in `backend/src/routes/integrations.ts` and
  `lib/storage.ts`, and `client_max_body_size` in `nginx.conf`, if you don't go
  through such a proxy.

## Security

- **There is no login.** The portal is meant for a trusted network or to sit
  behind an authenticating proxy (Cloudflare Access, Authelia, Authentik…).
  Do not expose it to the internet as is.
- The backend mounts the Docker socket (`/var/run/docker.sock`) to show,
  restart and update containers: whoever can use the portal can control your
  containers.
- Integration secrets are stored in Postgres and never sent to the browser.

## Development

The frontend is React + Vite + Tailwind CSS 4 (`App.tsx`, `pages/`,
`components/`, `styles/`); the backend is Express + Knex + Postgres
(`backend/src/routes`, `backend/src/services`, `backend/src/migrations`).

```bash
npm install && npm run dev                      # frontend on :3000
cd backend && npm install && npm run dev        # API on :5000 (needs Postgres)
```

In Docker the frontend is a production build served by nginx. After changing its
code, `./front.sh` rebuilds it and puts it online; `./front.sh dev` swaps in
Vite's dev server with the sources mounted (changes apply live), `./front.sh`
goes back. The backend is compiled on start, so restart it after changing its
code: `docker compose up -d --build backend`.

`backup-portail.sh` / `restore-portail.sh` dump and restore the portal's
database into `backups/` next to them.
