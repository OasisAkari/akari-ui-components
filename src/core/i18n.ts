import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue'
import { useUiContext } from './context'
import { AKARI_UI_MESSAGES_KEY } from './symbols'

export type AkariLocaleCode = 'en' | 'zh' | 'ja' | 'ko' | 'fr' | 'ar'

export interface AkariLocaleTag {
  exact: string
  primary: string
  builtin: AkariLocaleCode
}

export type AkariLocaleBundle<M extends Record<string, string>> = {
  en: M
} & Partial<Record<Exclude<AkariLocaleCode, 'en'>, Partial<M>>> &
  Partial<Record<string, Partial<M>>>

export type AkariNamespaceMessages = Record<string, string>

export type AkariLocaleMessagesMap = Record<string, AkariNamespaceMessages>

export type AkariMessagesOverride =
  | { locales: Record<string, AkariLocaleMessagesMap>; '*'?: AkariLocaleMessagesMap }
  | Record<string, AkariLocaleMessagesMap | AkariNamespaceMessages>

export interface NormalizedAkariMessagesOverride {
  global: AkariLocaleMessagesMap
  locales: Record<string, AkariLocaleMessagesMap>
}

const SUPPORTED_LOCALES = new Set<AkariLocaleCode>(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])

function normalizeTagKey(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, '-')
}

export function normalizeLocaleTag(lang?: string): AkariLocaleTag {
  if (!lang) {
    return { exact: 'en', primary: 'en', builtin: 'en' }
  }
  const exact = normalizeTagKey(lang) || 'en'
  const primary = exact.split('-')[0] || 'en'
  const builtin: AkariLocaleCode = SUPPORTED_LOCALES.has(primary as AkariLocaleCode)
    ? (primary as AkariLocaleCode)
    : 'en'
  return { exact, primary, builtin }
}

export function normalizeLocaleCode(lang?: string): AkariLocaleCode {
  return normalizeLocaleTag(lang).builtin
}

export function formatTemplate(
  template: string,
  params?: Readonly<Record<string, string | number>>,
): string {
  if (!params) return template
  return template.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, key)) {
      return match
    }
    const value = params[key]
    return value !== undefined ? String(value) : match
  })
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNamespaceMessages(value: Record<string, unknown>): value is AkariNamespaceMessages {
  const entries = Object.values(value)
  if (entries.length === 0) return false
  return entries.every((v) => typeof v === 'string' || v === undefined)
}

function isLocaleMessagesMap(value: Record<string, unknown>): value is AkariLocaleMessagesMap {
  const entries = Object.values(value)
  if (entries.length === 0) return false
  return entries.every((v) => isPlainObject(v))
}

function mergeLocaleMessagesMap(
  target: AkariLocaleMessagesMap,
  source: AkariLocaleMessagesMap,
): void {
  for (const [namespace, entry] of Object.entries(source)) {
    if (!isPlainObject(entry)) continue
    const next: AkariNamespaceMessages = { ...(target[namespace] ?? {}) }
    for (const [key, value] of Object.entries(entry)) {
      if (typeof value === 'string') {
        next[key] = value
      }
    }
    target[namespace] = next
  }
}

export function normalizeMessagesInput(input: AkariMessagesOverride): NormalizedAkariMessagesOverride {
  const global: AkariLocaleMessagesMap = {}
  const locales: Record<string, AkariLocaleMessagesMap> = {}

  for (const [key, rawValue] of Object.entries(input)) {
    if (!isPlainObject(rawValue)) continue

    if (key === 'locales' && isLocaleMessagesMap(rawValue)) {
      for (const [loc, nsMap] of Object.entries(rawValue)) {
        if (!isPlainObject(nsMap)) continue
        const locKey = normalizeTagKey(loc)
        if (!locKey) continue
        const bucket = (locales[locKey] ??= {})
        mergeLocaleMessagesMap(bucket, nsMap as unknown as AkariLocaleMessagesMap)
      }
      continue
    }

    if (key === '*') {
      mergeLocaleMessagesMap(global, rawValue as unknown as AkariLocaleMessagesMap)
      continue
    }

    if (isNamespaceMessages(rawValue)) {
      // Flat namespace shorthand: `{ callout: { warning: 'Caution' } }`
      mergeLocaleMessagesMap(global, { [key]: rawValue })
      continue
    }

    if (isLocaleMessagesMap(rawValue)) {
      // Top-level locale-keyed map: `{ 'zh-TW': { callout: { warning: '注意' } } }`
      const locKey = normalizeTagKey(key)
      if (!locKey) continue
      const bucket = (locales[locKey] ??= {})
      mergeLocaleMessagesMap(bucket, rawValue)
    }
  }

  return { global, locales }
}

