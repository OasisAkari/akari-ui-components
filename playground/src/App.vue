<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createNavigationGuardRegistry,
  provideGpuTier,
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
  useHostOverlays,
  useHostSettingsPanels,
  type AkariVariantMap,
} from '../../src/core'
import { configureGpuDetector } from '../../src/gpu'
import { usePointerLight } from '../../src/motion'
import {
  SearchTrigger,
  provideSearch,
  provideSearchDock,
  type AkariSearchResult,
} from '../../src/search'
import WbSelect from './components/WbSelect.vue'
import FluidSection from './sections/FluidSection.vue'
import OverviewSection from './sections/OverviewSection.vue'
import PrimitivesProseSection from './sections/PrimitivesProseSection.vue'
import ReferenceSection from './sections/ReferenceSection.vue'
import ReviewSection from './sections/ReviewSection.vue'
import SearchSection from './sections/SearchSection.vue'
import ReadingSettingsSection from './sections/ReadingSettingsSection.vue'
import BlogMotionSection from './sections/BlogMotionSection.vue'

type SectionId = 'overview' | 'primitives' | 'reference' | 'fluid' | 'review' | 'search' | 'reading-settings' | 'blog-motion'
type PresetId = 'default' | 'clean-docs' | 'expressive' | 'editorial-blog' | 'future-era'
type GpuOverride = 'auto' | 'GOOD' | 'BAD'
type DirectionMode = 'auto' | 'ltr' | 'rtl'
type SearchDialogTypeOption = 'auto' | 'modal' | 'fullscreen' | 'top-sheet'
type SearchDialogMobileLayoutOption = 'fullscreen' | 'top-sheet' | 'modal'

const SEED_SWATCHES = ['#6750A4', '#006874', '#9C4146', '#386A20', '#B55000'] as const

