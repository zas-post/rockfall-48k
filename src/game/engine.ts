import { CAVES } from './levels';
import { speccyAudio } from './sound';
import { CaveDefinition, CellMeta, Direction, GameState, TileType } from './types';

export const TICKS_PER_SECOND = 7;
export const TICK_MS = 1000 / TICKS_PER_SECOND;

function createEmptyMeta(): CellMeta {
  return {
    falling: false,
    dir: Direction.LEFT,
    explosionTimer: 0,
    explosionDiamonds: false,
  };
}

function charToTile(ch: string): TileType {
  switch (ch) {
    case '#':
      return TileType.STEEL;
    case 'W':
      return TileType.BRICK;
    case 'M':
      return TileType.MAGIC_WALL;
    case '.':
      return TileType.DIRT;
    case 'O':
      return TileType.BOULDER;
    case '*':
      return TileType.DIAMOND;
    case 'P':
      return TileType.PLAYER;
    case 'E':
      return TileType.EXIT;
    case 'F':
      return TileType.FIREFLY;
    case 'B':
      return TileType.BUTTERFLY;
    case 'A':
      return TileType.AMOEBA;
    default:
      return TileType.EMPTY;
  }
}

export function createGameState(
  caveIndex: number,
  score: number = 0,
  lives: number = 3,
  caves: CaveDefinition[] = CAVES
): GameState {
  const safeIndex = Math.max(0, Math.min(caveIndex, caves.length - 1));
  const cave = caves[safeIndex];
  const height = cave.grid.length;
  const width = cave.grid[0].length;

  const tiles: TileType[][] = [];
  const meta: CellMeta[][] = [];

  let playerX = 1;
  let playerY = 1;
  let exitX = width - 2;
  let exitY = height - 2;

  for (let y = 0; y < height; y++) {
    const rowTiles: TileType[] = [];
    const rowMeta: CellMeta[] = [];
    const rowStr = cave.grid[y];
    for (let x = 0; x < width; x++) {
      const ch = x < rowStr.length ? rowStr[x] : '#';
      const tile = charToTile(ch);
      const cellMeta = createEmptyMeta();

      if (tile === TileType.PLAYER) {
        playerX = x;
        playerY = y;
      } else if (tile === TileType.EXIT) {
        exitX = x;
        exitY = y;
      } else if (tile === TileType.BUTTERFLY) {
        cellMeta.dir = Direction.RIGHT;
      } else if (tile === TileType.FIREFLY) {
        cellMeta.dir = Direction.LEFT;
      }

      rowTiles.push(tile);
      rowMeta.push(cellMeta);
    }
    tiles.push(rowTiles);
    meta.push(rowMeta);
  }

  return {
    caveIndex: safeIndex,
    width,
    height,
    tiles,
    meta,
    playerX,
    playerY,
    playerAlive: true,
    playerFacing: Direction.RIGHT,
    playerMoving: false,
    exitX,
    exitY,
    exitOpen: false,
    diamondsCollected: 0,
    diamondsRequired: cave.diamondsRequired,
    score,
    lives,
    timeLeft: cave.timeLimit,
    tickCount: 0,
    magicWallState: 'DORMANT',
    magicWallTicksLeft: cave.magicWallDuration * TICKS_PER_SECOND,
    pushCounter: 0,
    pushDir: null,
    borderFlashTicks: 0,
    levelCleared: false,
    deathTimer: 0,
    amoebaGrowRate: 0.045,
  };
}

function dirToDelta(dir: Direction): [number, number] {
  switch (dir) {
    case Direction.UP:
      return [0, -1];
    case Direction.RIGHT:
      return [1, 0];
    case Direction.DOWN:
      return [0, 1];
    case Direction.LEFT:
      return [-1, 0];
  }
}

function isRounded(tile: TileType): boolean {
  return (
    tile === TileType.BOULDER ||
    tile === TileType.DIAMOND ||
    tile === TileType.BRICK
  );
}

function collectDiamond(state: GameState, caves: CaveDefinition[] = CAVES) {
  const cave = caves[state.caveIndex] ?? CAVES[0];
  const wasOpen = state.exitOpen;
  state.diamondsCollected += 1;
  state.score += state.exitOpen ? cave.bonusDiamondValue : cave.diamondValue;

  if (!wasOpen && state.diamondsCollected >= state.diamondsRequired) {
    state.exitOpen = true;
    state.borderFlashTicks = 5;
    speccyAudio.play('exit_open');
  } else {
    speccyAudio.play('diamond');
  }
}

