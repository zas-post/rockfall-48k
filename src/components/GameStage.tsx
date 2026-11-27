import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { createGameState, stepGame, TICK_MS } from '../game/engine';
import { getCaveText, UI_TEXT } from '../game/i18n';
import {
  isItchMode,
  isStaticReleaseMode,
  isYandexMode,
  notifyPortalGameplay,
  submitLeaderboardScore,
  triggerInterstitialIfReady,
} from '../game/monetization';
import {
  CameraState,
  createCameraState,
  renderGame,
  TILE_SIZE,
  updateCamera,
  VIEW_COLS,
  VIEW_ROWS,
} from '../game/renderer';
import { speccyAudio } from '../game/sound';
import {
  AdPlacement,
  CaveDefinition,
  Direction,
  GamePhase,
  GameState,
  Language,
  MinerSkinId,
} from '../game/types';

interface GameStageProps {
  lang: Language;
  onToggleLanguage: () => void;
  caves: CaveDefinition[];
  initialCaveIndex: number;
  startTrigger: number;
  highScore: number;
  coins: number;
  equippedSkin: MinerSkinId;
  adFree: boolean;
  startExtraLife: boolean;
  startExtraTime: boolean;
  onConsumeBoosters: () => void;
  onEarnCoins: (amount: number) => void;
  onHighScoreChange: (score: number) => void;
  onCaveCleared: (caveId: number) => void;
  onRequestRewardedAd: (placement: AdPlacement, onReward: () => void) => void;
  isActiveTab?: boolean;
}

interface HudSnapshot {
  caveIndex: number;
  diamondsCollected: number;
  diamondsRequired: number;
  exitOpen: boolean;
  score: number;
  lives: number;
  timeLeft: number;
  magicWallState: GameState['magicWallState'];
  magicWallSeconds: number;
}

function extractHud(state: GameState): HudSnapshot {
  return {
    caveIndex: state.caveIndex,
    diamondsCollected: state.diamondsCollected,
    diamondsRequired: state.diamondsRequired,
    exitOpen: state.exitOpen,
    score: state.score,
    lives: state.lives,
    timeLeft: state.timeLeft,
    magicWallState: state.magicWallState,
    magicWallSeconds: Math.ceil(state.magicWallTicksLeft / 7),
  };
}

