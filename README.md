# Grandmaster Lab

A self-contained **Chess Engine**, **Chess.com Profile Analyzer & Coach**, **Opening & Variation Trainer**, and **Personalized Training Plan Generator** built with TypeScript, Node.js, and a zero-dependency web UI.

## Features

- **Custom Chess Engine (`src/engine/`)**
  - Full legal move generation (castling, en passant, promotions, 50-move rule, threefold repetition, insufficient material) verified with Perft benchmarks.
  - Iterative deepening Negamax search with Alpha-Beta pruning, Transposition Table (64-bit Zobrist hashing), Quiescence Search, Null Move Pruning, Check Extensions, MVV-LVA, Killer moves, and History heuristic.
  - Tapered middlegame/endgame evaluation (piece-square tables, bishop pair, doubled/isolated/passed pawns, rook open/semi-open files).
  - **Strict Anti-Repetition**: The engine tracks full game history (`historyFens`) and avoids repeating positions (`avoidRepetition: true`), while >2 repetitions (3rd occurrence) triggers a draw.

- **Interactive Play & Post-Match Report**
  - Chess.com-style Neo SVG pieces, alternating board coordinates (`a–h`, `1–8`), smooth piece slide animation, 500ms opponent move delay, evaluation bar, and synthesized Web Audio sound effects (move, capture, castle, check, checkmate, draw).
  - **Automatic Post-Match Analysis Report**: Generates an ACPL breakdown across Beginning (Opening), Intermediate (Middlegame), and Endgame phases after every match (or on demand), highlighting critical mistakes with one-click board inspection.

- **Chess.com Profile Analyzer & Style Coach (`src/analysis/`)**
  - Fetches recent games from the public Chess.com API (or accepts pasted PGNs) and evaluates moves with the engine.
  - Produces phase-by-phase commentary, a 4-axis playing style profile, tactical training priorities, and style-matched opening recommendations.

- **Openings & Variations Explorer + Drill Mode (`src/openings/`)**
  - Covers major White and Black openings (Italian Game, Ruy Lopez, Queen's Gambit, London System, Sicilian Defense, Caro-Kann, French Defense, King's Indian, Nimzo-Indian) with strategic plans and interactive memory **Drill Mode**.

- **Personalized Training Plan**
  - Builds a multi-week rating roadmap, daily time allocation, priority drills, and a 7-day weekly routine from your current rating, target rating, daily time budget, goal, and optional Chess.com profile data.

## Prerequisites

- **Node.js v24+** (uses Node's built-in native TypeScript execution—no `npm install` or build step required).

## Quick Start

```powershell
# Start the server (http://localhost:3001)
npm start

# Start with auto-reload during development
npm run dev

# Run all unit, Perft, and analyzer tests
npm test
```

Open `http://localhost:3001` in your browser. To stop the server, press `Ctrl + C` in the terminal.

## Project Structure

```text
├── public/
│   ├── index.html          # Main 4-tab web UI
│   ├── styles.css          # Dark theme, board, animation, and layout styles
│   ├── app.js              # Board interaction, animations, API client, and UI state
│   ├── pieces.js           # Chess.com-style Neo SVG piece definitions
│   └── sounds.js           # Web Audio API synthesized chess sound effects
├── src/
│   ├── engine/
│   │   ├── types.ts        # Packed 32-bit move encoding & core types
│   │   ├── zobrist.ts      # Deterministic 64-bit Zobrist keys
│   │   ├── board.ts        # Board state, FEN, attack detection, repetition tracking
│   │   ├── movegen.ts      # Legal move generator, UCI & SAN parsing/formatting
│   │   ├── eval.ts         # Tapered middlegame/endgame evaluation
│   │   └── search.ts       # Alpha-beta search, TT, quiescence, anti-repetition
│   ├── analysis/
│   │   ├── pgn.ts          # PGN parser & multi-game splitter
│   │   ├── chesscom.ts     # Chess.com Published-Data API client
│   │   ├── analyzer.ts     # Phase analyzer, style profiler & coaching generator
│   │   └── trainingPlan.ts # Personalized training roadmap & weekly schedule
│   ├── openings/
│   │   └── catalog.ts      # Opening & variation library + legality validator
│   └── server/
│       └── index.ts        # HTTP server & REST API endpoints
└── tests/
    ├── perft.test.ts       # Perft 1-4 and SAN round-trip tests
    ├── search.test.ts      # Mate-in-1/2, tactics, and anti-repetition tests
    └── analysis.test.ts    # Opening catalog, analyzer, and training plan tests
```

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server health check |
| `POST` | `/api/engine/legal` | Legal moves and game state for a FEN + `historyFens` |
| `POST` | `/api/engine/apply` | Validate and apply a UCI or SAN move |
| `POST` | `/api/engine/move` | Compute best engine move (supports `avoidRepetition`) |
| `POST` | `/api/engine/match-report` | Generate a post-match analysis report from played SAN moves |
| `POST` | `/api/chesscom/analyze` | Analyze a Chess.com username or pasted PGN batch |
| `GET` | `/api/openings` | List all openings and variations |
| `POST` | `/api/openings/line` | Expand an opening variation into step-by-step FENs & moves |
| `POST` | `/api/training-plan` | Generate a customized training plan |
