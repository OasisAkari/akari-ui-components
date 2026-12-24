<script lang="ts">
import type { MotionCurve } from './curves'

export interface StateTransitionGroupProps {
  as?: string
  curve?: MotionCurve
  effectsCurve?: MotionCurve
  itemSelector?: string
  disabled?: boolean
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onBeforeUpdate, onUpdated, ref } from 'vue'
import { resolveMotionCurve } from './curves'
import { safeAnimate } from './useStateTransition'

const props = withDefaults(defineProps<StateTransitionGroupProps>(), {
  as: 'div',
  curve: 'm3-expressive',
  effectsCurve: 'm3-effects',
  itemSelector: '[data-flip-key]',
  disabled: false,
})

const rootRef = ref<HTMLElement | null>(null)
let snapshot = new Map<string, DOMRect>()
const activeAnims = new Set<Animation>()

const capture = () => {
  const root = rootRef.value
  const next = new Map<string, DOMRect>()
  if (
    !root ||
    props.disabled ||
    (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-akari-vt-capturing'))
  ) {
    snapshot = next
    return
  }
  const elements = root.querySelectorAll<HTMLElement>(props.itemSelector)
  for (const el of elements) {
    const key = el.getAttribute('data-flip-key')
    if (!key) continue
    next.set(key, el.getBoundingClientRect())
  }
  snapshot = next
}

const cancelAll = () => {
  for (const anim of activeAnims) {
    try {
      anim.cancel()
    } catch {
      // Ignore already finished animations.
    }
  }
  activeAnims.clear()
}

const animateDeltas = () => {
  const root = rootRef.value
  if (!root || props.disabled || snapshot.size === 0) return

  const spatial = resolveMotionCurve(props.curve, { respectReducedMotion: true })
  if (spatial.durationMs <= 0) return

  const elements = root.querySelectorAll<HTMLElement>(props.itemSelector)
  for (const el of elements) {
    const key = el.getAttribute('data-flip-key')
    if (!key) continue
    const first = snapshot.get(key)
    if (!first) continue
    const last = el.getBoundingClientRect()
    const dx = first.left - last.left
    const dy = first.top - last.top
    if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) continue

    const anim = safeAnimate(
      el,
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: spatial.durationMs,
        easing: spatial.cssEasing,
      },
      spatial.fallbackEasing,
    )
    if (anim) {
      activeAnims.add(anim)
      anim.finished?.then(
        () => activeAnims.delete(anim),
        () => activeAnims.delete(anim),
      )
    }
  }
}

onBeforeUpdate(() => {
  capture()
})

onUpdated(() => {
  animateDeltas()
  snapshot.clear()
})

onBeforeUnmount(cancelAll)

async function run(mutate: () => void | Promise<void>): Promise<void> {
  capture()
  await mutate()
  await nextTick()
  animateDeltas()
  snapshot.clear()
}

defineExpose({ run })
</script>

<template>
  <component :is="as" ref="rootRef" class="akari-state-transition-group">
    <slot />
  </component>
</template>