export const GameStage: React.FC<GameStageProps> = ({
  lang,
  onToggleLanguage,
  caves,
  initialCaveIndex,
  startTrigger,
  highScore,
  coins,
  equippedSkin,
  adFree,
  startExtraLife,
  startExtraTime,
  onConsumeBoosters,
  onEarnCoins,
  onHighScoreChange,
  onCaveCleared,
  onRequestRewardedAd,
  isActiveTab = true,
}) => {
  const hudText = UI_TEXT[lang].hud;
  const ovText = UI_TEXT[lang].overlays;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>(createGameState(initialCaveIndex, 0, 3, caves));
  const camRef = useRef<CameraState>(createCameraState(stateRef.current));
  const phaseRef = useRef<GamePhase>('TITLE_MENU');
  const caveEntryScoreRef = useRef<number>(0);

  const activeDirRef = useRef<Direction | null>(null);
  const queuedDirRef = useRef<Direction | null>(null);
  const shiftHeldRef = useRef<boolean>(false);

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(() => extractHud(stateRef.current));
  const [muted, setMuted] = useState<boolean>(false);
  const [crtEnabled, setCrtEnabled] = useState<boolean>(true);
  const [snapDigMode, setSnapDigMode] = useState<boolean>(false);
  const [timeBoostUsedInCave, setTimeBoostUsedInCave] = useState<boolean>(false);
  const [reviveUsedInRun, setReviveUsedInRun] = useState<boolean>(false);

  const [playerName, setPlayerName] = useState<string>('');
  const [submitStatus, setSubmitStatus] = useState<string>('');
  const [submittingScore, setSubmittingScore] = useState<boolean>(false);

  const cavesRef = useRef<CaveDefinition[]>(caves);
  cavesRef.current = caves;

  const skinRef = useRef<MinerSkinId>(equippedSkin);
  skinRef.current = equippedSkin;

  const crtEnabledRef = useRef<boolean>(true);
  crtEnabledRef.current = crtEnabled;

  const snapDigModeRef = useRef<boolean>(false);
  snapDigModeRef.current = snapDigMode;

  const highScoreRef = useRef<number>(highScore);
  highScoreRef.current = highScore;

  const isActiveTabRef = useRef<boolean>(isActiveTab);
  isActiveTabRef.current = isActiveTab;

  const staticRelease = isStaticReleaseMode();
  const itchBuild = isItchMode();

  const setPhaseSynced = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    setPhase(next);
    notifyPortalGameplay(next === 'PLAYING');
  }, []);

  // Auto-pause & suspend audio on tab hide / window blur (required by Yandex Games moderation)
  useEffect(() => {
    const handleVisibilityOrBlur = () => {
      if (document.hidden) {
        speccyAudio.setAdSuspended(true);
        if (phaseRef.current === 'PLAYING') {
          activeDirRef.current = null;
          queuedDirRef.current = null;
          shiftHeldRef.current = false;
          setPhaseSynced('PAUSED');
        }
      } else {
        speccyAudio.setAdSuspended(false);
      }
    };

    const handleBlur = () => {
      speccyAudio.setAdSuspended(true);
      if (phaseRef.current === 'PLAYING') {
        activeDirRef.current = null;
        queuedDirRef.current = null;
        shiftHeldRef.current = false;
        setPhaseSynced('PAUSED');
      }
    };

    const handleFocus = () => {
      if (!document.hidden) {
        speccyAudio.setAdSuspended(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrBlur);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrBlur);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [setPhaseSynced]);

  // Auto-pause if user navigates to another tab (e.g. Caves, Shop, Editor)
  useEffect(() => {
    if (!isActiveTab && phaseRef.current === 'PLAYING') {
      activeDirRef.current = null;
      queuedDirRef.current = null;
      shiftHeldRef.current = false;
      setPhaseSynced('PAUSED');
    }
  }, [isActiveTab, setPhaseSynced]);

  const loadCave = useCallback(
    (
      caveIndex: number,
      keepScore: number,
      keepLives: number,
      nextPhase: GamePhase,
      applyRunBoosters: boolean = false,
      preserveEntryScore: boolean = false
    ) => {
      const bonusLife = applyRunBoosters && startExtraLife ? 1 : 0;
      const bonusTime = applyRunBoosters && startExtraTime ? 30 : 0;
      const nextState = createGameState(
        caveIndex,
        keepScore,
        keepLives + bonusLife,
        cavesRef.current
      );
      nextState.timeLeft += bonusTime;
      if (applyRunBoosters && (startExtraLife || startExtraTime)) {
        onConsumeBoosters();
      }
      if (!preserveEntryScore) {
        caveEntryScoreRef.current = keepScore;
      }
      stateRef.current = nextState;
      camRef.current = createCameraState(nextState);
      activeDirRef.current = null;
      queuedDirRef.current = null;
      shiftHeldRef.current = false;
      setTimeBoostUsedInCave(false);
      setSubmitStatus('');
      setHud(extractHud(nextState));
      setPhaseSynced(nextPhase);
    },
    [setPhaseSynced, startExtraLife, startExtraTime, onConsumeBoosters]
  );

  useEffect(() => {
    if (startTrigger > 0) {
      setReviveUsedInRun(false);
      loadCave(initialCaveIndex, 0, 3, 'PLAYING', true);
    }
  }, [initialCaveIndex, startTrigger, loadCave]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    speccyAudio.setMuted(next);
  }, [muted]);

  const handleRestartCave = useCallback(() => {
    const cur = stateRef.current;
    loadCave(
      cur.caveIndex,
      caveEntryScoreRef.current,
      Math.max(1, cur.lives),
      'PLAYING',
      false,
      true
    );
  }, [loadCave]);

  const handleFullRestart = useCallback(() => {
    setReviveUsedInRun(false);
    loadCave(0, 0, 3, 'PLAYING', true);
  }, [loadCave]);

  const handleNextCave = useCallback(async () => {
    const cur = stateRef.current;
    const nextIndex = cur.caveIndex + 1;
    if (nextIndex < cavesRef.current.length) {
      await triggerInterstitialIfReady(adFree);
      loadCave(nextIndex, cur.score, cur.lives, 'PLAYING', false);
    } else {
      setPhaseSynced('VICTORY');
    }
  }, [loadCave, setPhaseSynced, adFree]);

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'PLAYING') {
      activeDirRef.current = null;
      queuedDirRef.current = null;
      shiftHeldRef.current = false;
      setPhaseSynced('PAUSED');
    } else if (phaseRef.current === 'PAUSED') {
      activeDirRef.current = null;
      queuedDirRef.current = null;
      shiftHeldRef.current = false;
      setPhaseSynced('PLAYING');
    }
  }, [setPhaseSynced]);

  const handleRewardedRevive = () => {
    onRequestRewardedAd('rewarded_revive', () => {
      const cur = stateRef.current;
      setReviveUsedInRun(true);
      loadCave(cur.caveIndex, cur.score, 1, 'PLAYING', false);
    });
  };

  const handleRewardedTimeBoost = () => {
    onRequestRewardedAd('rewarded_time', () => {
      stateRef.current.timeLeft += 30;
      setTimeBoostUsedInCave(true);
      setHud(extractHud(stateRef.current));
      setPhaseSynced('PLAYING');
    });
  };

  const handleLeaderboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) {
      setSubmitStatus(ovText.enterNameErr);
      return;
    }
    setSubmittingScore(true);
    setSubmitStatus('');
    const result = await submitLeaderboardScore(
      playerName.trim(),
      hud.score,
      hud.caveIndex + 1
    );
    setSubmittingScore(false);
    if (result.error) {
      setSubmitStatus(result.error);
    } else {
      setSubmitStatus(ovText.scoreSaved);
    }
  };

  useEffect(() => {
    const keyToDir = (key: string): Direction | null => {
      switch (key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
        case 'ц':
        case 'Ц':
          return Direction.UP;
        case 'ArrowRight':
        case 'd':
        case 'D':
        case 'в':
        case 'В':
          return Direction.RIGHT;
        case 'ArrowDown':
        case 's':
        case 'S':
        case 'ы':
        case 'Ы':
          return Direction.DOWN;
        case 'ArrowLeft':
        case 'a':
        case 'A':
        case 'ф':
        case 'Ф':
          return Direction.LEFT;
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isActiveTabRef.current) return;
      if (
        document.activeElement &&
        (document.activeElement.tagName === 'INPUT' ||
          document.activeElement.tagName === 'TEXTAREA')
      ) {
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === ' '
      ) {
        e.preventDefault();
      }

      if (e.key === 'Shift' || (e.key === ' ' && phaseRef.current === 'PLAYING')) {
        shiftHeldRef.current = true;
      }

      if (e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З' || e.key === 'Escape') {
        if (phaseRef.current === 'PLAYING' || phaseRef.current === 'PAUSED') {
          e.preventDefault();
          togglePause();
          return;
        }
      }

      if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
        if (phaseRef.current === 'PLAYING') {
          e.preventDefault();
          handleRestartCave();
          return;
        }
      }

      if (e.key === 'Enter' || e.key === ' ') {
        if (phaseRef.current === 'TITLE_MENU') {
          e.preventDefault();
          loadCave(initialCaveIndex, 0, 3, 'PLAYING', true);
          return;
        }
        if (phaseRef.current === 'ROUND_SUMMARY') {
          e.preventDefault();
          handleNextCave();
          return;
        }
        if (phaseRef.current === 'GAME_OVER' || phaseRef.current === 'VICTORY') {
          e.preventDefault();
          handleFullRestart();
          return;
        }
      }

      const dir = keyToDir(e.key);
      if (dir !== null && phaseRef.current === 'PLAYING') {
        activeDirRef.current = dir;
        queuedDirRef.current = dir;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!isActiveTabRef.current) return;
      if (e.key === 'Shift' || e.key === ' ') {
        shiftHeldRef.current = false;
      }
      const dir = keyToDir(e.key);
      if (dir !== null && activeDirRef.current === dir) {
        activeDirRef.current = null;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [initialCaveIndex, loadCave, handleNextCave, handleFullRestart, handleRestartCave, togglePause]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;

    const loop = (now: number) => {
      const dt = Math.min(100, now - lastTime);
      lastTime = now;

      const state = stateRef.current;

      if (phaseRef.current === 'PLAYING') {
        accumulator += dt;
        while (accumulator >= TICK_MS) {
          accumulator -= TICK_MS;

          const dir = queuedDirRef.current !== null ? queuedDirRef.current : activeDirRef.current;
          queuedDirRef.current = null;

          stepGame(
            state,
            {
              moveDir: dir,
              snapDig: shiftHeldRef.current || snapDigModeRef.current,
            },
            cavesRef.current
          );

          if (state.score > highScoreRef.current) {
            highScoreRef.current = state.score;
            onHighScoreChange(state.score);
          }

          if (state.levelCleared) {
            const cave = cavesRef.current[state.caveIndex] ?? cavesRef.current[0];
            onCaveCleared(cave.id);
            const bonusCoins = 30 + Math.max(0, state.diamondsCollected - state.diamondsRequired) * 10;
            onEarnCoins(bonusCoins);

            if (state.caveIndex + 1 >= cavesRef.current.length) {
              setPhaseSynced('VICTORY');
              if (isYandexMode() && state.score > 0) {
                submitLeaderboardScore('Player', state.score, state.caveIndex + 1).catch(() => {});
              }
            } else {
              setPhaseSynced('ROUND_SUMMARY');
            }
            setHud(extractHud(state));
            break;
          }

          if (!state.playerAlive && state.deathTimer === 0) {
            const remainingLives = state.lives - 1;
            if (remainingLives <= 0) {
              state.lives = 0;
              setHud(extractHud(state));
              setPhaseSynced('GAME_OVER');
              if (isYandexMode() && state.score > 0) {
                submitLeaderboardScore('Player', state.score, state.caveIndex + 1).catch(() => {});
              }
            } else {
              const retryState = createGameState(
                state.caveIndex,
                state.score,
                remainingLives,
                cavesRef.current
              );
              stateRef.current = retryState;
              camRef.current = createCameraState(retryState);
              setHud(extractHud(retryState));
            }
            break;
          }

          setHud(extractHud(state));
        }
      }

      updateCamera(camRef.current, stateRef.current, dt, cavesRef.current);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          renderGame(
            ctx,
            stateRef.current,
            camRef.current,
            now,
            crtEnabledRef.current,
            cavesRef.current,
            skinRef.current
          );
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [onHighScoreChange, onCaveCleared, onEarnCoins, setPhaseSynced]);

  const handleTouchDir = (dir: Direction | null) => {
    activeDirRef.current = dir;
    if (dir !== null) {
      queuedDirRef.current = dir;
    }
  };

  const cave = caves[hud.caveIndex] ?? caves[0];
  const caveText = getCaveText(cave, lang);

  return (
    <div className="w-full max-w-[960px] mx-auto flex flex-col items-center gap-4">
      {/* Compact Arcade HUD */}
      <div className="w-full bg-[#131720] border border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col min-w-0">
          <span className="font-display text-base font-bold text-slate-100 truncate">
            {caveText.title}
          </span>
          <span className="text-xs text-slate-400 truncate">
            {caveText.subtitle}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-sm">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">{hudText.diamonds}</span>
            <span className={hud.exitOpen ? 'text-cyan-400 font-bold' : 'text-slate-100 font-bold'}>
              {hud.diamondsCollected}/{hud.diamondsRequired}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">{hudText.time}</span>
            <span className={hud.timeLeft <= 15 ? 'text-rose-400 font-bold' : 'text-amber-400 font-bold'}>
              {String(hud.timeLeft).padStart(3, '0')}{hudText.secShort}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">{hudText.score}</span>
            <span className="text-slate-100 font-bold">
              {String(hud.score).padStart(6, '0')}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">{hudText.lives}</span>
            <span className="text-emerald-400 font-bold">{hud.lives}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">{hudText.coins}</span>
            <span className="text-amber-300 font-bold">{coins}</span>
          </div>
          {hud.magicWallState === 'ACTIVE' && (
            <div className="flex items-center gap-1.5">
              <span className="text-cyan-400">{hudText.wall}</span>
              <span className="text-cyan-300 font-bold">{hud.magicWallSeconds}{hudText.secShort}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="px-2.5 py-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-xs font-mono font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            title="Switch Language (RU / EN)"
          >
            {lang.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={() => setCrtEnabled((v) => !v)}
            aria-label={crtEnabled ? hudText.crtOnTitle : hudText.crtOffTitle}
            className={`px-2.5 py-1.5 rounded-md text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              crtEnabled
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
            title={crtEnabled ? hudText.crtOnTitle : hudText.crtOffTitle}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>CRT</span>
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? hudText.unmuteTitle : hudText.muteTitle}
            className="p-2 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
            title={muted ? hudText.unmuteTitle : hudText.muteTitle}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={togglePause}
            disabled={phase !== 'PLAYING' && phase !== 'PAUSED'}
            className="px-3 py-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            {phase === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{phase === 'PAUSED' ? hudText.resume : hudText.pause}</span>
          </button>
          <button
            type="button"
            onClick={handleRestartCave}
            className="px-3 py-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            title={hudText.restartTitle}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{hudText.restart}</span>
          </button>
        </div>
      </div>

      {/* Bezel + Viewport */}
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="relative w-full max-w-[780px] bg-black border-2 border-slate-700 rounded-lg overflow-hidden shadow-2xl select-none"
      >
        <canvas
          ref={canvasRef}
          width={VIEW_COLS * TILE_SIZE}
          height={VIEW_ROWS * TILE_SIZE}
          onContextMenu={(e) => e.preventDefault()}
          className="pixel-canvas w-full h-auto block aspect-[3/2]"
        />

        {/* Overlay: Title Menu */}
        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-[#0B0D12]/88 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
            <p className="text-xs font-mono text-cyan-400 tracking-wider mb-2">
              {ovText.edition}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight mb-3 text-balance">
              Rockfall 48K
            </h1>
            <p className="text-sm text-slate-300 max-w-md mb-6 leading-relaxed">
              {ovText.titleDesc}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400 mb-6">
              <span>{ovText.controls1}</span>
              <span aria-hidden="true">·</span>
              <span>{ovText.controls2}</span>
              <span aria-hidden="true">·</span>
              <span>{ovText.controls3}</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => loadCave(initialCaveIndex, 0, 3, 'PLAYING', true)}
                className="px-6 py-2.5 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {ovText.startGame}
              </button>
              <button
                type="button"
                onClick={onToggleLanguage}
                className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'ru' ? 'English' : 'Русский'}
              </button>
            </div>
          </div>
        )}

        {/* Overlay: Paused */}
        {phase === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#0B0D12]/85 flex flex-col items-center justify-center p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-white mb-2">
              {ovText.pauseTitle}
            </h2>
            <p className="text-sm text-slate-300 mb-5">{ovText.pauseDesc}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={togglePause}
                className="px-5 py-2 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {hudText.resume}
              </button>
              {!timeBoostUsedInCave && !itchBuild && (
                <button
                  type="button"
                  onClick={handleRewardedTimeBoost}
                  className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {ovText.add30sAd}
                </button>
              )}
              <button
                type="button"
                onClick={handleRestartCave}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {ovText.restartCaveBtn}
              </button>
            </div>
          </div>
        )}

        {/* Overlay: Round Summary */}
        {phase === 'ROUND_SUMMARY' && (
          <div className="absolute inset-0 bg-[#0B0D12]/88 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-xs font-mono text-emerald-400 mb-1">
              {ovText.caveCleared}
            </p>
            <h2 className="font-display text-2xl font-bold text-white mb-3">
              {caveText.title}
            </h2>
            <div className="flex flex-wrap items-center justify-center gap-4 font-mono tabular-nums text-sm text-slate-200 mb-6">
              <span>
                {ovText.diamondsCollectedLabel}: {hud.diamondsCollected}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {ovText.timeBonusLabel}: +{hud.timeLeft * 10}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">
                +{30 + Math.max(0, hud.diamondsCollected - hud.diamondsRequired) * 10}{' '}
                {ovText.coinsUnit}
              </span>
            </div>
            <button
              type="button"
              onClick={handleNextCave}
              className="px-6 py-2.5 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {ovText.nextCave}
            </button>
          </div>
        )}

        {/* Overlay: Game Over */}
        {phase === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#0B0D12]/90 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-xs font-mono text-rose-400 mb-1">{ovText.noLives}</p>
            <h2 className="font-display text-3xl font-bold text-white mb-2">
              {ovText.gameOver}
            </h2>
            <div className="flex items-center gap-4 font-mono tabular-nums text-sm text-slate-300 mb-4">
              <span>
                {ovText.finalScore}: {hud.score}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {ovText.bestScore}: {Math.max(highScore, hud.score)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 mb-4">
              {!reviveUsedInRun && !itchBuild && (
                <button
                  type="button"
                  onClick={handleRewardedRevive}
                  className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {ovText.reviveAd}
                </button>
              )}
              <button
                type="button"
                onClick={handleFullRestart}
                className="px-5 py-2.5 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {ovText.playAgain}
              </button>
            </div>

            {hud.score > 0 && !staticRelease && (
              <form
                onSubmit={handleLeaderboardSubmit}
                className="flex flex-wrap items-center justify-center gap-2 max-w-sm w-full"
              >
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={24}
                  placeholder={ovText.namePlaceholder}
                  className="flex-1 min-w-[180px] bg-[#131720] border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={submittingScore}
                  className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  {submittingScore ? ovText.saving : ovText.submitScore}
                </button>
              </form>
            )}
            {submitStatus && (
              <p className="mt-2 text-xs text-cyan-300">{submitStatus}</p>
            )}
          </div>
        )}

        {/* Overlay: Victory */}
        {phase === 'VICTORY' && (
          <div className="absolute inset-0 bg-[#0B0D12]/90 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-xs font-mono text-amber-400 mb-1">
              {ovText.victoryAll(caves.length)}
            </p>
            <h2 className="font-display text-3xl font-bold text-white mb-2">
              {ovText.victoryTitle}
            </h2>
            <p className="text-sm text-slate-300 max-w-md mb-4">
              {ovText.victoryDesc}
            </p>
            <div className="flex items-center gap-4 font-mono tabular-nums text-sm text-slate-200 mb-5">
              <span>
                {ovText.finalScore}: {hud.score}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {ovText.bestScore}: {Math.max(highScore, hud.score)}
              </span>
            </div>

            {!staticRelease && (
              <form
                onSubmit={handleLeaderboardSubmit}
                className="flex flex-wrap items-center justify-center gap-2 max-w-sm w-full mb-4"
              >
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={24}
                  placeholder={ovText.namePlaceholder}
                  className="flex-1 min-w-[180px] bg-[#131720] border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={submittingScore}
                  className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  {submittingScore ? ovText.saving : ovText.submitScore}
                </button>
              </form>
            )}
            {submitStatus && (
              <p className="mb-3 text-xs text-cyan-300">{submitStatus}</p>
            )}

            <button
              type="button"
              onClick={handleFullRestart}
              className="px-6 py-2.5 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {ovText.playAgainVictory}
            </button>
          </div>
        )}
      </div>

      {/* Hint bar + Status readout */}
      <div className="w-full max-w-[780px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400 px-1">
        <p className="leading-relaxed">{caveText.hint}</p>
        <span className="font-mono tabular-nums shrink-0 text-slate-300">
          {hud.exitOpen
            ? hudText.exitOpen
            : `${hudText.record}: ${Math.max(highScore, hud.score)}`}
        </span>
      </div>

      {/* Touch / Mouse Controls for Mobile & Tablet */}
      <div
        onContextMenu={(e) => e.preventDefault()}
        className="w-full max-w-[780px] flex items-center justify-between gap-4 pt-2 border-t border-slate-800/80 md:hidden select-none touch-none"
      >
        <div className="grid grid-cols-3 gap-1.5 w-36">
          <div />
          <button
            type="button"
            onPointerDown={() => handleTouchDir(Direction.UP)}
            onPointerUp={() => handleTouchDir(null)}
            onPointerLeave={() => handleTouchDir(null)}
            onPointerCancel={() => handleTouchDir(null)}
            aria-label="Up"
            className="h-11 rounded-md bg-slate-800 active:bg-cyan-500 active:text-slate-950 flex items-center justify-center text-slate-200"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={() => handleTouchDir(Direction.LEFT)}
            onPointerUp={() => handleTouchDir(null)}
            onPointerLeave={() => handleTouchDir(null)}
            onPointerCancel={() => handleTouchDir(null)}
            aria-label="Left"
            className="h-11 rounded-md bg-slate-800 active:bg-cyan-500 active:text-slate-950 flex items-center justify-center text-slate-200"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => handleTouchDir(Direction.DOWN)}
            onPointerUp={() => handleTouchDir(null)}
            onPointerLeave={() => handleTouchDir(null)}
            onPointerCancel={() => handleTouchDir(null)}
            aria-label="Down"
            className="h-11 rounded-md bg-slate-800 active:bg-cyan-500 active:text-slate-950 flex items-center justify-center text-slate-200"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => handleTouchDir(Direction.RIGHT)}
            onPointerUp={() => handleTouchDir(null)}
            onPointerLeave={() => handleTouchDir(null)}
            onPointerCancel={() => handleTouchDir(null)}
            aria-label="Right"
            className="h-11 rounded-md bg-slate-800 active:bg-cyan-500 active:text-slate-950 flex items-center justify-center text-slate-200"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSnapDigMode((v) => !v)}
          className={`px-4 py-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            snapDigMode
              ? 'bg-[#00E5FF] text-slate-950'
              : 'bg-slate-800 text-slate-200'
          }`}
        >
          {snapDigMode ? ovText.touchSnapOn : ovText.touchSnapOff}
        </button>
      </div>
    </div>
  );
};
