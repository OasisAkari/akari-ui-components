import {
  getCurrentInstance,
  inject,
  onBeforeUnmount,
  provide,
  ref,
  toValue,
  watch,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'

export type SharedAnchorKind = 'box' | 'media' | 'text' | 'content'

export interface SharedAnchorEntry {
  id: string
  slot: string
  kind: SharedAnchorKind
  element: HTMLElement
}

export interface SharedAnchorRegistry {
  register(entry: SharedAnchorEntry): () => void
  getById(id: string): SharedAnchorEntry[]
  getAll(): SharedAnchorEntry[]
}

export const AKARI_SHARED_ANCHOR_REGISTRY_KEY: InjectionKey<SharedAnchorRegistry> =
  Symbol.for('akari:shared-anchors')

export function createSharedAnchorRegistry(): SharedAnchorRegistry {
  const byId = new Map<string, Set<SharedAnchorEntry>>()

  return {
    register(entry) {
      let bucket = byId.get(entry.id)
      if (!bucket) {
        bucket = new Set()
        byId.set(entry.id, bucket)
      }
      bucket.add(entry)
      return () => {
        const current = byId.get(entry.id)
        if (!current) return
        current.delete(entry)
        if (current.size === 0) byId.delete(entry.id)
      }
    },
    getById(id) {
      const bucket = byId.get(id)
      return bucket ? Array.from(bucket) : []
    },
    getAll() {
      const all: SharedAnchorEntry[] = []
      for (const bucket of byId.values()) {
        for (const entry of bucket) all.push(entry)
      }
      return all
    },
  }
}

const defaultSharedAnchorRegistry = createSharedAnchorRegistry()

export function provideSharedAnchors(
  registry: SharedAnchorRegistry = createSharedAnchorRegistry(),
): SharedAnchorRegistry {
  provide(AKARI_SHARED_ANCHOR_REGISTRY_KEY, registry)
  return registry
}

export function useSharedAnchorRegistry(): SharedAnchorRegistry {
  if (!getCurrentInstance()) return defaultSharedAnchorRegistry
  return inject(AKARI_SHARED_ANCHOR_REGISTRY_KEY, defaultSharedAnchorRegistry)
}

export interface UseSharedAnchorOptions {
  id: MaybeRefOrGetter<string>
  slot: MaybeRefOrGetter<string>
  kind?: MaybeRefOrGetter<SharedAnchorKind | undefined>
  enabled?: MaybeRefOrGetter<boolean | undefined>
  registry?: SharedAnchorRegistry
}

export interface UseSharedAnchorReturn {
  anchorRef: Ref<HTMLElement | null>
}

/**
 * Registers a DOM element as a shared transition anchor without setting any
 * `view-transition-name` at rest. Temporary names are assigned only during an
 * active state transition.
 */
export function useSharedAnchor(options: UseSharedAnchorOptions): UseSharedAnchorReturn {
  const registry = options.registry ?? useSharedAnchorRegistry()
  const anchorRef = ref<HTMLElement | null>(null)
  let unregister: (() => void) | null = null

  const clear = () => {
    unregister?.()
    unregister = null
  }

  watch(
    [
      anchorRef,
      () => toValue(options.id),
      () => toValue(options.slot),
      () => toValue(options.kind) ?? 'box',
      () => toValue(options.enabled) ?? true,
    ],
    ([element, id, slot, kind, enabled]) => {
      clear()
      if (!enabled || !element || !id || !slot) return
      unregister = registry.register({ id, slot, kind, element })
    },
    { immediate: true, flush: 'post' },
  )

  onBeforeUnmount(clear)

  return { anchorRef }
}