export function mergeNormalizedOverrides(
  base: NormalizedAkariMessagesOverride | undefined,
  override: NormalizedAkariMessagesOverride,
): NormalizedAkariMessagesOverride {
  const global: AkariLocaleMessagesMap = {}
  const locales: Record<string, AkariLocaleMessagesMap> = {}

  if (base) {
    mergeLocaleMessagesMap(global, base.global)
    for (const [loc, nsMap] of Object.entries(base.locales)) {
      const bucket = (locales[loc] ??= {})
      mergeLocaleMessagesMap(bucket, nsMap)
    }
  }

  mergeLocaleMessagesMap(global, override.global)
  for (const [loc, nsMap] of Object.entries(override.locales)) {
    const bucket = (locales[loc] ??= {})
    mergeLocaleMessagesMap(bucket, nsMap)
  }

  return { global, locales }
}

export function provideUiMessages(
  overrides: AkariMessagesOverride | MaybeRefOrGetter<AkariMessagesOverride>,
): ComputedRef<NormalizedAkariMessagesOverride> {
  const parent = getCurrentInstance() ? inject(AKARI_UI_MESSAGES_KEY, null) : null
  const merged = computed<NormalizedAkariMessagesOverride>(() =>
    mergeNormalizedOverrides(parent?.value, normalizeMessagesInput(toValue(overrides))),
  )
  provide(AKARI_UI_MESSAGES_KEY, merged)
  return merged
}

export interface AkariComponentI18n<M extends Record<string, string>> {
  locale: ComputedRef<AkariLocaleCode>
  localeTag: ComputedRef<AkariLocaleTag>
  messages: ComputedRef<M>
  t: <K extends keyof M & string>(
    key: K,
    params?: Readonly<Record<string, string | number>>,
  ) => string
}

export function useComponentI18n<M extends Record<string, string>>(
  namespace: string,
  bundle: AkariLocaleBundle<M>,
): AkariComponentI18n<M> {
  const uiContext = useUiContext()
  const injectedOverrides = getCurrentInstance() ? inject(AKARI_UI_MESSAGES_KEY, null) : null

  const localeTag = computed<AkariLocaleTag>(() => normalizeLocaleTag(uiContext.value.lang))
  const locale = computed<AkariLocaleCode>(() => localeTag.value.builtin)

  const messages = computed<M>(() => {
    const tag = localeTag.value
    const overrides = injectedOverrides?.value

    const exactOverride = overrides?.locales[tag.exact]?.[namespace]
    const primaryOverride =
      tag.primary !== tag.exact ? overrides?.locales[tag.primary]?.[namespace] : undefined
    const globalOverride = overrides?.global[namespace]

    const exactBundle =
      tag.exact !== 'en' ? (bundle[tag.exact] as Partial<M> | undefined) : undefined
    const builtinBundle =
      tag.builtin !== 'en' && tag.builtin !== tag.exact
        ? (bundle[tag.builtin] as Partial<M> | undefined)
        : undefined

    const merged = {} as Record<string, string>

    for (const key of Object.keys(bundle.en)) {
      const k = key as keyof M
      const resolved: string =
        exactOverride?.[key] ??
        primaryOverride?.[key] ??
        globalOverride?.[key] ??
        exactBundle?.[k] ??
        builtinBundle?.[k] ??
        bundle.en[k] ??
        key
      merged[key] = resolved
    }

    return merged as M
  })

  function t<K extends keyof M & string>(
    key: K,
    params?: Readonly<Record<string, string | number>>,
  ): string {
    const template = messages.value[key] ?? bundle.en[key] ?? key
    return formatTemplate(template, params)
  }

  return {
    locale,
    localeTag,
    messages,
    t,
  }
}
