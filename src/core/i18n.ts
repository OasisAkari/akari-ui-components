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

export type AkariLocaleBundle<M extends Record<string, string>> = {
  en: M
} & Partial<Record<Exclude<AkariLocaleCode, 'en'>, Partial<M>>>

export type AkariMessagesOverride = Record<string, Record<string, string>>

const SUPPORTED_LOCALES = new Set<AkariLocaleCode>(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])

export function normalizeLocaleCode(lang?: string): AkariLocaleCode {
  if (!lang) return 'en'
  const primary = lang.trim().toLowerCase().split(/[-_]/)[0] as AkariLocaleCode | undefined
  if (primary && SUPPORTED_LOCALES.has(primary)) {
    return primary
  }
  return 'en'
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

function mergeMessageMaps(
  base?: AkariMessagesOverride,
  override?: AkariMessagesOverride,
): AkariMessagesOverride {
  const result: AkariMessagesOverride = {}
  if (base) {
    for (const [namespace, entry] of Object.entries(base)) {
      if (!entry) continue
      result[namespace] = { ...entry }
    }
  }
  if (override) {
    for (const [namespace, entry] of Object.entries(override)) {
      if (!entry) continue
      const next: Record<string, string> = { ...(result[namespace] ?? {}) }
      for (const [key, value] of Object.entries(entry)) {
        if (value !== undefined) {
          next[key] = value
        }
      }
      result[namespace] = next
    }
  }
  return result
}

export function provideUiMessages(
  overrides: AkariMessagesOverride | MaybeRefOrGetter<AkariMessagesOverride>,
): ComputedRef<AkariMessagesOverride> {
  const parent = getCurrentInstance() ? inject(AKARI_UI_MESSAGES_KEY, null) : null
  const merged = computed<AkariMessagesOverride>(() =>
    mergeMessageMaps(parent?.value, toValue(overrides)),
  )
  provide(AKARI_UI_MESSAGES_KEY, merged)
  return merged
}

export interface AkariComponentI18n<M extends Record<string, string>> {
  locale: ComputedRef<AkariLocaleCode>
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

  const locale = computed<AkariLocaleCode>(() => normalizeLocaleCode(uiContext.value.lang))

  const messages = computed<M>(() => {
    const activeLocale = locale.value
    const localized = activeLocale === 'en' ? undefined : bundle[activeLocale]
    const override = injectedOverrides?.value[namespace]
    const merged = { ...bundle.en } as Record<string, string>

    if (localized) {
      for (const key of Object.keys(bundle.en)) {
        const value = localized[key as keyof M]
        if (value !== undefined) {
          merged[key] = value
        }
      }
    }

    if (override) {
      for (const key of Object.keys(bundle.en)) {
        const value = override[key]
        if (value !== undefined) {
          merged[key] = value
        }
      }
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
    messages,
    t,
  }
}
