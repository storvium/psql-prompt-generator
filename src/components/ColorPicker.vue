<script setup lang="ts">
import { computed, ref } from 'vue'
import { COLOR_CSS, COLOR_IDS, COLOR_LABELS, type ColorId } from '@/domain/colors'

const props = withDefaults(
  defineProps<{
    modelValue?: ColorId
    label: string
  }>(),
  { modelValue: undefined },
)

const emit = defineEmits<{
  'update:modelValue': [value: ColorId | undefined]
}>()

const details = ref<HTMLDetailsElement | null>(null)
const currentLabel = computed(() => (props.modelValue ? COLOR_LABELS[props.modelValue] : 'Default'))
const currentColor = computed(() =>
  props.modelValue ? COLOR_CSS[props.modelValue] : 'transparent',
)

function choose(value: ColorId | undefined) {
  emit('update:modelValue', value)
  if (details.value) details.value.open = false
}
</script>

<template>
  <details ref="details" class="color-picker">
    <summary class="color-trigger" :aria-label="`${label}: ${currentLabel}`">
      <span class="swatch" :class="{ empty: !modelValue }" :style="{ background: currentColor }" />
      <span class="trigger-label">{{ label }}</span>
      <span class="trigger-value">{{ currentLabel }}</span>
      <span class="chevron" aria-hidden="true">▾</span>
    </summary>
    <div class="color-menu" role="listbox" :aria-label="label">
      <button
        type="button"
        role="option"
        class="color-option default-option"
        :aria-selected="!modelValue"
        :class="{ selected: !modelValue }"
        @click="choose(undefined)"
      >
        <span class="swatch empty" />
        <span>Default</span>
      </button>
      <button
        v-for="color in COLOR_IDS"
        :key="color"
        type="button"
        role="option"
        class="color-option"
        :aria-selected="modelValue === color"
        :class="{ selected: modelValue === color }"
        @click="choose(color)"
      >
        <span class="swatch" :style="{ background: COLOR_CSS[color] }" />
        <span>{{ COLOR_LABELS[color] }}</span>
      </button>
    </div>
  </details>
</template>

<style scoped>
.color-picker {
  position: relative;
  min-width: 0;
}

.color-trigger {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2rem;
  padding: 0.3rem 0.42rem;
  border: 1px solid var(--border);
  border-radius: 2px;
  background: var(--input-bg);
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.color-trigger::-webkit-details-marker {
  display: none;
}

.color-trigger:hover {
  border-color: var(--border-strong);
}

.color-picker[open] .color-trigger {
  border-color: var(--accent);
}

.swatch {
  display: inline-block;
  width: 0.9rem;
  height: 0.9rem;
  flex: 0 0 auto;
  border: 1px solid rgba(0, 0, 0, 0.18);
  border-radius: 50%;
}

.swatch.empty {
  background:
    linear-gradient(45deg, transparent 46%, var(--faint) 47%, var(--faint) 53%, transparent 54%),
    var(--panel-3);
}

.trigger-label {
  font-size: 0.75rem;
  color: var(--text-soft);
  white-space: nowrap;
}

.trigger-value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--faint);
  font-size: 0.71rem;
}

.chevron {
  margin-left: auto;
  color: var(--faint);
  font-size: 0.65rem;
}

.color-menu {
  position: absolute;
  z-index: 40;
  top: calc(100% + 3px);
  left: 0;
  width: min(13.5rem, 78vw);
  max-height: 16rem;
  overflow: auto;
  padding: 0.25rem;
  border: 1px solid var(--border-strong);
  border-radius: 3px;
  background: var(--panel);
  box-shadow: var(--shadow);
}

.color-picker + .color-picker .color-menu {
  left: auto;
  right: 0;
}

.color-option {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  width: 100%;
  padding: 0.3rem 0.38rem;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--text-soft);
  font-size: 0.76rem;
  text-align: left;
}

.color-option:hover,
.color-option.selected {
  background: var(--accent-soft);
  color: var(--text);
}

.color-option.selected {
  font-weight: 700;
}

.default-option {
  margin-bottom: 0.15rem;
  border-bottom: 1px solid var(--border);
  border-radius: 2px 2px 0 0;
}
</style>
