# Rockfall 48K

**Rockfall 48K** is a retro 8-bit underground cave-digging and boulder-physics arcade puzzle game built with React, TypeScript, HTML5 Canvas, Tailwind CSS, and Express.

Dig through 36 handcrafted caves across three chapters, collect diamonds under falling-rock physics, outsmart fireflies and butterflies, master magic walls and living amoeba reactors, or design your own levels in the built-in Cave Editor.

---

## Features / Возможности

- **36 Built-in Caves (3 Chapters):** Upper Horizons (1–12), Deep Mines (13–24), and Abyssal Core (25–36), plus unlimited custom levels.
- **Deterministic 8-Bit Physics Engine:** 7 TPS cellular automaton with boulder rolling, horizontal boulder pushing, `Shift` / `Space` + arrow snap-digging, Firefly & Butterfly wall-following AI, Magic Wall conversion, and Amoeba growth/crystallization.
- **Retro Pixel Graphics & Audio:** Crisp `24×24` pixel-art sprites rendered on a zoomed-in `15×10` viewport (`imageSmoothingEnabled = false`), optional CRT scanline overlay, and a procedural Web Audio API 1-bit sound synthesizer.
- **Cave Editor (`32×18`):** Paint tiles, set quotas/timers/palettes, playtest in 1 click, save locally, and export/import JSON level packs.
- **Shop & Skins:** Unlockable miner skins (`Classic 48K`, `Gold Explorer`, `Cyber Miner`, `Crimson Baron`) and run boosters earned with in-game coins.
- **Bilingual Localization (`EN / RU`):** Automatic language detection (portal SDK + browser locale) with manual switching saved to the player profile.
- **Versioned Save System (`schemaVersion: 1`):** Safe non-destructive migrations (`rockfall48k_save_v1`), JSON backup export/import, and optional cloud sync (Yandex Player Data, Telegram CloudStorage, CrazyGames Data).
- **Multi-Platform Ready:** Dedicated build targets for **itch.io**, **Yandex Games**, and full-stack **Node/Express** hosting (with optional Telegram Stars invoices and server leaderboard).

---

## Controls / Управление

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| Move & Dig | `Arrow Keys` or `WASD` | On-screen D-Pad |
| Dig without stepping | Hold `Shift` or `Space` + direction | Toggle **Dig in place** |
| Push boulder | Hold `Left` / `Right` against boulder (2 ticks) | Hold D-Pad direction |
| Pause / Restart cave | `P` / `Esc` · `R` | HUD buttons |

---

## Getting Started / Запуск локально

**Prerequisites:** Node.js 20+ (Node 22 recommended).

```bash
# 1. Install dependencies
npm install

# 2. Start full-stack dev server (Express + Vite on http://localhost:3000)
npm run dev
```

### Environment Variables (`.env`)

Only needed when running the full-stack server (`npm run dev` / `npm start`) with optional Telegram Stars payments:

```env
TELEGRAM_BOT_TOKEN=your_bot_token_here
```

*(Static portal builds for itch.io and Yandex Games do not require any backend or `.env` variables.)*

---

## Build Targets / Сборка под площадки

### 1. itch.io (Static HTML5 ZIP, Ad-Free)

```bash
npm run build:itch
```

- Outputs to `dist/` with relative `./assets/...` paths.
- Automatically hides backend leaderboard forms, ad prompts, and developer tools.
- Zip the **contents** of `dist/` (`index.html` and `assets/` at the root of the `.zip`) and upload with **Kind of project: HTML** (`1060×760` viewport recommended).

### 2. Yandex Games (Static ZIP + SDK)

```bash
npm run build:yandex
```

- Outputs to `dist/` with relative `./assets/...` paths and injects `<script src="/sdk.js"></script>`.
- Integrates `LoadingAPI.ready()`, `GameplayAPI.start()/stop()`, audio/game auto-pause on ads and tab blur, cloud saves (`getPlayer`), and `ysdk.leaderboards` (technical name: `main`).
- Zip the **contents** of `dist/` (`index.html` at archive root) for upload.

### 3. Full-Stack Production Server (Self-Hosted / Telegram Mini App)

```bash
npm run build
npm start
```

Serves the built frontend alongside Express API endpoints (`/api/health`, `/api/leaderboard`, `/api/monetization/stats`, `/api/monetization/ad-event`, `/api/monetization/telegram-invoice`) on port `3000`.

### Type Check

```bash
npm run lint
```

---

## Project Structure

```text
├── index.html
├── server.ts                  # Express server (API + static/Vite middleware)
├── vite.config.ts             # Standalone, itch.io, and Yandex Games build targets
├── src/
│   ├── App.tsx                # Root shell, navigation, save/SDK lifecycle
│   ├── components/
│   │   ├── GameStage.tsx      # Canvas loop, HUD, overlays, touch controls
│   │   ├── CaveSelectView.tsx # 36-cave browser with chapter filters
│   │   ├── CaveEditorView.tsx # 32x18 level editor & JSON import/export
│   │   ├── ShopView.tsx       # Miner skins, boosters, optional PRO/Stars
│   │   ├── MonetizationView.tsx # Portal integration guide & save backup
│   │   └── AdPreviewModal.tsx # Standalone ad simulation modal
│   └── game/
│       ├── engine.ts          # Deterministic 7 TPS physics & enemy AI
│       ├── levels.ts          # Chapter 1 (Caves 1–12)
│       ├── levelsExtra.ts     # Chapters 2–3 (Caves 13–36)
│       ├── renderer.ts        # 24x24 pixel-art sprites & CRT filter
│       ├── sound.ts           # Procedural Web Audio synthesizer
│       ├── saveStorage.ts     # Versioned saves, migration & cloud merge
│       ├── monetization.ts    # Yandex, Poki, CrazyGames & Telegram bridge
│       ├── shop.ts            # Skin definitions & palettes
│       ├── i18n.ts            # Full EN / RU localization dictionary
│       └── types.ts           # Core TypeScript interfaces & enums
```

---

## License

MIT
