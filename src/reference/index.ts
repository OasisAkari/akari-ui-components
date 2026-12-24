export {
  default as AliasBar,
  type AliasBarProps,
  type AliasBarType,
} from './AliasBar.vue'
export { default as FactLine, type FactLineProps, type FactLineType } from './FactLine.vue'
export {
  default as InlineTagList,
  type InlineTagListProps,
  type InlineTagListType,
} from './InlineTagList.vue'
export { default as EntityMeta, type EntityMetaProps, type EntityMetaType } from './EntityMeta.vue'
export {
  default as CommandSpec,
  type CommandSpecOption,
  type CommandSpecProps,
  type CommandSpecSyntax,
  type CommandSpecType,
} from './CommandSpec.vue'
export {
  default as CliOptionsTable,
  type CliOptionsTableProps,
  type CliOptionsTableType,
} from './CliOptionsTable.vue'
export {
  default as ConfigSchemaTable,
  type ConfigSchemaTableProps,
  type ConfigSchemaTableType,
} from './ConfigSchemaTable.vue'
export {
  default as CapabilityMatrix,
  type CapabilityMatrixProps,
  type CapabilityMatrixSurface,
  type CapabilityMatrixType,
} from './CapabilityMatrix.vue'
export {
  default as ApiCatalog,
  type ApiCatalogProps,
  type ApiCatalogSurface,
  type ApiCatalogType,
} from './ApiCatalog.vue'
export {
  default as DependencyList,
  type DependencyListProps,
  type DependencyListType,
} from './DependencyList.vue'

export {
  AKARI_REFERENCE_DATA_KEY,
  normalizeFieldHint,
  provideReferenceData,
  resolveEntityBadge,
  resolveTaxonomyEntry,
  useReferenceData,
  type EntityBadge,
  type EntityBadgeTone,
  type EntityMetaItem,
  type FieldHint,
  type FieldHintInput,
  type FieldHintKind,
  type ProvideReferenceDataOptions,
  type ReferenceApiEntry,
  type ReferenceApiEntryKind,
  type ReferenceApiGroup,
  type ReferenceApiMethod,
  type ReferenceApiParameter,
  type ReferenceCapabilityTarget,
  type ReferenceCliArgument,
  type ReferenceCliCommand,
  type ReferenceCliOption,
  type ReferenceConfigField,
  type ReferenceConfigSchema,
  type ReferenceData,
  type ResolvedEntityBadge,
  type ResolvedReferenceData,
  type TaxonomyEntry,
} from './context'

export {
  aliasNames,
  formatFactSegments,
  optionFlagTokens,
  paramDocs,
  templateSegments,
  usageSegments,
  type FactSegment,
  type ParamDoc,
  type ParamSpec,
  type UsageSegment,
} from './commandParser'

export { REFERENCE_LOCALES, type ReferenceMessages } from './i18n'
