<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { FLUID_VARIANTS, type FluidVariant } from '../../../src/fluid'
import {
  ArticleHeader,
  ArticleSurface,
  DownloadCard,
  LicenseCard,
  LinkCardGrid,
  PaginationBar,
  PostCardGrid,
  SiteNotice,
  type ArticleHeaderType,
  type DownloadCardType,
  type DownloadSourceItem,
  type LicenseCardType,
  type LinkCardGridSurface,
  type LinkCardGridType,
  type LinkDirectoryItem,
  type PaginationBarType,
  type PostCardGridColumns,
  type PostCardGridCoverPosition,
  type PostCardGridType,
  type PostCardNavigatePayload,
  type PostCardType,
  type SiteNoticeItem,
  type SiteNoticeType,
} from '../../../src/blog'
import {
  provideSharedAnchors,
  resolveMotionCurve,
  safeAnimate,
  StateMorph,
  useStateTransition,
  type MotionCurve,
  type StateTransitionDriver,
} from '../../../src/motion'
import {
  HERO_ALIGNS,
  HERO_SCRIMS,
  type AkariHeroAlign,
  type AkariHeroLayout,
  type AkariHeroPattern,
  type AkariHeroScrim,
} from '../../../src/reading'
import WbSegmented from '../components/WbSegmented.vue'
import WbSelect from '../components/WbSelect.vue'
import WbSlider from '../components/WbSlider.vue'
import WbSwitch from '../components/WbSwitch.vue'

const props = defineProps<{
  presetId?: string
}>()

interface SamplePost {
  id: string
  title: string
  subtitle: string
  excerpt: string
  date: string
  formattedDate: string
  lastUpdated: string
  categories: readonly string[]
  cover: string
  coverDark: string
  accentColor: string
  accentColorDark: string
  views: number
  readingTime: number
  author: string
  pinned?: boolean
}

const SAMPLE_POSTS: ReadonlyArray<SamplePost> = [
  {
    id: 'spring-curves',
    title: 'Designing Expressive Spring Curves with linear()',
    subtitle: 'Compiling unit-mass damped springs into compositor-ready easing strings.',
    excerpt: 'Explore how damping ratio and stiffness shape overshoot, settle timing, and calm transitions.',
    date: '2026-12-24',
    formattedDate: 'Dec 24, 2026',
    lastUpdated: 'Dec 24, 2026',
    categories: ['Motion', 'Physics'],
    cover: '/covers/spring-curves.svg',
    coverDark: '/covers/spring-curves.svg',
    accentColor: '#6750A4',
    accentColorDark: '#D0BCFF',
    views: 1284,
    readingTime: 6,
    author: 'Akari Team',
    pinned: true,
  },
  {
    id: 'shared-anchors',
    title: 'Shared-Anchor Morphs Without Layout Thrash',
    subtitle: 'Combining View Transitions with automatic FLIP fallback across cards and headers.',
    excerpt: 'Keep surfaces, covers, and titles visually linked between list and article detail states.',
    date: '2026-12-18',
    formattedDate: 'Dec 18, 2026',
    lastUpdated: 'Dec 20, 2026',
    categories: ['UI', 'Motion'],
    cover: '/covers/shared-anchors.svg',
    coverDark: '/covers/shared-anchors.svg',
    accentColor: '#006874',
    accentColorDark: '#4FD8EB',
    views: 942,
    readingTime: 5,
    author: 'Akari Team',
  },
  {
    id: 'accessible-editorial',
    title: 'Accessible Editorial Primitives for Modern Blogs',
    subtitle: 'Zero v-html rendering, WCAG pause controls, and safe URL validation out of the box.',
    excerpt: 'Review how PaginationBar, SiteNotice, LicenseCard, and DownloadCard handle localization and safety.',
    date: '2026-12-11',
    formattedDate: 'Dec 11, 2026',
    lastUpdated: 'Dec 15, 2026',
    categories: ['UI', 'A11y'],
    cover: '/covers/editorial.svg',
    coverDark: '/covers/editorial.svg',
    accentColor: '#9C4146',
    accentColorDark: '#FFB3B4',
    views: 768,
    readingTime: 4,
    author: 'Akari Team',
  },
  {
    id: 'mirror-overflow',
    title: 'Composable Download Mirrors & Overflow Menus',
    subtitle: 'Normalizing record maps and structured source lists with custom region ordering.',
    excerpt: 'Surface the fastest regional mirror inline and fold secondary endpoints into an M3E menu.',
    date: '2026-12-03',
    formattedDate: 'Dec 3, 2026',
    lastUpdated: 'Dec 8, 2026',
    categories: ['A11y', 'Physics'],
    cover: '/covers/mirrors.svg',
    coverDark: '/covers/mirrors.svg',
    accentColor: '#386A20',
    accentColorDark: '#9CD67E',
    views: 512,
    readingTime: 3,
    author: 'Akari Team',
  },
]

const SAMPLE_NOTICES: ReadonlyArray<SiteNoticeItem> = [
  {
    id: 'v040',
    kind: 'release',
    badge: 'v0.4.0',
    title: 'New Release',
    accentColor: '#6750A4',
    accentColorDark: '#D0BCFF',
    text: 'Blog primitives and State Motion curves are ready in `v0.4.0`.',
    href: 'https://example.com/releases/0.4.0',
    linkLabel: 'Release notes',
  },
  {
    id: 'a11y',
    kind: 'tip',
    badge: 'WCAG 2.2.2',
    title: 'Accessibility',
    accentColor: '#006874',
    accentColorDark: '#4FD8EB',
    text: 'Hover, focus, or press Arrow keys to navigate and pause auto-rotation.',
  },
  {
    id: 'curves',
    kind: 'announcement',
    badge: 'Motion',
    title: 'Physics Lab',
    accentColor: '#9C4146',
    accentColorDark: '#FFB3B4',
    text: 'Switch curve presets above to compare `expressive` vs `calm` timing.',
  },
]

