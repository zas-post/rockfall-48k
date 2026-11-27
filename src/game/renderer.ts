import { CAVES } from './levels';
import { getSkinSpec } from './shop';
import { CaveDefinition, Direction, GameState, MinerSkinId, TileType } from './types';

export const TILE_SIZE = 48; // 24x24 detailed pixel-art grid scaled 2x -> zoomed-in Boulder Dash look
export const VIEW_COLS = 15;
export const VIEW_ROWS = 10;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface CameraState {
  x: number;
  y: number;
  visualPlayerX: number;
  visualPlayerY: number;
  particles: Particle[];
  lastTickProcessed: number;
  prevTiles: TileType[][] | null;
  prevFalling: boolean[][] | null;
}

function getTargetCamera(state: GameState, vx: number, vy: number): { x: number; y: number } {
  const worldW = state.width * TILE_SIZE;
  const worldH = state.height * TILE_SIZE;
  const viewW = VIEW_COLS * TILE_SIZE;
  const viewH = VIEW_ROWS * TILE_SIZE;

  const centerX = (vx + 0.5) * TILE_SIZE - viewW / 2;
  const centerY = (vy + 0.5) * TILE_SIZE - viewH / 2;

  return {
    x: Math.max(0, Math.min(worldW - viewW, centerX)),
    y: Math.max(0, Math.min(worldH - viewH, centerY)),
  };
}

export function createCameraState(state: GameState): CameraState {
  const target = getTargetCamera(state, state.playerX, state.playerY);
  return {
    x: target.x,
    y: target.y,
    visualPlayerX: state.playerX,
    visualPlayerY: state.playerY,
    particles: [],
    lastTickProcessed: state.tickCount,
    prevTiles: state.tiles.map((r) => [...r]),
    prevFalling: state.meta.map((r) => r.map((m) => m.falling)),
  };
}

function spawnParticles(
  cam: CameraState,
  gx: number,
  gy: number,
  count: number,
  colors: string[],
  speed: number = 90
) {
  const cx = (gx + 0.5) * TILE_SIZE;
  const cy = (gy + 0.5) * TILE_SIZE;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const mag = (0.3 + Math.random() * 0.7) * speed;
    cam.particles.push({
      x: cx + (Math.random() - 0.5) * 14,
      y: cy + (Math.random() - 0.5) * 14,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag - 25,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
      size: Math.random() < 0.5 ? 3 : 4,
      color: colors[i % colors.length],
    });
  }
}

