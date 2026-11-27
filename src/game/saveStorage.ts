import { CaveDefinition, LanguagePref, MinerSkinId } from './types';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;
export const SAVE_STORAGE_KEY = 'rockfall48k_save_v1';

const LEGACY_KEYS = {
  highScore: 'rockfall48k_highscore',
  cleared: 'rockfall48k_cleared',
  coins: 'rockfall48k_coins',
  skins: 'rockfall48k_skins',
  equippedSkin: 'rockfall48k_equipped_skin',
  adFree: 'rockfall48k_adfree',
  customCaves: 'rockfall48k_custom_caves',
};

export interface PlayerSaveProfile {
  schemaVersion: number;
  updatedAt: number;
  highScore: number;
  clearedCaves: number[];
  coins: number;
  unlockedSkins: MinerSkinId[];
  equippedSkin: MinerSkinId;
  adFree: boolean;
  startExtraLife: boolean;
  startExtraTime: boolean;
  customCaves: CaveDefinition[];
  languagePref: LanguagePref;
}

const VALID_SKINS = new Set<MinerSkinId>(['classic', 'gold', 'cyber', 'crimson']);
const VALID_LANG_PREFS = new Set<LanguagePref>(['auto', 'ru', 'en']);

export function createDefaultSaveProfile(): PlayerSaveProfile {
  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    updatedAt: Date.now(),
    highScore: 0,
    clearedCaves: [],
    coins: 80,
    unlockedSkins: ['classic'],
    equippedSkin: 'classic',
    adFree: false,
    startExtraLife: false,
    startExtraTime: false,
    customCaves: [],
    languagePref: 'auto',
  };
}

function readLegacyNumber(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function readLegacyJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function sanitizeCustomCaves(rawCaves: unknown): CaveDefinition[] {
  if (!Array.isArray(rawCaves)) return [];
  return rawCaves.filter((c): c is CaveDefinition => {
    if (!c || typeof c !== 'object') return false;
    const cave = c as CaveDefinition;
    return (
      typeof cave.id === 'number' &&
      typeof cave.title === 'string' &&
      Array.isArray(cave.grid) &&
      cave.grid.length === 18 &&
      cave.grid.every((row) => typeof row === 'string' && row.length === 32)
    );
  });
}

/**
 * Safely migrates any older or partial save payload to CURRENT_SAVE_SCHEMA_VERSION.
 */
export function migrateSaveProfile(raw: unknown): PlayerSaveProfile {
  const defaults = createDefaultSaveProfile();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const data = raw as Partial<PlayerSaveProfile>;

  const unlockedRaw = Array.isArray(data.unlockedSkins)
    ? data.unlockedSkins.filter((s): s is MinerSkinId => VALID_SKINS.has(s))
    : defaults.unlockedSkins;
  const unlockedSkins: MinerSkinId[] = unlockedRaw.includes('classic')
    ? Array.from(new Set(unlockedRaw))
    : ['classic', ...Array.from(new Set(unlockedRaw))];

  const equippedSkin: MinerSkinId =
    data.equippedSkin && unlockedSkins.includes(data.equippedSkin)
      ? data.equippedSkin
      : 'classic';

  const clearedCaves = Array.isArray(data.clearedCaves)
    ? Array.from(
        new Set(
          data.clearedCaves.filter(
            (id): id is number => typeof id === 'number' && Number.isInteger(id) && id !== 999
          )
        )
      )
    : [];

  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    updatedAt:
      typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt)
        ? data.updatedAt
        : Date.now(),
    highScore:
      typeof data.highScore === 'number' && Number.isFinite(data.highScore) && data.highScore >= 0
        ? Math.floor(data.highScore)
        : 0,
    clearedCaves,
    coins:
      typeof data.coins === 'number' && Number.isFinite(data.coins) && data.coins >= 0
        ? Math.floor(data.coins)
        : defaults.coins,
    unlockedSkins,
    equippedSkin,
    adFree: Boolean(data.adFree),
    startExtraLife: Boolean(data.startExtraLife),
    startExtraTime: Boolean(data.startExtraTime),
    customCaves: sanitizeCustomCaves(data.customCaves),
    languagePref:
      data.languagePref && VALID_LANG_PREFS.has(data.languagePref)
        ? data.languagePref
        : 'auto',
  };
}