const SAMPLE_SOURCES: ReadonlyArray<DownloadSourceItem> = [
  { label: 'Global CDN', url: 'https://example.com/files/kit-global.tar.gz', badge: 'Fast' },
  { label: 'Asia Mirror', url: 'https://example.com/files/kit-asia.tar.gz', badge: 'APAC' },
  { label: 'Europe Mirror', url: 'https://example.com/files/kit-eu.tar.gz', badge: 'EU' },
  { label: 'Archive Backup', url: 'https://example.com/files/kit-backup.tar.gz' },
]

const SAMPLE_LINKS: ReadonlyArray<LinkDirectoryItem> = [
  {
    title: 'Design Tokens Guide',
    url: 'https://example.com/tokens',
    description: 'Color roles, typography scales, and elevation layers for M3E themes.',
    avatar: '/covers/spring-curves.svg',
    accentColor: '#6750A4',
    accentColorDark: '#D0BCFF',
    domain: 'example.com',
    tags: ['design', 'tokens'],
  },
  {
    title: 'Motion Physics Reference',
    url: 'https://example.com/motion',
    description: 'Damped spring math, overshoot bounds, and reduced-motion ergonomics.',
    avatar: '/covers/shared-anchors.svg',
    accentColor: '#006874',
    accentColorDark: '#4FD8EB',
    domain: 'example.com',
    tags: ['motion', 'springs'],
  },
  {
    title: 'Component Spec Hub',
    url: 'https://example.com/specs',
    description: 'Accessible contracts for editorial headers, cards, and interactive menus.',
    avatar: '/covers/mirrors.svg',
    accentColor: '#386A20',
    accentColorDark: '#9CD67E',
    domain: 'example.com',
    tags: ['a11y', 'vue3'],
  },
]

// 1. Curve Lab state
type CurvePresetId =
  | 'theme'
  | 'm3-expressive'
  | 'm3-standard'
  | 'm3-effects'
  | 'm3-calm'
  | 'custom-spring'
  | 'custom-bezier'
  | 'custom-fn'
  | 'none'

const CURVE_OPTIONS = [
  { value: 'theme', label: 'theme' },
  { value: 'm3-expressive', label: 'm3-expressive' },
  { value: 'm3-standard', label: 'm3-standard' },
  { value: 'm3-effects', label: 'm3-effects' },
  { value: 'm3-calm', label: 'm3-calm' },
  { value: 'custom-spring', label: 'custom-spring' },
  { value: 'custom-bezier', label: 'custom-bezier' },
  { value: 'custom-fn', label: 'custom-fn' },
  { value: 'none', label: 'none' },
] as const

const DRIVER_OPTIONS = [
  { value: 'auto', label: 'auto' },
  { value: 'flip', label: 'flip' },
  { value: 'view-transition', label: 'view-transition' },
] as const

const curvePreset = ref<CurvePresetId>('m3-expressive')
const dampingRatio = ref(0.75)
const stiffness = ref(420)
const durationMs = ref(500)
const driver = ref<StateTransitionDriver>('auto')
const activeDriver = ref<'flip' | 'view-transition' | 'none'>('none')
const pulseActive = ref(false)
const morphStep = ref(0)
const pulseBoxRef = ref<HTMLElement | null>(null)

const activeCurve = computed<MotionCurve>(() => {
  switch (curvePreset.value) {
    case 'custom-spring':
      return {
        type: 'spring',
        dampingRatio: dampingRatio.value,
        stiffness: stiffness.value,
        durationMs: durationMs.value,
      }
    case 'custom-bezier':
      return {
        type: 'bezier',
        points: [0.34, 1.48, 0.24, 1],
        durationMs: durationMs.value,
      }
    case 'custom-fn':
      return {
        type: 'fn',
        ease: (t: number) => 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 2.2),
        durationMs: durationMs.value,
      }
    default:
      return curvePreset.value
  }
})

const resolvedCurve = computed(() =>
  resolveMotionCurve(activeCurve.value, { respectReducedMotion: false }),
)

// SVG curve plot (x: 24..376, y: 152 (0.0) .. 44 (1.0) .. 0.8 (1.4))
const PLOT_LEFT = 24
const PLOT_WIDTH = 352
const PLOT_Y0 = 152
const PLOT_UNIT_H = 108

const plotPath = computed(() => {
  const samples = 96
  const parts: string[] = []
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples
    const yVal = resolvedCurve.value.evaluate(t)
    const x = PLOT_LEFT + t * PLOT_WIDTH
    const y = Math.max(4, Math.min(168, PLOT_Y0 - yVal * PLOT_UNIT_H))
    parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return parts.join(' ')
})

const MORPH_STATES = [
  { label: 'Compact pill', detail: 'StateMorph resizes compositor bounds smoothly.' },
  {
    label: 'Expanded notice banner with supporting copy',
    detail: 'Both container width/height and content cross-fade follow the active curve preset.',
  },
  { label: 'Done', detail: 'Snaps back to minimal width without layout flicker.' },
] as const

const currentMorphState = computed(() => MORPH_STATES[morphStep.value % MORPH_STATES.length]!)

