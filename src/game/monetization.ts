import { migrateSaveProfile, PlayerSaveProfile, SAVE_STORAGE_KEY } from './saveStorage';
import { speccyAudio } from './sound';
import { AdPlacement, Language, LeaderboardEntry, MonetizationStats, PortalPlatform } from './types';

interface YandexPlayer {
  getData?: (keys?: string[]) => Promise<Record<string, unknown>>;
  setData?: (data: Record<string, unknown>, flush?: boolean) => Promise<void>;
  setStats?: (stats: Record<string, number>) => Promise<void>;
}

interface YandexLeaderboards {
  setLeaderboardScore?: (leaderboardName: string, score: number, extraData?: string) => Promise<void>;
  getLeaderboardEntries?: (
    leaderboardName: string,
    opts?: { quantityTop?: number; includeUser?: boolean; quantityAround?: number }
  ) => Promise<{
    entries?: Array<{
      rank?: number;
      score?: number;
      extraData?: string;
      player?: { publicName?: string };
    }>;
  }>;
}

interface YandexSDK {
  adv?: {
    showFullscreenAdv?: (opts: {
      callbacks?: {
        onOpen?: () => void;
        onClose?: (wasShown: boolean) => void;
        onError?: () => void;
      };
    }) => void;
    showRewardedVideo?: (opts: {
      callbacks?: {
        onOpen?: () => void;
        onRewarded?: () => void;
        onClose?: () => void;
        onError?: () => void;
      };
    }) => void;
  };
  features?: {
    LoadingAPI?: { ready?: () => void };
    GameplayAPI?: { start?: () => void; stop?: () => void };
  };
  environment?: {
    i18n?: { lang?: string };
  };
  getPlayer?: (opts?: { scopes?: boolean }) => Promise<YandexPlayer>;
  getLeaderboards?: () => Promise<YandexLeaderboards>;
}

interface PokiSDK {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: () => Promise<void>;
  rewardedBreak?: () => Promise<boolean>;
}

interface CrazyGamesSDK {
  SDK?: {
    ad?: {
      requestAd?: (
        type: 'midgame' | 'rewarded',
        callbacks?: { adFinished?: () => void; adError?: () => void }
      ) => void;
    };
    game?: {
      gameplayStart?: () => void;
      gameplayStop?: () => void;
    };
    data?: {
      getItem?: (key: string) => Promise<string | null> | string | null;
      setItem?: (key: string, value: string) => Promise<void> | void;
    };
  };
}

interface TelegramCloudStorage {
  getItem?: (key: string, cb: (err: unknown, value?: string) => void) => void;
  setItem?: (key: string, value: string, cb?: (err: unknown, stored?: boolean) => void) => void;
}

interface TelegramWebApp {
  ready?: () => void;
  expand?: () => void;
  openInvoice?: (url: string, cb?: (status: string) => void) => void;
  CloudStorage?: TelegramCloudStorage;
  initDataUnsafe?: {
    user?: { id?: number; first_name?: string; username?: string; language_code?: string };
  };
}

type PortalWindow = Window & {
  YaGames?: { init?: () => Promise<YandexSDK> };
  PokiSDK?: PokiSDK;
  CrazyGames?: CrazyGamesSDK;
  Telegram?: { WebApp?: TelegramWebApp };
};

let yandexSdkInstance: YandexSDK | null = null;
let yandexPlayerInstance: YandexPlayer | null = null;
let yandexLeaderboardsInstance: YandexLeaderboards | null = null;
let lastInterstitialAt = 0;

export function detectPlatform(): PortalPlatform {
  if (typeof window === 'undefined') return 'standalone';
  const w = window as PortalWindow;
  if (w.YaGames) return 'yandex';
  if (import.meta.env.VITE_TARGET === 'yandex') return 'yandex';
  if (w.PokiSDK) return 'poki';
  if (w.CrazyGames?.SDK) return 'crazygames';
  if (w.Telegram?.WebApp?.initDataUnsafe?.user || w.Telegram?.WebApp?.ready) return 'telegram';
  return 'standalone';
}

export function isYandexMode(): boolean {
  return import.meta.env.VITE_TARGET === 'yandex' || detectPlatform() === 'yandex';
}

export function isItchMode(): boolean {
  return import.meta.env.VITE_TARGET === 'itch';
}

export function isStaticReleaseMode(): boolean {
  return isYandexMode() || isItchMode();
}

export function detectPortalLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  const w = window as PortalWindow;

  const portalLang =
    yandexSdkInstance?.environment?.i18n?.lang ||
    w.Telegram?.WebApp?.initDataUnsafe?.user?.language_code ||
    navigator.language ||
    'en';

  const normalized = portalLang.toLowerCase();
  if (normalized.startsWith('ru') || normalized.startsWith('be')) {
    return 'ru';
  }
  return 'en';
}

