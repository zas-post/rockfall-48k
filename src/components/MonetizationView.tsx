import React, { useEffect, useState } from 'react';
import { UI_TEXT } from '../game/i18n';
import { detectPlatform, fetchLeaderboard } from '../game/monetization';
import {
  migrateSaveProfile,
  PlayerSaveProfile,
} from '../game/saveStorage';
import {
  Language,
  LanguagePref,
  LeaderboardEntry,
  MonetizationStats,
  PortalPlatform,
} from '../game/types';

interface MonetizationViewProps {
  lang: Language;
  languagePref: LanguagePref;
  onChangeLanguagePref: (pref: LanguagePref) => void;
  saveProfile: PlayerSaveProfile;
  cloudSynced: boolean;
  onImportSaveProfile: (profile: PlayerSaveProfile) => void;
  onTestRewardedAd: () => void;
}

const PLATFORM_LABELS: Record<Language, Record<PortalPlatform, string>> = {
  ru: {
    yandex: 'Яндекс Игры (YaGames SDK)',
    poki: 'Poki (PokiSDK)',
    crazygames: 'CrazyGames SDK',
    telegram: 'Telegram Mini App',
    standalone: 'Автономный веб-запуск (Preview)',
  },
  en: {
    yandex: 'Yandex Games (YaGames SDK)',
    poki: 'Poki (PokiSDK)',
    crazygames: 'CrazyGames SDK',
    telegram: 'Telegram Mini App',
    standalone: 'Standalone Web (Preview)',
  },
};

export const MonetizationView: React.FC<MonetizationViewProps> = ({
  lang,
  languagePref,
  onChangeLanguagePref,
  saveProfile,
  cloudSynced,
  onImportSaveProfile,
  onTestRewardedAd,
}) => {
  const t = UI_TEXT[lang].monetization;

  const [platform] = useState<PortalPlatform>(() => detectPlatform());
  const [stats, setStats] = useState<MonetizationStats | null>(null);
  const [telegramConfigured, setTelegramConfigured] = useState<boolean>(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [backupJson, setBackupJson] = useState<string>('');
  const [backupStatus, setBackupStatus] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsRes, lb] = await Promise.all([
        fetch('/api/monetization/stats').then((r) => (r.ok ? r.json() : null)),
        fetchLeaderboard(),
      ]);
      if (statsRes?.stats) {
        setStats(statsRes.stats);
        setTelegramConfigured(Boolean(statsRes.telegramConfigured));
      }
      setLeaderboard(lb);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleExportBackup = () => {
    setBackupJson(JSON.stringify(saveProfile, null, 2));
    setBackupStatus(t.backupExported);
  };

  const handleImportBackup = () => {
    try {
      const parsed = JSON.parse(backupJson);
      const migrated = migrateSaveProfile(parsed);
      onImportSaveProfile(migrated);
      setBackupStatus(t.backupImported(migrated.schemaVersion));
    } catch {
      setBackupStatus(t.backupErr);
    }
  };

  return (
    <section className="w-full max-w-[960px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mb-1 text-balance">
            {t.heading}
          </h1>
          <p className="text-sm text-slate-400">
            {t.platformLabel}{' '}
            <span className="text-cyan-300 font-medium">{PLATFORM_LABELS[lang][platform]}</span>
            {' · '}
            {t.savesLabel}{' '}
            <span className="text-slate-200">{t.schemaLabel(saveProfile.schemaVersion, cloudSynced)}</span>
            {' · '}
            Stars API:{' '}
            <span className="text-slate-200">
              {telegramConfigured ? t.starsConnected : t.starsWaiting}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTestRewardedAd}
            className="px-4 py-2 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {t.testAdBtn}
          </button>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            {t.refreshBtn}
          </button>
        </div>
      </div>

      {/* Language Setting */}
      <div className="bg-[#131720] border border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-slate-300 font-medium">{t.langLabel}</span>
        <div className="flex items-center gap-1 p-1 bg-[#0B0D12] border border-slate-800 rounded-lg">
          {(['auto', 'ru', 'en'] as LanguagePref[]).map((pref) => (
            <button
              key={pref}
              type="button"
              onClick={() => onChangeLanguagePref(pref)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                languagePref === pref
                  ? 'bg-[#00E5FF] text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {pref === 'auto' ? t.langAuto : pref.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Live Server Ad Telemetry */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#131720] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400 mb-1">{t.statTotalAds}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-white">
            {stats ? stats.totalAdViews : '—'}
          </div>
        </div>
        <div className="bg-[#131720] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400 mb-1">{t.statRevives}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-cyan-400">
            {stats ? stats.rewardedRevives : '—'}
          </div>
        </div>
        <div className="bg-[#131720] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400 mb-1">{t.statBonus}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-amber-400">
            {stats ? stats.rewardedCoinClaims + stats.rewardedTimeBoosts : '—'}
          </div>
        </div>
        <div className="bg-[#131720] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400 mb-1">{t.statStars}</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-emerald-400">
            {stats ? stats.starsInvoicesRequested : '—'}
          </div>
        </div>
      </div>

      {/* Server Leaderboard */}
      <div className="bg-[#131720] border border-slate-800 rounded-lg p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-lg font-bold text-slate-100">
            {t.leaderboardTitle}
          </h2>
          <span className="text-xs text-slate-400">{t.top20}</span>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400">{t.loading}</p>
        ) : leaderboard.length === 0 ? (
          <p className="text-xs text-slate-400">{t.emptyLeaderboard}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">{t.colPlayer}</th>
                  <th className="py-2 pr-3">{t.colCave}</th>
                  <th className="py-2 text-right">{t.colScore}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {leaderboard.map((entry, idx) => (
                  <tr key={entry.id} className="text-slate-200">
                    <td className="py-2 pr-3 text-slate-400">{idx + 1}</td>
                    <td className="py-2 pr-3 font-sans font-medium">{entry.name}</td>
                    <td className="py-2 pr-3 text-slate-400">{t.caveCell(entry.caveReached)}</td>
                    <td className="py-2 text-right text-cyan-400 font-bold">{entry.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Save Backup & Migration Verification */}
      <div className="bg-[#131720] border border-slate-800 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-100">
              {t.backupTitle(saveProfile.schemaVersion)}
            </h2>
            <p className="text-xs text-slate-400">{t.backupDesc}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
            >
              {t.exportProfile}
            </button>
            <button
              type="button"
              onClick={handleImportBackup}
              className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 cursor-pointer"
            >
              {t.importMigrate}
            </button>
          </div>
        </div>
        <textarea
          value={backupJson}
          onChange={(e) => setBackupJson(e.target.value)}
          rows={4}
          placeholder={t.backupPlaceholder}
          className="w-full bg-[#0B0D12] border border-slate-700 rounded-md p-2.5 text-xs font-mono text-slate-300 focus:outline-none focus:border-cyan-400"
        />
        {backupStatus && <p className="text-xs text-cyan-300">{backupStatus}</p>}
      </div>

      {/* Integration Architecture */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {t.channels.map((item) => (
          <div
            key={item.title}
            className="bg-[#131720] border border-slate-800 rounded-lg p-5 flex flex-col gap-2"
          >
            <div className="text-xs font-mono text-cyan-400">{item.model}</div>
            <h3 className="font-display text-base font-bold text-slate-100">
              {item.title}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
