import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue'
import { AKARI_UI_CONTEXT_KEY, AKARI_UI_VARIANTS_KEY } from './symbols'

export interface AkariComponentVariants {
  DocHint?: { type?: 'pill' | 'badge' | 'icon' | 'underline' | 'luminous'; [key: string]: unknown }
  ImagePreview?: { type?: 'tinted' | 'neutral' | 'luminous'; [key: string]: unknown }
  CalloutBox?: { type?: 'tonal' | 'outlined' | 'accent-bar' | 'luminous'; [key: string]: unknown }
  LinkCard?: {
    type?: 'compact' | 'cover' | 'post'
    surface?: 'tonal' | 'luminous'
    imageFit?: 'contain' | 'cover' | 'pixelated'
    [key: string]: unknown
  }
  ChatTranscript?: { type?: 'im' | 'minimal' | 'terminal' | 'luminous'; [key: string]: unknown }
  CommandSpec?: { type?: 'card' | 'inline' | 'luminous'; syntax?: 'cli' | 'prefix' | 'pattern'; [key: string]: unknown }
  CliOptionsTable?: { type?: 'table' | 'list' | 'luminous'; [key: string]: unknown }
  ConfigSchemaTable?: { type?: 'table' | 'cards' | 'luminous'; [key: string]: unknown }
  CapabilityMatrix?: {
    type?: 'auto' | 'matrix' | 'single'
    surface?: 'plain' | 'luminous'
    [key: string]: unknown
  }
  ApiCatalog?: {
    type?: 'detailed' | 'compact'
    surface?: 'plain' | 'luminous'
    [key: string]: unknown
  }
  DependencyList?: { type?: 'auto' | 'collapsible' | 'pills' | 'luminous'; [key: string]: unknown }
  EntityMeta?: { type?: 'card' | 'inline' | 'luminous'; [key: string]: unknown }
  AliasBar?: { type?: 'inline' | 'pills' | 'luminous'; [key: string]: unknown }
  FactLine?: { type?: 'subtle' | 'tinted' | 'luminous'; [key: string]: unknown }
  InlineTagList?: { type?: 'conjunction' | 'chips' | 'luminous'; [key: string]: unknown }
  FluidWall?: { type?: 'interactive' | 'ambient' | 'static'; [key: string]: unknown }
  ReviewTool?: { type?: 'floating' | 'compact' | 'luminous'; [key: string]: unknown }
  SearchDock?: {
    variant?: 'bar' | 'pill' | 'icon' | 'hero' | 'luminous'
    align?: 'start' | 'center' | 'end'
    [key: string]: unknown
  }
  SearchDialog?: {
    type?: 'auto' | 'modal' | 'fullscreen' | 'top-sheet'
    mobileLayout?: 'fullscreen' | 'top-sheet' | 'modal'
    surface?: 'auto' | 'default' | 'luminous'
    [key: string]: unknown
  }
  ThemeSettingsPanel?: {
    surface?: 'default' | 'luminous'
    [key: string]: unknown
  }
  LoadingBar?: {
    type?: 'default' | 'luminous'
    laserField?: boolean
    [key: string]: unknown
  }
  WavyDivider?: { type?: 'wavy' | 'hairline' | 'luminous'; [key: string]: unknown }
  TocRail?: { type?: 'indicator' | 'minimal' | 'luminous'; [key: string]: unknown }
  PagePager?: { type?: 'cards' | 'minimal' | 'luminous'; [key: string]: unknown }
  PageHero?: {
    type?: 'split' | 'banner' | 'minimal' | 'aurora'
    backdrop?: string | false
    backdropProps?: Record<string, unknown>
    [key: string]: unknown
  }
  PostCard?: {
    type?: 'elevated' | 'filled' | 'outlined' | 'luminous'
    coverPosition?: 'top' | 'side' | 'end' | 'overlay'
    [key: string]: unknown
  }
  PostCardGrid?: {
    type?: 'grid' | 'bento' | 'magazine' | 'list' | 'compact'
    columns?: 'auto' | 1 | 2 | 3
    cardType?: 'auto' | 'elevated' | 'filled' | 'outlined' | 'luminous'
    coverPosition?: 'auto' | 'top' | 'side' | 'end' | 'overlay'
    [key: string]: unknown
  }
  PaginationBar?: { type?: 'pill' | 'minimal' | 'luminous'; [key: string]: unknown }
  ArticleHeader?: {
    type?: 'cover' | 'split' | 'banner' | 'editorial' | 'minimal' | 'aurora'
    pattern?: 'dots' | 'grid' | 'plus' | 'diagonal' | 'waves' | null
    backdrop?: string | false
    backdropProps?: Record<string, unknown>
    [key: string]: unknown
  }
  ArticleSurface?: {
    type?: 'elevated' | 'filled' | 'outlined' | 'luminous'
    ambient?: boolean
    [key: string]: unknown
  }
  LicenseCard?: { type?: 'tonal' | 'outlined' | 'luminous'; [key: string]: unknown }
  SiteNotice?: {
    type?: 'inline' | 'floating' | 'pill' | 'spotlight' | 'aurora'
    [key: string]: unknown
  }
  DownloadCard?: { type?: 'tonal' | 'outlined' | 'luminous'; [key: string]: unknown }
  LinkCardGrid?: {
    type?: 'compact' | 'cover' | 'post'
    surface?: 'tonal' | 'luminous'
    columns?: 1 | 2 | 3
    [key: string]: unknown
  }
  [componentName: string]: Record<string, unknown> | undefined
}

