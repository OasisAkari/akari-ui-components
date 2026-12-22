export {
  detectGpuTier,
  probeGpuEnvironment,
  type GpuClassifierMatch,
  type GpuClassifierRule,
  type GpuDetectOptions,
  type GpuDetectionResult,
  type GpuProbeSnapshot,
  type GpuTier,
} from './detect'

export {
  configureGpuDetector,
  getGpuTier,
  hasUsableGpu,
  resetGpuTierCache,
  type GpuTierServiceOptions,
} from './tier'
