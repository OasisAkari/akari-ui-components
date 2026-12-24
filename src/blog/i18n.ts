import type { AkariLocaleBundle } from '../core'

export interface BlogPostCardMessages extends Record<string, string> {
  pinned: string
  views: string
  readingTime: string
  readMore: string
}

export interface BlogPaginationMessages extends Record<string, string> {
  navLabel: string
  prevPage: string
  nextPage: string
  pageInputLabel: string
  ofTotal: string
  invalidPage: string
}

export interface BlogArticleHeaderMessages extends Record<string, string> {
  published: string
  lastUpdated: string
  views: string
  readingTime: string
  byAuthor: string
}

export interface BlogLicenseMessages extends Record<string, string> {
  heading: string
  licensedUnder: string
  authorLabel: string
  permalinkLabel: string
  copyNotice: string
}

export interface BlogNoticeMessages extends Record<string, string> {
  regionLabel: string
  pause: string
  resume: string
  dismiss: string
  position: string
  prev: string
  next: string
  goTo: string
}

export interface BlogDownloadMessages extends Record<string, string> {
  moreSources: string
  download: string
  fileSize: string
  checksum: string
}

export const BLOG_POST_CARD_LOCALES: AkariLocaleBundle<BlogPostCardMessages> = {
  en: {
    pinned: 'Pinned',
    views: '{count} views',
    readingTime: '{minutes} min read',
    readMore: 'Read article',
  },
  zh: {
    pinned: '置顶',
    views: '{count} 次阅读',
    readingTime: '{minutes} 分钟阅读',
    readMore: '阅读全文',
  },
  ja: {
    pinned: '固定',
    views: '{count} 回閲覧',
    readingTime: '{minutes} 分で読めます',
    readMore: '記事を読む',
  },
  ko: {
    pinned: '고정됨',
    views: '조회수 {count}',
    readingTime: '{minutes}분 읽기',
    readMore: '글 읽기',
  },
  fr: {
    pinned: 'Épinglé',
    views: '{count} vues',
    readingTime: '{minutes} min de lecture',
    readMore: "Lire l'article",
  },
  ar: {
    pinned: 'مثبت',
    views: '{count} مشاهدة',
    readingTime: '{minutes} د للقراءة',
    readMore: 'اقرأ المقال',
  },
}

export const BLOG_PAGINATION_LOCALES: AkariLocaleBundle<BlogPaginationMessages> = {
  en: {
    navLabel: 'Pagination',
    prevPage: 'Previous page',
    nextPage: 'Next page',
    pageInputLabel: 'Page number',
    ofTotal: 'of {total}',
    invalidPage: 'Enter a page number between 1 and {total}.',
  },
  zh: {
    navLabel: '分页导航',
    prevPage: '上一页',
    nextPage: '下一页',
    pageInputLabel: '页码',
    ofTotal: '共 {total} 页',
    invalidPage: '请输入 1 到 {total} 之间的页码。',
  },
  ja: {
    navLabel: 'ページネーション',
    prevPage: '前のページ',
    nextPage: '次のページ',
    pageInputLabel: 'ページ番号',
    ofTotal: '/ {total} ページ',
    invalidPage: '1 から {total} までのページ番号を入力してください。',
  },
  ko: {
    navLabel: '페이지 이동',
    prevPage: '이전 페이지',
    nextPage: '다음 페이지',
    pageInputLabel: '페이지 번호',
    ofTotal: '/ {total}',
    invalidPage: '1부터 {total} 사이의 페이지 번호를 입력하세요.',
  },
  fr: {
    navLabel: 'Pagination',
    prevPage: 'Page précédente',
    nextPage: 'Page suivante',
    pageInputLabel: 'Numéro de page',
    ofTotal: 'sur {total}',
    invalidPage: 'Veuillez saisir un numéro de page entre 1 et {total}.',
  },
  ar: {
    navLabel: 'التنقل بين الصفحات',
    prevPage: 'الصفحة السابقة',
    nextPage: 'الصفحة التالية',
    pageInputLabel: 'رقم الصفحة',
    ofTotal: 'من {total}',
    invalidPage: 'أدخل رقم صفحة بين 1 و {total}.',
  },
}

export const BLOG_ARTICLE_HEADER_LOCALES: AkariLocaleBundle<BlogArticleHeaderMessages> = {
  en: {
    published: 'Published',
    lastUpdated: 'Last updated {date}',
    views: '{count} views',
    readingTime: '{minutes} min read',
    byAuthor: 'By {author}',
  },
  zh: {
    published: '发布于',
    lastUpdated: '最后更新于 {date}',
    views: '{count} 次阅读',
    readingTime: '{minutes} 分钟阅读',
    byAuthor: '作者：{author}',
  },
  ja: {
    published: '公開日',
    lastUpdated: '最終更新 {date}',
    views: '{count} 回閲覧',
    readingTime: '{minutes} 分で読めます',
    byAuthor: '著者：{author}',
  },
  ko: {
    published: '게시됨',
    lastUpdated: '최근 수정 {date}',
    views: '조회수 {count}',
    readingTime: '{minutes}분 읽기',
    byAuthor: '작성자: {author}',
  },
  fr: {
    published: 'Publié le',
    lastUpdated: 'Dernière mise à jour le {date}',
    views: '{count} vues',
    readingTime: '{minutes} min de lecture',
    byAuthor: 'Par {author}',
  },
  ar: {
    published: 'نُشر في',
    lastUpdated: 'آخر تحديث {date}',
    views: '{count} مشاهدة',
    readingTime: '{minutes} د للقراءة',
    byAuthor: 'بقلم {author}',
  },
}

