import { useApp } from './store';
import type { Category } from './types';

// Brand (2026-12): deep navy (#1E2D78, trust) + strong red for the main action (#D90F2E) + sky blue for
// links/outlines (#0A8FD8) on a soft blue-grey background. Simple and calm, like the big Gulf job sites.
const light = {
  dark: false,
  bg: '#F3F6FA',
  card: '#FFFFFF',
  cardAlt: '#EAF0F7',
  text: '#16224F',
  sub: '#56618A',
  faint: '#98A2BA',
  border: '#DCE3EE',
  primary: '#1E2D78',
  primaryDark: '#141F57',
  primarySoft: '#E5EAF7',
  accent: '#D90F2E',
  accentSoft: '#FDE8EB',
  blue: '#0A8FD8',
  blueSoft: '#E3F3FC',
  gold: '#D4A017',
  danger: '#D93838',
  dangerSoft: '#FCEBEB',
  warn: '#E89B0C',
  ok: '#14915A',
  heroA: '#1E2D78',
  heroB: '#2D55A8',
  heroC: '#0A8FD8',
  // soft home background (light blue-grey wash with navy text on it)
  softA: '#DCE7F2',
  softB: '#CBD8E8',
  softC: '#E6E3EA',
  shadow: '#0B1640',
  tabBar: 'rgba(255,255,255,0.92)',
  glassBorder: 'rgba(255,255,255,0.9)',
};

const dark: typeof light = {
  dark: true,
  bg: '#0E1220',
  card: '#1A2033',
  cardAlt: '#232A40',
  text: '#EEF1F8',
  sub: '#A5AECB',
  faint: '#6A7392',
  border: '#2A3250',
  primary: '#7F9CFF',
  primaryDark: '#1E2D78',
  primarySoft: '#1E2747',
  accent: '#FF4D63',
  accentSoft: '#3A1C24',
  blue: '#3FB4F2',
  blueSoft: '#13283A',
  gold: '#E8BC3E',
  danger: '#FF6B6B',
  dangerSoft: '#3A1E1E',
  warn: '#FBBF24',
  ok: '#2EE57A',
  heroA: '#0B1233',
  heroB: '#1E2D78',
  heroC: '#2D55A8',
  softA: '#141B30',
  softB: '#1B2440',
  softC: '#161C2E',
  shadow: '#000000',
  tabBar: 'rgba(26,32,51,0.92)',
  glassBorder: 'rgba(255,255,255,0.08)',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  // light unless the user switched Dark mode on (the phone's own theme is ignored)
  return useApp((s) => s.theme) === 'dark' ? dark : light;
}

export const CATEGORY_META: Record<Category, { icon: string; colors: [string, string] }> = {
  driver: { icon: 'steering', colors: ['#0B6E4F', '#08A045'] },
  construction: { icon: 'hard-hat', colors: ['#B45309', '#F59E0B'] },
  cleaning: { icon: 'broom', colors: ['#0E7490', '#22D3EE'] },
  hotel: { icon: 'silverware-fork-knife', colors: ['#9D174D', '#F472B6'] },
  security: { icon: 'shield-account', colors: ['#1E3A8A', '#3B82F6'] },
  sales: { icon: 'storefront', colors: ['#C2410C', '#FB923C'] },
  office: { icon: 'briefcase', colors: ['#334155', '#64748B'] },
  it: { icon: 'laptop', colors: ['#4338CA', '#818CF8'] },
  health: { icon: 'hospital-box', colors: ['#BE123C', '#FB7185'] },
  engineering: { icon: 'cog', colors: ['#3F6212', '#84CC16'] },
  teaching: { icon: 'school', colors: ['#7C3AED', '#C084FC'] },
  delivery: { icon: 'moped', colors: ['#B91C1C', '#F87171'] },
  factory: { icon: 'factory', colors: ['#57534E', '#A8A29E'] },
  other: { icon: 'dots-horizontal-circle', colors: ['#0F766E', '#2DD4BF'] },
};

export const font = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semi: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
  urdu: 'NotoNastaliqUrdu_400Regular',
  urduBold: 'NotoNastaliqUrdu_700Bold',
  arabic: 'NotoNaskhArabic_400Regular',
  arabicBold: 'NotoNaskhArabic_700Bold',
  hindi: 'NotoSansDevanagari_400Regular',
  hindiBold: 'NotoSansDevanagari_700Bold',
  bangla: 'NotoSansBengali_400Regular',
  banglaBold: 'NotoSansBengali_700Bold',
  malayalam: 'NotoSansMalayalam_400Regular',
  malayalamBold: 'NotoSansMalayalam_700Bold',
  tamil: 'NotoSansTamil_400Regular',
  tamilBold: 'NotoSansTamil_700Bold',
  sinhala: 'NotoSansSinhala_400Regular',
  sinhalaBold: 'NotoSansSinhala_700Bold',
};
