/**
 * Pure pagination input parsing and clamping helpers.
 * Zero Vue or Web Component imports.
 */

export type PageCommitResult = { valid: true; page: number } | { valid: false }

/**
 * Strips all non-ASCII-digit characters from a raw page input string.
 */
export function sanitizePageInput(raw: string): string {
  return raw.replace(/\D+/g, '')
}

/**
 * Clamps `page` into the closed range `[1, max(1, floor(totalPages))]`.
 * Non-finite inputs fall back to `1`.
 */
export function clampPage(page: number, totalPages: number): number {
  const safeTotal =
    Number.isFinite(totalPages) && totalPages >= 1 ? Math.floor(totalPages) : 1
  if (!Number.isFinite(page)) {
    return 1
  }
  const normalized = Math.floor(page)
  if (normalized < 1) return 1
  if (normalized > safeTotal) return safeTotal
  return normalized
}

/**
 * Validates a raw page number commit string against `[1, max(1, floor(totalPages))]`.
 */
export function parsePageCommit(raw: string, totalPages: number): PageCommitResult {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false }
  }
  const safeTotal =
    Number.isFinite(totalPages) && totalPages >= 1 ? Math.floor(totalPages) : 1
  const parsed = Number.parseInt(trimmed, 10)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > safeTotal) {
    return { valid: false }
  }
  return { valid: true, page: parsed }
}
