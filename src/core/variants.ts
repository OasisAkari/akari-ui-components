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

export type AkariVariantMap = Record<string, Record<string, unknown>>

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

export function useUiVariant<P extends Record<string, unknown>, K extends keyof P>(
  componentName: string,
  props: P,
  defaults: { [T in K]-?: Exclude<P[T], undefined> },
): ComputedRef<{ [T in K]: Exclude<P[T], undefined> }> {
  const hasInstance = getCurrentInstance() !== null
  const uiContext = hasInstance ? inject(AKARI_UI_CONTEXT_KEY, null) : null
  const presetVariants = hasInstance ? inject(AKARI_UI_VARIANTS_KEY, null) : null

  return computed(() => {
    const pageEntry = uiContext?.value.pageVariants[componentName]
    const presetEntry = presetVariants?.value[componentName]
    const resolved = {} as { [T in K]: Exclude<P[T], undefined> }
    const target = resolved as Record<K, unknown>

    for (const key of Object.keys(defaults) as K[]) {
      const propValue = props[key]
      if (propValue !== undefined) {
        target[key] = propValue
        continue
      }
      const keyStr = key as string
      if (pageEntry && pageEntry[keyStr] !== undefined) {
        target[key] = pageEntry[keyStr]
        continue
      }
      if (presetEntry && presetEntry[keyStr] !== undefined) {
        target[key] = presetEntry[keyStr]
        continue
      }
      target[key] = defaults[key]
    }

    return resolved
  })
}