const STYLE_PRESETS: Record<PresetId, AkariVariantMap> = {
  default: {},
  'clean-docs': {
    DocHint: { type: 'icon' },
    ImagePreview: { type: 'neutral' },
    CalloutBox: { type: 'outlined' },
    LinkCard: { type: 'compact', imageFit: 'contain' },
    ChatTranscript: { type: 'minimal' },
    AliasBar: { type: 'inline' },
    FactLine: { type: 'subtle' },
    InlineTagList: { type: 'conjunction' },
    EntityMeta: { type: 'inline' },
    CommandSpec: { type: 'card', syntax: 'cli' },
    CliOptionsTable: { type: 'table' },
    ConfigSchemaTable: { type: 'table' },
    CapabilityMatrix: { type: 'matrix' },
    ApiCatalog: { type: 'compact' },
    DependencyList: { type: 'collapsible' },
    FluidWall: { type: 'ambient' },
    ReviewTool: { type: 'compact' },
    SearchDock: { variant: 'bar', align: 'start' },
    WavyDivider: { type: 'hairline' },
    TocRail: { type: 'minimal' },
    PagePager: { type: 'minimal' },
    ReadingFabs: { type: 'tonal' },
    PageHero: { type: 'minimal' },
    PostCard: { type: 'outlined', coverPosition: 'top' },
    PostCardGrid: { type: 'compact', columns: 1 },
    PaginationBar: { type: 'minimal' },
    ArticleHeader: { type: 'minimal' },
    ArticleSurface: { type: 'outlined', ambient: false },
    LicenseCard: { type: 'outlined' },
    SiteNotice: { type: 'pill' },
    DownloadCard: { type: 'outlined' },
    LinkCardGrid: { type: 'compact', columns: 2 },
  },
  expressive: {
    DocHint: { type: 'pill' },
    ImagePreview: { type: 'tinted' },
    CalloutBox: { type: 'tonal' },
    LinkCard: { type: 'cover', imageFit: 'cover' },
    ChatTranscript: { type: 'im' },
    AliasBar: { type: 'pills' },
    FactLine: { type: 'tinted' },
    InlineTagList: { type: 'chips' },
    EntityMeta: { type: 'card' },
    CommandSpec: { type: 'card', syntax: 'cli' },
    CliOptionsTable: { type: 'list' },
    ConfigSchemaTable: { type: 'cards' },
    CapabilityMatrix: { type: 'auto' },
    ApiCatalog: { type: 'detailed' },
    DependencyList: { type: 'pills' },
    FluidWall: { type: 'interactive' },
    ReviewTool: { type: 'floating' },
    SearchDock: { variant: 'hero', align: 'center' },
    WavyDivider: { type: 'wavy' },
    TocRail: { type: 'indicator' },
    PagePager: { type: 'cards' },
    ReadingFabs: { type: 'tonal' },
    PageHero: { type: 'split' },
    PostCard: { type: 'elevated', coverPosition: 'top' },
    PostCardGrid: { type: 'bento' },
    PaginationBar: { type: 'pill' },
    ArticleHeader: { type: 'cover' },
    ArticleSurface: { type: 'elevated', ambient: true },
    LicenseCard: { type: 'tonal' },
    SiteNotice: { type: 'spotlight' },
    DownloadCard: { type: 'tonal' },
    LinkCardGrid: { type: 'cover', columns: 2 },
  },
  'editorial-blog': {
    DocHint: { type: 'underline' },
    ImagePreview: { type: 'neutral' },
    CalloutBox: { type: 'accent-bar' },
    LinkCard: { type: 'post', imageFit: 'cover' },
    ChatTranscript: { type: 'terminal' },
    AliasBar: { type: 'inline' },
    FactLine: { type: 'tinted' },
    InlineTagList: { type: 'conjunction' },
    EntityMeta: { type: 'inline' },
    CommandSpec: { type: 'inline', syntax: 'cli' },
    CliOptionsTable: { type: 'list' },
    ConfigSchemaTable: { type: 'cards' },
    CapabilityMatrix: { type: 'single' },
    ApiCatalog: { type: 'compact' },
    DependencyList: { type: 'pills' },
    FluidWall: { type: 'static' },
    ReviewTool: { type: 'compact' },
    SearchDock: { variant: 'pill', align: 'end' },
    WavyDivider: { type: 'wavy' },
    TocRail: { type: 'minimal' },
    PagePager: { type: 'cards' },
    ReadingFabs: { type: 'tonal' },
    PageHero: { type: 'banner' },
    PostCard: { type: 'filled', coverPosition: 'overlay' },
    PostCardGrid: { type: 'magazine' },
    PaginationBar: { type: 'pill' },
    ArticleHeader: { type: 'editorial' },
    ArticleSurface: { type: 'filled', ambient: true },
    LicenseCard: { type: 'tonal' },
    SiteNotice: { type: 'floating' },
    DownloadCard: { type: 'tonal' },
    LinkCardGrid: { type: 'cover', columns: 3 },
  },
  'future-era': {
    DocHint: { type: 'luminous' },
    ImagePreview: { type: 'luminous' },
    CalloutBox: { type: 'luminous' },
    LinkCard: { type: 'cover', surface: 'luminous', imageFit: 'cover' },
    ChatTranscript: { type: 'luminous' },
    AliasBar: { type: 'luminous' },
    FactLine: { type: 'luminous' },
    InlineTagList: { type: 'luminous' },
    EntityMeta: { type: 'luminous' },
    CommandSpec: { type: 'luminous', syntax: 'cli' },
    CliOptionsTable: { type: 'luminous' },
    ConfigSchemaTable: { type: 'luminous' },
    CapabilityMatrix: { type: 'auto', surface: 'luminous' },
    ApiCatalog: { type: 'detailed', surface: 'luminous' },
    DependencyList: { type: 'luminous' },
    FluidWall: { type: 'interactive' },
    ReviewTool: { type: 'luminous' },
    SearchDock: { variant: 'luminous', align: 'center' },
    SearchDialog: { surface: 'luminous' },
    ThemeSettingsPanel: { surface: 'luminous' },
    WavyDivider: { type: 'luminous' },
    TocRail: { type: 'luminous' },
    PagePager: { type: 'luminous' },
    ReadingFabs: { type: 'luminous' },
    PageHero: { type: 'aurora' },
    PostCard: { type: 'luminous', coverPosition: 'top' },
    PostCardGrid: { type: 'bento', cardType: 'luminous' },
    PaginationBar: { type: 'luminous' },
    ArticleHeader: { type: 'aurora' },
    ArticleSurface: { type: 'luminous', ambient: true },
    LicenseCard: { type: 'luminous' },
    SiteNotice: { type: 'aurora' },
    DownloadCard: { type: 'luminous' },
    LinkCardGrid: { type: 'cover', surface: 'luminous', columns: 3 },
  },
}