function triggerExplosion(
  state: GameState,
  cx: number,
  cy: number,
  spawnDiamonds: boolean,
  moved: boolean[][]
) {
  speccyAudio.play('explosion');
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx < 0 || ty < 0 || tx >= state.width || ty >= state.height) continue;

      const target = state.tiles[ty][tx];
      if (target === TileType.STEEL || target === TileType.EXIT) continue;

      if (target === TileType.PLAYER) {
        state.playerAlive = false;
        state.deathTimer = 10;
        speccyAudio.play('die');
      }

      state.tiles[ty][tx] = TileType.EXPLOSION;
      state.meta[ty][tx] = {
        falling: false,
        dir: Direction.UP,
        explosionTimer: 3,
        explosionDiamonds: spawnDiamonds,
      };
      moved[ty][tx] = true;
    }
  }
}

export interface StepInput {
  moveDir: Direction | null;
  snapDig: boolean;
}

export function stepGame(
  state: GameState,
  input: StepInput,
  caves: CaveDefinition[] = CAVES
): void {
  if (state.levelCleared) return;

  state.tickCount += 1;
  state.playerMoving = false;

  if (state.borderFlashTicks > 0) {
    state.borderFlashTicks -= 1;
  }

  // Countdown timer every TICKS_PER_SECOND ticks
  if (state.playerAlive && state.tickCount % TICKS_PER_SECOND === 0) {
    if (state.timeLeft > 0) {
      state.timeLeft -= 1;
      if (state.timeLeft > 0 && state.timeLeft <= 10) {
        speccyAudio.play('tick_low');
      }
      if (state.timeLeft === 0) {
        state.playerAlive = false;
        state.deathTimer = 10;
        speccyAudio.play('die');
      }
    }
  }

  if (!state.playerAlive && state.deathTimer > 0) {
    state.deathTimer -= 1;
  }

  if (state.magicWallState === 'ACTIVE') {
    state.magicWallTicksLeft -= 1;
    if (state.magicWallTicksLeft <= 0) {
      state.magicWallState = 'EXPIRED';
    }
  }

  const moved: boolean[][] = Array.from({ length: state.height }, () =>
    Array(state.width).fill(false)
  );

  // 1. Player Movement / Snap-Dig
  if (state.playerAlive && input.moveDir !== null) {
    const dir = input.moveDir;
    state.playerFacing = dir;
    const [dx, dy] = dirToDelta(dir);
    const nx = state.playerX + dx;
    const ny = state.playerY + dy;

    if (nx >= 0 && ny >= 0 && nx < state.width && ny < state.height) {
      const target = state.tiles[ny][nx];

      if (input.snapDig) {
        state.pushCounter = 0;
        if (target === TileType.DIRT) {
          state.tiles[ny][nx] = TileType.EMPTY;
          speccyAudio.play('dig');
        } else if (target === TileType.DIAMOND && !state.meta[ny][nx].falling) {
          state.tiles[ny][nx] = TileType.EMPTY;
          collectDiamond(state, caves);
        }
      } else {
        if (target === TileType.EMPTY) {
          state.tiles[state.playerY][state.playerX] = TileType.EMPTY;
          state.tiles[ny][nx] = TileType.PLAYER;
          state.playerX = nx;
          state.playerY = ny;
          state.playerMoving = true;
          state.pushCounter = 0;
          moved[ny][nx] = true;
          speccyAudio.play('step');
        } else if (target === TileType.DIRT) {
          state.tiles[state.playerY][state.playerX] = TileType.EMPTY;
          state.tiles[ny][nx] = TileType.PLAYER;
          state.playerX = nx;
          state.playerY = ny;
          state.playerMoving = true;
          state.pushCounter = 0;
          moved[ny][nx] = true;
          speccyAudio.play('dig');
        } else if (target === TileType.DIAMOND) {
          state.tiles[state.playerY][state.playerX] = TileType.EMPTY;
          state.tiles[ny][nx] = TileType.PLAYER;
          state.meta[ny][nx] = createEmptyMeta();
          state.playerX = nx;
          state.playerY = ny;
          state.playerMoving = true;
          state.pushCounter = 0;
          moved[ny][nx] = true;
          collectDiamond(state, caves);
        } else if (target === TileType.EXIT && state.exitOpen) {
          state.tiles[state.playerY][state.playerX] = TileType.EMPTY;
          state.tiles[ny][nx] = TileType.PLAYER;
          state.playerX = nx;
          state.playerY = ny;
          state.levelCleared = true;
          state.score += state.timeLeft * 10;
          speccyAudio.play('win');
          return;
        } else if (
          target === TileType.BOULDER &&
          !state.meta[ny][nx].falling &&
          (dir === Direction.LEFT || dir === Direction.RIGHT)
        ) {
          const pushTargetX = nx + dx;
          if (
            pushTargetX >= 0 &&
            pushTargetX < state.width &&
            state.tiles[ny][pushTargetX] === TileType.EMPTY
          ) {
            if (state.pushDir === dir) {
              state.pushCounter += 1;
            } else {
              state.pushDir = dir;
              state.pushCounter = 1;
            }

            if (state.pushCounter >= 2) {
              state.tiles[ny][pushTargetX] = TileType.BOULDER;
              state.meta[ny][pushTargetX] = createEmptyMeta();
              moved[ny][pushTargetX] = true;

              state.tiles[state.playerY][state.playerX] = TileType.EMPTY;
              state.tiles[ny][nx] = TileType.PLAYER;
              state.meta[ny][nx] = createEmptyMeta();
              state.playerX = nx;
              state.playerY = ny;
              state.playerMoving = true;
              state.pushCounter = 0;
              moved[ny][nx] = true;
              speccyAudio.play('step');
            }
          } else {
            state.pushCounter = 0;
          }
        } else if (target === TileType.FIREFLY || target === TileType.BUTTERFLY) {
          triggerExplosion(state, nx, ny, target === TileType.BUTTERFLY, moved);
        } else {
          state.pushCounter = 0;
        }
      }
    }
  } else {
    state.pushCounter = 0;
  }

  // 2. Scan World Grid (Top to Bottom, Left to Right)
  const amoebaCells: Array<[number, number]> = [];
  let amoebaCanGrow = false;
  const amoebaGrowthCandidates: Array<[number, number]> = [];

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (moved[y][x]) continue;
      const tile = state.tiles[y][x];

      if (tile === TileType.EXPLOSION) {
        state.meta[y][x].explosionTimer -= 1;
        if (state.meta[y][x].explosionTimer <= 0) {
          const makeDiamond = state.meta[y][x].explosionDiamonds;
          state.tiles[y][x] = makeDiamond ? TileType.DIAMOND : TileType.EMPTY;
          state.meta[y][x] = createEmptyMeta();
        }
        continue;
      }

      if (tile === TileType.BOULDER || tile === TileType.DIAMOND) {
        const belowY = y + 1;
        if (belowY < state.height) {
          const belowTile = state.tiles[belowY][x];
          const isFalling = state.meta[y][x].falling;

          if (belowTile === TileType.EMPTY) {
            state.tiles[belowY][x] = tile;
            state.meta[belowY][x] = {
              ...state.meta[y][x],
              falling: true,
            };
            state.tiles[y][x] = TileType.EMPTY;
            state.meta[y][x] = createEmptyMeta();
            moved[belowY][x] = true;
            continue;
          }

          if (
            isFalling &&
            belowTile === TileType.MAGIC_WALL &&
            state.magicWallState !== 'EXPIRED'
          ) {
            if (state.magicWallState === 'DORMANT') {
              state.magicWallState = 'ACTIVE';
            }
            state.tiles[y][x] = TileType.EMPTY;
            state.meta[y][x] = createEmptyMeta();

            const outY = y + 2;
            if (outY < state.height && state.tiles[outY][x] === TileType.EMPTY) {
              const converted =
                tile === TileType.BOULDER ? TileType.DIAMOND : TileType.BOULDER;
              state.tiles[outY][x] = converted;
              state.meta[outY][x] = {
                ...createEmptyMeta(),
                falling: true,
              };
              moved[outY][x] = true;
              speccyAudio.play('magic_convert');
            }
            continue;
          }

          if (
            isFalling &&
            (belowTile === TileType.PLAYER ||
              belowTile === TileType.FIREFLY ||
              belowTile === TileType.BUTTERFLY)
          ) {
            triggerExplosion(
              state,
              x,
              belowY,
              belowTile === TileType.BUTTERFLY,
              moved
            );
            continue;
          }

          // Try rolling off rounded surfaces
          if (isRounded(belowTile)) {
            if (
              x - 1 >= 0 &&
              state.tiles[y][x - 1] === TileType.EMPTY &&
              state.tiles[belowY][x - 1] === TileType.EMPTY
            ) {
              state.tiles[y][x - 1] = tile;
              state.meta[y][x - 1] = {
                ...state.meta[y][x],
                falling: true,
              };
              state.tiles[y][x] = TileType.EMPTY;
              state.meta[y][x] = createEmptyMeta();
              moved[y][x - 1] = true;
              continue;
            }

            if (
              x + 1 < state.width &&
              state.tiles[y][x + 1] === TileType.EMPTY &&
              state.tiles[belowY][x + 1] === TileType.EMPTY
            ) {
              state.tiles[y][x + 1] = tile;
              state.meta[y][x + 1] = {
                ...state.meta[y][x],
                falling: true,
              };
              state.tiles[y][x] = TileType.EMPTY;
              state.meta[y][x] = createEmptyMeta();
              moved[y][x + 1] = true;
              continue;
            }
          }

          // Landed
          if (isFalling) {
            state.meta[y][x].falling = false;
            speccyAudio.play('boulder_land');
          }
        }
        continue;
      }

      if (tile === TileType.FIREFLY || tile === TileType.BUTTERFLY) {
        // Check contact with player or amoeba
        const neighbors: Array<[number, number]> = [
          [x, y - 1],
          [x + 1, y],
          [x, y + 1],
          [x - 1, y],
        ];
        let touchedHazard = false;
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= state.width || ny >= state.height) continue;
          const nt = state.tiles[ny][nx];
          if (nt === TileType.PLAYER || nt === TileType.AMOEBA) {
            touchedHazard = true;
            break;
          }
        }
        if (touchedHazard) {
          triggerExplosion(state, x, y, tile === TileType.BUTTERFLY, moved);
          continue;
        }

        const curDir = state.meta[y][x].dir;
        const preferredTurn =
          tile === TileType.FIREFLY ? (curDir + 3) % 4 : (curDir + 1) % 4;
        const fallbackTurn =
          tile === TileType.FIREFLY ? (curDir + 1) % 4 : (curDir + 3) % 4;

        const [pdx, pdy] = dirToDelta(preferredTurn);
        const px = x + pdx;
        const py = y + pdy;

        const [sdx, sdy] = dirToDelta(curDir);
        const sx = x + sdx;
        const sy = y + sdy;

        // Only turn inward toward the wall-hand if rounding a wall corner (wall diagonally behind wall-hand),
        // otherwise fly straight until hitting a wall so enemies patrol room perimeters instead of spinning in 2x2 loops.
        const bx = x + pdx - sdx;
        const by = y + pdy - sdy;
        const hasBackCornerWall =
          bx >= 0 &&
          by >= 0 &&
          bx < state.width &&
          by < state.height &&
          state.tiles[by][bx] !== TileType.EMPTY;

        if (
          hasBackCornerWall &&
          px >= 0 &&
          py >= 0 &&
          px < state.width &&
          py < state.height &&
          state.tiles[py][px] === TileType.EMPTY
        ) {
          state.tiles[py][px] = tile;
          state.meta[py][px] = {
            ...state.meta[y][x],
            dir: preferredTurn,
          };
          state.tiles[y][x] = TileType.EMPTY;
          state.meta[y][x] = createEmptyMeta();
          moved[py][px] = true;
        } else if (
          sx >= 0 &&
          sy >= 0 &&
          sx < state.width &&
          sy < state.height &&
          state.tiles[sy][sx] === TileType.EMPTY
        ) {
          state.tiles[sy][sx] = tile;
          state.meta[sy][sx] = {
            ...state.meta[y][x],
            dir: curDir,
          };
          state.tiles[y][x] = TileType.EMPTY;
          state.meta[y][x] = createEmptyMeta();
          moved[sy][sx] = true;
        } else {
          state.meta[y][x].dir = fallbackTurn;
        }
        continue;
      }

      if (tile === TileType.AMOEBA) {
        amoebaCells.push([x, y]);
        const neighbors: Array<[number, number]> = [
          [x, y - 1],
          [x + 1, y],
          [x, y + 1],
          [x - 1, y],
        ];
        const growTargets: Array<[number, number]> = [];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= state.width || ny >= state.height) continue;
          const nt = state.tiles[ny][nx];
          if (nt === TileType.EMPTY || nt === TileType.DIRT) {
            amoebaCanGrow = true;
            growTargets.push([nx, ny]);
          }
        }
        if (growTargets.length > 0 && Math.random() < state.amoebaGrowRate) {
          const pick = growTargets[Math.floor(Math.random() * growTargets.length)];
          amoebaGrowthCandidates.push(pick);
        }
      }
    }
  }

  // 3. Apply Amoeba growth or transformation
  if (amoebaCells.length > 0) {
    const cave = caves[state.caveIndex] ?? CAVES[0];
    if (!amoebaCanGrow) {
      for (const [ax, ay] of amoebaCells) {
        state.tiles[ay][ax] = TileType.DIAMOND;
        state.meta[ay][ax] = createEmptyMeta();
      }
      speccyAudio.play('diamond');
    } else if (amoebaCells.length >= cave.amoebaMaxSize) {
      for (const [ax, ay] of amoebaCells) {
        state.tiles[ay][ax] = TileType.BOULDER;
        state.meta[ay][ax] = createEmptyMeta();
      }
      speccyAudio.play('boulder_land');
    } else {
      for (const [gx, gy] of amoebaGrowthCandidates) {
        const cur = state.tiles[gy][gx];
        if (cur === TileType.EMPTY || cur === TileType.DIRT) {
          state.tiles[gy][gx] = TileType.AMOEBA;
          state.meta[gy][gx] = createEmptyMeta();
        }
      }
    }
  }
}
