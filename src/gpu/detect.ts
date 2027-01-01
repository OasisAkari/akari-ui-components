export type GpuTier = 'GOOD' | 'BAD' | (string & {})

export interface GpuProbeSnapshot {
  webgl1: boolean
  webgl2: boolean
  hardwareAccelerated?: boolean
  vendor: string
  renderer: string
  userAgent: string
  isSafari: boolean
  safariMajorVersion: number
  checkWebGpu: () => Promise<boolean>
}

export interface GpuClassifierMatch {
  tier: GpuTier
  reason: string
}

export type GpuClassifierRule = (
  snapshot: GpuProbeSnapshot,
) => GpuClassifierMatch | null | Promise<GpuClassifierMatch | null>

export interface GpuDetectOptions {
  undecided?: GpuTier
  rules?: readonly GpuClassifierRule[]
  probe?: () => GpuProbeSnapshot | Promise<GpuProbeSnapshot>
  debug?: boolean
}

export interface GpuDetectionResult {
  tier: GpuTier
  reason: string
  vendor?: string
  renderer?: string
  webgl1?: boolean
  webgl2?: boolean
}

function logDebug(msg: string, debug: boolean): void {
  if (debug) {
    console.log(msg)
  }
}

async function checkWebGpuSupport(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false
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

function detectSafari(vendor: string, userAgent: string): boolean {
  return Boolean(
    vendor && vendor.includes('Apple') && !userAgent.includes('CriOS') && !userAgent.includes('FxiOS'),
  )
}

function parseSafariMajorVersion(userAgent: string): number {
  const match = userAgent.match(/Version\/(\d+)/)
  return match?.[1] ? Number.parseInt(match[1], 10) : 0
}

export function probeGpuEnvironment(): GpuProbeSnapshot {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      webgl1: false,
      webgl2: false,
      hardwareAccelerated: false,
      vendor: '',
      renderer: '',
      userAgent: '',
      isSafari: false,
      safariMajorVersion: 0,
      checkWebGpu: async () => false,
    }
  }

  const nav = typeof navigator !== 'undefined' ? navigator : window.navigator
  const userAgent = nav?.userAgent ?? ''
  const navVendor = nav?.vendor ?? ''

  let webgl1 = false
  let webgl2 = false
  let hardwareAccelerated = true
  let vendor = ''
  let renderer = ''

  try {
    const canvas = document.createElement('canvas')
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null
    const hwAttrs: WebGLContextAttributes = { failIfMajorPerformanceCaveat: true }

    if (window.WebGL2RenderingContext) {
      gl = canvas.getContext('webgl2', hwAttrs) as WebGL2RenderingContext | null
      if (gl) {
        webgl2 = true
        webgl1 = true
      }
    }

    if (!gl && window.WebGLRenderingContext) {
      gl = canvas.getContext('webgl', hwAttrs) as WebGLRenderingContext | null
      if (gl) {
        webgl1 = true
      }
    }

    if (!gl && (window.WebGL2RenderingContext || window.WebGLRenderingContext)) {
      const fallbackCanvas = document.createElement('canvas')
      if (window.WebGL2RenderingContext) {
        gl = fallbackCanvas.getContext('webgl2') as WebGL2RenderingContext | null
        if (gl) {
          webgl2 = true
          webgl1 = true
          hardwareAccelerated = false
        }
      }
      if (!gl && window.WebGLRenderingContext) {
        gl = fallbackCanvas.getContext('webgl') as WebGLRenderingContext | null
        if (gl) {
          webgl1 = true
          hardwareAccelerated = false
        }
      }
    }

    if (gl) {
      try {
        if (/Firefox/.test(userAgent)) {
          vendor = String(gl.getParameter(gl.VENDOR) ?? '')
          renderer = String(gl.getParameter(gl.RENDERER) ?? '')
        } else {
          const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
          if (debugInfo != null) {
            vendor = String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) ?? '')
            renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
          }
        }
      } finally {
        gl.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
  } catch {
    // Keep safe defaults when canvas/WebGL probing fails.
  }

  return {
    webgl1,
    webgl2,
    hardwareAccelerated,
    vendor,
    renderer,
    userAgent,
    isSafari: detectSafari(navVendor, userAgent),
    safariMajorVersion: parseSafariMajorVersion(userAgent),
    checkWebGpu: checkWebGpuSupport,
  }
}

function withSnapshot(
  match: GpuClassifierMatch,
  snapshot: GpuProbeSnapshot,
): GpuDetectionResult {
  return {
    tier: match.tier,
    reason: match.reason,
    vendor: snapshot.vendor,
    renderer: snapshot.renderer,
    webgl1: snapshot.webgl1,
    webgl2: snapshot.webgl2,
  }
}

