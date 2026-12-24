import type { ComputedRef, InjectionKey } from 'vue'

export interface AkariArticleSurfaceContext {
  sharedId: string
  sharedTransition: boolean
}

export const AKARI_ARTICLE_SURFACE_KEY: InjectionKey<ComputedRef<AkariArticleSurfaceContext>> =
  Symbol.for('akari:article-surface')
