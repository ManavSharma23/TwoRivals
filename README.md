# TwoRivals

> Zero-login, instant-play 1v1 multiplayer game arena — battle friends via Quick Match or Private Room codes, or challenge **AtlasBot** AI across Quick Matches and tactical Bo1 / Bo3 / Bo5 Veto & Ban Draft series.

**[Live Demo](https://your-live-url.onrender.com)**

---

## Games Included (10)

| Game | Highlights |
| --- | --- |
| **Clash of Pantheons** | 54 Mythic Deities, 14 single-use Relics, 6-class `+8` wheel, +18 Demolition trait picks & Sudden Death |
| **Blitz Chess (2+1)** | 2-minute blitz with 1s increment, custom ~1800 Elo 0x88 alpha-beta engine (`AtlasBot`), move history navigation (`←`/`→`) & captured SVG piece tray |
| **Wordle Race** | Live 1v1 5-letter speed race with color-only opponent Race Radar, `Reveal 1 letter (-15s)` hint, High Contrast & Hard Mode |
| **Rock Paper Scissors** | Simultaneous lock-in, synchronized `3-2-1` reveal clash & tie replays |
| **Connect 4** | Classic & Pop-Out variants on a 7×6 gravity disc grid |
| **Dots & Boxes** | 4×4 tactical line capture with bonus turns on box close |
| **Greed Dice** | Push-your-luck race to 50 with round chaos modifiers |
| **Matching Fruit** | Fast 4×4 memory grid showdown |
| **Mini Battleship** | 6×6 naval grid with ship placement, Sonar & 3-tile Salvo strike |
| **Tic-Tac-Toe** | Classic & Fading (3-max marks) variants with instant draw replay |

---

## Tech Stack

Monorepo managed with npm workspaces (`client/`, `server/`, `shared/`):

- **Frontend (`client/`):** React, TypeScript, Tailwind CSS, Framer Motion, Vite, Lucide Icons, `chess.js`, Web Audio API sound engine
- **Backend (`server/`):** Node.js (`>=20`), Express, Socket.IO, Helmet, Zod, custom Chess AI (`0x88` bit-boardless search with transposition table & quiescence)
- **Shared (`shared/`):** Shared game schemas, types, word dictionary, and Clash of Pantheons card/relic definitions

---

## Local Development

```bash
# 1. Install dependencies across workspaces
npm install

# 2. Start live development (shared watch + server on :3001 + Vite client on :5173)
npm run dev
```

Open **`http://localhost:5173/`** in your browser.

### Scripts

- **`npm run dev`** — Runs `shared` watch, backend (`tsx watch` on port `3001`), and frontend Vite HMR (`5173`) together
- **`npm run typecheck`** — Runs `tsc --noEmit` across `shared`, `server`, and `client`
- **`npm test`** — Runs the Vitest server test suite
- **`npm run build`** — Cleanly builds `shared` → `client` (`vite build`) → `server` (`tsc`)
- **`npm start`** — Runs the compiled production server (`NODE_ENV=production node server/dist/index.js`)

---

## Free Deployment on Render

TwoRivals ships with a ready-to-deploy [`render.yaml`](./render.yaml) Blueprint configured for Render's Free Web Service tier (`512 MB` RAM, `/health` probe, static SPA + WebSocket serving from a single Node service):

1. **Push to GitHub** and sign in to [Render](https://render.com).
2. Click **New + → Blueprint**, connect your repository, and let Render read `render.yaml` (`npm install && npm run build`, `npm start`, `NODE_ENV=production`, auto-generated `SESSION_SECRET`).
3. **Update your domain URLs:** Once Render assigns `https://<your-app>.onrender.com`, update the placeholder URL in [`client/public/sitemap.xml`](./client/public/sitemap.xml) and the **Live Demo** link at the top of this README.
