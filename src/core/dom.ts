export interface HostReadyOptions {
  timeoutMs?: number
  attribute?: string
  event?: string
}

function dataAttributeToDatasetKey(attribute: string): string | null {
  if (!attribute.startsWith('data-')) return null
  return attribute
    .slice(5)
    .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
}

/**
 * Resolves once the host marks itself ready via `attribute` (default `data-akari-ready`),
 * dispatches `event` (default `akari-ready`), or after `timeoutMs` (default `1500`).
 */
export function whenHostReady(options: HostReadyOptions = {}): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve()
  }

  const attribute = options.attribute ?? 'data-akari-ready'
  const eventName = options.event ?? 'akari-ready'
  const timeoutMs = options.timeoutMs ?? 1500
  const root = document.documentElement
  const datasetKey = dataAttributeToDatasetKey(attribute)

  if (
    root.hasAttribute(attribute) ||
    (datasetKey !== null && root.dataset && datasetKey in root.dataset)
  ) {
    return Promise.resolve()
  }

  return new Promise((resolve) => {
    let settled = false
    let timer = 0

    const finish = () => {
      if (settled) return
      settled = true
      if (timer) window.clearTimeout(timer)
      window.removeEventListener(eventName, finish)
      resolve()
    }

    window.addEventListener(eventName, finish, { once: true })
    if (timeoutMs >= 0) {
      timer = window.setTimeout(finish, timeoutMs)
    }
  })
}

/** Resolves after two animation frames so the browser has laid out and painted. */
export function nextLayoutFrame(): Promise<void> {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })
}

interface ScrollLockEntry {
  count: number
  previousOverflow: string
}

const scrollLocks = new WeakMap<Document, ScrollLockEntry>()

/**
 * Reference-counted scroll lock on `doc.documentElement.style.overflow`.
 * Restores the previous overflow only when all acquired locks are released.
 * Returned release function is idempotent.
 */
export function acquireScrollLock(doc?: Document): () => void {
  const target = doc ?? (typeof document !== 'undefined' ? document : undefined)
  const root = target?.documentElement
  if (!target || !root?.style) {
    return () => {}
  }

  let entry = scrollLocks.get(target)
  if (!entry) {
    entry = { count: 0, previousOverflow: root.style.overflow }
    scrollLocks.set(target, entry)
  }

  if (entry.count === 0) {
    entry.previousOverflow = root.style.overflow
    root.style.overflow = 'hidden'
  }
  entry.count += 1

  let released = false
  return () => {
    if (released) return
    released = true
    const current = scrollLocks.get(target)
    if (!current) return
    current.count -= 1
    if (current.count <= 0) {
      root.style.overflow = current.previousOverflow
      scrollLocks.delete(target)
    }
  }
}
