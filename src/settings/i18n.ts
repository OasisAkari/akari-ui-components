import type { AkariLocaleBundle } from '../core'

export interface SettingsMessages extends Record<string, string> {
  color: string
  variant: string
  contrast: string
  motion: string
  direction: string
  textSize: string
  schemeAuto: string
  schemeLight: string
  schemeDark: string
  schemeTime: string
  contrastStandard: string
  contrastMedium: string
  contrastHigh: string
  motionStandard: string
  motionExpressive: string
  directionAuto: string
  directionLtr: string
  directionRtl: string
}

export const SETTINGS_LOCALES: AkariLocaleBundle<SettingsMessages> = {
  en: {
    color: 'Color',
    variant: 'Variant',
    contrast: 'Contrast',
    motion: 'Motion',
    direction: 'Text direction',
    textSize: 'Text size',
    schemeAuto: 'System',
    schemeLight: 'Light',
    schemeDark: 'Dark',
    schemeTime: 'Time of day',
    contrastStandard: 'Default',
    contrastMedium: 'Medium',
    contrastHigh: 'High',
    motionStandard: 'Standard',
    motionExpressive: 'Expressive',
    directionAuto: 'Follow language',
    directionLtr: 'Left to right',
    directionRtl: 'Right to left',
  },
  zh: {
    color: '颜色',
    variant: '色调变体',
    contrast: '对比度',
    motion: '动效',
    direction: '文字方向',
    textSize: '字号',
    schemeAuto: '跟随系统',
    schemeLight: '日间',
    schemeDark: '夜间',
    schemeTime: '跟随时间',
    contrastStandard: '默认',
    contrastMedium: '中等',
    contrastHigh: '高',
    motionStandard: '标准',
    motionExpressive: '表现力',
    directionAuto: '跟随语言',
    directionLtr: '从左到右',
    directionRtl: '从右到左',
  },
  ja: {
    color: 'カラー',
    variant: 'バリアント',
    contrast: 'コントラスト',
    motion: 'モーション',
    direction: '文字の方向',
    textSize: '文字サイズ',
    schemeAuto: 'システム',
    schemeLight: 'ライト',
    schemeDark: 'ダーク',
    schemeTime: '時間帯',
    contrastStandard: '標準',
    contrastMedium: '中',
    contrastHigh: '高',
    motionStandard: '標準',
    motionExpressive: 'エクスプレッシブ',
    directionAuto: '言語に合わせる',
    directionLtr: '左から右',
    directionRtl: '右から左',
  },
  ko: {
    color: '색상',
    variant: '변형',
    contrast: '대비',
    motion: '모션',
    direction: '텍스트 방향',
    textSize: '글자 크기',
    schemeAuto: '시스템',
    schemeLight: '라이트',
    schemeDark: '다크',
    schemeTime: '시간에 따라',
    contrastStandard: '기본',
    contrastMedium: '중간',
    contrastHigh: '높음',
    motionStandard: '표준',
    motionExpressive: '표현형',
    directionAuto: '언어에 따름',
    directionLtr: '왼쪽에서 오른쪽',
    directionRtl: '오른쪽에서 왼쪽',
  },
  fr: {
    color: 'Couleur',
    variant: 'Variante',
    contrast: 'Contraste',
    motion: 'Animations',
    direction: 'Sens du texte',
    textSize: 'Taille du texte',
    schemeAuto: 'Système',
    schemeLight: 'Clair',
    schemeDark: 'Sombre',
    schemeTime: "Selon l'heure",
    contrastStandard: 'Par défaut',
    contrastMedium: 'Moyen',
    contrastHigh: 'Élevé',
    motionStandard: 'Standard',
    motionExpressive: 'Expressif',
    directionAuto: 'Selon la langue',
    directionLtr: 'De gauche à droite',
    directionRtl: 'De droite à gauche',
  },
  ar: {
    color: 'اللون',
    variant: 'التنويع',
    contrast: 'التباين',
    motion: 'الحركة',
    direction: 'اتجاه النص',
    textSize: 'حجم النص',
    schemeAuto: 'النظام',
    schemeLight: 'فاتح',
    schemeDark: 'داكن',
    schemeTime: 'حسب الوقت',
    contrastStandard: 'افتراضي',
    contrastMedium: 'متوسط',
    contrastHigh: 'عالٍ',
    motionStandard: 'قياسية',
    motionExpressive: 'تعبيرية',
    directionAuto: 'حسب اللغة',
    directionLtr: 'من اليسار إلى اليمين',
    directionRtl: 'من اليمين إلى اليسار',
  },
}