const SECTIONS: ReadonlyArray<{ id: SectionId; label: string; icon: string }> = [
  { id: 'overview', label: 'Overview & Host Slots', icon: 'widgets' },
  { id: 'primitives', label: 'Primitives & Prose', icon: 'layers' },
  { id: 'reference', label: 'Technical Reference', icon: 'code' },
  { id: 'fluid', label: 'Fluid Wall', icon: 'bolt' },
  { id: 'review', label: 'Review Plugin', icon: 'rate_review' },
  { id: 'search', label: 'Search & Motion', icon: 'search' },
  { id: 'reading-settings', label: 'Reading & Settings', icon: 'auto_stories' },
  { id: 'blog-motion', label: 'State Motion & Blog', icon: 'animation' },
]

interface WorkbenchSearchItem {
  id: string
  title: string
  pageTitle: string
  heading?: string
  excerpt: string
  section: SectionId
  keywords: readonly string[]
}

const WORKBENCH_SEARCH_CATALOG: ReadonlyArray<WorkbenchSearchItem> = [
  {
    id: 'overview',
    title: 'Overview & Host Slots',
    pageTitle: 'Workbench',
    excerpt: 'Inspect active Style Preset JSON, live GPU detection tier, and registered host plugin slots.',
    section: 'overview',
    keywords: ['preset', 'gpu', 'host', 'registry', 'plugin', 'overlay', 'layout'],
  },
  {
    id: 'doc-hint',
    title: 'DocHint',
    pageTitle: 'Primitives & Prose',
    heading: 'Inline notes',
    excerpt: 'Progressive-disclosure tooltip and mobile bottom sheet supporting pill, icon, underline, and badge variants.',
    section: 'primitives',
    keywords: ['tooltip', 'hint', 'pill', 'badge', 'underline', 'sheet'],
  },
  {
    id: 'image-preview',
    title: 'ImagePreview',
    pageTitle: 'Primitives & Prose',
    heading: 'Media viewer',
    excerpt: 'Zoomable and rotatable image preview modal with tinted or neutral loading indicators and controlled open state.',
    section: 'primitives',
    keywords: ['image', 'preview', 'zoom', 'rotate', 'lightbox', 'meta'],
  },
  {
    id: 'callout-box',
    title: 'CalloutBox',
    pageTitle: 'Primitives & Prose',
    heading: 'Admonitions',
    excerpt: 'Collapsible callout box with tonal, outlined, and accent-bar variants plus custom #icon slot.',
    section: 'primitives',
    keywords: ['callout', 'notice', 'warning', 'tip', 'collapsible', 'rounded'],
  },
  {
    id: 'link-card',
    title: 'LinkCard',
    pageTitle: 'Primitives & Prose',
    heading: 'Cards',
    excerpt: 'Safe URL link card with compact, cover, and post variants plus imageFit control and reading time.',
    section: 'primitives',
    keywords: ['card', 'link', 'post', 'cover', 'compact', 'imageFit'],
  },
  {
    id: 'chat-transcript',
    title: 'ChatTranscript',
    pageTitle: 'Primitives & Prose',
    heading: 'Conversations',
    excerpt: 'Multi-participant conversation transcript with im, minimal, and terminal styles and lazy sanitized Markdown.',
    section: 'primitives',
    keywords: ['chat', 'transcript', 'im', 'minimal', 'terminal', 'markdown'],
  },
  {
    id: 'command-spec',
    title: 'CommandSpec',
    pageTitle: 'Technical Reference',
    heading: 'CLI & Syntax',
    excerpt: 'Command usage specification supporting cli, prefix, and pattern syntax with interactive param tooltips.',
    section: 'reference',
    keywords: ['command', 'cli', 'syntax', 'prefix', 'alias', 'usage'],
  },
  {
    id: 'config-schema-table',
    title: 'ConfigSchemaTable',
    pageTitle: 'Technical Reference',
    heading: 'Configuration',
    excerpt: 'Structured configuration schema rendered as a table or card grid with DocHint notes and secret masking.',
    section: 'reference',
    keywords: ['config', 'schema', 'table', 'cards', 'secret', 'reference'],
  },
  {
    id: 'dependency-list',
    title: 'DependencyList',
    pageTitle: 'Technical Reference',
    heading: 'Packages',
    excerpt: 'Package dependency viewer with auto, collapsible, and pills variants and smooth surface clipping.',
    section: 'reference',
    keywords: ['dependency', 'packages', 'collapsible', 'pills', 'npm'],
  },
  {
    id: 'fluid-wall',
    title: 'FluidWall',
    pageTitle: 'Fluid Wall',
    heading: 'Procedural backdrop',
    excerpt: 'GPU-aware procedural fluid wall and 3D vine garden with interactive, ambient, and static modes.',
    section: 'fluid',
    keywords: ['fluid', 'webgl', 'vine', 'three', 'shader', 'backdrop'],
  },
  {
    id: 'review-tool',
    title: 'ReviewTool',
    pageTitle: 'Review Plugin',
    heading: 'Inline annotations',
    excerpt: 'Floating or compact text-selection annotation tool using CSS.highlights and Markdown export.',
    section: 'review',
    keywords: ['review', 'annotation', 'highlight', 'export', 'plugin'],
  },
  {
    id: 'search-dock',
    title: 'SearchDock & SearchDialog',
    pageTitle: 'Search & Motion',
    heading: 'Docked search',
    excerpt: 'Anchored search field that flies between topbar and page dock with bar, pill, icon, and hero variants.',
    section: 'search',
    keywords: ['search', 'dock', 'dialog', 'anchor', 'fly', 'shortcut'],
  },
  {
    id: 'morph-dialog',
    title: 'MorphDialog',
    pageTitle: 'Search & Motion',
    heading: 'Container transform',
    excerpt: 'Accessible modal dialog morphing from its trigger button using Material 3 Expressive container transform.',
    section: 'search',
    keywords: ['morph', 'dialog', 'container', 'transform', 'modal'],
  },
  {
    id: 'use-container-transform',
    title: 'useContainerTransform',
    pageTitle: 'Search & Motion',
    heading: 'Motion composable',
    excerpt: 'Low-level composable animating rect, clip-path, and border-radius between a trigger and target surface.',
    section: 'search',
    keywords: ['motion', 'container', 'transform', 'clip-path', 'reveal'],
  },
  {
    id: 'tween-spring',
    title: 'tween / springAt / springSettle',
    pageTitle: 'Search & Motion',
    heading: 'Physics curves',
    excerpt: 'Pure TypeScript cubic-bezier, CSS linear(), and M3 unit-mass damped spring physics helpers.',
    section: 'search',
    keywords: ['tween', 'spring', 'physics', 'easing', 'bezier', 'curve'],
  },
  {
    id: 'use-composited-drawer',
    title: 'useCompositedDrawer',
    pageTitle: 'Search & Motion',
    heading: 'Composited motion',
    excerpt: 'Enhances m3e-drawer-container shadowRoot stylesheets for smooth compositor-thread drawer slides.',
    section: 'search',
    keywords: ['drawer', 'composited', 'shadow', 'motion', 'sheet'],
  },
  {
    id: 'page-hero',
    title: 'PageHero & Patterns',
    pageTitle: 'Reading & Settings',
    heading: 'Hero & pointer light',
    excerpt: 'Split, split-reverse, banner, full-bleed, minimal, and image-only (textless) hero layouts decoupled from aurora energy surfaces, with align, scrim, reactive SVG patterns, and pointer glow.',
    section: 'reading-settings',
    keywords: ['hero', 'banner', 'split', 'split-reverse', 'full-bleed', 'image-only', 'textless', 'scrim', 'align', 'aurora', 'pattern', 'pointer', 'light'],
  },
  {
    id: 'toc-pager-fabs',
    title: 'TocRail, PagePager & ReadingFabs',
    pageTitle: 'Reading & Settings',
    heading: 'Reading chrome',
    excerpt: 'Scroll-tracking table of contents rail, previous/next pager cards, and compact reading FABs.',
    section: 'reading-settings',
    keywords: ['toc', 'pager', 'fabs', 'reading', 'divider', 'loading'],
  },
  {
    id: 'theme-settings-panel',
    title: 'ThemeSettingsPanel',
    pageTitle: 'Reading & Settings',
    heading: 'Live theme settings',
    excerpt: 'Controlled M3E settings panel for color, variant, contrast, motion, direction, and text size.',
    section: 'reading-settings',
    keywords: ['settings', 'theme', 'scheme', 'contrast', 'direction', 'textSize'],
  },
  {
    id: 'state-motion-curves',
    title: 'Curve Lab & State Transitions',
    pageTitle: 'State Motion & Blog',
    heading: 'Shared-anchor morph & FLIP',
    excerpt: 'Interactive spring/bezier/linear() curve plot, Card-to-Article morph, StateMorph pill, and StateTransitionGroup.',
    section: 'blog-motion',
    keywords: ['curve', 'spring', 'bezier', 'linear', 'flip', 'view-transition', 'morph', 'state'],
  },
  {
    id: 'blog-primitives',
    title: 'Blog Primitives',
    pageTitle: 'State Motion & Blog',
    heading: 'Editorial & interactive cards',
    excerpt: 'PostCard, ArticleHeader, PaginationBar, LicenseCard, SiteNotice, DownloadCard, and LinkCardGrid.',
    section: 'blog-motion',
    keywords: ['blog', 'post', 'pagination', 'article', 'license', 'notice', 'download', 'friends', 'links'],
  },
]

