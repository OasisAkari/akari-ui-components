import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  toValue,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue'
import { AKARI_REFERENCE_DATA_KEY } from '../core'

export type EntityBadgeTone = 'neutral' | 'primary' | 'secondary' | 'tertiary' | 'error'

export interface TaxonomyEntry {
  label: string
  icon?: string
  tone?: EntityBadgeTone
}

export interface EntityBadge {
  label?: string
  taxonomy?: string
  key?: string
  prefix?: string
  icon?: string
  tone?: EntityBadgeTone
}

export interface ResolvedEntityBadge {
  label: string
  icon?: string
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

const REFERENCE_DATA_KEY = AKARI_REFERENCE_DATA_KEY as InjectionKey<ComputedRef<ReferenceData>>

const EMPTY_REFERENCE_DATA: ReferenceData = {}

export function provideReferenceData(
  data: ReferenceData | MaybeRefOrGetter<ReferenceData>,
): ComputedRef<ReferenceData> {
  const parent = getCurrentInstance() ? inject(REFERENCE_DATA_KEY, null) : null
  const resolved = computed<ReferenceData>(() => {
    const base = parent?.value ?? EMPTY_REFERENCE_DATA
    const input = toValue(data)
    return {
      commandPrefix: input.commandPrefix !== undefined ? input.commandPrefix : base.commandPrefix,
      schemas: input.schemas !== undefined ? { ...base.schemas, ...input.schemas } : base.schemas,
      cli: input.cli !== undefined ? { ...base.cli, ...input.cli } : base.cli,
      apis: input.apis !== undefined ? input.apis : base.apis,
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
  provide(REFERENCE_DATA_KEY, resolved)
  return resolved
}

export function useReferenceData(): ComputedRef<ReferenceData> {
  const injected = getCurrentInstance() ? inject(REFERENCE_DATA_KEY, null) : null
  if (injected) {
    return injected
  }
  return computed<ReferenceData>(() => EMPTY_REFERENCE_DATA)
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