export function updateCamera(
  cam: CameraState,
  state: GameState,
  dtMs: number,
  caves: CaveDefinition[] = CAVES
) {
  const dtSec = Math.min(0.05, dtMs / 1000);

  if (state.tickCount !== cam.lastTickProcessed) {
    const cave = caves[state.caveIndex] ?? CAVES[0];
    const pal = cave.palette;

    if (cam.prevTiles && cam.prevFalling) {
      for (let y = 0; y < state.height; y++) {
        for (let x = 0; x < state.width; x++) {
          const prev = cam.prevTiles[y][x];
          const cur = state.tiles[y][x];

          if (prev === TileType.DIRT && (cur === TileType.PLAYER || cur === TileType.EMPTY)) {
            if (Math.abs(x - state.playerX) <= 1 && Math.abs(y - state.playerY) <= 1) {
              spawnParticles(cam, x, y, 7, [pal.dirtPrimary, pal.dirtSecondary, '#FDE68A'], 85);
            }
          } else if (prev === TileType.DIAMOND && (cur === TileType.PLAYER || cur === TileType.EMPTY)) {
            if (Math.abs(x - state.playerX) <= 1 && Math.abs(y - state.playerY) <= 1) {
              spawnParticles(cam, x, y, 10, ['#00F5FF', '#FFFFFF', '#FACC15'], 110);
            }
          } else if (cur === TileType.BOULDER && cam.prevFalling[y][x] && !state.meta[y][x].falling) {
            spawnParticles(cam, x, y + 0.35, 5, ['#94A3B8', '#CBD5E1', '#64748B'], 55);
          } else if (cur === TileType.EXPLOSION && prev !== TileType.EXPLOSION) {
            const isDiam = state.meta[y][x].explosionDiamonds;
            spawnParticles(
              cam,
              x,
              y,
              6,
              isDiam ? ['#00F5FF', '#FFFFFF', '#E879F9'] : ['#FACC15', '#EF4444', '#FFFFFF'],
              120
            );
          }
        }
      }
    }

    cam.prevTiles = state.tiles.map((r) => [...r]);
    cam.prevFalling = state.meta.map((r) => r.map((m) => m.falling));
    cam.lastTickProcessed = state.tickCount;
  }

  const distSq =
    (state.playerX - cam.visualPlayerX) ** 2 + (state.playerY - cam.visualPlayerY) ** 2;
  if (distSq > 4) {
    cam.visualPlayerX = state.playerX;
    cam.visualPlayerY = state.playerY;
  } else {
    const pFactor = Math.min(1, dtMs / 85);
    cam.visualPlayerX += (state.playerX - cam.visualPlayerX) * pFactor;
    cam.visualPlayerY += (state.playerY - cam.visualPlayerY) * pFactor;
  }

  const target = getTargetCamera(state, cam.visualPlayerX, cam.visualPlayerY);
  const camFactor = Math.min(1, dtMs / 110);
  cam.x += (target.x - cam.x) * camFactor;
  cam.y += (target.y - cam.y) * camFactor;

  for (let i = cam.particles.length - 1; i >= 0; i--) {
    const p = cam.particles[i];
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    p.vy += 220 * dtSec;
    p.life -= dtSec;
    if (p.life <= 0) {
      cam.particles.splice(i, 1);
    }
  }
}

// Helper for crisp 24x24 pixel art units (2px each at TILE_SIZE = 48)
function px(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  gx: number,
  gy: number,
  gw: number,
  gh: number,
  color: string
) {
  const s = TILE_SIZE / 24;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(ox + gx * s), Math.round(oy + gy * s), Math.round(gw * s), Math.round(gh * s));
}

