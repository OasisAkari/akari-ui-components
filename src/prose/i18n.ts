import type { AkariLocaleBundle } from '../core'

export interface CalloutMessages extends Record<string, string> {
  info: string
  tip: string
  warning: string
  danger: string
  example: string
  help: string
  deprecated: string
  expand: string
  collapse: string
}

export interface BackBoxMessages extends Record<string, string> {
  label: string
}

export interface LinkCardMessages extends Record<string, string> {
  readingTime: string
}

export interface ChatTranscriptMessages extends Record<string, string> {
  label: string
  reset: string
  loading: string
  deleted: string
  imageError: string
  resultsLoaded: string
  resetDone: string
  divider: string
  viewImage: string
  viewImageNoAlt: string
  viewLarge: string
  actions: string
  dismiss: string
  button: string
  userLabel: string
  assistantLabel: string
}

export const CALLOUT_LOCALES: AkariLocaleBundle<CalloutMessages> = {
  en: {
    info: 'Info',
    tip: 'Tip',
    warning: 'Warning',
    danger: 'Danger',
    example: 'Example',
    help: 'Help',
    deprecated: 'Deprecated',
    expand: 'Expand callout',
    collapse: 'Collapse callout',
  },
  zh: {
    info: '信息',
    tip: '提示',
    warning: '警告',
    danger: '危险',
    example: '示例',
    help: '帮助',
    deprecated: '已弃用',
    expand: '展开提示框',
    collapse: '收起提示框',
  },
  ja: {
    info: '情報',
    tip: 'ヒント',
    warning: '警告',
    danger: '危険',
    example: '例',
    help: 'ヘルプ',
    deprecated: '非推奨',
    expand: 'コールアウトを展開',
    collapse: 'コールアウトを折りたたむ',
  },
  ko: {
    info: '정보',
    tip: '팁',
    warning: '경고',
    danger: '위험',
    example: '예시',
    help: '도움말',
    deprecated: '사용 중단됨',
    expand: '콜아웃 펼치기',
    collapse: '콜아웃 접기',
  },
  fr: {
    info: 'Info',
    tip: 'Astuce',
    warning: 'Avertissement',
    danger: 'Danger',
    example: 'Exemple',
    help: 'Aide',
    deprecated: 'Obsolète',
    expand: "Déplier l'encadré",
    collapse: "Replier l'encadré",
  },
  ar: {
    info: 'معلومة',
    tip: 'تلميح',
    warning: 'تحذير',
    danger: 'خطر',
    example: 'مثال',
    help: 'مساعدة',
    deprecated: 'مهجور',
    expand: 'توسيع التنبيه',
    collapse: 'طي التنبيه',
  },
}

export const LINK_CARD_LOCALES: AkariLocaleBundle<LinkCardMessages> = {
  en: {
    readingTime: '{minutes} min read',
  },
  zh: {
    readingTime: '约 {minutes} 分钟阅读',
  },
  ja: {
    readingTime: '読了目安 {minutes} 分',
  },
  ko: {
    readingTime: '약 {minutes}분 소요',
  },
  fr: {
    readingTime: '{minutes} min de lecture',
  },
  ar: {
    readingTime: '{minutes} د للقراءة',
  },
}

