import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdPreviewModal } from './components/AdPreviewModal';
import { CaveEditorView } from './components/CaveEditorView';
import { CaveSelectView } from './components/CaveSelectView';
import { GameStage } from './components/GameStage';
import { MonetizationView } from './components/MonetizationView';
import { ShopView } from './components/ShopView';
import { UI_TEXT } from './game/i18n';
import { CAVES } from './game/levels';
import {
  detectPortalLanguage,
  initPortalSDK,
  isItchMode,
  isStaticReleaseMode,
  loadCloudSaveProfile,
  recordAdEvent,
  syncCloudSaveProfile,
  triggerNativeRewardedAd,
} from './game/monetization';
import {
  loadLocalSaveProfile,
  mergeSaveProfiles,
  PlayerSaveProfile,
  saveLocalProfile,
} from './game/saveStorage';
import { AdPlacement, CaveDefinition, Language, LanguagePref, MinerSkinId } from './game/types';

type ActiveTab = 'game' | 'caves' | 'editor' | 'shop' | 'monetization';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('game');
  const [selectedCaveIndex, setSelectedCaveIndex] = useState<number>(0);
  const [startTrigger, setStartTrigger] = useState<number>(0);

  const [saveProfile, setSaveProfile] = useState<PlayerSaveProfile>(() =>
    loadLocalSaveProfile()
  );
  const [portalAutoLang, setPortalAutoLang] = useState<Language>(() =>
    detectPortalLanguage()
  );
  const [staticRelease, setStaticRelease] = useState<boolean>(() => isStaticReleaseMode());
  const itchRelease = isItchMode();
  const [cloudSynced, setCloudSynced] = useState<boolean>(false);
  const [playtestCave, setPlaytestCave] = useState<CaveDefinition | null>(null);

  const [previewAdPlacement, setPreviewAdPlacement] = useState<AdPlacement | null>(null);
  const pendingAdRewardRef = useRef<(() => void) | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  const activeLang: Language =
    saveProfile.languagePref === 'auto' ? portalAutoLang : saveProfile.languagePref;

  useEffect(() => {
    document.documentElement.lang = activeLang;
  }, [activeLang]);

  // Initialize Portal SDK, update auto-detected language, & merge cloud save on startup
  useEffect(() => {
    let active = true;
    (async () => {
      await initPortalSDK();
      if (active) {
        setPortalAutoLang(detectPortalLanguage());
        setStaticRelease(isStaticReleaseMode());
      }
      const cloud = await loadCloudSaveProfile();
      if (!active || !cloud) return;
      setSaveProfile((local) => {
        const merged = mergeSaveProfiles(local, cloud);
        saveLocalProfile(merged);
        return merged;
      });
      setCloudSynced(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist locally immediately & debounce cloud sync
  useEffect(() => {
    saveLocalProfile(saveProfile);

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncCloudSaveProfile(saveProfile).then((ok) => {
        if (ok) setCloudSynced(true);
      });
    }, 800);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [saveProfile]);

  const updateProfile = useCallback(
    (updater: (prev: PlayerSaveProfile) => PlayerSaveProfile) => {
      setSaveProfile((prev) => {
        const next = updater(prev);
        return {
          ...next,
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const handleToggleLanguage = useCallback(() => {
    const nextLang: Language = activeLang === 'ru' ? 'en' : 'ru';
    updateProfile((prev) => ({ ...prev, languagePref: nextLang }));
  }, [activeLang, updateProfile]);

  const handleChangeLanguagePref = useCallback(
    (pref: LanguagePref) => {
      updateProfile((prev) => ({ ...prev, languagePref: pref }));
    },
    [updateProfile]
  );

  const allCaves = useMemo(() => {
    const base = [...CAVES, ...saveProfile.customCaves];
    if (playtestCave) {
      return [...base, playtestCave];
    }
    return base;
  }, [saveProfile.customCaves, playtestCave]);

  const handleHighScoreChange = useCallback(
    (score: number) => {
      updateProfile((prev) =>
        score > prev.highScore ? { ...prev, highScore: score } : prev
      );
    },
    [updateProfile]
  );

  const handleCaveCleared = useCallback(
    (caveId: number) => {
      if (caveId === 999) return;
      updateProfile((prev) =>
        prev.clearedCaves.includes(caveId)
          ? prev
          : { ...prev, clearedCaves: [...prev.clearedCaves, caveId] }
      );
    },
    [updateProfile]
  );

  const handleEarnCoins = useCallback(
    (amount: number) => {
      updateProfile((prev) => ({ ...prev, coins: prev.coins + amount }));
    },
    [updateProfile]
  );

  const handleConsumeBoosters = useCallback(() => {
    updateProfile((prev) => ({
      ...prev,
      startExtraLife: false,
      startExtraTime: false,
    }));
  }, [updateProfile]);

  const handleRequestRewardedAd = useCallback(
    async (placement: AdPlacement, onReward: () => void) => {
      const outcome = await triggerNativeRewardedAd(placement);
      if (outcome === 'rewarded') {
        onReward();
      } else if (outcome === 'needs_preview') {
        pendingAdRewardRef.current = onReward;
        setPreviewAdPlacement(placement);
      }
    },
    []
  );

  const handlePreviewAdComplete = useCallback(async (placement: AdPlacement) => {
    await recordAdEvent(placement);
    setPreviewAdPlacement(null);
    const cb = pendingAdRewardRef.current;
    pendingAdRewardRef.current = null;
    if (cb) cb();
  }, []);

  const handlePreviewAdCancel = useCallback(() => {
    setPreviewAdPlacement(null);
    pendingAdRewardRef.current = null;
  }, []);

  const handleStartNewGame = () => {
    setPlaytestCave(null);
    setSelectedCaveIndex(0);
    setStartTrigger((n) => n + 1);
    setActiveTab('game');
  };

  const handleSelectCave = (caveIndex: number) => {
    setPlaytestCave(null);
    setSelectedCaveIndex(caveIndex);
    setStartTrigger((n) => n + 1);
    setActiveTab('game');
  };

  const handleSaveCustomCave = (cave: CaveDefinition) => {
    updateProfile((prev) => {
      const exists = prev.customCaves.some((c) => c.id === cave.id);
      const nextCaves = exists
        ? prev.customCaves.map((c) => (c.id === cave.id ? cave : c))
        : [...prev.customCaves, cave];
      return { ...prev, customCaves: nextCaves };
    });
  };

  const handleDeleteCustomCave = (id: number) => {
    updateProfile((prev) => ({
      ...prev,
      customCaves: prev.customCaves.filter((c) => c.id !== id),
    }));
  };

  const handleTestEditorCave = (cave: CaveDefinition) => {
    const tempCave = { ...cave, id: 999 };
    setPlaytestCave(tempCave);
    const idx = CAVES.length + saveProfile.customCaves.length;
    setSelectedCaveIndex(idx);
    setStartTrigger((n) => n + 1);
    setActiveTab('game');
  };

  const handleBuySkin = (skinId: MinerSkinId, price: number) => {
    updateProfile((prev) => {
      if (prev.coins < price || prev.unlockedSkins.includes(skinId)) return prev;
      return {
        ...prev,
        coins: prev.coins - price,
        unlockedSkins: [...prev.unlockedSkins, skinId],
        equippedSkin: skinId,
      };
    });
  };

  const handleEquipSkin = (skinId: MinerSkinId) => {
    updateProfile((prev) =>
      prev.unlockedSkins.includes(skinId) ? { ...prev, equippedSkin: skinId } : prev
    );
  };

  const handleBuyAdFree = () => {
    updateProfile((prev) => {
      if (prev.adFree || prev.coins < 500) return prev;
      return { ...prev, coins: prev.coins - 500, adFree: true };
    });
  };

  const handleBuyBooster = (booster: 'life' | 'time') => {
    updateProfile((prev) => {
      if (booster === 'life' && !prev.startExtraLife && prev.coins >= 150) {
        return { ...prev, coins: prev.coins - 150, startExtraLife: true };
      }
      if (booster === 'time' && !prev.startExtraTime && prev.coins >= 100) {
        return { ...prev, coins: prev.coins - 100, startExtraTime: true };
      }
      return prev;
    });
  };

  const handleImportSaveProfile = (imported: PlayerSaveProfile) => {
    updateProfile((prev) => mergeSaveProfiles(prev, imported));
  };

  const navText = UI_TEXT[activeLang].nav;

  return (
    <div className="min-h-screen bg-[#0B0D12] text-[#E5E7EB] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="w-full border-b border-slate-800/90 bg-[#0E1118]">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('game')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-[#00E5FF] transition-colors"
          >
            Rockfall 48K
          </button>

          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('game')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                activeTab === 'game'
                  ? 'text-white border-[#00E5FF]'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {navText.game}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('caves')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                activeTab === 'caves'
                  ? 'text-white border-[#00E5FF]'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {navText.caves}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                activeTab === 'editor'
                  ? 'text-white border-[#00E5FF]'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {navText.editor}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('shop')}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                activeTab === 'shop'
                  ? 'text-white border-[#00E5FF]'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {navText.shop}
            </button>
            {!staticRelease && (
              <button
                type="button"
                onClick={() => setActiveTab('monetization')}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                  activeTab === 'monetization'
                    ? 'text-white border-[#00E5FF]'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {navText.monetization}
              </button>
            )}
          </nav>

          <div className="shrink-0 hidden sm:block">
            <button
              type="button"
              onClick={handleStartNewGame}
              className="px-4 py-2 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {navText.newGame}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className={activeTab === 'game' ? 'block' : 'hidden'}>
          <GameStage
            lang={activeLang}
            onToggleLanguage={handleToggleLanguage}
            caves={allCaves}
            initialCaveIndex={selectedCaveIndex}
            startTrigger={startTrigger}
            highScore={saveProfile.highScore}
            coins={saveProfile.coins}
            equippedSkin={saveProfile.equippedSkin}
            adFree={saveProfile.adFree}
            startExtraLife={saveProfile.startExtraLife}
            startExtraTime={saveProfile.startExtraTime}
            onConsumeBoosters={handleConsumeBoosters}
            onEarnCoins={handleEarnCoins}
            onHighScoreChange={handleHighScoreChange}
            onCaveCleared={handleCaveCleared}
            onRequestRewardedAd={handleRequestRewardedAd}
            isActiveTab={activeTab === 'game'}
          />
        </div>
        {activeTab === 'caves' && (
          <CaveSelectView
            lang={activeLang}
            caves={allCaves}
            clearedCaves={saveProfile.clearedCaves}
            onSelectCave={handleSelectCave}
          />
        )}
        {activeTab === 'editor' && (
          <CaveEditorView
            lang={activeLang}
            customCaves={saveProfile.customCaves}
            onSaveCave={handleSaveCustomCave}
            onDeleteCave={handleDeleteCustomCave}
            onTestCave={handleTestEditorCave}
          />
        )}
        {activeTab === 'shop' && (
          <ShopView
            lang={activeLang}
            coins={saveProfile.coins}
            unlockedSkins={saveProfile.unlockedSkins}
            equippedSkin={saveProfile.equippedSkin}
            adFree={saveProfile.adFree}
            startExtraLife={saveProfile.startExtraLife}
            startExtraTime={saveProfile.startExtraTime}
            onClaimRewardedCoins={() =>
              handleRequestRewardedAd('rewarded_coins', () => handleEarnCoins(100))
            }
            onBuySkin={handleBuySkin}
            onEquipSkin={handleEquipSkin}
            onBuyAdFree={handleBuyAdFree}
            onBuyBooster={handleBuyBooster}
            hideTelegramStars={staticRelease}
            hideAds={itchRelease}
          />
        )}
        {activeTab === 'monetization' && !staticRelease && (
          <MonetizationView
            lang={activeLang}
            languagePref={saveProfile.languagePref}
            onChangeLanguagePref={handleChangeLanguagePref}
            saveProfile={saveProfile}
            cloudSynced={cloudSynced}
            onImportSaveProfile={handleImportSaveProfile}
            onTestRewardedAd={() =>
              handleRequestRewardedAd('rewarded_coins', () => handleEarnCoins(100))
            }
          />
        )}
      </main>

      <AdPreviewModal
        lang={activeLang}
        placement={previewAdPlacement}
        onComplete={handlePreviewAdComplete}
        onCancel={handlePreviewAdCancel}
      />
    </div>
  );
}
