import React, { useState } from 'react';
import { SKIN_TEXT, UI_TEXT } from '../game/i18n';
import { MINER_SKINS } from '../game/shop';
import { Language, MinerSkinId } from '../game/types';

interface ShopViewProps {
  lang: Language;
  coins: number;
  unlockedSkins: MinerSkinId[];
  equippedSkin: MinerSkinId;
  adFree: boolean;
  startExtraLife: boolean;
  startExtraTime: boolean;
  onClaimRewardedCoins: () => void;
  onBuySkin: (skinId: MinerSkinId, price: number) => void;
  onEquipSkin: (skinId: MinerSkinId) => void;
  onBuyAdFree: () => void;
  onBuyBooster: (booster: 'life' | 'time') => void;
  hideTelegramStars?: boolean;
  hideAds?: boolean;
}

export const ShopView: React.FC<ShopViewProps> = ({
  lang,
  coins,
  unlockedSkins,
  equippedSkin,
  adFree,
  startExtraLife,
  startExtraTime,
  onClaimRewardedCoins,
  onBuySkin,
  onEquipSkin,
  onBuyAdFree,
  onBuyBooster,
  hideTelegramStars = false,
  hideAds = false,
}) => {
  const [starsFeedback, setStarsFeedback] = useState<string>('');
  const [requestingStars, setRequestingStars] = useState<boolean>(false);

  const t = UI_TEXT[lang].shop;
  const skinT = SKIN_TEXT[lang];
  const coinsUnit = UI_TEXT[lang].overlays.coinsUnit;

  const handleRequestTelegramStars = async (itemId: 'ad_free' | 'coins_500') => {
    setRequestingStars(true);
    setStarsFeedback('');
    try {
      const res = await fetch('/api/monetization/telegram-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        invoiceLink?: string;
        message?: string;
        error?: string;
      };
      if (data.configured && data.invoiceLink) {
        const tg = (window as unknown as { Telegram?: { WebApp?: { openInvoice?: (u: string) => void } } })
          .Telegram?.WebApp;
        if (tg?.openInvoice) {
          tg.openInvoice(data.invoiceLink);
          setStarsFeedback(t.starsOpened);
        } else {
          setStarsFeedback(t.invoiceCreated(data.invoiceLink));
        }
      } else {
        setStarsFeedback(data.message || data.error || t.starsNeedToken);
      }
    } catch {
      setStarsFeedback(t.serverError);
    } finally {
      setRequestingStars(false);
    }
  };

  return (
    <section className="w-full max-w-[960px] mx-auto space-y-8">
      {/* Header + Coin Wallet */}
      <div className="bg-[#131720] border border-slate-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white mb-1">
            {t.heading}
          </h1>
          <p className="text-sm text-slate-400">{t.subtitle}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2 rounded-lg bg-[#0B0D12] border border-slate-800 font-mono tabular-nums text-sm">
            <span className="text-slate-400 mr-2">{t.balance}</span>
            <span className="text-amber-400 font-bold">{coins} {coinsUnit}</span>
          </div>
          {!hideAds && (
            <button
              type="button"
              onClick={onClaimRewardedCoins}
              className="px-4 py-2 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              {t.claimCoinsAd}
            </button>
          )}
        </div>
      </div>

      {/* Miner Skins */}
      <div>
        <h2 className="font-display text-lg font-bold text-slate-100 mb-3">
          {t.skinsHeading}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {MINER_SKINS.map((skin) => {
            const owned = unlockedSkins.includes(skin.id);
            const active = equippedSkin === skin.id;
            const canAfford = coins >= skin.priceCoins;
            const localizedSkin = skinT[skin.id];

            return (
              <div
                key={skin.id}
                className="bg-[#131720] border border-slate-800 rounded-lg p-4 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <div
                      className="w-10 h-10 rounded-md border border-slate-700 flex flex-col overflow-hidden shrink-0"
                      aria-hidden="true"
                    >
                      <div className="h-3" style={{ backgroundColor: skin.helmetMain }} />
                      <div className="h-4" style={{ backgroundColor: skin.suitMain }} />
                      <div className="h-3" style={{ backgroundColor: skin.bootsMain }} />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        {localizedSkin.name}
                      </h3>
                      <span className="text-xs font-mono text-slate-400">
                        {skin.priceCoins === 0 ? t.basicPrice : `${skin.priceCoins} ${coinsUnit}`}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {localizedSkin.description}
                  </p>
                </div>

                {active ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-semibold"
                  >
                    {t.selected}
                  </button>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() => onEquipSkin(skin.id)}
                    className="w-full py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {t.equip}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuySkin(skin.id, skin.priceCoins)}
                    className="w-full py-2 rounded-md bg-[#00E5FF] hover:bg-[#38BDF8] disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {t.buyFor(skin.priceCoins)}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Boosters & PRO Ad-Free */}
      <div>
        <h2 className="font-display text-lg font-bold text-slate-100 mb-3">
          {t.boostersHeading}
        </h2>
        <div className={`grid grid-cols-1 ${hideAds ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-4`}>
          <div className="bg-[#131720] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-white mb-1">
                {t.extraLifeTitle}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {t.extraLifeDesc}
              </p>
            </div>
            <button
              type="button"
              disabled={startExtraLife || coins < 150}
              onClick={() => onBuyBooster('life')}
              className="w-full py-2 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              {startExtraLife ? t.activeNextRun : t.activateFor(150)}
            </button>
          </div>

          <div className="bg-[#131720] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-white mb-1">
                {t.extraTimeTitle}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {t.extraTimeDesc}
              </p>
            </div>
            <button
              type="button"
              disabled={startExtraTime || coins < 100}
              onClick={() => onBuyBooster('time')}
              className="w-full py-2 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              {startExtraTime ? t.activeNextRun : t.activateFor(100)}
            </button>
          </div>

          {!hideAds && (
            <div className="bg-[#131720] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-white mb-1">
                  {t.adFreeTitle}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {hideTelegramStars ? t.adFreeDescCoinsOnly : t.adFreeDesc}
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={adFree || coins < 500}
                  onClick={onBuyAdFree}
                  className="w-full py-2 rounded-md bg-[#00E5FF] hover:bg-[#38BDF8] disabled:bg-slate-800 disabled:text-slate-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {adFree ? t.proActive : t.unlockFor(500)}
                </button>
                {!adFree && !hideTelegramStars && (
                  <button
                    type="button"
                    disabled={requestingStars}
                    onClick={() => handleRequestTelegramStars('ad_free')}
                    className="w-full py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {requestingStars ? t.creatingInvoice : t.payStars}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {starsFeedback && (
          <p className="mt-3 text-xs text-cyan-300 bg-[#131720] border border-slate-800 rounded-lg px-4 py-3">
            {starsFeedback}
          </p>
        )}
      </div>
    </section>
  );
};