function drawPlayerSprite(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  state: GameState,
  frame: number,
  skinId: MinerSkinId
) {
  const skin = getSkinSpec(skinId);
  const blink = frame % 18 === 0;
  const idleTap = !state.playerMoving && frame % 6 < 3 ? 1 : 0;
  const walkPhase = state.playerMoving ? frame % 4 : 0;
  const legOffset = walkPhase === 1 ? 1 : walkPhase === 3 ? -1 : 0;
  const armOffset = walkPhase === 1 ? -1 : walkPhase === 3 ? 1 : 0;

  // High-contrast dark silhouette outline
  px(ctx, ox, oy, 6, 1, 12, 22, '#020617');
  px(ctx, ox, oy, 4, 4, 16, 15, '#020617');

  // Miner helmet with glowing headlamp
  px(ctx, ox, oy, 6, 2, 12, 3, skin.helmetMain);
  px(ctx, ox, oy, 5, 4, 14, 2, skin.helmetDark);
  px(ctx, ox, oy, 10, 1, 4, 3, '#FFFFFF');
  px(ctx, ox, oy, 11, 2, 2, 1, skin.lampColor);

  // Expressive head & classic Boulder Dash eyes
  px(ctx, ox, oy, 6, 6, 12, 6, '#FDE68A');
  px(ctx, ox, oy, 7, 11, 10, 1, '#F59E0B');

  const eyeShift =
    state.playerFacing === Direction.LEFT
      ? -1
      : state.playerFacing === Direction.RIGHT
      ? 1
      : 0;

  if (!blink) {
    px(ctx, ox, oy, 7 + eyeShift, 7, 3, 3, '#FFFFFF');
    px(ctx, ox, oy, 14 + eyeShift, 7, 3, 3, '#FFFFFF');
    const pupilX = state.playerFacing === Direction.LEFT ? 0 : 1;
    px(ctx, ox, oy, 7 + eyeShift + pupilX, 8, 2, 2, '#0F172A');
    px(ctx, ox, oy, 14 + eyeShift + pupilX, 8, 2, 2, '#0F172A');
  } else {
    px(ctx, ox, oy, 7, 8, 3, 1, '#0F172A');
    px(ctx, ox, oy, 14, 8, 3, 1, '#0F172A');
  }

  // Suit & belt
  px(ctx, ox, oy, 5, 12, 14, 6, skin.suitMain);
  px(ctx, ox, oy, 7, 12, 10, 4, skin.suitInner);
  px(ctx, ox, oy, 6, 16, 12, 2, '#1E293B');
  px(ctx, ox, oy, 11, 16, 2, 2, '#FACC15');

  // Arms
  px(ctx, ox, oy, 3, 12 + armOffset, 2, 5, skin.suitInner);
  px(ctx, ox, oy, 3, 16 + armOffset, 2, 2, '#FDE68A');
  px(ctx, ox, oy, 19, 12 - armOffset, 2, 5, skin.suitInner);
  px(ctx, ox, oy, 19, 16 - armOffset, 2, 2, '#FDE68A');

  // Boots
  px(ctx, ox, oy, 6, 18, 4, 4 + Math.max(0, legOffset), skin.bootsMain);
  px(ctx, ox, oy, 5, 21 + Math.max(0, legOffset), 5, 2, skin.bootsDark);
  px(ctx, ox, oy, 14, 18, 4, 4 - Math.min(0, legOffset) - idleTap, skin.bootsMain);
  px(ctx, ox, oy, 14, 21 - Math.min(0, legOffset) - idleTap, 5, 2, skin.bootsDark);
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cam: CameraState,
  timeMs: number,
  crtEnabled: boolean = true,
  caves: CaveDefinition[] = CAVES,
  skinId: MinerSkinId = 'classic'
) {
  const cave = caves[state.caveIndex] ?? CAVES[0];
  const pal = cave.palette;
  const viewW = VIEW_COLS * TILE_SIZE;
  const viewH = VIEW_ROWS * TILE_SIZE;
  const frame = Math.floor(timeMs / 110);

  // Authentic pitch-black ZX Spectrum background (with border flash when exit unlocks)
  ctx.fillStyle = state.borderFlashTicks > 0 && frame % 2 === 0 ? pal.borderFlash : '#000000';
  ctx.fillRect(0, 0, viewW, viewH);

  const startCol = Math.max(0, Math.floor(cam.x / TILE_SIZE));
  const endCol = Math.min(state.width - 1, Math.ceil((cam.x + viewW) / TILE_SIZE));
  const startRow = Math.max(0, Math.floor(cam.y / TILE_SIZE));
  const endRow = Math.min(state.height - 1, Math.ceil((cam.y + viewH) / TILE_SIZE));

  const offsetX = Math.round(-cam.x);
  const offsetY = Math.round(-cam.y);

  for (let y = startRow; y <= endRow; y++) {
    for (let x = startCol; x <= endCol; x++) {
      const tile = state.tiles[y][x];
      const ox = offsetX + x * TILE_SIZE;
      const oy = offsetY + y * TILE_SIZE;

      if (tile === TileType.EMPTY || tile === TileType.PLAYER) {
        continue;
      }

      switch (tile) {
        case TileType.STEEL: {
          px(ctx, ox, oy, 0, 0, 24, 24, '#1E293B');
          px(ctx, ox, oy, 1, 1, 22, 22, pal.steelPrimary);
          px(ctx, ox, oy, 1, 1, 22, 2, pal.steelHighlight);
          px(ctx, ox, oy, 1, 1, 2, 22, pal.steelHighlight);
          px(ctx, ox, oy, 1, 21, 22, 2, '#334155');
          px(ctx, ox, oy, 21, 1, 2, 22, '#334155');
          px(ctx, ox, oy, 5, 5, 14, 14, '#475569');
          px(ctx, ox, oy, 6, 6, 12, 12, '#64748B');
          px(ctx, ox, oy, 6, 6, 12, 1, '#94A3B8');
          px(ctx, ox, oy, 3, 3, 2, 2, '#0F172A');
          px(ctx, ox, oy, 19, 3, 2, 2, '#0F172A');
          px(ctx, ox, oy, 3, 19, 2, 2, '#0F172A');
          px(ctx, ox, oy, 19, 19, 2, 2, '#0F172A');
          break;
        }

        case TileType.BRICK: {
          px(ctx, ox, oy, 0, 0, 24, 24, pal.brickMortar);
          const drawBrick = (bx: number, by: number, bw: number, bh: number) => {
            px(ctx, ox, oy, bx, by, bw, bh, pal.brickPrimary);
            px(ctx, ox, oy, bx, by, bw, 1, '#FCA5A5');
            px(ctx, ox, oy, bx, by + bh - 1, bw, 1, '#450A0A');
          };
          drawBrick(0, 0, 11, 5);
          drawBrick(12, 0, 12, 5);
          drawBrick(0, 6, 5, 5);
          drawBrick(6, 6, 11, 5);
          drawBrick(18, 6, 6, 5);
          drawBrick(0, 12, 11, 5);
          drawBrick(12, 12, 12, 5);
          drawBrick(0, 18, 5, 5);
          drawBrick(6, 18, 11, 5);
          drawBrick(18, 18, 6, 5);
          break;
        }

        case TileType.MAGIC_WALL: {
          const isActive = state.magicWallState === 'ACTIVE';
          const isExpired = state.magicWallState === 'EXPIRED';
          px(ctx, ox, oy, 0, 0, 24, 24, '#090D16');

          if (isExpired) {
            px(ctx, ox, oy, 1, 1, 22, 22, '#1E293B');
            px(ctx, ox, oy, 3, 3, 18, 18, '#334155');
          } else {
            const wave = (frame + x) % 4;
            const cA = isActive ? '#00F5FF' : '#38BDF8';
            const cB = isActive ? '#FACC15' : '#A855F7';
            const cC = isActive ? '#FFFFFF' : pal.brickPrimary;

            for (let row = 0; row < 4; row++) {
              const yPos = row * 6;
              const col = (row + wave) % 3 === 0 ? cA : (row + wave) % 3 === 1 ? cB : cC;
              if (row % 2 === 0) {
                px(ctx, ox, oy, 0, yPos, 11, 5, col);
                px(ctx, ox, oy, 12, yPos, 12, 5, col);
              } else {
                px(ctx, ox, oy, 0, yPos, 5, 5, col);
                px(ctx, ox, oy, 6, yPos, 11, 5, col);
                px(ctx, ox, oy, 18, yPos, 6, 5, col);
              }
            }
            if (isActive) {
              px(ctx, ox, oy, (frame * 5 + x * 3) % 20 + 2, (frame * 3) % 20 + 2, 2, 2, '#FFFFFF');
            }
          }
          break;
        }

        case TileType.DIRT: {
          px(ctx, ox, oy, 0, 0, 24, 24, pal.dirtSecondary);

          const seed = (x * 31 + y * 17) & 255;
          for (let py = 0; py < 24; py += 2) {
            for (let pxPos = (py % 4 === 0 ? 0 : 1); pxPos < 24; pxPos += 3) {
              const hash = (pxPos * 7 + py * 11 + seed) % 7;
              if (hash < 4) {
                px(ctx, ox, oy, pxPos, py, 2, 2, pal.dirtPrimary);
              } else if (hash === 5) {
                px(ctx, ox, oy, pxPos, py, 2, 1, '#F59E0B');
              }
            }
          }

          px(ctx, ox, oy, 4 + (seed % 5), 5, 2, 2, '#FDE68A');
          px(ctx, ox, oy, 14 + (seed % 4), 16, 2, 2, '#FDE68A');
          px(ctx, ox, oy, 9, 12 + (seed % 5), 1, 2, '#451A03');

          const upEmpty = y > 0 && state.tiles[y - 1][x] === TileType.EMPTY;
          const downEmpty = y < state.height - 1 && state.tiles[y + 1][x] === TileType.EMPTY;
          const leftEmpty = x > 0 && state.tiles[y][x - 1] === TileType.EMPTY;
          const rightEmpty = x < state.width - 1 && state.tiles[y][x + 1] === TileType.EMPTY;

          if (upEmpty) px(ctx, ox, oy, 0, 0, 24, 2, '#F59E0B');
          if (downEmpty) px(ctx, ox, oy, 0, 22, 24, 2, '#291002');
          if (leftEmpty) px(ctx, ox, oy, 0, 0, 2, 24, '#B45309');
          if (rightEmpty) px(ctx, ox, oy, 22, 0, 2, 24, '#291002');
          break;
        }

        case TileType.BOULDER: {
          const isFalling = state.meta[y][x].falling;
          px(ctx, ox, oy, 5, 1, 14, 22, '#0F172A');
          px(ctx, ox, oy, 3, 3, 18, 18, '#0F172A');
          px(ctx, ox, oy, 1, 6, 22, 12, '#0F172A');

          px(ctx, ox, oy, 5, 2, 14, 20, '#94A3B8');
          px(ctx, ox, oy, 3, 4, 18, 16, '#94A3B8');
          px(ctx, ox, oy, 2, 6, 20, 12, '#94A3B8');

          px(ctx, ox, oy, 6, 3, 9, 3, '#E2E8F0');
          px(ctx, ox, oy, 4, 5, 6, 5, '#E2E8F0');
          px(ctx, ox, oy, 6, 4, 4, 2, '#FFFFFF');
          px(ctx, ox, oy, 3, 7, 3, 4, '#CBD5E1');

          px(ctx, ox, oy, 14, 10, 7, 8, '#64748B');
          px(ctx, ox, oy, 8, 17, 11, 4, '#475569');
          px(ctx, ox, oy, 15, 14, 5, 4, '#475569');
          px(ctx, ox, oy, 11, 19, 7, 2, '#334155');

          px(ctx, ox, oy, 9, 8, 4, 1, '#475569');
          px(ctx, ox, oy, 12, 9, 2, 3, '#475569');
          px(ctx, ox, oy, 6, 13, 3, 2, '#64748B');

          if (isFalling) {
            px(ctx, ox, oy, 8, 0, 2, 2, '#CBD5E1');
            px(ctx, ox, oy, 14, 0, 2, 2, '#CBD5E1');
          }
          break;
        }

        case TileType.DIAMOND: {
          const sparkle = (frame + x + y) % 4;
          const core = sparkle === 0 ? '#FFFFFF' : pal.diamondPrimary;
          const mid = sparkle === 2 ? '#38BDF8' : '#0EA5E9';
          const dark = '#0369A1';

          px(ctx, ox, oy, 9, 1, 6, 22, '#082F49');
          px(ctx, ox, oy, 6, 4, 12, 16, '#082F49');
          px(ctx, ox, oy, 3, 7, 18, 10, '#082F49');
          px(ctx, ox, oy, 1, 10, 22, 4, '#082F49');

          px(ctx, ox, oy, 10, 2, 4, 20, mid);
          px(ctx, ox, oy, 7, 5, 10, 14, mid);
          px(ctx, ox, oy, 4, 8, 16, 8, mid);
          px(ctx, ox, oy, 2, 11, 20, 2, mid);

          px(ctx, ox, oy, 12, 12, 6, 5, dark);
          px(ctx, ox, oy, 10, 16, 4, 5, dark);

          px(ctx, ox, oy, 10, 5, 4, 12, core);
          px(ctx, ox, oy, 7, 8, 10, 6, core);
          px(ctx, ox, oy, 5, 11, 14, 2, core);

          px(ctx, ox, oy, 8, 6, 3, 4, '#FFFFFF');
          if (sparkle === 1) {
            px(ctx, ox, oy, 17, 3, 1, 5, '#FFFFFF');
            px(ctx, ox, oy, 15, 5, 5, 1, '#FFFFFF');
          } else if (sparkle === 3) {
            px(ctx, ox, oy, 4, 16, 1, 5, '#FACC15');
            px(ctx, ox, oy, 2, 18, 5, 1, '#FACC15');
          }
          break;
        }

        case TileType.EXIT: {
          if (state.exitOpen) {
            const flash = frame % 2 === 0;
            px(ctx, ox, oy, 0, 0, 24, 24, flash ? '#FACC15' : '#00E5FF');
            px(ctx, ox, oy, 2, 2, 20, 20, '#020617');
            px(ctx, ox, oy, 4, 4, 16, 16, flash ? '#00E5FF' : '#FACC15');
            px(ctx, ox, oy, 6, 6, 12, 12, '#0F172A');
            px(ctx, ox, oy, 9, 8, 6, 2, '#FFFFFF');
            px(ctx, ox, oy, 10, 11, 4, 2, '#FACC15');
            px(ctx, ox, oy, 11, 14, 2, 2, '#FFFFFF');
          } else {
            px(ctx, ox, oy, 0, 0, 24, 24, '#1E293B');
            px(ctx, ox, oy, 2, 2, 20, 20, '#475569');
            px(ctx, ox, oy, 4, 4, 16, 16, '#334155');
            px(ctx, ox, oy, 11, 4, 2, 16, '#64748B');
            px(ctx, ox, oy, 4, 11, 16, 2, '#64748B');
            px(ctx, ox, oy, 10, 10, 4, 4, frame % 4 === 0 ? '#EF4444' : '#991B1B');
          }
          break;
        }

        case TileType.FIREFLY: {
          const rot = frame % 4;
          px(ctx, ox, oy, 7, 7, 10, 10, '#991B1B');
          px(ctx, ox, oy, 9, 9, 6, 6, '#EF4444');
          px(ctx, ox, oy, 10, 10, 4, 4, '#FACC15');

          if (rot === 0 || rot === 2) {
            px(ctx, ox, oy, 2, 2, 6, 6, '#F97316');
            px(ctx, ox, oy, 16, 2, 6, 6, '#FACC15');
            px(ctx, ox, oy, 2, 16, 6, 6, '#FACC15');
            px(ctx, ox, oy, 16, 16, 6, 6, '#F97316');
            px(ctx, ox, oy, 4, 4, 2, 2, '#FFFFFF');
            px(ctx, ox, oy, 18, 18, 2, 2, '#FFFFFF');
          } else {
            px(ctx, ox, oy, 9, 1, 6, 5, '#FACC15');
            px(ctx, ox, oy, 9, 18, 6, 5, '#FACC15');
            px(ctx, ox, oy, 1, 9, 5, 6, '#F97316');
            px(ctx, ox, oy, 18, 9, 5, 6, '#F97316');
            px(ctx, ox, oy, 11, 2, 2, 2, '#FFFFFF');
            px(ctx, ox, oy, 11, 20, 2, 2, '#FFFFFF');
          }
          break;
        }

        case TileType.BUTTERFLY: {
          const flap = frame % 3;
          px(ctx, ox, oy, 11, 4, 2, 16, '#FFFFFF');
          px(ctx, ox, oy, 9, 2, 2, 2, '#FACC15');
          px(ctx, ox, oy, 13, 2, 2, 2, '#FACC15');

          if (flap === 0) {
            px(ctx, ox, oy, 2, 3, 8, 8, '#E879F9');
            px(ctx, ox, oy, 14, 3, 8, 8, '#E879F9');
            px(ctx, ox, oy, 4, 5, 4, 4, '#00F5FF');
            px(ctx, ox, oy, 16, 5, 4, 4, '#00F5FF');
            px(ctx, ox, oy, 3, 12, 7, 8, '#00F5FF');
            px(ctx, ox, oy, 14, 12, 7, 8, '#00F5FF');
            px(ctx, ox, oy, 5, 14, 3, 4, '#FACC15');
            px(ctx, ox, oy, 16, 14, 3, 4, '#FACC15');
          } else if (flap === 1) {
            px(ctx, ox, oy, 4, 4, 6, 7, '#00F5FF');
            px(ctx, ox, oy, 14, 4, 6, 7, '#00F5FF');
            px(ctx, ox, oy, 5, 12, 5, 7, '#E879F9');
            px(ctx, ox, oy, 14, 12, 5, 7, '#E879F9');
          } else {
            px(ctx, ox, oy, 7, 5, 4, 6, '#E879F9');
            px(ctx, ox, oy, 13, 5, 4, 6, '#E879F9');
            px(ctx, ox, oy, 7, 12, 4, 6, '#00F5FF');
            px(ctx, ox, oy, 13, 12, 4, 6, '#00F5FF');
          }
          break;
        }

        case TileType.AMOEBA: {
          const upA = y > 0 && state.tiles[y - 1][x] === TileType.AMOEBA;
          const downA = y < state.height - 1 && state.tiles[y + 1][x] === TileType.AMOEBA;
          const leftA = x > 0 && state.tiles[y][x - 1] === TileType.AMOEBA;
          const rightA = x < state.width - 1 && state.tiles[y][x + 1] === TileType.AMOEBA;

          const top = upA ? 0 : 2;
          const bottom = downA ? 24 : 22;
          const left = leftA ? 0 : 2;
          const right = rightA ? 24 : 22;

          px(ctx, ox, oy, left, top, right - left, bottom - top, '#14532D');
          px(
            ctx,
            ox,
            oy,
            left + (leftA ? 0 : 2),
            top + (upA ? 0 : 2),
            right - left - (leftA ? 0 : 2) - (rightA ? 0 : 2),
            bottom - top - (upA ? 0 : 2) - (downA ? 0 : 2),
            '#16A34A'
          );

          const pulse = (frame + x * 3 + y * 5) % 4;
          px(ctx, ox, oy, 5 + pulse, 5, 5, 5, '#22C55E');
          px(ctx, ox, oy, 6 + pulse, 6, 3, 3, '#86EFAC');
          px(ctx, ox, oy, 14 - pulse, 13, 5, 5, '#22C55E');
          px(ctx, ox, oy, 15 - pulse, 14, 2, 2, '#DCFCE7');
          break;
        }

        case TileType.EXPLOSION: {
          const timer = state.meta[y][x].explosionTimer;
          const makeDiam = state.meta[y][x].explosionDiamonds;
          const c1 = makeDiam ? '#00F5FF' : '#EF4444';
          const c2 = makeDiam ? '#FFFFFF' : '#FACC15';
          const radius = timer === 3 ? 10 : timer === 2 ? 8 : 5;
          px(ctx, ox, oy, 12 - radius, 12 - radius, radius * 2, radius * 2, c1);
          px(ctx, ox, oy, 12 - Math.floor(radius / 2), 12 - Math.floor(radius / 2), radius, radius, c2);
          break;
        }
      }
    }
  }

  if (state.playerAlive && !state.levelCleared) {
    const pox = offsetX + Math.round(cam.visualPlayerX * TILE_SIZE);
    const poy = offsetY + Math.round(cam.visualPlayerY * TILE_SIZE);
    drawPlayerSprite(ctx, pox, poy, state, frame, skinId);
  }

  for (const p of cam.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(offsetX + p.x), Math.round(offsetY + p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;

  if (crtEnabled) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let sy = 0; sy < viewH; sy += 3) {
      ctx.fillRect(0, sy, viewW, 1);
    }
    const grad = ctx.createRadialGradient(
      viewW / 2,
      viewH / 2,
      viewH * 0.36,
      viewW / 2,
      viewH / 2,
      viewW * 0.68
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
  }
}
