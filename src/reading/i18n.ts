import type { AkariLocaleBundle } from '../core'

export interface ReadingMessages extends Record<string, string> {
  tocOverline: string
  tocButton: string
  backToTop: string
  pagerLabel: string
  previousPage: string
  nextPage: string
}

export const READING_LOCALES: AkariLocaleBundle<ReadingMessages> = {
  en: {
    tocOverline: 'On this page',
    tocButton: 'Contents',
    backToTop: 'Back to top',
    pagerLabel: 'Pagination',
    previousPage: 'Previous',
    nextPage: 'Next',
  },
  zh: {
    tocOverline: '本页内容',
    tocButton: '目录',
    backToTop: '返回顶部',
    pagerLabel: '文档翻页',
    previousPage: '上一页',
    nextPage: '下一页',
  },
  ja: {
    tocOverline: 'このページの内容',
    tocButton: '目次',
    backToTop: 'トップに戻る',
    pagerLabel: 'ページ送り',
    previousPage: '前へ',
    nextPage: '次へ',
  },
  ko: {
    tocOverline: '이 페이지의 내용',
    tocButton: '목차',
    backToTop: '맨 위로',
    pagerLabel: '페이지 이동',
    previousPage: '이전',
    nextPage: '다음',
  },
  fr: {
    tocOverline: 'Sur cette page',
    tocButton: 'Sommaire',
    backToTop: 'Haut de page',
    pagerLabel: 'Pagination',
    previousPage: 'Précédent',
    nextPage: 'Suivant',
  },
  ar: {
    tocOverline: 'في هذه الصفحة',
    tocButton: 'المحتويات',
    backToTop: 'العودة إلى الأعلى',
    pagerLabel: 'التنقل بين الصفحات',
    previousPage: 'السابق',
    nextPage: 'التالي',
  },
}
