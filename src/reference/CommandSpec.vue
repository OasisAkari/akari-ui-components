<script lang="ts">
import type { ParamSpec } from './commandParser'
import type { EntityBadge } from './context'

export type CommandSpecSyntax = 'cli' | 'prefix' | 'pattern'
export type CommandSpecType = 'card' | 'inline' | 'luminous'

export interface CommandSpecOption {
  flag: string
  description: string
}

export interface CommandSpecProps {
  usage: string | string[]
  prefix?: string
  syntax?: CommandSpecSyntax
  type?: CommandSpecType
  kind?: string
  badges?: EntityBadge[]
  aliases?: string[]
  params?: ParamSpec
  options?: CommandSpecOption[]
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/terminal'

import { computed, getCurrentInstance, inject, ref, useSlots } from 'vue'
import { AKARI_UI_VARIANTS_KEY, useComponentI18n, useUiContext, useUiVariant } from '../core'
import AliasBar from './AliasBar.vue'
import {
  optionFlagTokens,
  paramDocs,
  usageSegments,
  type UsageSegment,
} from './commandParser'
import {
  resolveEntityBadge,
  resolveTaxonomyEntry,
  useReferenceData,
  type ResolvedEntityBadge,
} from './context'
import { REFERENCE_LOCALES } from './i18n'

const props = withDefaults(defineProps<CommandSpecProps>(), {
  aliases: () => [],
  options: () => [],
  params: () => [],
})

const variant = useUiVariant(
  'CommandSpec',
  props,
  { type: 'card' as CommandSpecType },
  { type: ['card', 'inline', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)
const uiContext = useUiContext()
const presetVariants = getCurrentInstance() ? inject(AKARI_UI_VARIANTS_KEY, null) : null
const refData = useReferenceData()

const resolvedType = computed<CommandSpecType>(() => variant.value.type)

const ALLOWED_SYNTAX: readonly CommandSpecSyntax[] = ['cli', 'prefix', 'pattern']

function isValidSyntax(value: unknown): value is CommandSpecSyntax {
  return typeof value === 'string' && ALLOWED_SYNTAX.includes(value as CommandSpecSyntax)
}

const effectiveSyntax = computed<CommandSpecSyntax>(() => {
  if (isValidSyntax(props.syntax)) {
    return props.syntax
  }
  if (props.prefix) {
    return 'prefix'
  }
  const pageSyntax = uiContext.value.pageVariants.CommandSpec?.syntax
  if (isValidSyntax(pageSyntax)) {
    return pageSyntax
  }
  const presetSyntax = presetVariants?.value.CommandSpec?.syntax
  if (isValidSyntax(presetSyntax)) {
    return presetSyntax
  }
  return refData.value.commandPrefix ? 'prefix' : 'cli'
})

const usages = computed<string[]>(() => (Array.isArray(props.usage) ? props.usage : [props.usage]))

const effectivePrefix = computed<string>(() => {
  if (effectiveSyntax.value !== 'prefix') {
    return ''
  }
  return props.prefix !== undefined ? props.prefix : (refData.value.commandPrefix ?? '')
})

const prefixedUsages = computed<string[]>(() =>
  usages.value.map((line) => `${effectivePrefix.value}${line}`),
)

const parsedUsages = computed(() => prefixedUsages.value.map((line) => usageSegments(line)))

const params = computed(() => paramDocs(usages.value, props.params))

const documentedParams = computed(() => params.value.filter((param) => param.description))

const paramByName = computed(() => new Map(params.value.map((param) => [param.name, param])))

const optionByFlag = computed(() => {
  const map = new Map<string, CommandSpecOption>()
  for (const option of props.options) {
    for (const token of optionFlagTokens(option.flag)) {
      if (!map.has(token)) {
        map.set(token, option)
      }
    }
  }
  return map
})

const hasParams = computed(() =>
  parsedUsages.value.some((line) => line.some((segment) => segment.kind === 'param')),
)

const stackUsages = computed(
  () =>
    parsedUsages.value.length > 1 &&
    parsedUsages.value.some((line) => !line.some((segment) => segment.kind === 'param')),
)

const hasOptional = computed(() =>
  parsedUsages.value.some((line) =>
    line.some((segment) => segment.kind === 'param' && !segment.required),
  ),
)

const resolvedBadges = computed<ResolvedEntityBadge[]>(() => {
  const list: ResolvedEntityBadge[] = []
  if (props.kind) {
    const entry = resolveTaxonomyEntry(refData.value.taxonomies, 'kind', props.kind)
    list.push({
      label: entry?.label ?? props.kind,
      icon: entry?.icon ?? 'terminal',
      tone: entry?.tone ?? 'primary',
      classKey: props.kind,
    })
  }
  for (const badge of props.badges ?? []) {
    const resolved = resolveEntityBadge(badge, refData.value.taxonomies)
    if (resolved.label) {
      list.push(resolved)
    }
  }
  return list
})

const active = ref('')

function isInteractive(
  segment: UsageSegment,
): segment is Exclude<UsageSegment, { kind: 'text' }> {
  return segment.kind === 'param' || segment.kind === 'option'
}

function segmentKey(segment: Exclude<UsageSegment, { kind: 'text' }>): string {
  return `${segment.kind}:${segment.name}`
}

function segmentDescription(segment: Exclude<UsageSegment, { kind: 'text' }>): string {
  if (segment.kind === 'param') {
    return paramByName.value.get(segment.name)?.description ?? ''
  }
  return optionByFlag.value.get(segment.name)?.description ?? ''
}

function segmentMeta(segment: Exclude<UsageSegment, { kind: 'text' }>): string {
  if (segment.kind === 'param') {
    return segment.required ? t('paramRequired') : t('paramOptional')
  }
  return segment.required ? t('optionRequired') : t('optionOptional')
}

function ariaLabel(segment: UsageSegment): string {
  if (!isInteractive(segment)) return ''
  const description = segmentDescription(segment)
  const meta = segmentMeta(segment)
  if (description) {
    return t('ariaParamWithDesc', { name: segment.name, description, meta })
  }
  return t('ariaParamWithoutDesc', { name: segment.name, meta })
}

function segmentClass(segment: UsageSegment): Record<string, boolean> {
  const interactive = isInteractive(segment)
  return {
    'akari-command-spec__param': interactive,
    'akari-command-spec__option': segment.kind === 'option',
    'is-active': interactive && active.value === segmentKey(segment),
  }
}

const slots = useSlots()
const hasSlot = computed(() => Boolean(slots.default))
</script>

<template>
  <section
    class="akari-command-spec"
    :class="`akari-command-spec--${resolvedType}`"
    data-akari-block="flow"
    :data-syntax="effectiveSyntax"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-surface="resolvedType === 'luminous' ? 'quiet' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
  >
    <p v-if="resolvedBadges.length" class="akari-command-spec__meta">
      <span
        v-for="(badge, idx) in resolvedBadges"
        :key="`${badge.label}-${idx}`"
        class="akari-command-spec__badge"
        :class="[
          `akari-command-spec__badge--tone-${badge.tone}`,
          badge.classKey ? `akari-command-spec__badge--${badge.classKey}` : '',
        ]"
      >
        <slot name="badge-icon" :badge="badge">
          <component
            v-if="badge.icon && typeof badge.icon !== 'string'"
            :is="badge.icon"
            class="akari-command-spec__badge-icon"
            aria-hidden="true"
          />
          <m3e-icon
            v-else-if="typeof badge.icon === 'string' && badge.icon"
            class="akari-command-spec__badge-icon"
            :name.attr="badge.icon"
            aria-hidden="true"
          ></m3e-icon>
        </slot>
        <span>{{ badge.label }}</span>
      </span>
    </p>

    <AliasBar
      v-if="props.aliases.length"
      :names="props.aliases"
      class="akari-command-spec__aliases"
    />

    <p
      class="akari-command-spec__usage"
      :class="{ 'akari-command-spec__usage--stacked': stackUsages }"
    >
      <span class="akari-command-spec__label">
        <m3e-icon class="akari-command-spec__icon" name="terminal" aria-hidden="true"></m3e-icon>
        <span>{{ t('usageLabel') }}</span>
      </span>
      <span class="akari-command-spec__lines">
        <code
          v-for="(line, lineIndex) in parsedUsages"
          :key="lineIndex"
          class="akari-command-spec__line"
        >
          <span
            v-for="(segment, segmentIndex) in line"
            :key="segmentIndex"
            :class="segmentClass(segment)"
            :tabindex="isInteractive(segment) ? 0 : undefined"
            :aria-label="isInteractive(segment) ? ariaLabel(segment) : undefined"
            @mouseenter="isInteractive(segment) && (active = segmentKey(segment))"
            @mouseleave="isInteractive(segment) && (active = '')"
            @focus="isInteractive(segment) && (active = segmentKey(segment))"
            @blur="isInteractive(segment) && (active = '')"
            >{{ segment.text
            }}<span
              v-if="isInteractive(segment)"
              class="akari-command-spec__tip"
              role="tooltip"
              :aria-hidden="active !== segmentKey(segment)"
              ><span
                v-if="segmentDescription(segment)"
                class="akari-command-spec__tip-desc"
                >{{ segmentDescription(segment) }}</span
              ><span class="akari-command-spec__tip-meta">{{
                segmentMeta(segment)
              }}</span></span
            ></span
          >
        </code>
      </span>
    </p>

    <ul v-if="documentedParams.length" class="akari-command-spec__params">
      <li v-for="param in documentedParams" :key="param.name">
        <code class="akari-command-spec__code">{{ param.symbol }}</code>
        <span class="akari-command-spec__param-desc">{{ param.description }}</span>
        <span class="akari-command-spec__param-flag">{{
          param.required ? t('paramRequired') : t('paramOptional')
        }}</span>
      </li>
    </ul>

    <p v-if="hasParams" class="akari-command-spec__syntax">
      {{ hasOptional ? t('syntaxRequiredAndOptional') : t('syntaxRequiredOnly') }}
    </p>

    <ul v-if="props.options.length" class="akari-command-spec__options">
      <li v-for="option in props.options" :key="option.flag">
        <code class="akari-command-spec__code">{{ option.flag }}</code>
        <span>{{ option.description }}</span>
      </li>
    </ul>

    <div v-if="hasSlot" class="akari-command-spec__slot">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.akari-command-spec {
  margin: var(--akari-ui-command-spec-margin, 8px 0 16px);
  color: var(--md-sys-color-on-surface, #1d1b20);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    padding var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-command-spec--card {
  padding: var(--akari-ui-command-spec-padding, 12px 16px);
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--akari-ui-command-spec-radius, var(--md-sys-shape-corner-large, 20px));
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-command-spec--card {
  border-color: var(--md-sys-color-outline-variant, #49454f);
  background: var(--md-sys-color-surface-container-low, #1d1b20);
}

.akari-command-spec--inline {
  padding: 0;
  border: none;
  background: transparent;
}

.akari-command-spec--luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--akari-ui-command-spec-radius, var(--md-sys-shape-corner-large, 20px));
  padding: var(--akari-ui-command-spec-padding, 14px 18px);
  border: none;
  border-radius: var(--akari-ui-command-spec-radius, var(--md-sys-shape-corner-large, 20px));
  background: transparent;
}

.akari-command-spec--luminous > * {
  position: relative;
  z-index: 1;
}

.akari-command-spec--luminous .akari-command-spec__badge {
  border-color: transparent;
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 55%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-command-spec--luminous .akari-command-spec__badge {
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, transparent);
}

.akari-command-spec__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 0 0 8px;
}

.akari-command-spec__badge {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 1px 8px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--md-sys-color-surface-container, #f3edf7);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.75rem;
  line-height: 1.65;
  white-space: nowrap;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1.00));
}

