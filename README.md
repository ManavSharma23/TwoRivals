# TwoRivals

> **Real-time, zero-login 1v1 competitive game platform** — match live opponents via Quick Match or 6-character invite links, draft across Bo1 / Bo3 / Bo5 Veto series, or challenge **AtlasBot** AI across 10 strategy, word, puzzle, and card games.

**[Live Deployment (`tworivals.onrender.com`)](https://tworivals.onrender.com/)**

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [System & Match Lifecycle Diagrams](#system--match-lifecycle-diagrams)
- [Games Included (10)](#games-included-10)
- [Complete Tech Stack](#complete-tech-stack)
- [Frontend Architecture (`client/`)](#frontend-architecture-client)
- [Backend Architecture (`server/`)](#backend-architecture-server)
- [Shared Contract Layer (`shared/`)](#shared-contract-layer-shared)
- [Engineering Challenges & How They Were Solved (Q&A)](#engineering-challenges--how-they-were-solved-qa)
- [Repository Structure](#repository-structure)
- [Local Development, Testing & Deployment](#local-development-testing--deployment)

---

## Architecture Overview

TwoRivals is structured as a strict TypeScript monorepo (`client/`, `server/`, `shared/`) managed via npm workspaces. Every game is **server-authoritative**: the Node.js / Express / Socket.IO backend validates every incoming payload with shared **Zod** schemas, resolves hidden information before broadcasting per-player state projections, owns all countdown clocks and matchmaking queues in memory, and serves the compiled Vite React bundle as a single Render Web Service.

---

## System & Match Lifecycle Diagrams

### 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Client SPA (client/) - React 18 + Vite"]
        UI["Lobby / Veto Draft / 10 Game Boards"]
        Motion["Framer Motion + Tailwind CSS"]
        Audio["Web Audio API Synth (soundEngine / draftAudio)"]
        SocketCli["Socket.IO Client + sessionStorage Token"]
    end

    subgraph Shared["Shared Package (shared/)"]
        Schemas["Zod Schemas (ClientEventSchemas)"]
        Types["Shared Types & Game Constants"]
        CardData["54 Deity Cards + 14 Relics + Wordle Dictionary"]
    end

    subgraph Server["Authoritative Server (server/) - Node.js + Express + Socket.IO"]
        Sec["Helmet CSP / CORS / HMAC Sessions / Rate Limiters"]
        Queue["MatchmakingQueue + RoomManager"]
        Orch["MatchOrchestrator (Timers, Draft, Turn Loop)"]
        Engines["10 Game Engines (getPlayerView + applyMove)"]
        AI["AtlasBot (0x88 Alpha-Beta Chess Engine + Heuristics)"]
        Geo["Privacy-Safe Country Resolver + Turnstile Verify"]
    end

    UI --> Motion
    UI --> Audio
    UI <--> SocketCli
    SocketCli <-->|"WebSocket / Polling + Zod Validation"| Sec
    Sec --> Queue
    Queue --> Orch
    Orch --> Engines
    Orch --> AI
    Sec --> Geo
    Shared -.->|"Compile-time & Runtime Contracts"| Client
    Shared -.->|"Compile-time & Runtime Contracts"| Server
```

### 2. Matchmaking, Veto Draft & Disconnect-Forfeit Sequence

```mermaid
sequenceDiagram
    participant A as Player A (Browser)
    participant S as Server (Socket.IO + Orchestrator)
    participant B as Player B / AtlasBot

    A->>S: Connect (HMAC token, nickname, timezone)
    S-->>A: session_init (guestName, signed token, countryFlag)
    A->>S: join_queue or create_room / join_room
    S-->>A: match_found (roomId, opponentCountry, role A)
    S-->>B: match_found (roomId, opponentCountry, role B)

    rect rgb(16, 35, 32)
        note over A,B: Optional Bo1 / Bo3 / Bo5 Veto & Ban Draft
        S-->>A: draft_update (pool, turnActor, deadlineMs)
        A->>S: draft_action (ban or pick gameId)
        S-->>B: draft_update (next turn / selectedGames)
    end

    S-->>A: game_start (projected publicState, deadlineMs)
    S-->>B: game_start (projected publicState, deadlineMs)

    loop Authoritative Turn / Simultaneous Loop
        A->>S: make_move (roomId, move)
        S->>S: Zod validate + TokenBucketLimiter + applyMove
        S-->>A: state_update (getPlayerView role A)
        S-->>B: state_update (getPlayerView role B)
    end

    alt Unexpected Socket Disconnect
        B--xS: TCP/WebSocket drop
        S-->>A: opponent_reconnecting (3s countdown)
        Note over S: 3,000ms reconnectTimers window
        S->>S: orchestrator.cleanup + deleteRoom
        S-->>A: opponent_disconnected (winReason, forfeit victory)
    else Explicit Leave (leave_room)
        B->>S: leave_room
        S->>S: Immediate cleanup (0ms) + deleteRoom
        S-->>A: opponent_disconnected (forfeit victory)
    end
```

### 3. Clash of Pantheons — 7-Step Round Resolution & Clinch Engine

```mermaid
flowchart LR
    Lock["Both Players Lock 1 Deity + 0..1 Relic"] --> S1["1. Aegis Shield Cancel"]
    S1 --> S2["2. Trickster's Mask Trait Flip"]
    S2 --> S3["3. Pandora's Box Stat Swap"]
    S3 --> S4["4. 6-Class Wheel Advantage (+8 / Gungnir / Anubis)"]
    S4 --> S5["5. Relic Stat Modifiers (+12, +14/+10, -12)"]
    S5 --> S6["6. Winner & Pot (+1 + pot, 2x Amrit Kalash)"]
    S6 --> S7{"7. End / Clinch Check"}
    S7 -->|"Margin >= 18"| Demo["Demolition Reward: Winner Picks Next Trait"]
    S7 -->|"Score > Opp + Max Remaining Gain"| Clinch["Mathematical Clinch Auto-Win"]
    S7 -->|"Round 27 Tied"| SD["Sudden Death Round (Fresh Cards)"]
    S7 -->|"Continue"| Next["Next Round + Deal Cards"]
```

### 4. AtlasBot Chess Search Pipeline (`0x88` Engine)

```mermaid
flowchart LR
    FEN["FEN Input"] --> Board["0x88 Board Representation"]
    Board --> ID["Iterative Deepening Search"]
    ID --> AB["Alpha-Beta Pruning + Quiescence Search"]
    AB --> TT["Transposition Table (131,072 Entries)"]
    AB --> Ord["Move Ordering (MVV-LVA, Killer, History)"]
    AB --> Eval["PeSTO Tapered Evaluation (MG / EG Tables)"]
    ID --> Best["Validated Legal Move"]
```

---

## Games Included (10)

| Game | Key Mechanics & Rules | AI / Bot Support | Source Files |
| --- | --- | --- | --- |
| **Clash of Pantheons** | 54 Mythic Deities (`ATK`/`DEF`/`INT`/`PWR`), 14 single-use Relics, 6-class `+8` wheel, 7-step simultaneous resolution, `+18` Demolition trait pick, `amrit_kalash`-aware clinch logic, Sudden Death | Heuristic pick + relic strategy | [`godsTrumpClash.ts`](./server/src/games/godsTrumpClash.ts), [`GodsTrumpClashBoard.tsx`](./client/src/components/games/GodsTrumpClashBoard.tsx), [`gods.ts`](./shared/src/cards/gods.ts), [`relics.ts`](./shared/src/cards/relics.ts) |
| **Blitz Chess (2+1)** | 2-minute base clock + `1s` increment per move, full FIDE legality (`chess.js`), move history traversal (`←`/`→`/`↑`/`↓`), captured SVG piece tray & eval bar | Custom `0x88` alpha-beta search engine (`~1800 Elo`) | [`chess.ts`](./server/src/games/chess.ts), [`chessEngine.ts`](./server/src/bot/chessEngine.ts), [`ChessBoard.tsx`](./client/src/components/games/ChessBoard.tsx) |
| **Wordle Race** | Live 1v1 5-letter speed race against a 2:00 clock, color-only opponent Race Radar (no word leaks), `Reveal 1 letter (-15s)` hint, High Contrast & Hard Mode | Staged Easy / Medium / Hard solver | [`wordleRace.ts`](./server/src/games/wordleRace.ts), [`WordleRaceBoard.tsx`](./client/src/components/games/WordleRaceBoard.tsx), [`wordleWords.ts`](./shared/src/wordleWords.ts) |
| **Mini Battleship** | 6×6 naval grid, interactive ship placement + rotate, Sonar scan & 3-tile Salvo strike mechanics | Target-hunt probability bot | [`miniBattleship.ts`](./server/src/games/miniBattleship.ts), [`MiniBattleshipBoard.tsx`](./client/src/components/games/MiniBattleshipBoard.tsx) |
| **Rock Paper Scissors** | Simultaneous secret lock-in, synchronized `3-2-1` reveal clash, auto-replay on ties, Bo1/Bo3/Bo5 support | Pattern-adaptive bot | [`rps.ts`](./server/src/games/rps.ts), [`RpsBoard.tsx`](./client/src/components/games/RpsBoard.tsx) |
| **Connect 4** | 7×6 gravity disc grid with Classic and Pop-Out variants | Minimax-backed Connect 4 AI | [`connect4.ts`](./server/src/games/connect4.ts), [`connect4Ai.ts`](./server/src/matchmaking/connect4Ai.ts), [`Connect4Board.tsx`](./client/src/components/games/Connect4Board.tsx) |
| **Dots & Boxes** | 4×4 tactical edge capture with chain-bonus extra turns | Lookahead box-chain AI | [`dotsAndBoxes.ts`](./server/src/games/dotsAndBoxes.ts), [`dotsAndBoxesAi.ts`](./server/src/matchmaking/dotsAndBoxesAi.ts), [`DotsAndBoxesBoard.tsx`](./client/src/components/games/DotsAndBoxesBoard.tsx) |
| **Greed Dice** | Push-your-luck race to 50 with round chaos modifiers | Risk-threshold AI | [`greedDice.ts`](./server/src/games/greedDice.ts), [`GreedDiceBoard.tsx`](./client/src/components/games/GreedDiceBoard.tsx) |
| **Matching Fruit** | 4×4 & 6×6 memory grid showdown with pair streaks | Memory-tracking AI | [`matchingFruit.ts`](./server/src/games/matchingFruit.ts), [`MatchingFruitBoard.tsx`](./client/src/components/games/MatchingFruitBoard.tsx) |
| **Tic-Tac-Toe** | Classic and Fading (3-max marks per player) variants with draw auto-replay & keys `1–9` | Minimax optimal bot | [`ticTacToe.ts`](./server/src/games/ticTacToe.ts), [`TicTacToeBoard.tsx`](./client/src/components/games/TicTacToeBoard.tsx) |

---

## Complete Tech Stack

| Layer | Technologies & Libraries | Purpose in TwoRivals |
| --- | --- | --- |
| **Frontend (`client/`)** | **React 18.3**, **TypeScript 5.7**, **Vite 6**, **Tailwind CSS 3.4**, **Framer Motion 15**, **Lucide React**, **`socket.io-client` 4.8**, **`chess.js`**, **Web Audio API**, **`sharp`** (build-time card image optimization) | Reactive UI state, 60fps GPU-composited card/board animations, custom procedural SFX, responsive desktop (`>= 1024px`) & mobile (`< 1024px`) layouts |
| **Backend (`server/`)** | **Node.js (>= 20)**, **Express 4.21**, **Socket.IO 4.8**, **TypeScript 5.7**, **Helmet 8**, **CORS**, **dotenv**, **`tsx`**, **`chess.js`**, **Vitest 2.1** | Authoritative game engines, WebSocket room/draft lifecycle orchestration, security middleware, rate limiting, `0x88` Chess AI, automated unit tests |
| **Shared (`shared/`)** | **TypeScript**, **Zod 3.23** | Single source of truth for runtime Socket.IO event schemas, sanitization helpers, game metadata, Clash cards, and Wordle dictionaries |
| **Infrastructure** | **npm Workspaces**, **Render Blueprint (`render.yaml`)**, **Cloudflare Turnstile (optional)** | Unified Node production server serving `/assets/*` (immutable cache), `index.html` (`no-store`), `/health` probes, and WebSockets on 512 MB Free tier |

---

## Frontend Architecture (`client/`)

- **Root & Session State ([`App.tsx`](./client/src/App.tsx), [`socket.ts`](./client/src/lib/socket.ts), [`playerProfile.ts`](./client/src/lib/playerProfile.ts)):**
  - Manages Socket.IO connection lifecycle (`connecting`, `connected`, `reconnecting`), auto-attaches signed session tokens (`sessionStorage`), client timezone hints, and optional player nicknames (`localStorage`), and parses `?room=CODE` URL parameters to auto-join private invites.
  - Renders full-viewport `createPortal(..., document.body)` overlays for series end and opponent disconnect **Victory by Forfeit** (`🏆 YOU WIN!`) so parent `overflow-hidden` wrappers never clip modals.
- **Unified Arena Shell & Draft Stage ([`GameArena.tsx`](./client/src/components/GameArena.tsx), [`DraftChoreography.tsx`](./client/src/components/DraftChoreography.tsx), [`RivalChatDock.tsx`](./client/src/components/RivalChatDock.tsx)):**
  - Hosts the shared top HUD, live Rival Chat drawer + quick emotes, tutorial toggles, reconnect alert banners, and tactical Bo1/Bo3/Bo5 Ban-Pick Veto board with SVG turn countdown rings.
- **Procedural Sound Engines ([`soundEngine.ts`](./client/src/lib/soundEngine.ts), [`sound.ts`](./client/src/lib/sound.ts), [`draftAudio.ts`](./client/src/lib/draftAudio.ts)):**
  - Zero-asset Web Audio API synthesizers for card flips, relic cut-ins, low-time urgency ticks, RPS countdown chimes, odometer ticks, and victory swells with a global mute toggle.
- **Strict Viewport & Motion Engineering:**
  - Desktop/laptop layouts (`>= 1024px`) lock to single-screen `100dvh` frames without page scrolling; mobile viewports (`360px–390px`) adapt cleanly via `max-lg:` / `min(vw, px)` sizing, `touch-action: manipulation`, and `prefers-reduced-motion` guards while keeping desktop layout unchanged.

---

## Backend Architecture (`server/`)

- **HTTP & WebSocket Server ([`server/src/index.ts`](./server/src/index.ts)):**
  - Configures `trust proxy` for Render HTTPS termination, strict `helmet` CSP headers, origin-checked CORS, `/health` and `/healthz` endpoints returning live `uptime` and `activeRooms`, strict `no-store` headers on `index.html` and `/api/*`, and `SIGTERM`/`SIGINT` graceful shutdown.
  - Wraps every Socket.IO listener in `safeOn` (`try/catch` + async rejection guards) and global `unhandledRejection`/`uncaughtException` handlers so malformed inputs cannot crash the process.
- **Matchmaking, Rooms & Draft Orchestration ([`queue.ts`](./server/src/matchmaking/queue.ts), [`rooms.ts`](./server/src/matchmaking/rooms.ts), [`orchestrator.ts`](./server/src/matchmaking/orchestrator.ts), [`draft.ts`](./server/src/matchmaking/draft.ts)):**
  - Handles simultaneous public queue pairing, bot backfill triggers, 6-character collision-free private rooms (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789` excluding ambiguous chars), and clean runtime timer disposal (`draftTimer`, `gameTimer`, `nextGameTimer`, `botTimer`).
- **Security, Rate Limiting & Privacy ([`session.ts`](./server/src/security/session.ts), [`rateLimit.ts`](./server/src/security/rateLimit.ts), [`turnstile.ts`](./server/src/security/turnstile.ts), [`country.ts`](./server/src/utils/country.ts)):**
  - **HMAC Sessions:** Signs `playerId` tokens with `HMAC-SHA256` (`SESSION_SECRET`) and verifies them using `crypto.timingSafeEqual`.
  - **Rate Limiters:** `IpConnectionTracker` (`max 8` concurrent sockets per IP) + `TokenBucketLimiter` instances per socket for moves (`20/1s`), chat (`1/600ms`), reactions (`1/1.5s`), queue joins (`5/10s`), and room creates (`5/60s`).
  - **Privacy-Safe Country Flags:** Resolves only ISO-2 country + flag (`🇮🇳`, `🇺🇸`, etc.) via `cf-ipcountry`, bounded (`2,000`-entry) cached `api.country.is` lookup (`2s` abort timeout), or client timezone mapping fallback—never persisting or broadcasting raw IP addresses.

---

## Shared Contract Layer (`shared/`)

- **Zod Event Validation ([`schemas.ts`](./shared/src/schemas.ts)):** Strict schemas for `join_queue`, `create_room`, `join_room` (6-char uppercase regex), `vote_format`, `draft_action`, `make_move`, `send_reaction`, `rematch_vote`, `leave_room`, and display-text sanitization (`sanitizeDisplayText`).
- **Game Metadata & Static Data ([`types.ts`](./shared/src/types.ts), [`cards/gods.ts`](./shared/src/cards/gods.ts), [`cards/relics.ts`](./shared/src/cards/relics.ts), [`wordleWords.ts`](./shared/src/wordleWords.ts)):** Shared TypeScript contracts, 54 balanced Deity cards, 14 Mythic Relics, and curated 5-letter answer + guess lists.

---

## Engineering Challenges & How They Were Solved (Q&A)

### 1. How do you prevent players from inspecting hidden cards, ships, or secret words in browser DevTools?
**Solved via server-side per-player state projection (`getPlayerView`).**  
Neither client ever receives raw internal game state. Each game engine stores full private state (`hands`, `locked` simultaneous choices, `ships`, `targetWord`) on the server and runs `getPlayerView(state, role)` separately for Player A and Player B on every broadcast—only revealing hidden cards (`Eye of Horus` peek target, RPS throws, sunk ships, or resolved showdown cards) after server-side validation permits it.

### 2. How do you stop incoming Socket.IO updates (like `oppLocked: true`) from interrupting multi-stage card or countdown animations?
**Solved by freezing round snapshots in a strict finite state machine decoupled from `state` re-renders.**  
In [`GodsTrumpClashBoard.tsx`](./client/src/components/games/GodsTrumpClashBoard.tsx) and [`RpsBoard.tsx`](./client/src/components/games/RpsBoard.tsx), incoming `state_update` packets arrive mid-animation when the opponent locks in early or reconnects. Instead of keying `useEffect` timers on the mutable `state` object (which triggers cleanup and aborts `setTimeout` chains), resolved rounds are captured by unique `roundId` / `revealKey` refs while `latestStateRef` provides fresh reads when each animation phase finishes.

### 3. How do you keep guest sessions tamper-resistant and reconnect-safe without accounts or a database?
**Solved with stateless HMAC-SHA256 session tokens + bounded in-memory room binding.**  
On initial WebSocket connect, [`session.ts`](./server/src/security/session.ts) mints a UUID `playerId` paired with an `HMAC-SHA256` signature (`playerId.hmac`) stored client-side in `sessionStorage`. Reconnections present the token during the Socket.IO handshake, undergo constant-time verification (`crypto.timingSafeEqual`), and re-bind transparently into active rooms via `rooms.markReconnected(playerId)` + `orchestrator.syncPlayerState`.

### 4. How do you prevent ghost rooms, lingering timers, and stalled games when an opponent closes their tab?
**Solved with a deterministic 3-second grace window and centralized timer/room disposal (`awardForfeitAndCloseRoom`).**  
- **Unexpected drop (`disconnect`):** `RoomManager.markDisconnected` immediately notifies the remaining player (`opponent_reconnecting` with a `3s` countdown). If the disconnected player does not re-authenticate within `3,000ms`, the expiry callback fires `awardForfeitAndCloseRoom`, cancels all active draft/game/bot `setTimeout` handles via `orchestrator.cleanup`, emits `opponent_disconnected` (`winReason: 'opponent_disconnected'`), and deletes the room so `activeRooms` stays at `0`.
- **Explicit exit (`leave_room`):** Skips the grace timer (`0ms`) and immediately triggers forfeit victory and full room cleanup.

### 5. How does the Blitz Chess AI play competitively inside a single-threaded Node.js process on 512 MB RAM?
**Solved with a custom `0x88` bit-boardless search engine with bounded memory and search budgets.**  
Instead of spawning external native Stockfish binaries (risky on constrained containers), [`chessEngine.ts`](./server/src/bot/chessEngine.ts) runs an integer `0x88` board representation in pure TypeScript with iterative deepening, alpha-beta + quiescence search, a fixed `131,072`-entry (`2^17`) transposition table, MVV-LVA + killer/history move ordering, and PeSTO middlegame/endgame tapered evaluation—keeping memory flat while staying responsive for `2+1` blitz play.

### 6. How did you fix stale JS bundles and Express/Vite caching mismatches in production?
**Solved with deterministic monorepo build ordering and explicit HTTP cache headers.**  
`npm run build` wipes all stale artifacts (`clean`) and compiles strictly in dependency order (`shared` -> `client` -> `server`). In production ([`server/src/index.ts`](./server/src/index.ts)), Express serves hashed `/assets/*` with `Cache-Control: public, max-age=31536000, immutable` while forcing `no-store, no-cache, must-revalidate` on `index.html` and `/api/*` so browsers never load old bundle hashes after deploys. [`render.yaml`](./render.yaml) explicitly runs `npm install --include=dev && npm run build` so `NODE_ENV=production` never skips `tsc` or Vite devDependencies.

### 7. How did you make all 10 games playable on 360px–390px mobile screens without altering desktop (`>= 1024px`) layouts?
**Solved with strict `max-lg:` / mobile-base responsive isolation and `100dvh` layout discipline.**  
Desktop proportions and spacing remain untouched via `lg:` / `xl:` utilities, while mobile viewports use `max-lg:` overrides, viewport-bounded board grids (`min(10.5vw, 38px)`, `min(94vw, 400px)`), wrapping headers (`min-w-0`), `touch-action: manipulation`, and `document.body` portals for end/forfeit modals.

---

## Repository Structure

```text
TwoClash/
├── client/                     # React + Vite + Tailwind + Framer Motion SPA
│   └── src/
│       ├── App.tsx             # Session lifecycle, forfeit portal, view routing
│       ├── components/         # LobbyPage, GameArena, DraftChoreography, RivalChatDock
│       ├── components/games/   # 10 game boards + CardArt + ChessPieces + GameShell
│       └── lib/                # socket.ts, soundEngine.ts, playerProfile.ts, botBanter.ts
├── server/                     # Node.js + Express + Socket.IO authoritative backend
│   ├── src/
│   │   ├── index.ts            # HTTP/SPA host, Socket.IO gateway, rate limiters, /health
│   │   ├── games/              # 10 server-authoritative game engines + registry
│   │   ├── matchmaking/        # Queue, RoomManager, MatchOrchestrator, Draft, AI bots
│   │   ├── bot/chessEngine.ts  # 0x88 alpha-beta search engine
│   │   ├── security/           # HMAC sessions, token-bucket limiters, Turnstile
│   │   └── utils/country.ts    # Privacy-safe country & flag resolver
│   └── tests/                  # Vitest suites (45 tests across 4 files)
├── shared/                     # Shared TypeScript contracts & static game assets
│   └── src/
│       ├── types.ts            # Shared state interfaces & GAME_METADATA
│       ├── schemas.ts          # Zod runtime validation schemas & sanitizers
│       ├── cards/              # 54 Deity cards & 14 Relic cards
│       └── wordleWords.ts      # Wordle Race dictionary
├── scripts/dev.mjs             # Concurrent dev runner (shared watch + server + Vite)
└── render.yaml                 # Render Free Web Service Blueprint
```

---

## Local Development, Testing & Deployment

### Local Development

```bash
# 1. Install dependencies across all workspaces
npm install

# 2. Start shared watch + tsx backend (:3001) + Vite HMR client (:5173)
npm run dev
```

Open **`http://localhost:5173/`** in your browser.

### Scripts

- **`npm run dev`** — Runs `shared` watch, Express/Socket.IO backend (`tsx watch` on `:3001`), and Vite client HMR (`:5173`)
- **`npm run typecheck`** — Runs `tsc --noEmit` across `shared`, `server`, and `client`
- **`npm test`** — Runs the Vitest unit test suite (`4` test files, `45` tests covering game engines, Clash resolution/clinch math, draft flow, and `0x88` Chess search)
- **`npm run build`** — Runs `clean` and compiles `shared` → `client` (`vite build`) → `server` (`tsc`)
- **`npm start`** — Launches the production server (`NODE_ENV=production node server/dist/index.js`)

### Render Blueprint Deployment

TwoRivals includes [`render.yaml`](./render.yaml) configured for Render's Free Web Service tier (`512 MB` RAM, `/health` health check, auto-generated `SESSION_SECRET`):

1. Connect the repository via **New + → Blueprint** in Render.
2. Render runs `npm install --include=dev && npm run build` and starts `npm start`.
3. Update your deployed domain in [`client/public/sitemap.xml`](./client/public/sitemap.xml) when deploying under a custom domain.