export async function initPortalSDK(): Promise<PortalPlatform> {
  const platform = detectPlatform();
  const w = window as PortalWindow;

  try {
    if (platform === 'yandex' && w.YaGames?.init) {
      yandexSdkInstance = await w.YaGames.init();
      yandexSdkInstance?.features?.LoadingAPI?.ready?.();
      if (yandexSdkInstance?.getPlayer) {
        yandexPlayerInstance = await yandexSdkInstance.getPlayer({ scopes: false }).catch(() => null);
      }
      if (yandexSdkInstance?.getLeaderboards) {
        yandexLeaderboardsInstance = await yandexSdkInstance.getLeaderboards().catch(() => null);
      }
    } else if (platform === 'poki' && w.PokiSDK?.init) {
      await w.PokiSDK.init();
      w.PokiSDK.gameLoadingFinished?.();
    } else if (platform === 'telegram' && w.Telegram?.WebApp) {
      w.Telegram.WebApp.ready?.();
      w.Telegram.WebApp.expand?.();
    }
  } catch {
    // Non-fatal if portal script isn't active in local preview
  }

  return platform;
}

export async function loadCloudSaveProfile(): Promise<PlayerSaveProfile | null> {
  if (typeof window === 'undefined') return null;
  const platform = detectPlatform();
  const w = window as PortalWindow;

  try {
    if (platform === 'yandex' && yandexPlayerInstance?.getData) {
      const data = await yandexPlayerInstance.getData([SAVE_STORAGE_KEY]);
      const raw = data?.[SAVE_STORAGE_KEY];
      if (raw) {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return migrateSaveProfile(parsed);
      }
    }

    if (platform === 'telegram' && w.Telegram?.WebApp?.CloudStorage?.getItem) {
      const raw = await new Promise<string | null>((resolve) => {
        w.Telegram!.WebApp!.CloudStorage!.getItem!(SAVE_STORAGE_KEY, (err, value) => {
          resolve(err || !value ? null : value);
        });
      });
      if (raw) {
        return migrateSaveProfile(JSON.parse(raw));
      }
    }

    if (platform === 'crazygames' && w.CrazyGames?.SDK?.data?.getItem) {
      const raw = await w.CrazyGames.SDK.data.getItem(SAVE_STORAGE_KEY);
      if (raw) {
        return migrateSaveProfile(JSON.parse(raw));
      }
    }
  } catch {
    // ignore cloud read failure and rely on localStorage
  }

  return null;
}