const M3E_VARIANT_OPTIONS = [
  'tonal-spot',
  'content',
  'expressive',
  'vibrant',
  'neutral',
  'monochrome',
] as const

const CONTRAST_OPTIONS = ['standard', 'medium', 'high'] as const
const MOTION_OPTIONS = ['expressive', 'standard'] as const
const PRESET_OPTIONS = ['default', 'clean-docs', 'expressive', 'editorial-blog', 'future-era'] as const

const LOCALE_OPTIONS = [
  { value: 'zh-CN', label: 'zh-CN' },
  { value: 'en-US', label: 'en-US' },
  { value: 'ja-JP', label: 'ja-JP' },
  { value: 'ko-KR', label: 'ko-KR' },
  { value: 'fr-FR', label: 'fr-FR' },
  { value: 'ar-SA', label: 'ar-SA' },
  { value: 'zh-TW', label: 'zh-TW (override)' },
  { value: 'de-DE', label: 'de-DE (override)' },
] as const

const GPU_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'GOOD', label: 'Force GOOD' },
  { value: 'BAD', label: 'Force BAD' },
] as const

const scheme = ref<'light' | 'dark'>('light')
const seedColor = ref<string>('#6750A4')
const m3eVariant = ref<'tonal-spot' | 'content' | 'expressive' | 'vibrant' | 'neutral' | 'monochrome'>('tonal-spot')
const contrast = ref<'standard' | 'medium' | 'high'>('standard')
const motionScheme = ref<'expressive' | 'standard'>('expressive')
const locale = ref('zh-CN')
const direction = ref<DirectionMode>('auto')
const presetId = ref<PresetId>('default')
const gpuOverride = ref<GpuOverride>('auto')
const activeSection = ref<SectionId>('overview')
const sidebarOpen = ref(false)
const drawerOpen = ref(false)
const searchLatencyMs = ref(120)
const searchSimulateError = ref(false)
const searchDialogType = ref<SearchDialogTypeOption>('auto')
const searchDialogMobileLayout = ref<SearchDialogMobileLayoutOption>('fullscreen')

