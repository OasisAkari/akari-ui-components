import type { InjectionKey } from 'vue'
import type { AkariSearchApi, AkariSearchDockApi } from './types'

export const AKARI_SEARCH_KEY: InjectionKey<AkariSearchApi> = Symbol.for('akari:search')
export const AKARI_SEARCH_DOCK_KEY: InjectionKey<AkariSearchDockApi> =
  Symbol.for('akari:search-dock')
