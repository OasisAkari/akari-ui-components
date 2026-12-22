export type FluidGpuTier = 'GOOD' | 'BAD' | string

export interface FluidGpuInfo {
  tier: FluidGpuTier
  reason?: string
}

let pendingGpuTier: Promise<FluidGpuInfo> | null = null

function checkWebGL1(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function checkWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGL2RenderingContext && canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

function getWebGLRendererString(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl) return ''
    if (/Firefox/i.test(navigator.userAgent)) {
      return String(gl.getParameter(gl.RENDERER) ?? '')
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    if (debugInfo != null) {
      return String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
    }
    return String(gl.getParameter(gl.RENDERER) ?? '')
  } catch {
    return ''
  }
}

async function checkWebGpuSupport(): Promise<boolean> {
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown> }
  }
  if (!nav.gpu) return false
  try {
    const adapter = await nav.gpu.requestAdapter()
    return Boolean(adapter)
  } catch {
    return false
  }
}

function isSafari(): boolean {
  return (
    Boolean(navigator.vendor && navigator.vendor.includes('Apple')) &&
    !navigator.userAgent.includes('CriOS') &&
    !navigator.userAgent.includes('FxiOS')
  )
}

function safariMajorVersion(): number {
  const match = navigator.userAgent.match(/Version\/(\d+)/)
  return match?.[1] ? Number.parseInt(match[1], 10) : 0
}

async function detectGpuTier(): Promise<FluidGpuInfo> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { tier: 'BAD', reason: 'SSR environment' }
  }

  if (!checkWebGL1()) {
    return { tier: 'BAD', reason: 'WebGL not supported' }
  }

  if (!checkWebGL2()) {
    return { tier: 'BAD', reason: 'WebGL 2.0 not supported' }
  }

  const model = getWebGLRendererString()
  const userAgent = window.navigator.userAgent

  if (/(SwiftShader|Basic Render|llvmpipe)/i.test(model)) {
    return { tier: 'BAD', reason: 'Software renderer' }
  }

  if (/Quest 3/i.test(userAgent)) {
    return { tier: 'GOOD', reason: 'Meta Quest 3/3s' }
  }
  if (/Quest 2/i.test(userAgent)) {
    return { tier: 'BAD', reason: 'Meta Quest 2' }
  }
  if (/Quest\)/i.test(userAgent)) {
    return { tier: 'BAD', reason: 'Meta Quest 1' }
  }

  if (/(NVIDIA|AMD|Radeon)/i.test(model)) {
    return { tier: 'GOOD', reason: 'NVIDIA/AMD graphics' }
  }

  if (/Intel/i.test(model)) {
    if (
      /(PTL|Panther Lake|Xe3|LNL|Lunar Lake|MTL|Meteor Lake|Xe2|Xe Graphics|Arc|ADL GT2|RPL-U|RPL-P)/i.test(
        model,
      ) ||
      /0x0000B0[89A][0-9A-F]/i.test(model)
    ) {
      return { tier: 'GOOD', reason: 'Intel GPU with WebGL2 support' }
    }
    return { tier: 'BAD', reason: 'Old or low-performance Intel GPU' }
  }

  if (/Apple/i.test(model)) {
    if (isSafari() && safariMajorVersion() > 0 && safariMajorVersion() < 16) {
      return { tier: 'BAD', reason: 'Old or non-updated Apple device' }
    }
    return { tier: 'GOOD', reason: 'Apple GPU' }
  }

  if (/(Adreno|Xclipse|Mali-G57|Mali-G68|Mali-G7\d\d|Mali-G9\d\d|Immortalis|DXT-)/i.test(model)) {
    return { tier: 'GOOD', reason: 'Modern mobile GPU' }
  }

  if (await checkWebGpuSupport()) {
    return { tier: 'GOOD', reason: 'WebGPU supported' }
  }

  // Default to GOOD when WebGL2 is available and no software renderer was detected
  // so standalone browsers without WEBGL_debug_renderer_info still render.
  return { tier: 'GOOD', reason: 'WebGL2 available' }
}

/** Detects GPU capability once per page so every fluid wall shares the same answer. */
export function getFluidGpuTier(): Promise<FluidGpuInfo> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve({ tier: 'BAD', reason: 'SSR environment' })
  }
  if (pendingGpuTier) return pendingGpuTier
  pendingGpuTier = (async () => {
    try {
      const result = await detectGpuTier()
      document.documentElement.dataset.akariGpuTier = String(result.tier).toLowerCase()
      return result
    } catch {
      return { tier: 'GOOD', reason: 'GPU detection unavailable' }
    }
  })()
  return pendingGpuTier
}

/** Returns false in SSR or when software rendering / missing WebGL2 is detected. */
export async function hasFluidGpu(): Promise<boolean> {
  const { tier } = await getFluidGpuTier()
  return tier !== 'BAD'
}

/**
 * Resolves once the host marks itself ready (`data-akari-ready`), or on the
 * `akari-ready` event, or after `timeoutMs` so standalone hosts never hang.
 */
export function whenFluidReady(timeoutMs = 1500): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve()
  }
  const root = document.documentElement
  if (root.hasAttribute('data-akari-ready') || 'akariReady' in root.dataset) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    let settled = false
    let timer = 0
    const finish = () => {
      if (settled) return
      settled = true
      if (timer) window.clearTimeout(timer)
      window.removeEventListener('akari-ready', finish)
      resolve()
    }
    window.addEventListener('akari-ready', finish, { once: true })
    if (timeoutMs >= 0) {
      timer = window.setTimeout(finish, timeoutMs)
    }
  })
}

/** Resolves after the browser has laid out and painted the current state. */
export function nextFluidLayoutFrame(): Promise<void> {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })
}