const themeRef = ref<HTMLElement | null>(null)
const shellRef = ref<HTMLElement | null>(null)
usePointerLight(shellRef)
const mirroredSheet = ref<CSSStyleSheet | null>(null)
const mirroredProps: string[] = []
const navGuards = createNavigationGuardRegistry()

const resolvedDir = computed<'ltr' | 'rtl'>(() => {
  if (direction.value !== 'auto') return direction.value
  return locale.value.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr'
})

const directionOptions = computed(() => [
  { value: 'auto', label: `auto (${resolvedDir.value})` },
  { value: 'ltr', label: 'ltr' },
  { value: 'rtl', label: 'rtl' },
])

const activePreset = computed<AkariVariantMap>(() => ({
  ...STYLE_PRESETS[presetId.value],
  SearchDialog: {
    ...STYLE_PRESETS[presetId.value].SearchDialog,
    type: searchDialogType.value,
    mobileLayout: searchDialogMobileLayout.value,
  },
}))

const activeSectionTitle = computed(
  () => SECTIONS.find((s) => s.id === activeSection.value)?.label ?? 'Workbench',
)

provideUiContext(() => ({
  lang: locale.value,
  base: '/',
  pagePath: `/workbench/${activeSection.value}`,
  pageTitle: activeSectionTitle.value,
  resolveUrl: (href: string) => href,
  resolveMediaMeta: (src: string) => {
    if (src.includes('6750A4')) return { width: 1200, height: 750, color: '#6750A4' }
    if (src.includes('006874')) return { width: 1200, height: 750, color: '#006874' }
    return null
  },
  onBeforeNavigate: (guard) => navGuards.register(guard),
  contentSelector: '#workbench-content',
  teleportTarget: 'body',
  hostReady: { timeoutMs: 250, event: 'akari-ready' },
}))

provideUiVariants(activePreset)

