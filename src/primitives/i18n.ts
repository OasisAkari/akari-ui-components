import type { AkariLocaleBundle } from '../core'

export interface DocHintMessages extends Record<string, string> {
  detail: string
  tip: string
  rule: string
  limit: string
  openLabel: string
  close: string
}

export interface ImagePreviewMessages extends Record<string, string> {
  preview: string
  previewNoAlt: string
  open: string
  zoomIn: string
  zoomOut: string
  zoomStatus: string
  rotateLeft: string
  rotateRight: string
  resetView: string
  close: string
}

export interface LoadingBarMessages extends Record<string, string> {
  label: string
}

export const LOADING_BAR_LOCALES: AkariLocaleBundle<LoadingBarMessages> = {
  en: { label: 'Loading page' },
  zh: { label: '正在加载页面' },
  ja: { label: 'ページを読み込み中' },
  ko: { label: '페이지 로드 중' },
  fr: { label: 'Chargement de la page' },
  ar: { label: 'جارٍ تحميل الصفحة' },
}

export const DOC_HINT_LOCALES: AkariLocaleBundle<DocHintMessages> = {
  en: {
    detail: 'Detail',
    tip: 'Tip',
    rule: 'Rule',
    limit: 'Limit',
    openLabel: 'View note: {label}',
    close: 'Close',
  },
  zh: {
    detail: '细节',
    tip: '提示',
    rule: '规则',
    limit: '限制',
    openLabel: '查看说明：{label}',
    close: '关闭',
  },
  ja: {
    detail: '詳細',
    tip: 'ヒント',
    rule: 'ルール',
    limit: '制限',
    openLabel: '説明を表示：{label}',
    close: '閉じる',
  },
  ko: {
    detail: '세부 정보',
    tip: '팁',
    rule: '규칙',
    limit: '제한',
    openLabel: '설명 보기: {label}',
    close: '닫기',
  },
  fr: {
    detail: 'Détail',
    tip: 'Astuce',
    rule: 'Règle',
    limit: 'Limite',
    openLabel: 'Voir la note : {label}',
    close: 'Fermer',
  },
  ar: {
    detail: 'تفصيل',
    tip: 'تلميح',
    rule: 'قاعدة',
    limit: 'حد',
    openLabel: 'عرض الملاحظة: {label}',
    close: 'إغلاق',
  },
}

export const IMAGE_PREVIEW_LOCALES: AkariLocaleBundle<ImagePreviewMessages> = {
  en: {
    preview: 'Image preview: {alt}',
    previewNoAlt: 'Image preview',
    open: 'View larger',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomStatus: 'Zoom {percentage}',
    rotateLeft: 'Rotate left',
    rotateRight: 'Rotate right',
    resetView: 'Reset view',
    close: 'Close preview',
  },
  zh: {
    preview: '图片预览：{alt}',
    previewNoAlt: '图片预览',
    open: '查看大图',
    zoomIn: '放大',
    zoomOut: '缩小',
    zoomStatus: '当前缩放 {percentage}',
    rotateLeft: '向左旋转',
    rotateRight: '向右旋转',
    resetView: '还原视图',
    close: '关闭预览',
  },
  ja: {
    preview: '画像プレビュー：{alt}',
    previewNoAlt: '画像プレビュー',
    open: '拡大表示',
    zoomIn: '拡大',
    zoomOut: '縮小',
    zoomStatus: '現在の倍率 {percentage}',
    rotateLeft: '左に回転',
    rotateRight: '右に回転',
    resetView: '表示をリセット',
    close: 'プレビューを閉じる',
  },
  ko: {
    preview: '이미지 미리보기: {alt}',
    previewNoAlt: '이미지 미리보기',
    open: '크게 보기',
    zoomIn: '확대',
    zoomOut: '축소',
    zoomStatus: '현재 배율 {percentage}',
    rotateLeft: '왼쪽으로 회전',
    rotateRight: '오른쪽으로 회전',
    resetView: '보기 초기화',
    close: '미리보기 닫기',
  },
  fr: {
    preview: "Aperçu de l'image : {alt}",
    previewNoAlt: "Aperçu de l'image",
    open: 'Agrandir',
    zoomIn: 'Zoom avant',
    zoomOut: 'Zoom arrière',
    zoomStatus: 'Zoom {percentage}',
    rotateLeft: 'Pivoter vers la gauche',
    rotateRight: 'Pivoter vers la droite',
    resetView: 'Réinitialiser la vue',
    close: "Fermer l'aperçu",
  },
  ar: {
    preview: 'معاينة الصورة: {alt}',
    previewNoAlt: 'معاينة الصورة',
    open: 'عرض بحجم أكبر',
    zoomIn: 'تكبير',
    zoomOut: 'تصغير',
    zoomStatus: 'التكبير {percentage}',
    rotateLeft: 'تدوير إلى اليسار',
    rotateRight: 'تدوير إلى اليمين',
    resetView: 'إعادة ضبط العرض',
    close: 'إغلاق المعاينة',
  },
}