function triggerPulse(): void {
  const el = pulseBoxRef.value
  if (!el) return
  pulseActive.value = !pulseActive.value
  const toX = pulseActive.value ? 180 : 0
  const fromX = pulseActive.value ? 0 : 180
  safeAnimate(
    el,
    [
      { transform: `translate3d(${fromX}px, 0, 0) scale(1)` },
      { transform: `translate3d(${toX}px, 0, 0) scale(1.06)` },
      { transform: `translate3d(${toX}px, 0, 0) scale(1)` },
    ],
    {
      duration: Math.max(120, resolvedCurve.value.durationMs),
      easing: resolvedCurve.value.cssEasing,
      fill: 'forwards',
    },
    resolvedCurve.value.fallbackEasing,
  )
}

function cycleMorph(): void {
  morphStep.value = (morphStep.value + 1) % MORPH_STATES.length
}

// 2. Shared-anchor Card Grid <-> Article Detail morph
const anchorRegistry = provideSharedAnchors()
const { run: runTransition } = useStateTransition({ registry: anchorRegistry })
const selectedPostId = ref<string | null>(null)
const selectedPost = computed(
  () => SAMPLE_POSTS.find((p) => p.id === selectedPostId.value) ?? null,
)
const articleHeaderRef = ref<HTMLElement | null>(null)

type DetailHeroMode = 'cover' | 'editorial' | AkariHeroLayout
type DetailHeroSurface = 'standard' | 'aurora'

const DETAIL_HERO_MODE_OPTIONS: ReadonlyArray<{ value: DetailHeroMode; label: string }> = [
  { value: 'split', label: 'split' },
  { value: 'split-reverse', label: 'split-reverse' },
  { value: 'banner', label: 'banner' },
  { value: 'full-bleed', label: 'full-bleed' },
  { value: 'minimal', label: 'minimal' },
  { value: 'image-only', label: 'image-only' },
  { value: 'cover', label: 'cover' },
  { value: 'editorial', label: 'editorial' },
]
const DETAIL_HERO_SURFACE_OPTIONS = [
  { value: 'standard', label: 'standard' },
  { value: 'aurora', label: 'aurora' },
] as const
const HERO_PATTERN_OPTIONS = ['dots', 'grid', 'plus', 'diagonal', 'waves', 'none'] as const

const POST_GRID_TYPES = [
  { value: 'grid', label: 'grid' },
  { value: 'bento', label: 'bento' },
  { value: 'magazine', label: 'magazine' },
  { value: 'list', label: 'list' },
  { value: 'compact', label: 'compact' },
] as const
const POST_GRID_TYPE_VALUES = ['grid', 'bento', 'magazine', 'list', 'compact'] as const
const POST_GRID_COLUMNS_OPTIONS = ['auto', '1', '2', '3'] as const

const postGridType = ref<PostCardGridType>('grid')
const postGridColumns = ref<PostCardGridColumns>('auto')
const postGridColumnsStr = computed({
  get: () => String(postGridColumns.value),
  set: (v: string) => {
    if (v === 'auto') {
      postGridColumns.value = 'auto'
      return
    }
    const n = Number(v)
    if (n === 1 || n === 2 || n === 3) postGridColumns.value = n
  },
})

async function switchGridType(nextType: PostCardGridType): Promise<void> {
  if (nextType === postGridType.value) return
  if (selectedPost.value) {
    postGridType.value = nextType
    return
  }
  const result = await runTransition({
    sharedIds: filteredPosts.value.map((p) => p.id),
    driver: driver.value,
    curve: activeCurve.value,
    mutate: () => {
      postGridType.value = nextType
    },
  })
  activeDriver.value = result.driverUsed
}

const detailHeroMode = ref<DetailHeroMode>('split')
const detailHeroSurface = ref<DetailHeroSurface>('standard')
const detailHeroAlign = ref<AkariHeroAlign>('start')
const detailHeroScrim = ref<AkariHeroScrim>('auto')
const detailHeroHideText = ref(false)
const detailHeroPattern = ref<AkariHeroPattern>('dots')
const detailHeroBackdrop = ref<'none' | 'fluid'>('none')
const detailHeroFluidVariant = ref<FluidVariant>('silk')
const DETAIL_HERO_ALIGN_OPTIONS = HERO_ALIGNS.map((a) => ({ value: a, label: a }))
const DETAIL_HERO_SCRIM_OPTIONS = HERO_SCRIMS.map((s) => ({ value: s, label: s }))
const HERO_BACKDROP_OPTIONS = [
  { value: 'none', label: 'none' },
  { value: 'fluid', label: 'fluid' },
] as const
const HERO_FLUID_VARIANT_OPTIONS = FLUID_VARIANTS.map((v) => ({ value: v, label: v }))

const isPageHeroMode = computed(
  () => detailHeroMode.value !== 'cover' && detailHeroMode.value !== 'editorial',
)
const isFullBleedMode = computed(() => detailHeroMode.value === 'full-bleed')
const isImageOnlyMode = computed(() => detailHeroMode.value === 'image-only')
const effectiveDetailHideText = computed(
  () => isImageOnlyMode.value || detailHeroHideText.value,
)
const resolvedArticleHeaderType = computed<ArticleHeaderType>(() => {
  if (detailHeroMode.value === 'cover' || detailHeroMode.value === 'editorial') {
    return detailHeroMode.value
  }
  if (detailHeroSurface.value === 'aurora') {
    return 'aurora'
  }
  if (detailHeroMode.value === 'banner' || detailHeroMode.value === 'minimal') {
    return detailHeroMode.value
  }
  return 'split'
})
const resolvedArticleHeroLayout = computed<AkariHeroLayout | undefined>(() =>
  isPageHeroMode.value ? (detailHeroMode.value as AkariHeroLayout) : undefined,
)