provideUiMessages({
  locales: {
    'zh-TW': {
      callout: { info: '重點提示', warning: '注意' },
      docHint: { detail: '細節說明' },
    },
    de: {
      callout: { info: 'Hinweis', warning: 'Warnung' },
      docHint: { detail: 'Details' },
    },
  },
})

const gpuState = provideGpuTier({ warnOnBad: false })
const hostOverlays = useHostOverlays()
const hostSettingsPanels = useHostSettingsPanels()

const VALID_SECTIONS = new Set<SectionId>(SECTIONS.map((s) => s.id))

function extractSectionFromHref(href: string): SectionId | null {
  const hashMatch = /^#workbench\/([a-z-]+)$/i.exec(href.trim())
  const pathMatch = /^\/workbench\/([a-z-]+)$/i.exec(href.trim())
  const candidate = (hashMatch?.[1] ?? pathMatch?.[1] ?? '') as SectionId
  return VALID_SECTIONS.has(candidate) ? candidate : null
}

const searchApi = provideSearch({
  motion: () => motionScheme.value,
  search: async (query, { limit, signal }) => {
    const delay = Math.max(0, searchLatencyMs.value)
    if (delay > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(resolve, delay)
        const onAbort = () => {
          window.clearTimeout(timer)
          reject(new DOMException('Search aborted', 'AbortError'))
        }
        if (signal.aborted) {
          onAbort()
          return
        }
        signal.addEventListener('abort', onAbort, { once: true })
      })
    }
    if (signal.aborted) {
      throw new DOMException('Search aborted', 'AbortError')
    }
    if (searchSimulateError.value) {
      throw new Error('Simulated workbench search failure')
    }
    const raw = query.trim().toLowerCase()
    const terms = raw ? raw.split(/\s+/).filter(Boolean) : []
    const matched: AkariSearchResult[] = []
    for (const item of WORKBENCH_SEARCH_CATALOG) {
      const haystack = `${item.title} ${item.pageTitle} ${item.heading ?? ''} ${item.excerpt} ${item.keywords.join(' ')}`.toLowerCase()
      if (terms.length > 0 && !terms.every((term) => haystack.includes(term))) {
        continue
      }
      matched.push({
        id: item.id,
        title: item.title,
        pageTitle: item.pageTitle,
        heading: item.heading,
        excerpt: item.excerpt,
        href: `/workbench/${item.section}`,
        terms,
      })
      if (matched.length >= limit) break
    }
    return matched
  },
  navigate: async (href) => {
    const target = extractSectionFromHref(href)
    if (target) {
      await selectSection(target)
    }
  },
})

provideSearchDock(searchApi, {
  routePath: () => `/workbench/${activeSection.value}`,
  pageSelector: '#workbench-content',
  obstacleSelectors: ['.wb-topbar'],
  homeSlotAlign: 'end',
})

async function selectSection(id: SectionId): Promise<void> {
  if (id === activeSection.value) {
    sidebarOpen.value = false
    return
  }
  const allowed = await navGuards.run(`/workbench/${id}`)
  if (!allowed) return
  activeSection.value = id
  sidebarOpen.value = false
}

function applyDocumentAttrs(): void {
  const root = document.documentElement
  root.lang = locale.value
  root.dir = resolvedDir.value
  root.dataset.theme = scheme.value
  root.classList.toggle('dark', scheme.value === 'dark')
}

async function mirrorThemeTokens(): Promise<void> {
  await nextTick()
  const el = themeRef.value as (HTMLElement & { updateComplete?: Promise<unknown> }) | null
  if (!el) return
  if (el.updateComplete) {
    try {
      await el.updateComplete
    } catch {
      // ignore element update errors
    }
  }
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

  const shadowSheets = el.shadowRoot?.adoptedStyleSheets ?? []
  const cssTexts: string[] = []
  for (const sheet of shadowSheets) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule.cssText.includes('--md-sys-')) {
          cssTexts.push(rule.cssText.replace(/:host(?![\w-])/g, ':root'))
        }
      }
    } catch {
      // cross-origin / unreadable stylesheet fallback
    }
  }

  if (cssTexts.length > 0 && 'adoptedStyleSheets' in document && typeof CSSStyleSheet === 'function') {
    if (!mirroredSheet.value) {
      mirroredSheet.value = new CSSStyleSheet()
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, mirroredSheet.value]
    }
    try {
      mirroredSheet.value.replaceSync(cssTexts.join('\n'))
    } catch {
      // ignore replaceSync error and fall through
    }
  }

  const computedStyle = getComputedStyle(el)
  const rootStyle = document.documentElement.style
  for (const prop of mirroredProps) {
    rootStyle.removeProperty(prop)
  }
  mirroredProps.length = 0
  for (let i = 0; i < computedStyle.length; i += 1) {
    const prop = computedStyle.item(i)
    if (prop.startsWith('--md-sys-')) {
      const value = computedStyle.getPropertyValue(prop)
      if (value) {
        rootStyle.setProperty(prop, value)
        mirroredProps.push(prop)
      }
    }
  }
}