.akari-command-spec__badge-icon {
  --m3e-icon-size: 14px;
  opacity: 0.9;
}

.akari-command-spec__badge--tone-primary {
  border-color: color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 35%, transparent);
  background: var(--md-sys-color-primary-container, #eaddff);
  color: var(--md-sys-color-on-primary-container, #21005d);
}

.akari-command-spec__badge--tone-secondary {
  border-color: color-mix(in oklab, var(--md-sys-color-secondary, #625b71) 35%, transparent);
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.akari-command-spec__badge--tone-tertiary {
  border-color: color-mix(in oklab, var(--md-sys-color-tertiary, #7d5260) 35%, transparent);
  background: var(--md-sys-color-tertiary-container, #ffd8e4);
  color: var(--md-sys-color-on-tertiary-container, #31111d);
}

.akari-command-spec__badge--tone-error {
  border-color: color-mix(in oklab, var(--md-sys-color-error, #b3261e) 35%, transparent);
  background: var(--md-sys-color-error-container, #f9dedc);
  color: var(--md-sys-color-on-error-container, #410e0b);
}

.akari-command-spec__aliases {
  margin-block: 0 8px;
  font-size: 0.8125rem;
  line-height: 1.5;
}

.akari-command-spec__usage {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin: 0 0 8px;
}

.akari-command-spec__usage--stacked {
  align-items: flex-start;
}

.akari-command-spec__lines {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.akari-command-spec__usage--stacked .akari-command-spec__lines {
  flex-direction: column;
  align-items: flex-start;
}

.akari-command-spec__label {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding-block: 2px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.8125rem;
  line-height: 1.5;
}

.akari-command-spec__icon {
  --m3e-icon-size: 14px;
  opacity: 0.85;
}

.akari-command-spec__line {
  padding: 2px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background: var(--md-sys-color-surface-container-highest, #e6e0e9);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
  line-height: 1.55;
}

.akari-command-spec__param {
  position: relative;
  border-radius: 4px;
  cursor: help;
  text-decoration: underline dotted color-mix(in oklab, currentColor 45%, transparent);
  text-underline-offset: 3px;
  transition: background-color
    var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.akari-command-spec__param:hover,
.akari-command-spec__param:focus-visible,
.akari-command-spec__param.is-active {
  background: color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 22%, transparent);
  outline: none;
}

.akari-command-spec__tip {
  position: absolute;
  inset-block-start: calc(100% + 8px);
  inset-inline-start: 0;
  z-index: var(--akari-ui-z-popover, 30);
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-inline-size: 120px;
  inline-size: max-content;
  max-inline-size: 260px;
  padding: 8px 10px;
  border-radius: var(--md-sys-shape-corner-small, 8px);
  background: var(--md-sys-color-surface-container-highest, #e6e0e9);
  box-shadow:
    0 2px 8px rgb(0 0 0 / 0.18),
    0 8px 24px rgb(0 0 0 / 0.12);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-sans, inherit);
  font-size: 0.75rem;
  line-height: 1.5;
  text-align: start;
  text-decoration: none;
  white-space: normal;
  opacity: 0;
  visibility: hidden;
  transform-origin: top left;
  transform: translateY(-4px) scale(0.96);
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    visibility 0s linear var(--md-sys-motion-duration-short-4, 200ms);
}

:is([dir='rtl'], :dir(rtl)) .akari-command-spec__tip {
  transform-origin: top right;
}

.akari-command-spec__param:hover .akari-command-spec__tip,
.akari-command-spec__param:focus-visible .akari-command-spec__tip,
.akari-command-spec__param.is-active .akari-command-spec__tip {
  opacity: 1;
  visibility: visible;
  transform: translateY(0) scale(1);
  transition-delay: 0s;
}

.akari-command-spec__tip-desc {
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-command-spec__tip-meta {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.6875rem;
}

.akari-command-spec__params,
.akari-command-spec__options {
  margin: 0 0 8px;
  padding-inline-start: 20px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.875rem;
}

.akari-command-spec__params li,
.akari-command-spec__options li {
  margin-block: 2px;
}

.akari-command-spec__options li {
  display: list-item;
}

.akari-command-spec__options li > code {
  margin-inline-end: 6px;
}

.akari-command-spec__code {
  padding: 1px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.85em;
}

.akari-command-spec__param-desc {
  margin-inline: 6px;
}

.akari-command-spec__param-flag {
  padding: 0 6px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.6875rem;
  line-height: 1.45;
}

.akari-command-spec__syntax {
  margin: 0 0 8px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.75rem;
  line-height: 1.5;
}

.akari-command-spec__slot {
  min-inline-size: 0;
}

@media (max-width: 640px) {
  .akari-command-spec__tip {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-command-spec,
  .akari-command-spec__badge,
  .akari-command-spec__param,
  .akari-command-spec__tip {
    transition: none;
  }
}
</style>