/**
 * Non-destructive conflict merge between local and cloud profiles.
 */
export function mergeSaveProfiles(
  localProfile: PlayerSaveProfile,
  cloudProfile: PlayerSaveProfile
): PlayerSaveProfile {
  const unlockedSkins = Array.from(
    new Set([...localProfile.unlockedSkins, ...cloudProfile.unlockedSkins])
  );
  const clearedCaves = Array.from(
    new Set([...localProfile.clearedCaves, ...cloudProfile.clearedCaves])
  );

  // Deduplicate custom caves by id, preferring newest save's version on conflict
  const newer =
    cloudProfile.updatedAt >= localProfile.updatedAt ? cloudProfile : localProfile;
  const older =
    cloudProfile.updatedAt >= localProfile.updatedAt ? localProfile : cloudProfile;

  const caveMap = new Map<number, CaveDefinition>();
  for (const c of older.customCaves) caveMap.set(c.id, c);
  for (const c of newer.customCaves) caveMap.set(c.id, c);

  const equippedSkin = unlockedSkins.includes(newer.equippedSkin)
    ? newer.equippedSkin
    : 'classic';

  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    updatedAt: Math.max(localProfile.updatedAt, cloudProfile.updatedAt),
    highScore: Math.max(localProfile.highScore, cloudProfile.highScore),
    clearedCaves,
    coins: Math.max(localProfile.coins, cloudProfile.coins),
    unlockedSkins,
    equippedSkin,
    adFree: localProfile.adFree || cloudProfile.adFree,
    startExtraLife: localProfile.startExtraLife || cloudProfile.startExtraLife,
    startExtraTime: localProfile.startExtraTime || cloudProfile.startExtraTime,
    customCaves: Array.from(caveMap.values()),
    languagePref: newer.languagePref ?? 'auto',
  };
}

/**
 * Loads unified save profile from localStorage, migrating legacy v0 keys automatically.
 */
export function loadLocalSaveProfile(): PlayerSaveProfile {
  if (typeof window === 'undefined') return createDefaultSaveProfile();
  try {
    const rawV1 = localStorage.getItem(SAVE_STORAGE_KEY);
    if (rawV1) {
      return migrateSaveProfile(JSON.parse(rawV1));
    }

    // Check if legacy pre-versioned keys exist
    const hasLegacy = Object.values(LEGACY_KEYS).some(
      (k) => localStorage.getItem(k) !== null
    );
    if (hasLegacy) {
      const migrated = migrateSaveProfile({
        schemaVersion: 0,
        updatedAt: Date.now(),
        highScore: readLegacyNumber(LEGACY_KEYS.highScore, 0),
        clearedCaves: readLegacyJson<number[]>(LEGACY_KEYS.cleared, []),
        coins: readLegacyNumber(LEGACY_KEYS.coins, 80),
        unlockedSkins: readLegacyJson<MinerSkinId[]>(LEGACY_KEYS.skins, ['classic']),
        equippedSkin: readLegacyJson<MinerSkinId>(LEGACY_KEYS.equippedSkin, 'classic'),
        adFree: readLegacyJson<boolean>(LEGACY_KEYS.adFree, false),
        customCaves: readLegacyJson<CaveDefinition[]>(LEGACY_KEYS.customCaves, []),
      });
      saveLocalProfile(migrated);
      return migrated;
    }
  } catch {
    // fallback cleanly
  }
  return createDefaultSaveProfile();
}

export function saveLocalProfile(profile: PlayerSaveProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}