async function runDetailHeroTransition(mutate: () => void): Promise<void> {
  if (!selectedPost.value) {
    mutate()
    return
  }
  const result = await runTransition({
    sharedId: selectedPost.value.id,
    driver: driver.value,
    curve: activeCurve.value,
    mutate,
  })
  activeDriver.value = result.driverUsed
}

async function switchDetailHeroMode(nextMode: DetailHeroMode): Promise<void> {
  if (nextMode === detailHeroMode.value) return
  await runDetailHeroTransition(() => {
    detailHeroMode.value = nextMode
    if (nextMode === 'image-only') {
      detailHeroHideText.value = false
    }
  })
}

async function switchDetailHeroSurface(nextSurface: DetailHeroSurface): Promise<void> {
  if (nextSurface === detailHeroSurface.value) return
  await runDetailHeroTransition(() => {
    detailHeroSurface.value = nextSurface
  })
}

async function switchDetailHeroAlign(nextAlign: AkariHeroAlign): Promise<void> {
  if (nextAlign === detailHeroAlign.value) return
  await runDetailHeroTransition(() => {
    detailHeroAlign.value = nextAlign
  })
}

async function toggleDetailHeroHideText(nextHide: boolean): Promise<void> {
  if (nextHide === detailHeroHideText.value) return
  await runDetailHeroTransition(() => {
    detailHeroHideText.value = nextHide
  })
}

async function openPost(payload: PostCardNavigatePayload): Promise<void> {
  payload.event.preventDefault()
  const result = await runTransition({
    sharedId: payload.sharedId,
    driver: driver.value,
    curve: activeCurve.value,
    mutate: () => {
      selectedPostId.value = payload.sharedId
    },
    focusTarget: () => articleHeaderRef.value?.querySelector('h1') ?? null,
  })
  activeDriver.value = result.driverUsed
}

async function closePost(): Promise<void> {
  const id = selectedPostId.value
  if (!id) return
  const result = await runTransition({
    sharedId: id,
    driver: driver.value,
    curve: activeCurve.value,
    mutate: () => {
      selectedPostId.value = null
    },
  })
  activeDriver.value = result.driverUsed
}

// 3. Tag filter + <StateTransitionGroup>
const TAG_FILTERS = ['All', 'Motion', 'Physics', 'UI', 'A11y'] as const
const activeTag = ref<(typeof TAG_FILTERS)[number]>('All')
const postOrder = ref<string[]>(SAMPLE_POSTS.map((p) => p.id))

const filteredPosts = computed(() => {
  const ordered = postOrder.value
    .map((id) => SAMPLE_POSTS.find((p) => p.id === id))
    .filter((p): p is SamplePost => Boolean(p))
  if (activeTag.value === 'All') return ordered
  return ordered.filter((p) => p.categories.includes(activeTag.value))
})

const gridItems = computed(() =>
  filteredPosts.value.map((post) => ({
    ...post,
    url: `/blog/${post.id}`,
  })),
)

function shufflePosts(): void {
  const copy = [...postOrder.value]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  postOrder.value = copy
}

// 4. Blog Primitives workbench controls
const postCardType = ref<PostCardType>('elevated')
const postCoverPos = ref<PostCardGridCoverPosition>('auto')
const paginationType = ref<PaginationBarType>('pill')
const currentPage = ref(2)
const pagerWrapRef = ref<HTMLElement | null>(null)
const noticeType = ref<SiteNoticeType>('inline')
const noticeOpen = ref(true)
const downloadType = ref<DownloadCardType>('tonal')
const preferredRegion = ref<'auto' | 'APAC' | 'EU'>('auto')
const lastDownloadLog = ref('Click any mirror to inspect the download event.')
const licenseType = ref<LicenseCardType>('tonal')
const linkGridType = ref<LinkCardGridType>('cover')
const linkGridSurface = ref<LinkCardGridSurface>('tonal')
const linkGridCols = ref<1 | 2 | 3>(3)
const linkGridColsStr = computed({
  get: () => String(linkGridCols.value),
  set: (v: string) => {
    const n = Number(v)
    if (n === 1 || n === 2 || n === 3) linkGridCols.value = n
  },
})

const sortSources = computed(() => {
  const region = preferredRegion.value
  if (region === 'auto') return undefined
  return (sources: readonly DownloadSourceItem[]) =>
    [...sources].sort((a, b) => {
      const aMatch = a.badge === region ? -1 : 0
      const bMatch = b.badge === region ? -1 : 0
      return aMatch - bMatch
    })
})

function onDownload(source: DownloadSourceItem): void {
  lastDownloadLog.value = `Selected: ${source.label} (${source.url})`
}

function onSelectCategory(category: string): void {
  if ((TAG_FILTERS as readonly string[]).includes(category)) {
    activeTag.value = category as (typeof TAG_FILTERS)[number]
  }
}

async function triggerInvalidPageShake(): Promise<void> {
  await nextTick()
  const input = pagerWrapRef.value?.querySelector('input')
  if (!input) return
  input.value = '999'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
}

