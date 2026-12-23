import type { AkariLocaleBundle } from '../core'

export interface SearchMessages extends Record<string, string> {
  placeholder: string
  label: string
  shortcutLabel: string
  close: string
  clear: string
  introTitle: string
  introText: string
  introShortcut: string
  loading: string
  errorTitle: string
  retry: string
  emptyTitle: string
  emptyText: string
  resultCountOne: string
  resultCount: string
  resultsLabel: string
  resultPage: string
  hintSelect: string
  hintOpen: string
  hintClose: string
  failed: string
}

export const SEARCH_LOCALES: AkariLocaleBundle<SearchMessages> = {
  en: {
    placeholder: 'Search docs',
    label: 'Search documentation',
    shortcutLabel: '{label}, shortcut {shortcut}',
    close: 'Close search',
    clear: 'Clear search',
    introTitle: 'Search the docs',
    introText: 'Type a page title, a component name or words from the text.',
    introShortcut: 'Press {keys} to open it anytime',
    loading: 'Searching…',
    errorTitle: 'Search is unavailable',
    retry: 'Retry',
    emptyTitle: 'No results',
    emptyText: 'Try a shorter keyword, or check the search backend configuration.',
    resultCountOne: '{count} result',
    resultCount: '{count} results',
    resultsLabel: 'Search results',
    resultPage: 'Page',
    hintSelect: 'Select',
    hintOpen: 'Open',
    hintClose: 'Close',
    failed: 'Search failed. Please try again later.',
  },
  zh: {
    placeholder: '搜索文档',
    label: '搜索文档',
    shortcutLabel: '{label}，快捷键 {shortcut}',
    close: '关闭搜索',
    clear: '清空搜索',
    introTitle: '搜索文档',
    introText: '输入页面标题、组件名或正文关键词。',
    introShortcut: '使用 {keys} 随时打开',
    loading: '正在搜索…',
    errorTitle: '搜索暂时不可用',
    retry: '重试',
    emptyTitle: '没有找到结果',
    emptyText: '尝试更短的关键词，或检查搜索后端配置。',
    resultCountOne: '{count} 个结果',
    resultCount: '{count} 个结果',
    resultsLabel: '搜索结果',
    resultPage: '文档',
    hintSelect: '选择',
    hintOpen: '打开',
    hintClose: '关闭',
    failed: '搜索失败，请稍后重试。',
  },
  ja: {
    placeholder: 'ドキュメントを検索',
    label: 'ドキュメントを検索',
    shortcutLabel: '{label}、ショートカット {shortcut}',
    close: '検索を閉じる',
    clear: '検索をクリア',
    introTitle: 'ドキュメントを検索',
    introText: 'ページのタイトル、コンポーネント名、本文の語句を入力してください。',
    introShortcut: '{keys} でいつでも開けます',
    loading: '検索中…',
    errorTitle: '検索を利用できません',
    retry: '再試行',
    emptyTitle: '結果が見つかりません',
    emptyText: '短いキーワードを試すか、検索バックエンドの設定を確認してください。',
    resultCountOne: '{count} 件の結果',
    resultCount: '{count} 件の結果',
    resultsLabel: '検索結果',
    resultPage: 'ページ',
    hintSelect: '選択',
    hintOpen: '開く',
    hintClose: '閉じる',
    failed: '検索に失敗しました。しばらくしてからもう一度お試しください。',
  },
  ko: {
    placeholder: '문서 검색',
    label: '문서 검색',
    shortcutLabel: '{label}, 단축키 {shortcut}',
    close: '검색 닫기',
    clear: '검색어 지우기',
    introTitle: '문서 검색',
    introText: '페이지 제목, 컴포넌트 이름 또는 본문의 단어를 입력하세요.',
    introShortcut: '{keys}로 언제든지 열 수 있습니다',
    loading: '검색 중…',
    errorTitle: '검색을 사용할 수 없습니다',
    retry: '다시 시도',
    emptyTitle: '결과 없음',
    emptyText: '더 짧은 키워드를 사용하거나 검색 백엔드 설정을 확인하세요.',
    resultCountOne: '결과 {count}개',
    resultCount: '결과 {count}개',
    resultsLabel: '검색 결과',
    resultPage: '페이지',
    hintSelect: '선택',
    hintOpen: '열기',
    hintClose: '닫기',
    failed: '검색에 실패했습니다. 잠시 후 다시 시도하세요.',
  },
  fr: {
    placeholder: 'Rechercher',
    label: 'Rechercher dans la documentation',
    shortcutLabel: '{label}, raccourci {shortcut}',
    close: 'Fermer la recherche',
    clear: 'Effacer la recherche',
    introTitle: 'Rechercher dans la documentation',
    introText:
      "Saisissez le titre d'une page, le nom d'un composant ou des mots du texte.",
    introShortcut: "Appuyez sur {keys} pour l'ouvrir à tout moment",
    loading: 'Recherche…',
    errorTitle: 'La recherche est indisponible',
    retry: 'Réessayer',
    emptyTitle: 'Aucun résultat',
    emptyText:
      'Essayez un mot-clé plus court, ou vérifiez la configuration du service de recherche.',
    resultCountOne: '{count} résultat',
    resultCount: '{count} résultats',
    resultsLabel: 'Résultats de la recherche',
    resultPage: 'Page',
    hintSelect: 'Choisir',
    hintOpen: 'Ouvrir',
    hintClose: 'Fermer',
    failed: 'La recherche a échoué. Réessayez plus tard.',
  },
  ar: {
    placeholder: 'ابحث في التوثيق',
    label: 'البحث في التوثيق',
    shortcutLabel: '{label}، الاختصار {shortcut}',
    close: 'إغلاق البحث',
    clear: 'مسح البحث',
    introTitle: 'ابحث في التوثيق',
    introText: 'اكتب عنوان صفحة أو اسم مكوّن أو كلمات من النص.',
    introShortcut: 'اضغط {keys} لفتحه في أي وقت',
    loading: 'جارٍ البحث…',
    errorTitle: 'البحث غير متاح',
    retry: 'إعادة المحاولة',
    emptyTitle: 'لا توجد نتائج',
    emptyText: 'جرّب كلمة أقصر، أو تحقّق من إعدادات خدمة البحث.',
    resultCountOne: '{count} نتيجة',
    resultCount: '{count} نتائج',
    resultsLabel: 'نتائج البحث',
    resultPage: 'صفحة',
    hintSelect: 'اختيار',
    hintOpen: 'فتح',
    hintClose: 'إغلاق',
    failed: 'فشل البحث. حاول مرة أخرى لاحقًا.',
  },
}

/** CLDR plural category of `count`, e.g. to tell "1 result" from "2 results". */
export function pluralCategory(
  lang: string,
  count: number,
): Intl.LDMLPluralRule {
  try {
    return new Intl.PluralRules(lang).select(count)
  } catch {
    return count === 1 ? 'one' : 'other'
  }
}

/**
 * Splits a template around one placeholder so inline markup can sit inside a
 * translated sentence.
 */
export function splitMessageTemplate(
  template: string,
  name: string,
): [before: string, after: string] {
  const token = `{${name}}`
  const index = template.indexOf(token)
  if (index < 0) return [template, '']
  return [template.slice(0, index), template.slice(index + token.length)]
}
