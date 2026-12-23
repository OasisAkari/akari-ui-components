import '@m3e/web/loading-indicator'

import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import { useUiContext, type AkariMediaMeta } from '../core'

const FRAME_CLASS = 'akari-lazy-media'
const OVERLAY_CLASS = 'akari-lazy-media__overlay'
const DEFAULT_SELECTOR = 'img'
const DEFAULT_EXCLUDE_SELECTOR = "button, .akari-image-preview, [data-akari-media='managed']"

export interface EnhanceLazyMediaOptions {
  selector?: string
  excludeSelector?: string
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
}

/**
 * Frames a content image with the loading indicator that covers it until
 * it arrives, and asks the browser to load it only near the viewport.
 */
function frameImage(
  image: HTMLImageElement,
  excludeSelector: string,
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null,
): void {
  if (image.closest(`.${FRAME_CLASS}`)) return
  if (excludeSelector && image.closest(excludeSelector)) return

  if (!image.hasAttribute('loading')) image.setAttribute('loading', 'lazy')
  if (!image.hasAttribute('decoding')) image.setAttribute('decoding', 'async')

  const source = image.getAttribute('data-akari-image-src') ?? image.getAttribute('src')
  const meta =
    source && !source.startsWith('data:') && resolveMediaMeta ? resolveMediaMeta(source) : null

  if (meta?.width && meta.height) {
    const width = Number(image.getAttribute('width'))
    const height = Number(image.getAttribute('height'))
    if (width > 0 && !(height > 0)) {
      image.height = Math.round((width * meta.height) / meta.width)
    } else if (height > 0 && !(width > 0)) {
      image.width = Math.round((height * meta.width) / meta.height)
    } else if (!(width > 0) && !(height > 0)) {
      image.width = meta.width
      image.height = meta.height
    }
  }

  // A <picture>'s sources must stay beside its <img>: frame the pair, not
  // the image alone, or the browser would ignore the sources.
  const target = image.parentElement?.tagName === 'PICTURE' ? image.parentElement : image
  if (target.closest(`.${FRAME_CLASS}`)) return

  const frame = document.createElement('span')
  frame.className = FRAME_CLASS
  frame.dataset.state = image.complete ? 'loaded' : 'loading'
  if (meta?.color) frame.style.setProperty('--akari-media-color', meta.color)

  target.replaceWith(frame)
  frame.append(target)

  if (!image.complete) {
    const overlay = document.createElement('span')
    overlay.className = OVERLAY_CLASS
    overlay.setAttribute('aria-hidden', 'true')
    overlay.append(document.createElement('m3e-loading-indicator'))
    frame.append(overlay)

    const settle = (): void => {
      frame.dataset.state = 'loaded'
    }

    image.addEventListener('load', settle, { once: true })
    image.addEventListener('error', settle, { once: true })
    // A cached picture can finish while it is being inserted, before the
    // listeners exist; its `complete` flag is the only notice left.
    if (image.complete) settle()
  }
}

/** Wraps matching images within `root`, including images rendered as raw HTML. */
export function enhanceLazyMedia(
  root: ParentNode,
  options: EnhanceLazyMediaOptions = {},
): void {
  const selector = options.selector ?? DEFAULT_SELECTOR
  const excludeSelector = options.excludeSelector ?? DEFAULT_EXCLUDE_SELECTOR
  for (const image of root.querySelectorAll<HTMLImageElement>(selector)) {
    frameImage(image, excludeSelector, options.resolveMediaMeta)
  }
}

/**
 * Keeps images inside `root` covered by the loading indicator while they load,
 * across route changes and content updates.
 */
export function useLazyMedia(
  root: Ref<HTMLElement | null>,
  options: EnhanceLazyMediaOptions = {},
): void {
  const uiContext = useUiContext()
  let observer: MutationObserver | undefined
  let frame = 0

  const run = (): void => {
    if (!root.value) return
    enhanceLazyMedia(root.value, {
      selector: options.selector,
      excludeSelector: options.excludeSelector,
      resolveMediaMeta: options.resolveMediaMeta ?? uiContext.value.resolveMediaMeta,
    })
  }

  const schedule = (): void => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      run()
    })
  }

  onMounted(() => {
    run()
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(schedule)
      if (root.value) {
        observer.observe(root.value, { childList: true, subtree: true })
      }
    }
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    if (frame) cancelAnimationFrame(frame)
  })
}
