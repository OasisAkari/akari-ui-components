import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  toValue,
  type Component,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue'

export type EntityBadgeTone = 'neutral' | 'primary' | 'secondary' | 'tertiary' | 'error'

export interface TaxonomyEntry {
  label: string
  icon?: string | Component
  tone?: EntityBadgeTone
}

export interface EntityBadge {
  label?: string
  taxonomy?: string
  key?: string
  prefix?: string
  icon?: string | Component
  tone?: EntityBadgeTone
}

export interface ResolvedEntityBadge {
  label: string
  icon?: string | Component
  tone: EntityBadgeTone
  classKey?: string
}

export interface EntityMetaItem {
  name: string
  aliases?: string[]
  badges?: EntityBadge[]
  note?: string
}

export interface ReferenceConfigField {
  name: string
  type?: string
  default?: unknown
  description?: string
  required?: boolean
  secret?: boolean
}

export interface ReferenceConfigSchema {
  name: string
  file?: string
  secret?: boolean
  fields: ReferenceConfigField[]
}

export interface ReferenceCliArgument {
  name: string
  required?: boolean
  description?: string
}

export interface ReferenceCliOption {
  names: string[]
  metavar?: string
  description?: string
  isFlag?: boolean
  required?: boolean
  default?: string | null
}

export interface ReferenceCliCommand {
  usage: string
  summary?: string
  arguments?: ReferenceCliArgument[]
  options?: ReferenceCliOption[]
}

export interface ReferenceApiParameter {
  name: string
  type?: string
  default?: string
  description?: string
}

export interface ReferenceApiMethod {
  name: string
  kind?: 'method' | 'property'
  description?: string
  signature?: string
  parameters?: ReferenceApiParameter[]
}

export type ReferenceApiEntryKind =
  | 'class'
  | 'function'
  | 'interface'
  | 'type'
  | 'constant'
  | 'endpoint'

export interface ReferenceApiEntry {
  name: string
  kind: ReferenceApiEntryKind
  description?: string
  signature?: string
  parameters?: ReferenceApiParameter[]
  methods?: ReferenceApiMethod[]
}

export interface ReferenceApiGroup {
  name: string
  entries: ReferenceApiEntry[]
}

export interface ReferenceCapabilityTarget {
  key: string
  label?: string
  features: Record<string, boolean>
}

export interface ReferenceData {
  commandPrefix?: string
  schemas?: Record<string, ReferenceConfigSchema>
  cli?: Record<string, ReferenceCliCommand>
  apis?: ReferenceApiGroup[]
  capabilities?: Record<string, Record<string, boolean>>
  featureLabels?: Record<string, string>
  dependencies?: Record<string, string[]>
  taxonomies?: Record<string, Record<string, TaxonomyEntry>>
}

export type ResolvedReferenceData = ReferenceData

export interface ProvideReferenceDataOptions {
  replaceApis?: boolean
}

export const AKARI_REFERENCE_DATA_KEY: InjectionKey<ComputedRef<ResolvedReferenceData>> =
  Symbol.for('akari:reference-data')

const EMPTY_REFERENCE_DATA: ResolvedReferenceData = {}

function mergeApiGroups(
  base?: ReferenceApiGroup[],
  override?: ReferenceApiGroup[],
): ReferenceApiGroup[] | undefined {
  if (!base && !override) return undefined
  if (!base) return override ? [...override] : undefined
  if (!override) return [...base]

  const merged = [...base]
  const indexByName = new Map<string, number>()
  for (let i = 0; i < merged.length; i += 1) {
    const group = merged[i]
    if (group) {
      indexByName.set(group.name, i)
    }
  }
  for (const group of override) {
    const existingIndex = indexByName.get(group.name)
    if (existingIndex !== undefined) {
      merged[existingIndex] = group
    } else {
      indexByName.set(group.name, merged.length)
      merged.push(group)
    }
  }
  return merged
}

