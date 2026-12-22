import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  readonly,
  ref,
  shallowRef,
  type ComputedRef,
  type Ref,
} from 'vue'
import type { GpuDetectionResult, GpuTier, GpuTierServiceOptions } from '../gpu'
import { AKARI_GPU_KEY } from './symbols'

export type { GpuDetectionResult, GpuTier, GpuTierServiceOptions }

export interface AkariGpuState {
  tier: Readonly<Ref<GpuTier | null>>
  info: Readonly<Ref<GpuDetectionResult | null>>
  usable: ComputedRef<boolean>
  ready: Readonly<Ref<boolean>>
  refresh: (override?: GpuTierServiceOptions) => Promise<GpuDetectionResult>
}

function createGpuState(baseOptions?: GpuTierServiceOptions): AkariGpuState {
  const tierRef = ref<GpuTier | null>(null)
  const infoRef = shallowRef<GpuDetectionResult | null>(null)
  const readyRef = ref(false)

  const usable = computed<boolean>(() => tierRef.value !== null && tierRef.value !== 'BAD')

  let requestSeq = 0

  async function refresh(override?: GpuTierServiceOptions): Promise<GpuDetectionResult> {
    const seq = ++requestSeq
    const { getGpuTier } = await import('../gpu')
    const result = await getGpuTier(override ?? baseOptions)
    if (seq === requestSeq) {
      infoRef.value = result
      tierRef.value = result.tier
      readyRef.value = true
    }
    return result
  }

  return {
    tier: readonly(tierRef) as Readonly<Ref<GpuTier | null>>,
    info: readonly(infoRef) as Readonly<Ref<GpuDetectionResult | null>>,
    usable,
    ready: readonly(readyRef) as Readonly<Ref<boolean>>,
    refresh,
  }
}

export function provideGpuTier(options?: GpuTierServiceOptions): AkariGpuState {
  const state = createGpuState(options)
  provide(AKARI_GPU_KEY, state)
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    void state.refresh()
  }
  return state
}

export function useGpuTier(options?: GpuTierServiceOptions): AkariGpuState {
  const injected = getCurrentInstance() ? inject(AKARI_GPU_KEY, null) : null
  if (injected) {
    return injected
  }
  const state = createGpuState(options)
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    void state.refresh()
  }
  return state
}
