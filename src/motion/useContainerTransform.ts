import { nextTick, onUnmounted, type Ref } from 'vue'
import {
  computeRevealMorph,
  fullClipPath,
  getContainerMotionPreset,
  insetClipPath,
  prefersReducedMotion,
  type AkariMotionScheme,
} from './reveal'

// Room around the panel for its shadow, so the fully open clip shows it.
const SHADOW_ROOM = 32
const FADE_EASING = 'cubic-bezier(0.2, 0, 0, 1)'

/**
 * When each fade runs, as fractions of the motion's duration. The trigger
 * and the panel never cross-fade their contents: one fades out before the
 * other fades in (M3's fade through), so a trigger and an anchor of
 * different sizes are never on screen together. The panel's own surface
 * fades as well, which matters for a trigger without a container: the
 * motion then begins and ends on exactly the trigger's look.
 */
const OPEN_FADES = {
  panel: [0, 0.2],
  ghost: [0.05, 0.25],
  anchor: [0.25, 0.25],
} as const
const CLOSE_FADES = {
  anchor: [0, 0.2],
  ghost: [0.15, 0.25],
  panel: [0.45, 0.3],
} as const

export interface ContainerTransformOptions {
  dialog: Ref<HTMLDialogElement | null>
  panel: Ref<HTMLElement | null>
  /** The panel's interactive content, made inert while it closes. */
  content: Ref<HTMLElement | null>
  scrim: Ref<HTMLElement | null>
  /** Layer above the panel that holds the trigger's copy. */
  ghostHost: Ref<HTMLElement | null>
  /** The part of the panel the trigger turns into. */
  anchor: Ref<HTMLElement | null>
  /** Parts of the panel that fade in once it starts to open. */
  fadingParts: () => HTMLElement[]
  /** The element the panel grows out of and returns to. */
  trigger: () => HTMLElement | null
  motion: () => AkariMotionScheme
  /** Moves focus into the panel as it opens. */
  focus: () => void
  /** Runs once the dialog has closed. */
  onClosed: () => void
}

export interface ContainerTransformApi {
  open: () => Promise<void>
  close: () => Promise<void>
}

interface MorphGeometry {
  /** Panel offset and clip that show only the trigger-shaped window. */
  collapsedTransform: string
  collapsedClip: string
  /** The ghost's offset when it sits on the window at the panel's rest. */
  ghostRestTransform: string
  openClip: string
}

/** Where every animated part currently is, read mid-flight. */
interface MorphState {
  transform: string
  clipPath: string
  panelOpacity: number
  anchorOpacity: number
  contentOpacity: number
  scrimOpacity: number
  ghostTransform: string
  ghostOpacity: number
}

function opacityOf(
  element: Element | null | undefined,
  fallback: number,
): number {
  return element
    ? Number.parseFloat(getComputedStyle(element).opacity)
    : fallback
}

/** An opacity fade over `[start, start + length]` of `duration`. */
function fade(
  element: HTMLElement,
  from: number,
  to: number,
  duration: number,
  [start, length]: readonly [number, number],
): Animation {
  return element.animate([{ opacity: from }, { opacity: to }], {
    duration: duration * length,
    delay: duration * start,
    easing: FADE_EASING,
    fill: 'both',
  })
}

const GHOST_STYLE_PROPERTIES = [
  'font',
  'line-height',
  'letter-spacing',
  'color',
  'background-color',
  'background-image',
  'background-size',
  'background-position',
  'background-repeat',
  'background-origin',
  'background-clip',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'gap',
  'display',
  'align-items',
  'justify-content',
  'text-align',
  'white-space',
  'overflow',
  'text-overflow',
  'box-sizing',
  'flex',
  'min-width',
  'max-width',
  'opacity',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-top-style',
  'border-right-style',
  'border-bottom-style',
  'border-left-style',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'box-shadow',
] as const

/**
 * M3 container transform between a trigger and a modal dialog. The dialog's
 * panel is animated from its first frame at its final layout: a window
 * shaped like the trigger sits over the panel's anchor and is offset onto the
 * trigger, then grows to the whole panel while the offset returns to zero. A
 * pixel copy of the trigger rides along and fades, so the trigger's look
 * carries into the panel and back. Either direction can be interrupted and
 * reverses from the frame it is at.
 */