const POST_CARD_TYPES = ['elevated', 'filled', 'outlined', 'luminous'] as const
const COVER_POSITIONS = ['auto', 'top', 'side', 'end', 'overlay'] as const
const PAGINATION_TYPES = ['pill', 'minimal', 'luminous'] as const
const NOTICE_TYPES = ['inline', 'floating', 'pill', 'spotlight', 'aurora'] as const
const NOTICE_TYPE_OPTIONS = [
  { value: 'inline', label: 'inline' },
  { value: 'floating', label: 'floating' },
  { value: 'pill', label: 'pill' },
  { value: 'spotlight', label: 'spotlight' },
  { value: 'aurora', label: 'aurora' },
] as const
const DOWNLOAD_TYPES = ['tonal', 'outlined', 'luminous'] as const
const REGION_OPTIONS = ['auto', 'APAC', 'EU'] as const
const LICENSE_TYPES = ['tonal', 'outlined', 'luminous'] as const
const LINK_GRID_TYPES = ['cover', 'compact', 'post'] as const
const LINK_GRID_SURFACES = ['tonal', 'luminous'] as const
const LINK_COL_OPTIONS = ['1', '2', '3'] as const

function applyPresetDefaults(id?: string): void {
  if (!id) return
  if (id === 'future-era') {
    postGridType.value = 'bento'
    postCardType.value = 'luminous'
    postCoverPos.value = 'auto'
    detailHeroMode.value = 'split'
    detailHeroSurface.value = 'aurora'
    detailHeroHideText.value = false
    paginationType.value = 'luminous'
    noticeType.value = 'aurora'
    downloadType.value = 'luminous'
    licenseType.value = 'luminous'
    linkGridType.value = 'cover'
    linkGridSurface.value = 'luminous'
    linkGridCols.value = 3
  } else if (id === 'clean-docs') {
    postGridType.value = 'compact'
    postCardType.value = 'outlined'
    postCoverPos.value = 'auto'
    detailHeroMode.value = 'minimal'
    detailHeroSurface.value = 'standard'
    detailHeroHideText.value = false
    paginationType.value = 'minimal'
    noticeType.value = 'pill'
    downloadType.value = 'outlined'
    licenseType.value = 'outlined'
    linkGridType.value = 'compact'
    linkGridSurface.value = 'tonal'
    linkGridCols.value = 2
  } else if (id === 'expressive') {
    postGridType.value = 'bento'
    postCardType.value = 'elevated'
    postCoverPos.value = 'auto'
    detailHeroMode.value = 'split'
    detailHeroSurface.value = 'standard'
    detailHeroHideText.value = false
    paginationType.value = 'pill'
    noticeType.value = 'spotlight'
    downloadType.value = 'tonal'
    licenseType.value = 'tonal'
    linkGridType.value = 'cover'
    linkGridSurface.value = 'tonal'
    linkGridCols.value = 2
  } else if (id === 'editorial-blog') {
    postGridType.value = 'magazine'
    postCardType.value = 'filled'
    postCoverPos.value = 'auto'
    detailHeroMode.value = 'editorial'
    detailHeroSurface.value = 'standard'
    detailHeroHideText.value = false
    paginationType.value = 'pill'
    noticeType.value = 'floating'
    downloadType.value = 'tonal'
    licenseType.value = 'tonal'
    linkGridType.value = 'cover'
    linkGridSurface.value = 'tonal'
    linkGridCols.value = 3
  } else {
    postGridType.value = 'grid'
    postCardType.value = 'elevated'
    postCoverPos.value = 'auto'
    detailHeroMode.value = 'split'
    detailHeroSurface.value = 'standard'
    detailHeroHideText.value = false
    paginationType.value = 'pill'
    noticeType.value = 'inline'
    downloadType.value = 'tonal'
    licenseType.value = 'tonal'
    linkGridType.value = 'cover'
    linkGridSurface.value = 'tonal'
    linkGridCols.value = 3
  }
}

watch(
  () => props.presetId,
  (next) => {
    applyPresetDefaults(next)
  },
  { immediate: true },
)
</script>