export function provideReferenceData(
  data: ReferenceData | MaybeRefOrGetter<ReferenceData>,
  options?: ProvideReferenceDataOptions,
): ComputedRef<ResolvedReferenceData> {
  const parent = getCurrentInstance() ? inject(AKARI_REFERENCE_DATA_KEY, null) : null
  const resolved = computed<ResolvedReferenceData>(() => {
    const base = parent?.value ?? EMPTY_REFERENCE_DATA
    const input = toValue(data)
    const apis =
      input.apis !== undefined
        ? options?.replaceApis
          ? input.apis
          : mergeApiGroups(base.apis, input.apis)
        : base.apis
    return {
      commandPrefix: input.commandPrefix !== undefined ? input.commandPrefix : base.commandPrefix,
      schemas: input.schemas !== undefined ? { ...base.schemas, ...input.schemas } : base.schemas,
      cli: input.cli !== undefined ? { ...base.cli, ...input.cli } : base.cli,
      apis,
      capabilities:
        input.capabilities !== undefined
          ? { ...base.capabilities, ...input.capabilities }
          : base.capabilities,
      featureLabels:
        input.featureLabels !== undefined
          ? { ...base.featureLabels, ...input.featureLabels }
          : base.featureLabels,
      dependencies:
        input.dependencies !== undefined
          ? { ...base.dependencies, ...input.dependencies }
          : base.dependencies,
      taxonomies: mergeTaxonomies(base.taxonomies, input.taxonomies),
    }
  })
  provide(AKARI_REFERENCE_DATA_KEY, resolved)
  return resolved
}

export function useReferenceData(): ComputedRef<ResolvedReferenceData> {
  const injected = getCurrentInstance() ? inject(AKARI_REFERENCE_DATA_KEY, null) : null
  if (injected) {
    return injected
  }
  return computed<ResolvedReferenceData>(() => EMPTY_REFERENCE_DATA)
}

function mergeTaxonomies(
  base?: Record<string, Record<string, TaxonomyEntry>>,
  override?: Record<string, Record<string, TaxonomyEntry>>,
): Record<string, Record<string, TaxonomyEntry>> | undefined {
  if (!base && !override) return undefined
  const result: Record<string, Record<string, TaxonomyEntry>> = {}
  if (base) {
    for (const [group, entries] of Object.entries(base)) {
      result[group] = { ...entries }
    }
  }
  if (override) {
    for (const [group, entries] of Object.entries(override)) {
      result[group] = { ...(result[group] ?? {}), ...entries }
    }
  }
  return result
}

export function resolveTaxonomyEntry(
  taxonomies: Record<string, Record<string, TaxonomyEntry>> | undefined,
  taxonomy: string | undefined,
  key: string | undefined,
): TaxonomyEntry | undefined {
  if (!taxonomies || !taxonomy || !key) return undefined
  const group = Object.prototype.hasOwnProperty.call(taxonomies, taxonomy)
    ? taxonomies[taxonomy]
    : undefined
  if (!group) return undefined
  return Object.prototype.hasOwnProperty.call(group, key) ? group[key] : undefined
}

export function resolveEntityBadge(
  badge: EntityBadge,
  taxonomies?: Record<string, Record<string, TaxonomyEntry>>,
): ResolvedEntityBadge {
  const entry = resolveTaxonomyEntry(taxonomies, badge.taxonomy, badge.key)
  const rawLabel = entry?.label ?? badge.label ?? badge.key ?? ''
  const label = badge.prefix ? `${badge.prefix} ${rawLabel}`.trim() : rawLabel
  return {
    label,
    icon: badge.icon ?? entry?.icon,
    tone: badge.tone ?? entry?.tone ?? 'neutral',
    classKey: badge.key ?? badge.taxonomy,
  }
}

export type FieldHintKind = 'detail' | 'tip' | 'rule' | 'limit'

export interface FieldHint {
  label?: string
  kind?: FieldHintKind
  text: string
}

export type FieldHintInput = string | FieldHint

export function normalizeFieldHint(input?: FieldHintInput): FieldHint | undefined {
  if (!input) return undefined
  if (typeof input === 'string') {
    const text = input.trim()
    return text ? { kind: 'detail', text } : undefined
  }
  const text = input.text?.trim() ?? ''
  if (!text) return undefined
  return {
    label: input.label,
    kind: input.kind ?? 'detail',
    text,
  }
}