export type AkariVariantMap = AkariComponentVariants

export function mergeVariantMaps(
  base?: AkariVariantMap,
  override?: AkariVariantMap,
): AkariVariantMap {
  const result: AkariVariantMap = {}
  if (base) {
    for (const [componentName, entry] of Object.entries(base)) {
      if (!entry) continue
      result[componentName] = { ...entry }
    }
  }
  if (override) {
    for (const [componentName, entry] of Object.entries(override)) {
      if (!entry) continue
      const next: Record<string, unknown> = { ...(result[componentName] ?? {}) }
      for (const [key, value] of Object.entries(entry)) {
        if (value !== undefined) {
          next[key] = value
        }
      }
      result[componentName] = next
    }
  }
  return result
}

export function provideUiVariants(
  variants: AkariVariantMap | MaybeRefOrGetter<AkariVariantMap>,
): ComputedRef<AkariVariantMap> {
  const parent = getCurrentInstance() ? inject(AKARI_UI_VARIANTS_KEY, null) : null
  const merged = computed<AkariVariantMap>(() =>
    mergeVariantMaps(parent?.value, toValue(variants)),
  )
  provide(AKARI_UI_VARIANTS_KEY, merged)
  return merged
}

function hyphenate(name: string): string {
  return name.replace(/\B([A-Z])/g, '-$1').toLowerCase()
}

function hasVnodeProp(
  vnodeProps: Record<string, unknown> | null | undefined,
  key: string,
): boolean {
  if (!vnodeProps) return false
  return (
    Object.prototype.hasOwnProperty.call(vnodeProps, key) ||
    Object.prototype.hasOwnProperty.call(vnodeProps, hyphenate(key))
  )
}

export function useUiVariant<P extends Record<string, unknown>, K extends keyof P>(
  componentName: string,
  props: P,
  defaults: { [T in K]-?: Exclude<P[T], undefined> },
  allowed?: Partial<{ [T in K]: readonly Exclude<P[T], undefined>[] }>,
): ComputedRef<{ [T in K]: Exclude<P[T], undefined> }> {
  const instance = getCurrentInstance()
  const uiContext = instance ? inject(AKARI_UI_CONTEXT_KEY, null) : null
  const presetVariants = instance ? inject(AKARI_UI_VARIANTS_KEY, null) : null

  return computed(() => {
    const pageEntry = uiContext?.value.pageVariants[componentName]
    const presetEntry = presetVariants?.value[componentName]
    const vnodeProps = instance?.vnode.props as Record<string, unknown> | null | undefined
    const resolved = {} as { [T in K]: Exclude<P[T], undefined> }
    const target = resolved as Record<K, unknown>

    const isAllowed = (key: K, value: unknown): boolean => {
      const list = allowed?.[key]
      if (!list) return true
      return list.includes(value as Exclude<P[K], undefined>)
    }

    for (const key of Object.keys(defaults) as K[]) {
      const keyStr = key as string
      const propValue = props[key]
      // Avoid Vue casting omitted Boolean props to `false` and shadowing page/preset overrides.
      const isOmittedBoolean =
        typeof defaults[key] === 'boolean' &&
        propValue === false &&
        instance !== null &&
        !hasVnodeProp(vnodeProps, keyStr)

      if (propValue !== undefined && !isOmittedBoolean && isAllowed(key, propValue)) {
        target[key] = propValue
        continue
      }
      if (pageEntry && pageEntry[keyStr] !== undefined && isAllowed(key, pageEntry[keyStr])) {
        target[key] = pageEntry[keyStr]
        continue
      }
      if (
        presetEntry &&
        presetEntry[keyStr] !== undefined &&
        isAllowed(key, presetEntry[keyStr])
      ) {
        target[key] = presetEntry[keyStr]
        continue
      }
      target[key] = defaults[key]
    }

    return resolved
  })
}