async function applyGpuOverride(): Promise<void> {
  if (gpuOverride.value === 'auto') {
    configureGpuDetector({ forceTier: null, warnOnBad: false })
  } else {
    configureGpuDetector({ forceTier: gpuOverride.value, warnOnBad: false })
  }
  await gpuState.refresh()
}

watch([scheme, locale, resolvedDir], () => {
  applyDocumentAttrs()
  void mirrorThemeTokens()
})

watch([seedColor, m3eVariant, contrast, motionScheme], () => {
  void mirrorThemeTokens()
})

watch(gpuOverride, () => {
  void applyGpuOverride()
})

onMounted(() => {
  applyDocumentAttrs()
  void mirrorThemeTokens()
  document.documentElement.setAttribute('data-akari-ready', 'true')
  window.dispatchEvent(new Event('akari-ready'))
})

onBeforeUnmount(() => {
  if (mirroredSheet.value && 'adoptedStyleSheets' in document) {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== mirroredSheet.value)
  }
})
</script>

<template>
  <m3e-theme
    ref="themeRef"
    :color="seedColor"
    :scheme="scheme"
    :variant="m3eVariant"
    :contrast="contrast"
    :motion="motionScheme"
  >
    <div
      ref="shellRef"
      class="wb-shell"
      :data-akari-energy="presetId === 'future-era' ? '' : undefined"
      :data-akari-energy-m3e="presetId === 'future-era' ? '' : undefined"
    >
      <header class="wb-topbar">
        <div class="wb-topbar__bar">
          <div class="wb-topbar__brand-group">
            <m3e-icon-button
              class="wb-mobile-toggle"
              variant="standard"
              aria-label="Toggle navigation"
              @click="sidebarOpen = !sidebarOpen"
            >
              <m3e-icon name="menu" />
            </m3e-icon-button>

            <div class="wb-brand">
              <m3e-icon name="palette" />
              <span>akari-ui Workbench</span>
            </div>
          </div>

          <div class="wb-topbar__actions">
            <SearchTrigger />

            <m3e-button
              :variant="drawerOpen ? 'filled' : 'tonal'"
              size="small"
              shape="rounded"
              @click="drawerOpen = !drawerOpen"
            >
              <m3e-icon slot="icon" name="settings" />
              Panels ({{ hostSettingsPanels.length }})
            </m3e-button>
          </div>
        </div>

        <div class="wb-topbar__controls">
          <m3e-button
            variant="tonal"
            size="small"
            shape="rounded"
            :title="scheme === 'dark' ? 'Switch to light' : 'Switch to dark'"
            @click="scheme = scheme === 'dark' ? 'light' : 'dark'"
          >
            <m3e-icon slot="icon" :name="scheme === 'dark' ? 'light_mode' : 'dark_mode'" />
            {{ scheme }}
          </m3e-button>

          <div class="wb-chip-group" aria-label="Seed color">
            <button
              v-for="color in SEED_SWATCHES"
              :key="color"
              type="button"
              class="wb-swatch"
              :style="{ backgroundColor: color }"
              :data-active="seedColor.toUpperCase() === color"
              :aria-label="`Seed ${color}`"
              @click="seedColor = color"
            />
            <input
              v-model="seedColor"
              type="color"
              class="wb-color-input"
              aria-label="Custom seed color"
            />
          </div>

          <WbSelect
            v-model="m3eVariant"
            label="Variant"
            :options="M3E_VARIANT_OPTIONS"
            compact
          />

          <WbSelect
            v-model="contrast"
            label="Contrast"
            :options="CONTRAST_OPTIONS"
            compact
          />

          <WbSelect
            v-model="motionScheme"
            label="Motion"
            :options="MOTION_OPTIONS"
            compact
          />

          <WbSelect
            v-model="locale"
            label="Locale"
            icon="public"
            :options="LOCALE_OPTIONS"
            compact
          />

          <WbSelect
            v-model="direction"
            label="Dir"
            :options="directionOptions"
            compact
          />

          <WbSelect
            v-model="presetId"
            label="Preset"
            icon="tune"
            :options="PRESET_OPTIONS"
            compact
          />

          <m3e-chip class="wb-gpu-chip" :data-tier="gpuState.tier.value ?? 'GOOD'">
            GPU: {{ gpuState.tier.value ?? '...' }}
          </m3e-chip>

          <WbSelect
            v-model="gpuOverride"
            label="GPU"
            :options="GPU_OPTIONS"
            compact
          />
        </div>
      </header>

      <div class="wb-body">
        <nav class="wb-sidebar" :data-open="sidebarOpen" aria-label="Workbench sections">
          <m3e-nav-menu>
            <m3e-nav-menu-item
              v-for="section in SECTIONS"
              :key="section.id"
              :selected="activeSection === section.id"
              @click="selectSection(section.id)"
            >
              <m3e-icon slot="icon" :name="section.icon" />
              <span slot="label">{{ section.label }}</span>
            </m3e-nav-menu-item>
          </m3e-nav-menu>

          <m3e-divider />

          <m3e-card variant="outlined" class="wb-sidebar__meta-card">
            <div><strong>Preset:</strong> {{ presetId }}</div>
            <div><strong>Motion:</strong> {{ motionScheme }}</div>
            <div><strong>Locale:</strong> {{ locale }} ({{ resolvedDir }})</div>
            <div><strong>GPU:</strong> {{ gpuState.tier.value ?? 'pending' }}</div>
            <div><strong>Overlays:</strong> {{ hostOverlays.length }}</div>
            <div><strong>Settings Panels:</strong> {{ hostSettingsPanels.length }}</div>
          </m3e-card>
        </nav>

        <main id="workbench-content" class="wb-main">
          <OverviewSection
            v-if="activeSection === 'overview'"
            :preset-id="presetId"
            :preset-map="activePreset"
          />
          <PrimitivesProseSection v-else-if="activeSection === 'primitives'" />
          <ReferenceSection v-else-if="activeSection === 'reference'" />
          <FluidSection v-else-if="activeSection === 'fluid'" />
          <ReviewSection v-else-if="activeSection === 'review'" />
          <SearchSection
            v-else-if="activeSection === 'search'"
            :motion-scheme="motionScheme"
            :search-latency-ms="searchLatencyMs"
            :search-simulate-error="searchSimulateError"
            :search-dialog-type="searchDialogType"
            :search-dialog-mobile-layout="searchDialogMobileLayout"
            @update:search-latency-ms="searchLatencyMs = $event"
            @update:search-simulate-error="searchSimulateError = $event"
            @update:search-dialog-type="searchDialogType = $event"
            @update:search-dialog-mobile-layout="searchDialogMobileLayout = $event"
          />
          <ReadingSettingsSection
            v-else-if="activeSection === 'reading-settings'"
            :preset-id="presetId"
            :scheme="scheme"
            :seed-color="seedColor"
            :contrast="contrast"
            :motion-scheme="motionScheme"
            :direction="direction"
            @update:scheme="scheme = $event"
            @update:seed-color="seedColor = $event"
            @update:contrast="contrast = $event"
            @update:motion-scheme="motionScheme = $event"
            @update:direction="direction = $event"
          />
          <BlogMotionSection v-else-if="activeSection === 'blog-motion'" :preset-id="presetId" />
        </main>
      </div>

      <Transition name="wb-drawer">
        <div v-if="drawerOpen" class="wb-drawer-backdrop" @click.self="drawerOpen = false">
          <aside class="wb-drawer" aria-label="Host settings panels">
            <div class="wb-drawer__head">
              <h2 class="wb-card__title">Host Settings Panels</h2>
              <m3e-icon-button
                variant="standard"
                aria-label="Close drawer"
                @click="drawerOpen = false"
              >
                <m3e-icon name="close" />
              </m3e-icon-button>
            </div>
            <m3e-divider />
            <p class="wb-card__desc">
              Live components registered via <code>useHostSettingsPanels()</code> from installed plugins
              (<code>createFluidPlugin</code> &amp; <code>createReviewPlugin</code>).
            </p>
            <component
              :is="Panel"
              v-for="(Panel, idx) in hostSettingsPanels"
              :key="idx"
            />
          </aside>
        </div>
      </Transition>

      <component :is="Overlay" v-for="(Overlay, idx) in hostOverlays" :key="idx" />
    </div>
  </m3e-theme>
</template>