<template>
  <div class="bm-stack">
    <section class="wb-card">
      <h2 class="wb-card__title">State Transition &amp; Curve Lab</h2>
      <p class="wb-card__desc">
        Tune Material 3 spring, Bezier, or custom easing curves, inspect the compiled
        <code>linear(...)</code> string, and test shared-anchor morphing between cards and articles.
      </p>

      <div class="bm-lab-grid">
        <div class="bm-controls">
          <WbSelect
            v-model="curvePreset"
            label="Curve preset"
            :options="CURVE_OPTIONS"
          />
          <WbSegmented
            v-model="driver"
            :options="DRIVER_OPTIONS"
            aria-label="Transition driver"
          />

          <WbSlider
            v-model="dampingRatio"
            label="dampingRatio (custom-spring)"
            :min="0.2"
            :max="1.2"
            :step="0.05"
          />
          <WbSlider
            v-model="stiffness"
            label="stiffness (custom-spring)"
            :min="100"
            :max="1400"
            :step="20"
          />
          <WbSlider
            v-model="durationMs"
            label="durationMs (custom-*)"
            :min="150"
            :max="1200"
            :step="25"
          />

          <div class="bm-actions">
            <m3e-button variant="filled" size="small" @click="triggerPulse">
              <m3e-icon slot="icon" name="animation" />
              Test Box Pulse
            </m3e-button>
            <m3e-button variant="tonal" size="small" @click="cycleMorph">
              StateMorph Demo
            </m3e-button>
            <m3e-chip>Driver: {{ activeDriver }}</m3e-chip>
          </div>
        </div>

        <div class="bm-plot-card">
          <div class="bm-plot-head">
            <span class="bm-plot-title">Response Curve (y: 0 → 1.4)</span>
            <m3e-chip>{{ resolvedCurve.overshoots ? 'Overshoots' : 'No overshoot' }} · {{ Math.round(resolvedCurve.durationMs) }}ms</m3e-chip>
          </div>
          <svg
            class="bm-svg"
            viewBox="0 0 400 176"
            role="img"
            aria-label="Motion curve response plot"
          >
            <line x1="24" y1="152" x2="376" y2="152" class="bm-axis" />
            <line x1="24" y1="44" x2="376" y2="44" class="bm-ref-line" />
            <text x="6" y="48" class="bm-axis-label">1</text>
            <text x="6" y="156" class="bm-axis-label">0</text>
            <path :d="plotPath" class="bm-curve-path" />
          </svg>
          <code class="bm-easing-code">{{ resolvedCurve.cssEasing }}</code>

          <div class="bm-pulse-track">
            <div ref="pulseBoxRef" class="bm-pulse-box"></div>
          </div>

          <StateMorph :state="morphStep" :curve="activeCurve" class="bm-state-morph">
            <div class="bm-morph-pill">
              <strong>{{ currentMorphState.label }}</strong>
              <span>{{ currentMorphState.detail }}</span>
            </div>
          </StateMorph>
        </div>
      </div>
    </section>

    <section
      class="wb-card bm-morph-stage"
      :class="{ 'bm-morph-stage--detail': Boolean(selectedPost) }"
      :style="
        selectedPost
          ? { '--bm-stage-accent': selectedPost.accentColor }
          : undefined
      "
    >
      <div class="bm-section-head">
        <div>
          <h2 class="wb-card__title">Card Grid ↔ Article Detail Morph</h2>
          <p class="wb-card__desc">
            Click any <code>PostCard</code> to morph its background plate, cover, and title into a
            unified <code>ArticleSurface</code> via <code>useSharedAnchor</code> +
            <code>useStateTransition</code>, or switch between decoupled <code>Detail hero</code>
            modes and <code>standard</code> / <code>aurora</code> surfaces live.
          </p>
        </div>
        <m3e-button v-if="selectedPost" variant="tonal" size="small" @click="closePost">
          <m3e-icon slot="icon" name="chevron_left" />
          Back to grid
        </m3e-button>
      </div>

      <div class="bm-hero-bar">
        <div class="bm-hero-bar__row">
          <div class="bm-hero-bar__group">
            <span class="bm-hero-bar__label">Card grid</span>
            <WbSegmented
              :model-value="postGridType"
              :options="POST_GRID_TYPES"
              aria-label="Card grid style"
              @update:model-value="switchGridType($event as PostCardGridType)"
            />
          </div>

          <div v-if="isPageHeroMode" class="bm-hero-bar__group">
            <span class="bm-hero-bar__label">Hero surface</span>
            <WbSegmented
              :model-value="detailHeroSurface"
              :options="DETAIL_HERO_SURFACE_OPTIONS"
              aria-label="Hero surface"
              @update:model-value="switchDetailHeroSurface($event as DetailHeroSurface)"
            />
          </div>
        </div>

        <div class="bm-hero-bar__group" role="group" aria-label="Detail hero mode">
          <span class="bm-hero-bar__label">Detail hero</span>
          <div class="bm-hero-bar__pills">
            <m3e-button
              v-for="opt in DETAIL_HERO_MODE_OPTIONS"
              :key="opt.value"
              :variant="detailHeroMode === opt.value ? 'filled' : 'tonal'"
              size="extra-small"
              shape="rounded"
              @click="switchDetailHeroMode(opt.value)"
            >
              {{ opt.label }}
            </m3e-button>
          </div>
        </div>

        <div
          v-if="
            (isPageHeroMode && !effectiveDetailHideText) ||
            (isPageHeroMode && !isImageOnlyMode) ||
            (!isFullBleedMode && !effectiveDetailHideText)
          "
          class="bm-hero-bar__sub"
        >
          <div v-if="isPageHeroMode && !effectiveDetailHideText" class="bm-hero-bar__pattern">
            <WbSelect
              :model-value="detailHeroAlign"
              label="Align"
              :options="DETAIL_HERO_ALIGN_OPTIONS"
              compact
              @update:model-value="switchDetailHeroAlign($event as AkariHeroAlign)"
            />
          </div>
          <div v-if="isFullBleedMode && !effectiveDetailHideText" class="bm-hero-bar__pattern">
            <WbSelect
              :model-value="detailHeroScrim"
              label="Scrim"
              :options="DETAIL_HERO_SCRIM_OPTIONS"
              compact
              @update:model-value="detailHeroScrim = $event as AkariHeroScrim"
            />
          </div>
          <div
            v-if="isPageHeroMode && !isFullBleedMode && !effectiveDetailHideText"
            class="bm-hero-bar__pattern"
          >
            <WbSelect
              v-model="detailHeroPattern"
              label="Pattern"
              :options="HERO_PATTERN_OPTIONS"
              compact
            />
          </div>
          <div v-if="!isFullBleedMode && !effectiveDetailHideText" class="bm-hero-bar__pattern">
            <WbSelect
              :model-value="detailHeroBackdrop"
              label="Backdrop"
              :options="HERO_BACKDROP_OPTIONS"
              compact
              @update:model-value="detailHeroBackdrop = $event as 'none' | 'fluid'"
            />
          </div>
          <div
            v-if="!isFullBleedMode && !effectiveDetailHideText && detailHeroBackdrop === 'fluid'"
            class="bm-hero-bar__pattern"
          >
            <WbSelect
              :model-value="detailHeroFluidVariant"
              label="Fluid variant"
              :options="HERO_FLUID_VARIANT_OPTIONS"
              compact
              @update:model-value="detailHeroFluidVariant = $event as FluidVariant"
            />
          </div>
          <WbSwitch
            v-if="isPageHeroMode && !isImageOnlyMode"
            :model-value="detailHeroHideText"
            label="Textless"
            @update:model-value="toggleDetailHeroHideText($event)"
          />
        </div>
      </div>

      <div v-if="selectedPost" ref="articleHeaderRef" class="bm-detail-view">
        <ArticleSurface
          :shared-id="selectedPost.id"
          :accent-color="selectedPost.accentColor"
          :accent-color-dark="selectedPost.accentColorDark"
          :type="postCardType"
          shared-transition
        >
          <template #header>
            <ArticleHeader
              :title="selectedPost.title"
              :subtitle="selectedPost.subtitle"
              :date="selectedPost.date"
              :formatted-date="selectedPost.formattedDate"
              :last-updated="selectedPost.lastUpdated"
              :formatted-last-updated="selectedPost.lastUpdated"
              :categories="selectedPost.categories"
              :cover="selectedPost.cover"
              :cover-dark="selectedPost.coverDark"
              :accent-color="selectedPost.accentColor"
              :accent-color-dark="selectedPost.accentColorDark"
              :views="selectedPost.views"
              :reading-time="selectedPost.readingTime"
              :author="selectedPost.author"
              :type="resolvedArticleHeaderType"
              :hero-layout="resolvedArticleHeroLayout"
              :hero-align="detailHeroAlign"
              :hero-scrim="detailHeroScrim"
              :hide-text="effectiveDetailHideText"
              :pattern="detailHeroPattern === 'none' ? null : detailHeroPattern"
              :backdrop="detailHeroBackdrop === 'none' ? false : detailHeroBackdrop"
              :backdrop-props="
                detailHeroBackdrop === 'fluid'
                  ? { variant: detailHeroFluidVariant }
                  : undefined
              "
              :shared-id="selectedPost.id"
              shared-transition
              @select-category="onSelectCategory"
            />
          </template>

          <p class="bm-article-para">
            {{ selectedPost.excerpt }} Dedicated background plates keep text layers sharp during
            the spatial morph while corner radius and surface tint interpolate continuously on the
            same curve as the cover and heading.
          </p>
          <p class="bm-article-para">
            Try switching between <code>auto</code> (View Transition), <code>flip</code>, and
            different spring presets above to compare how the card surface expands seamlessly into
            the full article sheet and returns to the grid.
          </p>

          <template #footer>
            <LicenseCard
              license-name="CC BY-SA 4.0"
              license-url="https://example.com/licenses/by-sa-4.0"
              :author="selectedPost.author"
              :permalink="`https://example.com/posts/${selectedPost.id}`"
              :title="selectedPost.title"
              :type="licenseType"
            />
          </template>
        </ArticleSurface>
      </div>

      <template v-else>
        <div class="bm-filter-bar">
          <div class="bm-chip-row">
            <m3e-button
              v-for="tag in TAG_FILTERS"
              :key="tag"
              :variant="activeTag === tag ? 'filled' : 'outlined'"
              size="small"
              @click="activeTag = tag"
            >
              <m3e-icon v-if="tag !== 'All'" slot="icon" name="tag" />
              {{ tag }}
            </m3e-button>
          </div>
          <m3e-button variant="tonal" size="small" @click="shufflePosts">
            <m3e-icon slot="icon" name="refresh" />
            Shuffle
          </m3e-button>
        </div>

        <PostCardGrid
          :items="gridItems"
          :type="postGridType"
          :columns="postGridColumns"
          :card-type="postCardType"
          :cover-position="postCoverPos"
          :curve="activeCurve"
          shared-transition
          @navigate="openPost"
          @select-category="onSelectCategory"
        />
      </template>
    </section>

    <section class="wb-card bm-primitives-card">
      <h2 class="wb-card__title">Blog Primitives Workbench</h2>
      <p class="wb-card__desc">
        Inspect every variant and interactive contract across <code>PostCard</code>,
        <code>PaginationBar</code>, <code>SiteNotice</code>, <code>DownloadCard</code>,
        <code>LicenseCard</code>, and <code>LinkCardGrid</code>.
      </p>

      <div class="bm-workbench-controls">
        <WbSelect v-model="postGridType" label="PostCardGrid" :options="POST_GRID_TYPE_VALUES" />
        <WbSelect v-model="postGridColumnsStr" label="Post grid cols" :options="POST_GRID_COLUMNS_OPTIONS" />
        <WbSelect v-model="postCardType" label="PostCard type" :options="POST_CARD_TYPES" />
        <WbSelect v-model="postCoverPos" label="Cover position" :options="COVER_POSITIONS" />
        <WbSelect v-model="paginationType" label="PaginationBar" :options="PAGINATION_TYPES" />
        <WbSelect v-model="noticeType" label="SiteNotice" :options="NOTICE_TYPES" />
        <WbSelect v-model="downloadType" label="DownloadCard" :options="DOWNLOAD_TYPES" />
        <WbSelect v-model="preferredRegion" label="Mirror region" :options="REGION_OPTIONS" />
        <WbSelect v-model="licenseType" label="LicenseCard" :options="LICENSE_TYPES" />
        <WbSelect v-model="linkGridType" label="LinkCardGrid" :options="LINK_GRID_TYPES" />
        <WbSelect v-model="linkGridSurface" label="Link surface" :options="LINK_GRID_SURFACES" />
        <WbSelect v-model="linkGridColsStr" label="Grid columns" :options="LINK_COL_OPTIONS" />
        <WbSwitch v-model="noticeOpen" label="Notice visible" />
      </div>

      <div class="bm-demo-block">
        <div class="bm-section-head">
          <h3 class="bm-subhead">SiteNotice</h3>
          <WbSegmented
            v-model="noticeType"
            :options="NOTICE_TYPE_OPTIONS"
            aria-label="SiteNotice style"
          />
        </div>
        <SiteNotice
          v-model:open="noticeOpen"
          :notices="SAMPLE_NOTICES"
          :type="noticeType"
          :curve="activeCurve"
        />
      </div>

      <div class="bm-demo-block">
        <div class="bm-section-head">
          <h3 class="bm-subhead">PaginationBar</h3>
          <m3e-button variant="outlined" size="small" @click="triggerInvalidPageShake">
            Trigger invalid shake
          </m3e-button>
        </div>
        <div ref="pagerWrapRef" class="bm-pager-row">
          <PaginationBar
            v-model:current-page="currentPage"
            :total-pages="12"
            :type="paginationType"
            :curve="activeCurve"
          />
          <m3e-chip>Page {{ currentPage }} / 12</m3e-chip>
        </div>
      </div>

      <div class="bm-demo-block">
        <h3 class="bm-subhead">DownloadCard (with sortSources &amp; menu overflow)</h3>
        <DownloadCard
          filename="akari-design-kit-0.4.0.tar.gz"
          :sources="SAMPLE_SOURCES"
          :sort-sources="sortSources"
          :max-visible="2"
          file-size="4.2 MB"
          checksum="sha256:9f86d081884c7d659a2feaa0c55ad015"
          :type="downloadType"
          @download="onDownload"
        />
        <p class="bm-log">{{ lastDownloadLog }}</p>
      </div>

      <div class="bm-demo-block">
        <h3 class="bm-subhead">LinkCardGrid</h3>
        <LinkCardGrid
          heading="Recommended Resources"
          :items="SAMPLE_LINKS"
          :columns="linkGridCols"
          :surface="linkGridSurface"
          :type="linkGridType"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.bm-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.bm-lab-grid {
  display: grid;
  grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.bm-controls {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bm-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.bm-plot-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 16px;
  border: 1px solid var(--wb-outline-variant);
  background: var(--wb-surface);
}

.bm-plot-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.bm-plot-title {
  font-size: 0.875rem;
  font-weight: 600;
}

.bm-svg {
  width: 100%;
  height: auto;
  border-radius: 12px;
  background: var(--wb-bg);
  border: 1px solid var(--wb-outline-variant);
}

.bm-axis {
  stroke: var(--wb-outline-variant);
  stroke-width: 1;
}

.bm-ref-line {
  stroke: var(--wb-outline);
  stroke-width: 1;
  stroke-dasharray: 4 4;
}

.bm-axis-label {
  fill: var(--wb-on-surface-variant);
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.bm-curve-path {
  fill: none;
  stroke: var(--wb-primary);
  stroke-width: 2.5;
  stroke-linecap: round;
}

.bm-easing-code {
  display: block;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 0.75rem;
  background: var(--wb-bg);
  border: 1px solid var(--wb-outline-variant);
  overflow-x: auto;
  white-space: nowrap;
}

.bm-pulse-track {
  position: relative;
  height: 44px;
  padding: 6px;
  border-radius: 999px;
  background: var(--wb-surface-high);
  border: 1px solid var(--wb-outline-variant);
  display: flex;
  align-items: center;
}

.bm-pulse-box {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--wb-primary);
}

.bm-state-morph {
  border-radius: 16px;
  background: var(--wb-secondary-container);
  color: var(--wb-on-secondary-container);
}

.bm-morph-pill {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 16px;
  font-size: 0.875rem;
}

.bm-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.bm-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.bm-hero-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 16px;
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--wb-surface-high);
  border: 1px solid var(--wb-outline-variant);
}