export function useContainerTransform(
  options: ContainerTransformOptions,
): ContainerTransformApi {
  let animationToken = 0
  let animations: Animation[] = []
  let hiddenTrigger: HTMLElement | null = null
  let hiddenTriggerVisibility = ''

  function cancelAnimations(): void {
    animationToken += 1
    for (const animation of animations) animation.cancel()
    animations = []
  }

  function removeGhost(): void {
    options.ghostHost.value?.replaceChildren()
  }

  function hideTrigger(source: HTMLElement): void {
    if (hiddenTrigger === source) return
    restoreTrigger()

    hiddenTrigger = source
    hiddenTriggerVisibility = source.style.visibility
    source.style.visibility = 'hidden'
  }

  function restoreTrigger(): void {
    if (!hiddenTrigger) return

    hiddenTrigger.style.visibility = hiddenTriggerVisibility
    hiddenTrigger = null
  }

  function copyGhostStyles(source: HTMLElement, clone: HTMLElement): void {
    const sources: Element[] = [source, ...source.querySelectorAll('*')]
    const clones: Element[] = [clone, ...clone.querySelectorAll('*')]

    for (let index = 0; index < sources.length; index += 1) {
      const from = sources[index]
      const to = clones[index] as HTMLElement | SVGElement | undefined
      if (!from || !to) continue

      const computed = getComputedStyle(from)
      for (const property of GHOST_STYLE_PROPERTIES) {
        const value = computed.getPropertyValue(property)
        if (value) to.style.setProperty(property, value)
      }

      const iconSize = computed.getPropertyValue('--m3e-icon-size')
      if (iconSize) to.style.setProperty('--m3e-icon-size', iconSize)
    }
  }

  function copyGhostLayout(source: HTMLElement, clone: HTMLElement): void {
    const sources = [source, ...source.querySelectorAll('*')]
    const clones = [clone, ...clone.querySelectorAll('*')]

    for (let index = 1; index < sources.length; index += 1) {
      const from = sources[index]
      const to = clones[index] as HTMLElement | undefined
      if (!from || !to) continue

      const computed = getComputedStyle(from)
      if (computed.position !== 'absolute') continue

      to.style.position = 'absolute'
      to.style.left = computed.left
      to.style.top = computed.top
      to.style.transform = computed.transform
    }

    // `<m3e-icon>` takes its glyph through a property and paints it inside a
    // shadow root, which `cloneNode` leaves behind. Hand the name to the clone
    // so it upgrades with the same icon.
    for (let index = 1; index < sources.length; index += 1) {
      const from = sources[index] as (Element & { name?: string }) | undefined
      if (!from || from.tagName !== 'M3E-ICON' || !from.name) continue
      const to = clones[index] as (HTMLElement & { name?: string }) | undefined
      if (to) to.name = from.name
    }

    // Read the source's own spacers instead of re-deriving the alignment: the
    // grow factors are animatable, so mid-transition values are fractional and
    // only the computed pseudo styles know the row's current shape.
    const before = getComputedStyle(source, '::before')
    if (before.content === 'none') return
    const after = getComputedStyle(source, '::after')

    const spacer = (computed: CSSStyleDeclaration): HTMLElement => {
      const node = document.createElement('span')
      node.setAttribute('aria-hidden', 'true')
      node.style.cssText = [
        'min-inline-size: 0',
        `flex: ${computed.flexGrow} ${computed.flexShrink} ${computed.flexBasis}`,
        `margin-inline: ${computed.marginLeft} ${computed.marginRight}`,
      ].join('; ')
      return node
    }

    clone.prepend(spacer(before))
    clone.append(spacer(after))
  }

  function createGhost(source: HTMLElement, rect: DOMRect): HTMLElement | null {
    removeGhost()

    const host = options.ghostHost.value
    if (!host) return null

    const clone = source.cloneNode(true) as HTMLElement
    clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'))
    clone.removeAttribute('id')
    clone.setAttribute('aria-hidden', 'true')
    clone.tabIndex = -1
    copyGhostStyles(source, clone)
    copyGhostLayout(source, clone)
    clone.querySelectorAll('[data-akari-ghost-skip]').forEach((node) => node.remove())
    Object.assign(clone.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: '0',
      pointerEvents: 'none',
      opacity: '',
      visibility: 'visible',
      boxSizing: 'border-box',
      overflow: 'hidden',
      transition: 'none',
    })

    host.replaceChildren(clone)
    return clone
  }

  function measureMorph(triggerRect: DOMRect): MorphGeometry | null {
    const panel = options.panel.value
    const anchor = options.anchor.value
    if (!panel || !anchor) return null

    const panelStyle = getComputedStyle(panel)
    const morph = computeRevealMorph(
      triggerRect,
      panel.getBoundingClientRect(),
      anchor.getBoundingClientRect(),
      panelStyle.direction === 'rtl',
    )
    const parsedRadius = Number.parseFloat(panelStyle.borderTopLeftRadius)
    const radius = Number.isFinite(parsedRadius) ? parsedRadius : 28

    return {
      collapsedTransform: `translate(${morph.translateX}px, ${morph.translateY}px)`,
      collapsedClip: insetClipPath(morph.clip, morph.radius),
      ghostRestTransform: `translate(${-morph.translateX}px, ${-morph.translateY}px)`,
      openClip: fullClipPath(radius, SHADOW_ROOM),
    }
  }

  function captureMorphState(): MorphState | null {
    const panel = options.panel.value
    const scrim = options.scrim.value
    if (!animations.length || !panel || !scrim) return null

    const panelStyle = getComputedStyle(panel)
    const ghost = options.ghostHost.value?.firstElementChild

    return {
      transform: panelStyle.transform,
      clipPath: panelStyle.clipPath,
      panelOpacity: Number.parseFloat(panelStyle.opacity),
      anchorOpacity: opacityOf(options.anchor.value, 1),
      contentOpacity: opacityOf(options.fadingParts()[0], 1),
      scrimOpacity: opacityOf(scrim, 1),
      ghostTransform: ghost ? getComputedStyle(ghost).transform : 'none',
      ghostOpacity: opacityOf(ghost, 0),
    }
  }

  function resetDialogStyles(): void {
    if (options.content.value) options.content.value.inert = false
    if (options.scrim.value) options.scrim.value.style.opacity = ''
    removeGhost()
    restoreTrigger()
  }

  async function open(): Promise<void> {
    const dialog = options.dialog.value
    const panel = options.panel.value
    const scrim = options.scrim.value
    const content = options.content.value
    if (!dialog || !panel || !scrim || !content) return

    const resumed = captureMorphState()
    cancelAnimations()
    const token = animationToken

    content.inert = false
    if (!dialog.open) dialog.showModal()

    await nextTick()
    if (token !== animationToken) return

    const source = options.trigger()
    const triggerRect = source?.getBoundingClientRect()
    const geometry =
      triggerRect?.width && triggerRect.height
        ? measureMorph(triggerRect)
        : null
    const ghost =
      source && triggerRect && geometry ? createGhost(source, triggerRect) : null

    if (prefersReducedMotion() || !source || !geometry || !ghost) {
      removeGhost()
      restoreTrigger()
      scrim.style.opacity = '1'
      options.focus()
      return
    }

    hideTrigger(source)
    options.focus()

    const preset = getContainerMotionPreset(options.motion())
    const from: MorphState = resumed ?? {
      transform: geometry.collapsedTransform,
      clipPath: geometry.collapsedClip,
      panelOpacity: 0,
      anchorOpacity: 0,
      contentOpacity: 0,
      scrimOpacity: 0,
      ghostTransform: 'none',
      ghostOpacity: 1,
    }
    const spatial = {
      duration: preset.duration,
      easing: preset.easing,
      fill: 'both',
    } as const

    const morph = panel.animate(
      [
        { transform: from.transform, clipPath: from.clipPath },
        { transform: 'none', clipPath: geometry.openClip },
      ],
      spatial,
    )

    const anchor = options.anchor.value
    animations = [
      morph,
      fade(panel, from.panelOpacity, 1, preset.duration, OPEN_FADES.panel),
      ...(anchor
        ? [
            fade(
              anchor,
              from.anchorOpacity,
              1,
              preset.duration,
              OPEN_FADES.anchor,
            ),
          ]
        : []),
      ...options.fadingParts().map((element) =>
        element.animate([{ opacity: from.contentOpacity }, { opacity: 1 }], {
          duration: preset.contentDuration,
          delay: preset.duration * 0.25,
          easing: FADE_EASING,
          fill: 'both',
        }),
      ),
      scrim.animate([{ opacity: from.scrimOpacity }, { opacity: 1 }], {
        duration: preset.scrimDuration,
        easing: FADE_EASING,
        fill: 'both',
      }),
      ghost.animate(
        [
          { transform: from.ghostTransform },
          { transform: geometry.ghostRestTransform },
        ],
        spatial,
      ),
      fade(ghost, from.ghostOpacity, 0, preset.duration, OPEN_FADES.ghost),
    ]

    await morph.finished.catch(() => {})
    if (token !== animationToken) return

    scrim.style.opacity = '1'
    for (const animation of animations) animation.cancel()
    animations = []
    removeGhost()
  }

  async function close(): Promise<void> {
    const dialog = options.dialog.value
    const panel = options.panel.value
    const scrim = options.scrim.value

    if (!dialog?.open || !panel || !scrim) {
      dialog?.close()
      resetDialogStyles()
      options.onClosed()
      return
    }

    const resumed = captureMorphState()
    cancelAnimations()
    const token = animationToken

    const source = options.trigger()
    const triggerRect = source?.getBoundingClientRect()
    const geometry =
      triggerRect?.width && triggerRect.height
        ? measureMorph(triggerRect)
        : null

    function finish(): void {
      for (const animation of animations) animation.cancel()
      animations = []
      dialog?.close()
      resetDialogStyles()
      options.onClosed()
    }

    if (prefersReducedMotion() || !source || !triggerRect || !geometry) {
      finish()
      return
    }

    const ghost = resumed
      ? (options.ghostHost.value?.firstElementChild as HTMLElement | null) ??
        createGhost(source, triggerRect)
      : createGhost(source, triggerRect)

    if (!ghost) {
      finish()
      return
    }

    hideTrigger(source)
    if (options.content.value) options.content.value.inert = true
    dialog.focus({ preventScroll: true })

    const preset = getContainerMotionPreset(options.motion())
    const from: MorphState = resumed ?? {
      transform: 'none',
      clipPath: geometry.openClip,
      panelOpacity: 1,
      anchorOpacity: 1,
      contentOpacity: 1,
      scrimOpacity: 1,
      ghostTransform: geometry.ghostRestTransform,
      ghostOpacity: 0,
    }
    const spatial = {
      duration: preset.exitDuration,
      easing: preset.exitEasing,
      fill: 'both',
    } as const

    const morph = panel.animate(
      [
        { transform: from.transform, clipPath: from.clipPath },
        {
          transform: geometry.collapsedTransform,
          clipPath: geometry.collapsedClip,
        },
      ],
      spatial,
    )

    const anchor = options.anchor.value
    animations = [
      morph,
      ...options.fadingParts().map((element) =>
        element.animate([{ opacity: from.contentOpacity }, { opacity: 0 }], {
          duration: preset.exitDuration * 0.3,
          easing: FADE_EASING,
          fill: 'both',
        }),
      ),
      ...(anchor
        ? [
            fade(
              anchor,
              from.anchorOpacity,
              0,
              preset.exitDuration,
              CLOSE_FADES.anchor,
            ),
          ]
        : []),
      scrim.animate([{ opacity: from.scrimOpacity }, { opacity: 0 }], {
        duration: preset.exitDuration,
        easing: FADE_EASING,
        fill: 'both',
      }),
      ghost.animate(
        [{ transform: from.ghostTransform }, { transform: 'none' }],
        spatial,
      ),
      fade(ghost, from.ghostOpacity, 1, preset.exitDuration, CLOSE_FADES.ghost),
      fade(panel, from.panelOpacity, 0, preset.exitDuration, CLOSE_FADES.panel),
    ]

    await morph.finished.catch(() => {})
    if (token !== animationToken) return

    finish()
  }

  onUnmounted(() => {
    cancelAnimations()
    removeGhost()
    restoreTrigger()
    if (options.dialog.value?.open) options.dialog.value.close()
  })

  return { open, close }
}