export const CHAT_TRANSCRIPT_LOCALES: AkariLocaleBundle<ChatTranscriptMessages> = {
  en: {
    label: 'Conversation transcript',
    reset: 'Reset conversation',
    loading: 'Loading',
    deleted: 'Message deleted',
    imageError: 'Some images failed to load.',
    resultsLoaded: 'Action result loaded',
    resetDone: 'Conversation reset',
    divider: 'Some time later',
    viewImage: 'View image: {alt}',
    viewImageNoAlt: 'View image',
    viewLarge: 'View larger image',
    actions: 'Message actions',
    dismiss: 'Close and delete this message',
    button: 'Action',
    userLabel: 'User',
    assistantLabel: 'Assistant',
  },
  zh: {
    label: '对话记录',
    reset: '重置对话记录',
    loading: '正在加载',
    deleted: '消息已删除',
    imageError: '部分图片加载失败。',
    resultsLoaded: '操作结果已加载',
    resetDone: '已重置对话记录',
    divider: '一段时间过去',
    viewImage: '查看图片：{alt}',
    viewImageNoAlt: '查看图片',
    viewLarge: '查看大图',
    actions: '消息操作',
    dismiss: '关闭并删除这条消息',
    button: '操作',
    userLabel: '用户',
    assistantLabel: '助手',
  },
  ja: {
    label: '会話ログ',
    reset: '会話ログをリセット',
    loading: '読み込み中',
    deleted: 'メッセージを削除しました',
    imageError: '一部の画像を読み込めませんでした。',
    resultsLoaded: '操作結果を読み込みました',
    resetDone: '会話ログをリセットしました',
    divider: 'しばらく時間が経過しました',
    viewImage: '画像を表示：{alt}',
    viewImageNoAlt: '画像を表示',
    viewLarge: '拡大表示',
    actions: 'メッセージの操作',
    dismiss: 'このメッセージを閉じて削除',
    button: '操作',
    userLabel: 'ユーザー',
    assistantLabel: 'アシスタント',
  },
  ko: {
    label: '대화 기록',
    reset: '대화 기록 초기화',
    loading: '불러오는 중',
    deleted: '메시지가 삭제되었습니다',
    imageError: '일부 이미지를 불러오지 못했습니다.',
    resultsLoaded: '작업 결과를 불러왔습니다',
    resetDone: '대화 기록을 초기화했습니다',
    divider: '잠시 후',
    viewImage: '이미지 보기: {alt}',
    viewImageNoAlt: '이미지 보기',
    viewLarge: '크게 보기',
    actions: '메시지 작업',
    dismiss: '이 메시지를 닫고 삭제',
    button: '작업',
    userLabel: '사용자',
    assistantLabel: '어시스턴트',
  },
  fr: {
    label: 'Transcription de conversation',
    reset: 'Réinitialiser la conversation',
    loading: 'Chargement',
    deleted: 'Message supprimé',
    imageError: 'Certaines images n’ont pas pu être chargées.',
    resultsLoaded: 'Résultat de l’action chargé',
    resetDone: 'Conversation réinitialisée',
    divider: 'Quelque temps plus tard',
    viewImage: 'Afficher l’image : {alt}',
    viewImageNoAlt: 'Afficher l’image',
    viewLarge: 'Afficher en grand',
    actions: 'Actions du message',
    dismiss: 'Fermer et supprimer ce message',
    button: 'Action',
    userLabel: 'Utilisateur',
    assistantLabel: 'Assistant',
  },
  ar: {
    label: 'نص المحادثة',
    reset: 'إعادة ضبط المحادثة',
    loading: 'جارٍ التحميل',
    deleted: 'تم حذف الرسالة',
    imageError: 'تعذّر تحميل بعض الصور.',
    resultsLoaded: 'تم تحميل نتيجة الإجراء',
    resetDone: 'تمت إعادة ضبط المحادثة',
    divider: 'بعد فترة',
    viewImage: 'عرض الصورة: {alt}',
    viewImageNoAlt: 'عرض الصورة',
    viewLarge: 'عرض بحجم أكبر',
    actions: 'إجراءات الرسالة',
    dismiss: 'إغلاق هذه الرسالة وحذفها',
    button: 'إجراء',
    userLabel: 'مستخدم',
    assistantLabel: 'مساعد',
  },
}

export const BACK_BOX_LOCALES: AkariLocaleBundle<BackBoxMessages> = {
  en: { label: 'Previous page' },
  zh: { label: '上一页' },
  ja: { label: '前のページ' },
  ko: { label: '이전 페이지' },
  fr: { label: 'Page précédente' },
  ar: { label: 'الصفحة السابقة' },
}
