<script lang="ts">
import type { MotionCurve } from './curves'

export interface StateMorphProps {
  state: unknown
  curve?: MotionCurve
  effectsCurve?: MotionCurve
  as?: string
  mode?: 'size' | 'position-size' | 'fade-only'
  clip?: boolean
  disabled?: boolean
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { resolveMotionCurve } from './curves'
import { safeAnimate } from './useStateTransition'

const props = withDefaults(defineProps<StateMorphProps>(), {
  curve: 'm3-expressive',
  effectsCurve: 'm3-effects',
  as: 'div',
  mode: 'size',
  clip: true,
  disabled: false,
})

const surfaceRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
let activeSurfaceAnim: Animation | null = null
let activeContentAnim: Animation | null = null

const cancelActive = () => {
  try {
    activeSurfaceAnim?.cancel()
  } catch {
    // Ignore already finished animations.
  }
  try {
    activeContentAnim?.cancel()
  } catch {
    // Ignore already finished animations.
  }
  activeSurfaceAnim = null
  activeContentAnim = null
}

watch(
  () => props.state,
  async () => {
    if (props.disabled) return
    const surface = surfaceRef.value
    const content = contentRef.value
    if (!surface || !content) return

    const first = surface.getBoundingClientRect()
    cancelActive()

    await nextTick()

    const last = surface.getBoundingClientRect()
    const spatial = resolveMotionCurve(props.curve, { respectReducedMotion: true })
    const effects = resolveMotionCurve(props.effectsCurve, {
      defaultChannel: 'effects',
      respectReducedMotion: true,
    })

    if (spatial.durationMs <= 0) return

    if (props.mode !== 'fade-only' && last.width > 0 && last.height > 0) {
      const dx = props.mode === 'position-size' ? first.left - last.left : 0
      const dy = props.mode === 'position-size' ? first.top - last.top : 0
      const sx = first.width > 0 ? first.width / last.width : 1
      const sy = first.height > 0 ? first.height / last.height : 1
      if (
        Math.abs(dx) > 0.5 ||
        Math.abs(dy) > 0.5 ||
        Math.abs(sx - 1) > 0.005 ||
        Math.abs(sy - 1) > 0.005
      ) {
        activeSurfaceAnim = safeAnimate(
          surface,
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})` },
            { transform: 'translate3d(0, 0, 0) scale(1, 1)' },
          ],
          {
            duration: spatial.durationMs,
            easing: spatial.cssEasing,
          },
          spatial.fallbackEasing,
        )
      }
    }

    if (effects.durationMs > 0) {
      activeContentAnim = safeAnimate(
        content,
        [{ opacity: 0 }, { opacity: 1 }],
        {
          duration: effects.durationMs,
          easing: effects.overshoots ? 'cubic-bezier(0.34, 0.8, 0.34, 1)' : effects.cssEasing,
        },
        effects.overshoots ? 'cubic-bezier(0.34, 0.8, 0.34, 1)' : effects.fallbackEasing,
      )
    }
  },
  { flush: 'pre' },
)

onBeforeUnmount(cancelActive)
</script>

<template>
  <component
    :is="as"
    class="akari-state-morph"
    :style="clip ? { overflow: 'hidden' } : undefined"
  >
    <div ref="surfaceRef" class="akari-state-morph__surface" aria-hidden="true" />
    <div ref="contentRef" class="akari-state-morph__content">
      <slot />
    </div>
  </component>
</template>