export async function detectGpuTier(options: GpuDetectOptions = {}): Promise<GpuDetectionResult> {
  const undecided: GpuTier = options.undecided ?? 'BAD'
  const debug = Boolean(options.debug)
  const snapshot = options.probe ? await options.probe() : probeGpuEnvironment()

  if (options.rules && options.rules.length > 0) {
    for (const rule of options.rules) {
      const customMatch = await rule(snapshot)
      if (customMatch) {
        return withSnapshot(customMatch, snapshot)
      }
    }
  }

  if (!snapshot.webgl1) {
    return withSnapshot({ tier: 'BAD', reason: 'Not supporting WebGL' }, snapshot)
  }

  if (snapshot.webgl1 && !snapshot.webgl2) {
    return withSnapshot({ tier: 'BAD', reason: 'Not supporting WebGL 2.0' }, snapshot)
  }

  if (snapshot.hardwareAccelerated === false) {
    return withSnapshot(
      { tier: 'BAD', reason: 'Software renderer (major performance caveat)' },
      snapshot,
    )
  }

  const model = snapshot.renderer
  const userAgent = snapshot.userAgent

  logDebug(snapshot.vendor, debug)
  logDebug(model, debug)
  logDebug(userAgent, debug)

  if (/(SwiftShader|Basic Render|llvmpipe|softpipe|WARP|Subzero|Apple Software|Mesa OffScreen)/i.test(model)) {
    return withSnapshot({ tier: 'BAD', reason: 'Software renderer' }, snapshot)
  }

  if (/Quest 3/i.test(userAgent)) {
    return withSnapshot({ tier: 'GOOD', reason: 'Meta Quest 3/3s' }, snapshot)
  }
  if (/Quest 2/i.test(userAgent)) {
    return withSnapshot({ tier: 'BAD', reason: 'Meta Quest 2' }, snapshot)
  }
  if (/Quest\)/i.test(userAgent)) {
    return withSnapshot({ tier: 'BAD', reason: 'Meta Quest 1' }, snapshot)
  }

  if (/(NVIDIA|AMD|Radeon)/i.test(model)) {
    return withSnapshot({ tier: 'GOOD', reason: 'NVIDIA/AMD graphics' }, snapshot)
  }

  if (/Intel/i.test(model)) {
    // Xe3 "Panther Lake" (Core Ultra 300 series / Arc B390, B370)
    if (/(PTL|Panther Lake|Xe3)/i.test(model) || /0x0000B0[89A][0-9A-F]/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Intel Xe3 GPU (Panther Lake)' }, snapshot)
    }

    // Lunar Lake (Xe2, Arc 130V/140V) and Meteor Lake (Xe-LPG)
    if (/(LNL|Lunar Lake|MTL|Meteor Lake|Xe2)/i.test(model)) {
      return withSnapshot(
        { tier: 'GOOD', reason: 'Good Intel Xe2 GPU (Lunar/Meteor Lake)' },
        snapshot,
      )
    }

    if (/Xe Graphics/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Decent Intel Iris Xe GPU' }, snapshot)
    }
    if (/Arc/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Intel Arc GPU' }, snapshot)
    }
    if (/ADL GT2/i.test(model)) {
      return withSnapshot(
        { tier: 'GOOD', reason: 'Decent Intel Alder Lake GPU (Xe Graphics)' },
        snapshot,
      )
    }
    if (/RPL-U/i.test(model) || /RPL-P/i.test(model)) {
      return withSnapshot(
        { tier: 'GOOD', reason: 'Decent Intel Raptor Lake-P/U GPU (Xe Graphics)' },
        snapshot,
      )
    }

    return withSnapshot({ tier: 'BAD', reason: 'Old or low-performance Intel GPU' }, snapshot)
  }

  if (/Apple/i.test(model)) {
    if (snapshot.isSafari) {
      const version = snapshot.safariMajorVersion
      logDebug(`Safari major version: ${version}`, debug)
      if (version > 0 && version < 16) {
        return withSnapshot({ tier: 'BAD', reason: 'Old or non-updated Apple device' }, snapshot)
      }
    }
    return withSnapshot({ tier: 'GOOD', reason: 'Apple device' }, snapshot)
  }

  if (/Adreno/i.test(model)) {
    return withSnapshot({ tier: 'GOOD', reason: 'Adreno GPU' }, snapshot)
  }

  if (/Xclipse/i.test(model)) {
    return withSnapshot({ tier: 'GOOD', reason: 'Samsung Xclipse GPU' }, snapshot)
  }

  if (/Mali/i.test(model)) {
    if (/(Mali-G57|Mali-G68)/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Decent Mali GPU' }, snapshot)
    }
    if (/Mali-G78/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Decent Mali GPU' }, snapshot)
    }
    if (/Mali-G7\d\d/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Mali GPU' }, snapshot)
    }
    if (/(Mali-G9\d\d|Immortalis)/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good Mali/Immortalis GPU' }, snapshot)
    }
  }

  if (/PowerVR/i.test(model)) {
    if (/DXT-/i.test(model)) {
      return withSnapshot({ tier: 'GOOD', reason: 'Good PowerVR GPU' }, snapshot)
    }
  }

  if (await snapshot.checkWebGpu()) {
    return withSnapshot({ tier: 'GOOD', reason: 'Supporting WebGPU' }, snapshot)
  }

  return withSnapshot(
    { tier: undecided, reason: `Unknown device, forcing to be ${undecided}` },
    snapshot,
  )
}
