import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue'
import type { HostReadyOptions } from './dom'
import { AKARI_HOST_BRIDGE_DEFAULTS_KEY, AKARI_UI_CONTEXT_KEY } from './symbols'
import { mergeVariantMaps, type AkariVariantMap } from './variants'

export interface AkariMediaMeta {
  width?: number
  height?: number
  color?: string
}

export type AkariNavigateGuard = (to: string) => boolean | void | Promise<boolean | void>

export interface AkariHostBridgeDefaults {
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
  contentSelector?: string
  teleportTarget?: string
  hostReady?: HostReadyOptions
}

export interface AkariUiContext {
  lang?: string
  base?: string
  pagePath?: string
  pageTitle?: string
  pageVariants?: AkariVariantMap
  resolveUrl?: (href: string) => string
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
  onBeforeNavigate?: (guard: AkariNavigateGuard) => () => void
  contentSelector?: string
  teleportTarget?: string
  hostReady?: HostReadyOptions
}

export interface ResolvedAkariUiContext {
  lang: string
  base: string
  pagePath: string
  pageTitle: string
  pageVariants: AkariVariantMap
  resolveUrl: (href: string) => string
  resolveMediaMeta: (src: string) => AkariMediaMeta | null
  onBeforeNavigate: (guard: AkariNavigateGuard) => () => void
  contentSelector: string
  teleportTarget: string
  hostReady: HostReadyOptions
}

const DEFAULT_UI_CONTEXT: ResolvedAkariUiContext = {
  lang: 'en',
  base: '/',
  pagePath: '',
  pageTitle: '',
  pageVariants: {},
  resolveUrl: (href: string) => href,
  resolveMediaMeta: () => null,
  onBeforeNavigate: () => () => {},
  contentSelector: 'main',
  teleportTarget: 'body',
  hostReady: {},
}

const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])

export function isExternalUrl(href: string): boolean {
  const value = href.trim()
  if (
    !value ||
    value.startsWith('#') ||
    value.startsWith('?') ||
    value.startsWith('./') ||
    value.startsWith('../')
  ) {
    return false
  }
  if (value.startsWith('//')) {
    return true
  }
  if (value.startsWith('/')) {
    return false
  }
  return /^[a-z][a-z\d+.-]*:/i.test(value)
}

export function isSafeUrl(href: string): boolean {
  const raw = href.trim()
  if (!raw) return false
  const normalized = raw.replace(/[\u0000-\u001f\u007f\s]+/g, '')
  if (!normalized) return false
  if (
    normalized.startsWith('#') ||
    normalized.startsWith('?') ||
    normalized.startsWith('./') ||
    normalized.startsWith('../') ||
    normalized.startsWith('//') ||
    normalized.startsWith('/')
  ) {
    return true
  }
  const schemeMatch = /^([a-z][a-z\d+.-]*):/i.exec(normalized)
  if (!schemeMatch) {
    return true
  }
  const scheme = schemeMatch[1]
  return scheme ? SAFE_URL_PROTOCOLS.has(`${scheme.toLowerCase()}:`) : false
}

function applyBridgeDefaults(
  base: ResolvedAkariUiContext,
  defaults: AkariHostBridgeDefaults | null,
): ResolvedAkariUiContext {
  if (!defaults) return base
  return {
    ...base,
    resolveMediaMeta:
      defaults.resolveMediaMeta !== undefined ? defaults.resolveMediaMeta : base.resolveMediaMeta,
    contentSelector:
      defaults.contentSelector !== undefined ? defaults.contentSelector : base.contentSelector,
    teleportTarget:
      defaults.teleportTarget !== undefined ? defaults.teleportTarget : base.teleportTarget,
    hostReady: defaults.hostReady !== undefined ? defaults.hostReady : base.hostReady,
  }
}

export function provideUiContext(
  context: AkariUiContext | MaybeRefOrGetter<AkariUiContext>,
): ComputedRef<ResolvedAkariUiContext> {
  const hasInstance = getCurrentInstance() !== null
  const parent = hasInstance ? inject(AKARI_UI_CONTEXT_KEY, null) : null
  const bridgeDefaults = hasInstance ? inject(AKARI_HOST_BRIDGE_DEFAULTS_KEY, null) : null
  const resolved = computed<ResolvedAkariUiContext>(() => {
    const base = parent?.value ?? applyBridgeDefaults(DEFAULT_UI_CONTEXT, bridgeDefaults)
    const input = toValue(context)
    return {
      lang: input.lang !== undefined ? input.lang : base.lang,
      base: input.base !== undefined ? input.base : base.base,
      pagePath: input.pagePath !== undefined ? input.pagePath : base.pagePath,
      pageTitle: input.pageTitle !== undefined ? input.pageTitle : base.pageTitle,
      pageVariants: mergeVariantMaps(base.pageVariants, input.pageVariants),
      resolveUrl: input.resolveUrl !== undefined ? input.resolveUrl : base.resolveUrl,
      resolveMediaMeta:
        input.resolveMediaMeta !== undefined ? input.resolveMediaMeta : base.resolveMediaMeta,
      onBeforeNavigate:
        input.onBeforeNavigate !== undefined ? input.onBeforeNavigate : base.onBeforeNavigate,
      contentSelector:
        input.contentSelector !== undefined ? input.contentSelector : base.contentSelector,
      teleportTarget:
        input.teleportTarget !== undefined ? input.teleportTarget : base.teleportTarget,
      hostReady: input.hostReady !== undefined ? input.hostReady : base.hostReady,
    }
  })
  provide(AKARI_UI_CONTEXT_KEY, resolved)
  return resolved
}

export function useUiContext(): ComputedRef<ResolvedAkariUiContext> {
  const hasInstance = getCurrentInstance() !== null
  const injected = hasInstance ? inject(AKARI_UI_CONTEXT_KEY, null) : null
  if (injected) {
    return injected
  }
  const bridgeDefaults = hasInstance ? inject(AKARI_HOST_BRIDGE_DEFAULTS_KEY, null) : null
  return computed<ResolvedAkariUiContext>(() =>
    applyBridgeDefaults(DEFAULT_UI_CONTEXT, bridgeDefaults),
  )
}
