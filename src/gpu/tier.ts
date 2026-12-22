import {
  detectGpuTier,
  type GpuDetectOptions,
  type GpuDetectionResult,
  type GpuTier,
} from './detect'

export interface GpuTierServiceOptions extends GpuDetectOptions {
  datasetKey?: string | false
  forceTier?: GpuTier | null
  warnOnBad?: boolean
  onDetected?: (result: GpuDetectionResult) => void
}

const DEFAULT_DATASET_KEY = 'akariGpuTier'

let defaultOptions: GpuTierServiceOptions = {}
let pendingGpuTier: Promise<GpuDetectionResult> | null = null

function applyDataset(result: GpuDetectionResult, datasetKey: string | false): void {
  if (datasetKey === false) return
  if (typeof document === 'undefined' || !document.documentElement?.dataset) return
  document.documentElement.dataset[datasetKey] = String(result.tier).toLowerCase()
}

function finalizeResult(
  result: GpuDetectionResult,
  options: GpuTierServiceOptions,
): GpuDetectionResult {
  const datasetKey = options.datasetKey === undefined ? DEFAULT_DATASET_KEY : options.datasetKey
  applyDataset(result, datasetKey)
  if (result.tier === 'BAD' && options.warnOnBad !== false) {
    console.warn(
      `[akari] No usable GPU detected (${result.reason}); expensive WebGL effects are disabled.`,
    )
  }
  options.onDetected?.(result)
  return result
}

async function runDetection(options: GpuTierServiceOptions): Promise<GpuDetectionResult> {
  try {
    const result = await detectGpuTier(options)
    return finalizeResult(result, options)
  } catch (error) {
    if (options.warnOnBad !== false) {
      console.warn('[akari] GPU detection failed, keeping WebGL enabled.', error)
    }
    const fallback: GpuDetectionResult = {
      tier: 'GOOD',
      reason: 'GPU detection unavailable',
    }
    const datasetKey = options.datasetKey === undefined ? DEFAULT_DATASET_KEY : options.datasetKey
    applyDataset(fallback, datasetKey)
    options.onDetected?.(fallback)
    return fallback
  }
}

export function configureGpuDetector(options: GpuTierServiceOptions = {}): void {
  defaultOptions = { ...defaultOptions, ...options }
  pendingGpuTier = null
}

export function resetGpuTierCache(): void {
  pendingGpuTier = null
}

export function getGpuTier(options?: GpuTierServiceOptions): Promise<GpuDetectionResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve({ tier: 'BAD', reason: 'SSR environment' })
  }

  const hasOverride = options !== undefined && Object.keys(options).length > 0
  const effective: GpuTierServiceOptions = hasOverride
    ? { ...defaultOptions, ...options }
    : defaultOptions

  if (effective.forceTier != null) {
    const forced: GpuDetectionResult = {
      tier: effective.forceTier,
      reason: 'Forced by configuration',
    }
    return Promise.resolve(finalizeResult(forced, effective))
  }

  if (hasOverride) {
    return runDetection(effective)
  }

  if (pendingGpuTier) {
    return pendingGpuTier
  }

  pendingGpuTier = runDetection(effective)
  return pendingGpuTier
}

export async function hasUsableGpu(options?: GpuTierServiceOptions): Promise<boolean> {
  const { tier } = await getGpuTier(options)
  return tier !== 'BAD'
}
