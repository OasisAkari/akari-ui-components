import type { AkariLocaleBundle, AkariLocaleCode } from '../core'

export interface ReviewMessages extends Record<string, string> {
  title: string
  enableToggle: string
  hint: string
  emptyPage: string
  delete: string
  copyAll: string
  downloadMarkdown: string
  clearPage: string
  clearAll: string
  editorLabel: string
  viewerLabel: string
  quickPhrasesLabel: string
  quickPhrases: string
  commentPlaceholder: string
  cancel: string
  save: string
  removeAnnotation: string
  close: string
  statusSaved: string
  statusClearedAll: string
  statusCopied: string
  statusCopyFailed: string
  statusDownloaded: string
  exportHeading: string
  exportPageLabel: string
  exportFilename: string
  compactToggle: string
  compactActive: string
  compactCount: string
  compactExport: string
}

export const REVIEW_LOCALES: AkariLocaleBundle<ReviewMessages> = {
  en: {
    title: 'Page Annotations',
    enableToggle: 'Enable selection annotations',
    hint: 'Enable this, close settings, then select text on the page to leave a note beside it.',
    emptyPage: 'No annotations on this page yet.',
    delete: 'Delete',
    copyAll: 'Copy all',
    downloadMarkdown: 'Download Markdown',
    clearPage: 'Clear page',
    clearAll: 'Clear all',
    editorLabel: 'Add page annotation',
    viewerLabel: 'View page annotation',
    quickPhrasesLabel: 'Quick phrases',
    quickPhrases:
      'Too long|Split sentence|Convert to list|Remove|Clarify|Avoid jargon|Awkward phrasing|Duplicate',
    commentPlaceholder: 'Add a note or pick a quick phrase above.',
    cancel: 'Cancel',
    save: 'Save',
    removeAnnotation: 'Remove annotation',
    close: 'Close',
    statusSaved: 'Saved',
    statusClearedAll: 'All annotations cleared',
    statusCopied: 'Copied to clipboard',
    statusCopyFailed: 'Clipboard unavailable. Please download the file.',
    statusDownloaded: 'Downloaded',
    exportHeading: 'Page Annotations',
    exportPageLabel: 'Page: ',
    exportFilename: 'annotations.md',
    compactToggle: 'Annotate',
    compactActive: 'Annotating',
    compactCount: '{count} notes',
    compactExport: 'Export',
  },
  zh: {
    title: '页面标注',
    enableToggle: '启用划句标注',
    hint: '开启后关闭设置，在正文中划选句子，注释框会出现在选区旁边。',
    emptyPage: '本页还没有标注。',
    delete: '删除',
    copyAll: '复制全部',
    downloadMarkdown: '下载 Markdown',
    clearPage: '清空本页',
    clearAll: '清空全部标注',
    editorLabel: '添加页面标注',
    viewerLabel: '查看页面标注',
    quickPhrasesLabel: '常用语',
    quickPhrases: '太长|拆成两句|改成列表|删掉|补一句|避免术语|语气生硬|重复',
    commentPlaceholder: '写注释，或点上面的常用语。',
    cancel: '取消',
    save: '保存',
    removeAnnotation: '移除此标注',
    close: '关闭',
    statusSaved: '已记录',
    statusClearedAll: '已清空全部标注',
    statusCopied: '已复制到剪贴板',
    statusCopyFailed: '无法访问剪贴板，请下载文件',
    statusDownloaded: '已下载',
    exportHeading: '文档标注',
    exportPageLabel: '页面：',
    exportFilename: '文档标注.md',
    compactToggle: '标注',
    compactActive: '标注中',
    compactCount: '{count} 条标注',
    compactExport: '导出',
  },
  ja: {
    title: 'ページ注釈',
    enableToggle: '選択注釈を有効にする',
    hint: '有効にして設定を閉じ、本文のテキストを選択すると近くにメモ欄が表示されます。',
    emptyPage: 'このページにはまだ注釈がありません。',
    delete: '削除',
    copyAll: 'すべてコピー',
    downloadMarkdown: 'Markdown をダウンロード',
    clearPage: 'このページを消去',
    clearAll: 'すべて消去',
    editorLabel: 'ページ注釈を追加',
    viewerLabel: 'ページ注釈を表示',
    quickPhrasesLabel: '定型文',
    quickPhrases: '長すぎる|文を分ける|箇条書きにする|削除|補足が必要|専門用語を避ける|表現が不自然|重複',
    commentPlaceholder: 'メモを入力するか、上の定型文を選択してください。',
    cancel: 'キャンセル',
    save: '保存',
    removeAnnotation: '注釈を削除',
    close: '閉じる',
    statusSaved: '保存しました',
    statusClearedAll: 'すべての注釈を消去しました',
    statusCopied: 'クリップボードにコピーしました',
    statusCopyFailed: 'クリップボードにアクセスできません。ファイルをダウンロードしてください。',
    statusDownloaded: 'ダウンロードしました',
    exportHeading: 'ページ注釈',
    exportPageLabel: 'ページ: ',
    exportFilename: 'annotations.md',
    compactToggle: '注釈',
    compactActive: '注釈中',
    compactCount: '{count} 件',
    compactExport: '書き出し',
  },
  ko: {
    title: '페이지 주석',
    enableToggle: '선택 주석 사용',
    hint: '활성화한 뒤 설정을 닫고 본문 텍스트를 선택하면 선택 영역 옆에 메모 창이 나타납니다.',
    emptyPage: '이 페이지에는 아직 주석이 없습니다.',
    delete: '삭제',
    copyAll: '모두 복사',
    downloadMarkdown: 'Markdown 다운로드',
    clearPage: '이 페이지 지우기',
    clearAll: '모두 지우기',
    editorLabel: '페이지 주석 추가',
    viewerLabel: '페이지 주석 보기',
    quickPhrasesLabel: '자주 쓰는 문구',
    quickPhrases: '너무 김|문장 나누기|목록으로 바꾸기|삭제|설명 보완|전문 용어 지양|어색한 표현|중복',
    commentPlaceholder: '메모를 입력하거나 위 문구를 선택하세요.',
    cancel: '취소',
    save: '저장',
    removeAnnotation: '주석 제거',
    close: '닫기',
    statusSaved: '저장됨',
    statusClearedAll: '모든 주석을 지웠습니다',
    statusCopied: '클립보드에 복사되었습니다',
    statusCopyFailed: '클립보드에 접근할 수 없습니다. 파일을 다운로드하세요.',
    statusDownloaded: '다운로드됨',
    exportHeading: '페이지 주석',
    exportPageLabel: '페이지: ',
    exportFilename: 'annotations.md',
    compactToggle: '주석',
    compactActive: '주석 켜짐',
    compactCount: '{count}개 주석',
    compactExport: '내보내기',
  },
  fr: {
    title: 'Annotations de page',
    enableToggle: 'Activer les annotations de sélection',
    hint: 'Activez cette option, fermez les paramètres, puis sélectionnez du texte pour ajouter une note.',
    emptyPage: 'Aucune annotation sur cette page.',
    delete: 'Supprimer',
    copyAll: 'Tout copier',
    downloadMarkdown: 'Télécharger en Markdown',
    clearPage: 'Effacer la page',
    clearAll: 'Tout effacer',
    editorLabel: 'Ajouter une annotation',
    viewerLabel: "Voir l'annotation",
    quickPhrasesLabel: 'Phrases rapides',
    quickPhrases:
      'Trop long|Couper la phrase|Convertir en liste|Supprimer|Clarifier|Éviter le jargon|Formulation maladroite|Doublon',
    commentPlaceholder: 'Ajoutez une note ou choisissez une phrase rapide ci-dessus.',
    cancel: 'Annuler',
    save: 'Enregistrer',
    removeAnnotation: "Supprimer l'annotation",
    close: 'Fermer',
    statusSaved: 'Enregistré',
    statusClearedAll: 'Toutes les annotations ont été effacées',
    statusCopied: 'Copié dans le presse-papiers',
    statusCopyFailed: 'Presse-papiers indisponible. Veuillez télécharger le fichier.',
    statusDownloaded: 'Téléchargé',
    exportHeading: 'Annotations de page',
    exportPageLabel: 'Page : ',
    exportFilename: 'annotations.md',
    compactToggle: 'Annoter',
    compactActive: 'Annotation active',
    compactCount: '{count} notes',
    compactExport: 'Exporter',
  },
  ar: {
    title: 'ملاحظات الصفحة',
    enableToggle: 'تفعيل ملاحظات التحديد',
    hint: 'فعّل الخيار ثم أغلق الإعدادات وحدد أي نص في الصفحة لإضافة ملاحظة بجانبه.',
    emptyPage: 'لا توجد ملاحظات في هذه الصفحة بعد.',
    delete: 'حذف',
    copyAll: 'نسخ الكل',
    downloadMarkdown: 'تنزيل Markdown',
    clearPage: 'مسح الصفحة',
    clearAll: 'مسح الكل',
    editorLabel: 'إضافة ملاحظة للصفحة',
    viewerLabel: 'عرض ملاحظة الصفحة',
    quickPhrasesLabel: 'عبارات سريعة',
    quickPhrases: 'طويل جداً|قسّم الجملة|حوّل إلى قائمة|حذف|توضيح|تجنّب المصطلحات|صياغة غير سلسة|مكرر',
    commentPlaceholder: 'اكتب ملاحظة أو اختر عبارة سريعة من الأعلى.',
    cancel: 'إلغاء',
    save: 'حفظ',
    removeAnnotation: 'إزالة الملاحظة',
    close: 'إغلاق',
    statusSaved: 'تم الحفظ',
    statusClearedAll: 'تم مسح جميع الملاحظات',
    statusCopied: 'تم النسخ إلى الحافظة',
    statusCopyFailed: 'الحافظة غير متاحة. يرجى تنزيل الملف.',
    statusDownloaded: 'تم التنزيل',
    exportHeading: 'ملاحظات الصفحة',
    exportPageLabel: 'الصفحة: ',
    exportFilename: 'annotations.md',
    compactToggle: 'ملاحظة',
    compactActive: 'وضع الملاحظة',
    compactCount: '{count} ملاحظات',
    compactExport: 'تصدير',
  },
}

export function parseQuickPhrases(value: string): string[] {
  return value
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function getPhrasePunctuation(locale: AkariLocaleCode): {
  separator: string
  terminator: string
} {
  if (locale === 'zh' || locale === 'ja') {
    return { separator: '，', terminator: '。' }
  }
  if (locale === 'ar') {
    return { separator: '، ', terminator: '.' }
  }
  return { separator: ', ', terminator: '.' }
}