export const BLOG_LICENSE_LOCALES: AkariLocaleBundle<BlogLicenseMessages> = {
  en: {
    heading: 'License',
    licensedUnder: 'Licensed under',
    authorLabel: 'Author',
    permalinkLabel: 'Permalink',
    copyNotice: 'Attribution is required when sharing or adapting this work.',
  },
  zh: {
    heading: '许可协议',
    licensedUnder: '采用许可',
    authorLabel: '作者',
    permalinkLabel: '永久链接',
    copyNotice: '转载或改编请注明出处。',
  },
  ja: {
    heading: 'ライセンス',
    licensedUnder: '適用ライセンス',
    authorLabel: '著者',
    permalinkLabel: 'パーマリンク',
    copyNotice: '共有または改変する場合は出典を明記してください。',
  },
  ko: {
    heading: '라이선스',
    licensedUnder: '적용 라이선스',
    authorLabel: '작성자',
    permalinkLabel: '고유 링크',
    copyNotice: '공유하거나 수정할 때는 출처를 표시해 주세요.',
  },
  fr: {
    heading: 'Licence',
    licensedUnder: 'Sous licence',
    authorLabel: 'Auteur',
    permalinkLabel: 'Permalien',
    copyNotice: "L'attribution est requise lors du partage ou de l'adaptation de cette œuvre.",
  },
  ar: {
    heading: 'الترخيص',
    licensedUnder: 'مرخّص بموجب',
    authorLabel: 'المؤلف',
    permalinkLabel: 'الرابط الدائم',
    copyNotice: 'يجب نسب العمل عند مشاركته أو تعديله.',
  },
}

export const BLOG_NOTICE_LOCALES: AkariLocaleBundle<BlogNoticeMessages> = {
  en: {
    regionLabel: 'Site announcements',
    pause: 'Pause announcements',
    resume: 'Resume announcements',
    dismiss: 'Dismiss announcement',
    position: '{current} / {total}',
    prev: 'Previous announcement',
    next: 'Next announcement',
    goTo: 'Show announcement {index} of {total}',
  },
  zh: {
    regionLabel: '站点公告',
    pause: '暂停轮播',
    resume: '继续轮播',
    dismiss: '关闭公告',
    position: '{current} / {total}',
    prev: '上一条公告',
    next: '下一条公告',
    goTo: '查看第 {index} 条公告（共 {total} 条）',
  },
  ja: {
    regionLabel: 'サイトのお知らせ',
    pause: '自動切り替えを一時停止',
    resume: '自動切り替えを再開',
    dismiss: 'お知らせを閉じる',
    position: '{current} / {total}',
    prev: '前のお知らせ',
    next: '次のお知らせ',
    goTo: '{total} 件中 {index} 件目のお知らせを表示',
  },
  ko: {
    regionLabel: '사이트 공지',
    pause: '공지 자동 전환 일시정지',
    resume: '공지 자동 전환 재개',
    dismiss: '공지 닫기',
    position: '{current} / {total}',
    prev: '이전 공지',
    next: '다음 공지',
    goTo: '{total}개 중 {index}번째 공지 보기',
  },
  fr: {
    regionLabel: 'Annonces du site',
    pause: 'Mettre les annonces en pause',
    resume: 'Reprendre les annonces',
    dismiss: "Fermer l'annonce",
    position: '{current} / {total}',
    prev: 'Annonce précédente',
    next: 'Annonce suivante',
    goTo: "Afficher l'annonce {index} sur {total}",
  },
  ar: {
    regionLabel: 'إعلانات الموقع',
    pause: 'إيقاف الإعلانات مؤقتًا',
    resume: 'استئناف الإعلانات',
    dismiss: 'إغلاق الإعلان',
    position: '{current} / {total}',
    prev: 'الإعلان السابق',
    next: 'الإعلان التالي',
    goTo: 'عرض الإعلان {index} من {total}',
  },
}

export const BLOG_DOWNLOAD_LOCALES: AkariLocaleBundle<BlogDownloadMessages> = {
  en: {
    moreSources: 'More download sources',
    download: 'Download',
    fileSize: 'Size',
    checksum: 'Checksum',
  },
  zh: {
    moreSources: '更多下载源',
    download: '下载',
    fileSize: '大小',
    checksum: '校验值',
  },
  ja: {
    moreSources: 'その他のダウンロード元',
    download: 'ダウンロード',
    fileSize: 'サイズ',
    checksum: 'チェックサム',
  },
  ko: {
    moreSources: '다른 다운로드 경로',
    download: '다운로드',
    fileSize: '크기',
    checksum: '체크섬',
  },
  fr: {
    moreSources: 'Autres sources de téléchargement',
    download: 'Télécharger',
    fileSize: 'Taille',
    checksum: 'Somme de contrôle',
  },
  ar: {
    moreSources: 'مصادر تنزيل أخرى',
    download: 'تنزيل',
    fileSize: 'الحجم',
    checksum: 'قيمة التحقق',
  },
}