.bm-hero-bar__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.bm-hero-bar__group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.bm-hero-bar__pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.bm-hero-bar__sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding-top: 10px;
  border-top: 1px solid color-mix(in oklab, var(--wb-outline-variant) 55%, transparent);
}

.bm-hero-bar__label {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--wb-on-surface-variant);
}

.bm-hero-bar__pattern {
  min-width: 132px;
}

.bm-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.bm-post-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.bm-post-slot {
  min-width: 0;
}

.bm-detail-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.bm-morph-stage {
  position: relative;
  padding: 22px 24px;
  transition:
    background-color var(--md-sys-motion-spring-slow-effects, 360ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-color var(--md-sys-motion-spring-default-effects, 240ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.bm-morph-stage--detail {
  background: var(--wb-surface);
  border-color: var(--wb-outline-variant);
}

.bm-article-para {
  margin: 0;
  font-size: 0.9375rem;
  line-height: 1.72;
  color: var(--wb-on-surface-variant);
}

.bm-primitives-card {
  contain: layout style;
  content-visibility: auto;
  contain-intrinsic-size: auto 960px;
}

.bm-workbench-controls {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  align-items: center;
  gap: 14px 12px;
  margin-bottom: 16px;
}

.bm-workbench-controls :deep(.wb-m3e-field) {
  min-width: 0;
  max-width: none;
  width: 100%;
}

.bm-demo-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 16px;
  margin-top: 16px;
  border-top: 1px solid var(--wb-outline-variant);
}

.bm-subhead {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
}

.bm-pager-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.bm-log {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--wb-on-surface-variant);
  font-family: ui-monospace, SFMono-Regular, monospace;
}

@media (max-width: 840px) {
  .bm-lab-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
