import { MinerSkinId } from './types';

export interface MinerSkinSpec {
  id: MinerSkinId;
  name: string;
  description: string;
  priceCoins: number;
  helmetMain: string;
  helmetDark: string;
  lampColor: string;
  suitMain: string;
  suitInner: string;
  bootsMain: string;
  bootsDark: string;
}

export const MINER_SKINS: MinerSkinSpec[] = [
  {
    id: 'classic',
    name: 'Классик 48K',
    description: 'Традиционный жёлтый шлем и голубой комбинезон первопроходца.',
    priceCoins: 0,
    helmetMain: '#FACC15',
    helmetDark: '#CA8A04',
    lampColor: '#00F5FF',
    suitMain: '#00E5FF',
    suitInner: '#0284C7',
    bootsMain: '#EF4444',
    bootsDark: '#991B1B',
  },
  {
    id: 'gold',
    name: 'Золотой спелеолог',
    description: 'Экипировка охотника за сокровищами с янтарным прожектором.',
    priceCoins: 150,
    helmetMain: '#FDE047',
    helmetDark: '#B45309',
    lampColor: '#FFFFFF',
    suitMain: '#F59E0B',
    suitInner: '#B45309',
    bootsMain: '#78350F',
    bootsDark: '#451A03',
  },
  {
    id: 'cyber',
    name: 'Кибер-шахтёр',
    description: 'Титановый шлем и неоново-фиолетовый защитный костюм.',
    priceCoins: 250,
    helmetMain: '#CBD5E1',
    helmetDark: '#475569',
    lampColor: '#E879F9',
    suitMain: '#A855F7',
    suitInner: '#6B21A8',
    bootsMain: '#06B6D4',
    bootsDark: '#155E75',
  },
  {
    id: 'crimson',
    name: 'Красный барон',
    description: 'Усиленная рубиновая броня для штурма финальных пещер.',
    priceCoins: 350,
    helmetMain: '#FB7185',
    helmetDark: '#9F1239',
    lampColor: '#FACC15',
    suitMain: '#EF4444',
    suitInner: '#991B1B',
    bootsMain: '#FACC15',
    bootsDark: '#A16207',
  },
];

export function getSkinSpec(skinId: MinerSkinId): MinerSkinSpec {
  return MINER_SKINS.find((s) => s.id === skinId) ?? MINER_SKINS[0];
}
