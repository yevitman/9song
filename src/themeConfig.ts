export interface SolidColorTheme {
  id: string;
  name: string;
  colorCode: string; // e.g. '#FFF8E7'
  bgClass: string; // Tailwind class
  category: string; // Warm, Cool, Pastel, Neutral
  textContrast: 'dark' | 'light';
}

export const SOLID_COLOR_THEMES: SolidColorTheme[] = [
  // 1. 따뜻하고 아늑한 톤
  {
    id: 'warm-ivory',
    name: '아이보리 베이지',
    colorCode: '#FFFBF0',
    bgClass: 'bg-[#FFFBF0]',
    category: '따뜻한 톤',
    textContrast: 'dark',
  },
  {
    id: 'warm-amber',
    name: '은은한 앰버',
    colorCode: '#FEF3C7',
    bgClass: 'bg-[#FEF3C7]',
    category: '따뜻한 톤',
    textContrast: 'dark',
  },
  {
    id: 'warm-peach',
    name: '소프트 피치',
    colorCode: '#FFEDD5',
    bgClass: 'bg-[#FFEDD5]',
    category: '따뜻한 톤',
    textContrast: 'dark',
  },
  {
    id: 'warm-yellow',
    name: '부드러운 레몬',
    colorCode: '#FEF9C3',
    bgClass: 'bg-[#FEF9C3]',
    category: '따뜻한 톤',
    textContrast: 'dark',
  },

  // 2. 맑고 차분한 톤
  {
    id: 'cool-sky',
    name: '맑은 하늘색',
    colorCode: '#E0F2FE',
    bgClass: 'bg-[#E0F2FE]',
    category: '차분한 톤',
    textContrast: 'dark',
  },
  {
    id: 'cool-ice',
    name: '시원한 아이스블루',
    colorCode: '#EFF6FF',
    bgClass: 'bg-[#EFF6FF]',
    category: '차분한 톤',
    textContrast: 'dark',
  },
  {
    id: 'cool-mint',
    name: '청량한 민트',
    colorCode: '#CCFBF1',
    bgClass: 'bg-[#CCFBF1]',
    category: '차분한 톤',
    textContrast: 'dark',
  },
  {
    id: 'cool-emerald',
    name: '소프트 에메랄드',
    colorCode: '#D1FAE5',
    bgClass: 'bg-[#D1FAE5]',
    category: '차분한 톤',
    textContrast: 'dark',
  },

  // 3. 은혜롭고 포근한 파스텔 톤
  {
    id: 'pastel-rose',
    name: '은은한 로즈핑크',
    colorCode: '#FFE4E6',
    bgClass: 'bg-[#FFE4E6]',
    category: '파스텔 톤',
    textContrast: 'dark',
  },
  {
    id: 'pastel-pink',
    name: '연분홍 핑크',
    colorCode: '#FCE7F3',
    bgClass: 'bg-[#FCE7F3]',
    category: '파스텔 톤',
    textContrast: 'dark',
  },
  {
    id: 'pastel-lavender',
    name: '연보라 라벤더',
    colorCode: '#EDE9FE',
    bgClass: 'bg-[#EDE9FE]',
    category: '파스텔 톤',
    textContrast: 'dark',
  },
  {
    id: 'pastel-violet',
    name: '은은한 바이올렛',
    colorCode: '#F3E8FF',
    bgClass: 'bg-[#F3E8FF]',
    category: '파스텔 톤',
    textContrast: 'dark',
  },

  // 4. 모던하고 깔끔한 무채색 톤
  {
    id: 'neutral-clean',
    name: '순백 화이트',
    colorCode: '#FFFFFF',
    bgClass: 'bg-white',
    category: '심플 톤',
    textContrast: 'dark',
  },
  {
    id: 'neutral-stone',
    name: '라이트 스톤',
    colorCode: '#F5F5F4',
    bgClass: 'bg-[#F5F5F4]',
    category: '심플 톤',
    textContrast: 'dark',
  },
  {
    id: 'neutral-warmgray',
    name: '포근한 그레이',
    colorCode: '#F3F4F6',
    bgClass: 'bg-[#F3F4F6]',
    category: '심플 톤',
    textContrast: 'dark',
  },
  {
    id: 'neutral-slate',
    name: '차분한 슬레이트',
    colorCode: '#F1F5F9',
    bgClass: 'bg-[#F1F5F9]',
    category: '심플 톤',
    textContrast: 'dark',
  },
];

export const DEFAULT_THEME_ID = 'warm-ivory';

export function getThemeById(themeId: string): SolidColorTheme {
  const found = SOLID_COLOR_THEMES.find((t) => t.id === themeId);
  return found || SOLID_COLOR_THEMES[0];
}
