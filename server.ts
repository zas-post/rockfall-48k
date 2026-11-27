import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';

interface LeaderboardRecord {
  id: string;
  name: string;
  score: number;
  caveReached: number;
  createdAt: string;
}

interface StatsRecord {
  totalAdViews: number;
  rewardedRevives: number;
  rewardedTimeBoosts: number;
  rewardedCoinClaims: number;
  interstitialsShown: number;
  starsInvoicesRequested: number;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');
const STATS_FILE = path.join(DATA_DIR, 'monetization-stats.json');

const DEFAULT_STATS: StatsRecord = {
  totalAdViews: 0,
  rewardedRevives: 0,
  rewardedTimeBoosts: 0,
  rewardedCoinClaims: 0,
  interstitialsShown: 0,
  starsInvoicesRequested: 0,
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readLeaderboard(): LeaderboardRecord[] {
  ensureDataDir();
  if (!fs.existsSync(LEADERBOARD_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function atomicWriteJson(filePath: string, payload: unknown) {
  ensureDataDir();
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function writeLeaderboard(records: LeaderboardRecord[]) {
  atomicWriteJson(LEADERBOARD_FILE, records);
}

function readStats(): StatsRecord {
  ensureDataDir();
  if (!fs.existsSync(STATS_FILE)) {
    return { ...DEFAULT_STATS };
  }
  try {
    const raw = fs.readFileSync(STATS_FILE, 'utf-8');
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

function writeStats(stats: StatsRecord) {
  atomicWriteJson(STATS_FILE, stats);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', saveSchemaVersion: 1, storage: 'atomic-json' });
  });

  // Leaderboard API
  app.get('/api/leaderboard', (_req, res) => {
    const records = readLeaderboard()
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
    res.json({ entries: records });
  });

  app.post('/api/leaderboard', (req, res) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const score = Number(req.body?.score);
    const caveReached = Number(req.body?.caveReached);

    const cleanName = rawName.slice(0, 24);
    if (!cleanName) {
      res.status(400).json({ error: 'Введите имя игрока (до 24 символов).' });
      return;
    }
    if (!Number.isFinite(score) || score < 0 || score > 10_000_000) {
      res.status(400).json({ error: 'Некорректное значение счёта.' });
      return;
    }
    if (!Number.isInteger(caveReached) || caveReached < 1 || caveReached > 100) {
      res.status(400).json({ error: 'Некорректный номер пещеры.' });
      return;
    }

    const entry: LeaderboardRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      score: Math.floor(score),
      caveReached,
      createdAt: new Date().toISOString(),
    };

    const updated = [...readLeaderboard(), entry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 50);

    writeLeaderboard(updated);
    res.json({ entry, entries: updated.slice(0, 20) });
  });

  // Monetization Telemetry & Analytics API
  app.get('/api/monetization/stats', (_req, res) => {
    res.json({
      stats: readStats(),
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    });
  });

  app.post('/api/monetization/ad-event', (req, res) => {
    const placement = String(req.body?.placement || '');
    const validPlacements = new Set([
      'rewarded_revive',
      'rewarded_time',
      'rewarded_coins',
      'interstitial_cave',
    ]);
    if (!validPlacements.has(placement)) {
      res.status(400).json({ error: 'Unknown ad placement' });
      return;
    }

    const stats = readStats();
    stats.totalAdViews += 1;
    if (placement === 'rewarded_revive') stats.rewardedRevives += 1;
    if (placement === 'rewarded_time') stats.rewardedTimeBoosts += 1;
    if (placement === 'rewarded_coins') stats.rewardedCoinClaims += 1;
    if (placement === 'interstitial_cave') stats.interstitialsShown += 1;

    writeStats(stats);
    res.json({ stats });
  });

  // Telegram Stars (XTR) Invoice Creation Endpoint
  app.post('/api/monetization/telegram-invoice', async (req, res) => {
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const CATALOG: Record<string, { title: string; description: string; stars: number }> = {
      ad_free: {
        title: 'Rockfall 48K: PRO-пакет без рекламы',
        description: 'Отключает межстраничную рекламу и открывает все премиум-настройки.',
        stars: 75,
      },
      coins_500: {
        title: '500 золотых самородков',
        description: 'Внутриигровая валюта для покупки обликов копателя и бустеров.',
        stars: 35,
      },
    };

    const item = CATALOG[itemId];
    if (!item) {
      res.status(400).json({ error: 'Неизвестный товар.' });
      return;
    }

    const stats = readStats();
    stats.starsInvoicesRequested += 1;
    writeStats(stats);

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      res.json({
        configured: false,
        item,
        message:
          'Добавьте TELEGRAM_BOT_TOKEN в переменные окружения, чтобы сервер генерировал реальные ссылки оплаты Telegram Stars (XTR).',
      });
      return;
    }

    try {
      const tgResp = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/createInvoiceLink`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: item.title,
            description: item.description,
            payload: `rockfall48k:${itemId}:${Date.now()}`,
            currency: 'XTR',
            prices: [{ label: item.title, amount: item.stars }],
          }),
        }
      );
      const data = (await tgResp.json()) as { ok?: boolean; result?: string; description?: string };
      if (!data.ok || !data.result) {
        res.status(502).json({
          configured: true,
          error: data.description || 'Ошибка Telegram Bot API при создании счёта.',
        });
        return;
      }
      res.json({ configured: true, invoiceLink: data.result, item });
    } catch {
      res.status(502).json({
        configured: true,
        error: 'Не удалось связаться с Telegram Bot API.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rockfall 48K server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
