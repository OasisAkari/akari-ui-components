import type { AkariNavigateGuard } from './context'

export interface AkariNavigationGuardRegistry {
  register: (guard: AkariNavigateGuard) => () => void
  run: (to: string) => Promise<boolean>
  clear: () => void
  size: () => number
}

/**
 * Router-agnostic registry for async navigation guards.
 * Runs all registered guards concurrently and returns `false` if any guard cancels.
 */
export function createNavigationGuardRegistry(): AkariNavigationGuardRegistry {
  const guards = new Set<AkariNavigateGuard>()

  function register(guard: AkariNavigateGuard): () => void {
    guards.add(guard)
    return () => {
      guards.delete(guard)
    }
  }

  async function run(to: string): Promise<boolean> {
    if (guards.size === 0) return true
    const results = await Promise.all(Array.from(guards, (guard) => guard(to)))
    return !results.some((result) => result === false)
  }

  function clear(): void {
    guards.clear()
  }

  function size(): number {
    return guards.size
  }

  return {
    register,
    run,
    clear,
    size,
  }
}