export async function syncCloudSaveProfile(profile: PlayerSaveProfile): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const platform = detectPlatform();
  const w = window as PortalWindow;
  const serialized = JSON.stringify(profile);

  try {
    if (platform === 'yandex' && yandexPlayerInstance?.setData) {
      await yandexPlayerInstance.setData({ [SAVE_STORAGE_KEY]: serialized }, true);
      if (yandexPlayerInstance.setStats && profile.highScore > 0) {
        await yandexPlayerInstance.setStats({ highScore: profile.highScore });
      }
      return true;
    }

    if (platform === 'telegram' && w.Telegram?.WebApp?.CloudStorage?.setItem) {
      return await new Promise<boolean>((resolve) => {
        w.Telegram!.WebApp!.CloudStorage!.setItem!(SAVE_STORAGE_KEY, serialized, (err, stored) => {
          resolve(!err && Boolean(stored));
        });
      });
    }

    if (platform === 'crazygames' && w.CrazyGames?.SDK?.data?.setItem) {
      await w.CrazyGames.SDK.data.setItem(SAVE_STORAGE_KEY, serialized);
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export function notifyPortalGameplay(isPlaying: boolean) {
  if (typeof window === 'undefined') return;
  const w = window as PortalWindow;
  try {
    if (yandexSdkInstance?.features?.GameplayAPI) {
      if (isPlaying) yandexSdkInstance.features.GameplayAPI.start?.();
      else yandexSdkInstance.features.GameplayAPI.stop?.();
    }
    if (w.PokiSDK) {
      if (isPlaying) w.PokiSDK.gameplayStart?.();
      else w.PokiSDK.gameplayStop?.();
    }
    if (w.CrazyGames?.SDK?.game) {
      if (isPlaying) w.CrazyGames.SDK.game.gameplayStart?.();
      else w.CrazyGames.SDK.game.gameplayStop?.();
    }
  } catch {
    // ignore portal hook failures
  }
}

export async function recordAdEvent(placement: AdPlacement): Promise<MonetizationStats | null> {
  // Static portal bundles (Yandex Games / itch.io ZIP) do not host an Express backend
  if (isStaticReleaseMode()) return null;

  try {
    const res = await fetch('/api/monetization/ad-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ placement }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { stats?: MonetizationStats };
    return data.stats ?? null;
  } catch {
    return null;
  }
}

export async function triggerNativeRewardedAd(
  placement: AdPlacement
): Promise<'rewarded' | 'needs_preview' | 'failed'> {
  const platform = detectPlatform();
  const w = window as PortalWindow;

  if (platform === 'yandex' && yandexSdkInstance?.adv?.showRewardedVideo) {
    return new Promise((resolve) => {
      let rewarded = false;
      speccyAudio.setAdSuspended(true);
      notifyPortalGameplay(false);
      yandexSdkInstance!.adv!.showRewardedVideo!({
        callbacks: {
          onOpen: () => {
            speccyAudio.setAdSuspended(true);
          },
          onRewarded: () => {
            rewarded = true;
          },
          onClose: async () => {
            speccyAudio.setAdSuspended(false);
            if (rewarded) await recordAdEvent(placement);
            resolve(rewarded ? 'rewarded' : 'failed');
          },
          onError: () => {
            speccyAudio.setAdSuspended(false);
            resolve('failed');
          },
        },
      });
    });
  }

  if (platform === 'poki' && w.PokiSDK?.rewardedBreak) {
    speccyAudio.setAdSuspended(true);
    const ok = await w.PokiSDK.rewardedBreak();
    speccyAudio.setAdSuspended(false);
    if (ok) await recordAdEvent(placement);
    return ok ? 'rewarded' : 'failed';
  }

  if (platform === 'crazygames' && w.CrazyGames?.SDK?.ad?.requestAd) {
    speccyAudio.setAdSuspended(true);
    return new Promise((resolve) => {
      w.CrazyGames!.SDK!.ad!.requestAd!('rewarded', {
        adFinished: async () => {
          speccyAudio.setAdSuspended(false);
          await recordAdEvent(placement);
          resolve('rewarded');
        },
        adError: () => {
          speccyAudio.setAdSuspended(false);
          resolve('failed');
        },
      });
    });
  }

  return isStaticReleaseMode() ? 'failed' : 'needs_preview';
}

export async function triggerInterstitialIfReady(adFree: boolean): Promise<boolean> {
  if (adFree || isItchMode()) return false;
  const now = Date.now();
  if (now - lastInterstitialAt < 60_000) return false;

  const platform = detectPlatform();
  const w = window as PortalWindow;

  if (platform === 'yandex' && yandexSdkInstance?.adv?.showFullscreenAdv) {
    lastInterstitialAt = now;
    speccyAudio.setAdSuspended(true);
    notifyPortalGameplay(false);
    await new Promise<void>((resolve) => {
      yandexSdkInstance!.adv!.showFullscreenAdv!({
        callbacks: {
          onOpen: () => {
            speccyAudio.setAdSuspended(true);
          },
          onClose: () => {
            speccyAudio.setAdSuspended(false);
            resolve();
          },
          onError: () => {
            speccyAudio.setAdSuspended(false);
            resolve();
          },
        },
      });
    });
    await recordAdEvent('interstitial_cave');
    return true;
  }

  if (platform === 'poki' && w.PokiSDK?.commercialBreak) {
    lastInterstitialAt = now;
    speccyAudio.setAdSuspended(true);
    await w.PokiSDK.commercialBreak();
    speccyAudio.setAdSuspended(false);
    await recordAdEvent('interstitial_cave');
    return true;
  }

  if (platform === 'crazygames' && w.CrazyGames?.SDK?.ad?.requestAd) {
    lastInterstitialAt = now;
    speccyAudio.setAdSuspended(true);
    await new Promise<void>((resolve) => {
      w.CrazyGames!.SDK!.ad!.requestAd!('midgame', {
        adFinished: () => {
          speccyAudio.setAdSuspended(false);
          resolve();
        },
        adError: () => {
          speccyAudio.setAdSuspended(false);
          resolve();
        },
      });
    });
    await recordAdEvent('interstitial_cave');
    return true;
  }

  return false;
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  if (isStaticReleaseMode()) {
    try {
      if (isYandexMode() && yandexLeaderboardsInstance?.getLeaderboardEntries) {
        const res = await yandexLeaderboardsInstance.getLeaderboardEntries('main', {
          quantityTop: 10,
          includeUser: true,
        });
        return (res.entries ?? []).map((entry, idx) => ({
          id: `ya_${idx}_${entry.rank ?? idx}`,
          name: entry.player?.publicName || 'Miner',
          score: entry.score ?? 0,
          caveReached: 1,
          createdAt: new Date().toISOString(),
        }));
      }
    } catch {
      return [];
    }
    return [];
  }

  try {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) return [];
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    return Array.isArray(data.entries) ? data.entries : [];
  } catch {
    return [];
  }
}

export async function submitLeaderboardScore(
  name: string,
  score: number,
  caveReached: number
): Promise<{ entries: LeaderboardEntry[]; error?: string }> {
  if (isStaticReleaseMode()) {
    try {
      if (isYandexMode() && yandexLeaderboardsInstance?.setLeaderboardScore) {
        await yandexLeaderboardsInstance.setLeaderboardScore('main', Math.max(0, Math.floor(score)));
        const entries = await fetchLeaderboard();
        return { entries };
      }
      return { entries: [] };
    } catch {
      return { entries: [] };
    }
  }

  try {
    const res = await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, score, caveReached }),
    });
    const data = (await res.json()) as { entries?: LeaderboardEntry[]; error?: string };
    if (!res.ok) {
      return { entries: [], error: data.error || 'Leaderboard error' };
    }
    return { entries: data.entries ?? [] };
  } catch {
    return { entries: [], error: 'Server unavailable' };
  }
}
