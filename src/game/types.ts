export enum TileType {
  EMPTY = 0,
  DIRT = 1,
  STEEL = 2,
  BRICK = 3,
  MAGIC_WALL = 4,
  BOULDER = 5,
  DIAMOND = 6,
  PLAYER = 7,
  EXIT = 8,
  FIREFLY = 9,
  BUTTERFLY = 10,
  AMOEBA = 11,
  EXPLOSION = 12,
}

export enum Direction {
  UP = 0,
  RIGHT = 1,
  DOWN = 2,
  LEFT = 3,
}

export type GamePhase =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'ROUND_SUMMARY'
  | 'GAME_OVER'
  | 'VICTORY';

export type SoundEvent =
  | 'dig'
  | 'step'
  | 'boulder_land'
  | 'diamond'
  | 'exit_open'
  | 'explosion'
  | 'tick_low'
  | 'win'
  | 'die'
  | 'magic_convert';

export interface CavePalette {
  bg: string;
  dirtPrimary: string;
  dirtSecondary: string;
  brickPrimary: string;
  brickMortar: string;
  steelPrimary: string;
  steelHighlight: string;
  diamondPrimary: string;
  boulderPrimary: string;
  borderFlash: string;
}

export interface CaveDefinition {
  id: number;
  title: string;
  subtitle: string;
  hint: string;
  diamondsRequired: number;
  diamondValue: number;
  bonusDiamondValue: number;
  timeLimit: number;
  magicWallDuration: number; // in seconds
  amoebaMaxSize: number;
  palette: CavePalette;
  grid: string[];
}

export interface CellMeta {
  falling: boolean;
  dir: Direction;
  explosionTimer: number;
  explosionDiamonds: boolean;
}

export interface GameState {
  caveIndex: number;
  width: number;
  height: number;
  tiles: TileType[][];
  meta: CellMeta[][];
  playerX: number;
  playerY: number;
  playerAlive: boolean;
  playerFacing: Direction;
  playerMoving: boolean;
  exitX: number;
  exitY: number;
  exitOpen: boolean;
  diamondsCollected: number;
  diamondsRequired: number;
  score: number;
  lives: number;
  timeLeft: number; // seconds
  tickCount: number;
  magicWallState: 'DORMANT' | 'ACTIVE' | 'EXPIRED';
  magicWallTicksLeft: number;
  pushCounter: number;
  pushDir: Direction | null;
  borderFlashTicks: number;
  levelCleared: boolean;
  deathTimer: number;
  amoebaGrowRate: number;
}

export type MinerSkinId = 'classic' | 'gold' | 'cyber' | 'crimson';

export type AdPlacement =
  | 'rewarded_revive'
  | 'rewarded_time'
  | 'rewarded_coins'
  | 'interstitial_cave';

export type PortalPlatform =
  | 'yandex'
  | 'poki'
  | 'crazygames'
  | 'telegram'
  | 'standalone';

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  caveReached: number;
  createdAt: string;
}

export interface MonetizationStats {
  totalAdViews: number;
  rewardedRevives: number;
  rewardedTimeBoosts: number;
  rewardedCoinClaims: number;
  interstitialsShown: number;
  starsInvoicesRequested: number;
}

export type Language = 'ru' | 'en';
export type LanguagePref = 'auto' | Language;


