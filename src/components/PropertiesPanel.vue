<script setup lang="ts">
import { computed } from 'vue'
import ColorPicker from './ColorPicker.vue'
import { useConfigStore } from '@/store/config'
import { createCompositionGate, type CompositionGate } from '@/lib/compositionGate'
import { escapeMeta } from '@/domain/escapes'
import type { ColorId, Style } from '@/domain/colors'
import type { PromptElement } from '@/domain/model'

const store = useConfigStore()
const element = computed<PromptElement | null>(() => store.selectedElement)
const meta = computed(() => (element.value?.escape ? escapeMeta(element.value.escape) : null))
const warnings = computed(() =>
  element.value ? store.warningsForElement(store.currentPrompt, element.value.id) : [],
)

const title = computed(() => {
  if (!element.value) return ''
  if (element.value.kind === 'text') return 'Text'
  if (element.value.kind === 'newline') return 'New line'
  return meta.value?.label ?? 'Escape'
})

const inputValue = computed(() => element.value?.value ?? '')

function commitValue(value: string) {
  if (!element.value) return
  const sanitized =
    element.value.escape === 'octal' ? value.replace(/[^0-7]/g, '').slice(0, 3) : value
  store.updateElement(element.value.id, { value: sanitized })
}

const textGate = createCompositionGate(commitValue)
const valueGate = createCompositionGate(commitValue)

function onInput(gate: CompositionGate, event: Event) {
  const target = event.target as HTMLInputElement | HTMLTextAreaElement
  if (gate.isComposing) return
  gate.input(target.value)
  target.value = inputValue.value
}

function onCompositionEnd(gate: CompositionGate, event: Event) {
  const target = event.target as HTMLInputElement | HTMLTextAreaElement
  gate.end(target.value)
  target.value = inputValue.value
}

const fg = computed({
  get: () => element.value?.style?.fg,
  set: (value: ColorId | undefined) => updateStyle('fg', value),
})
const bg = computed({
  get: () => element.value?.style?.bg,
  set: (value: ColorId | undefined) => updateStyle('bg', value),
})
const bold = computed(() => Boolean(element.value?.style?.bold))

function updateStyle(key: 'fg' | 'bg', value: ColorId | undefined) {
  if (!element.value) return
  const next: Style = { ...element.value.style }
  if (value) next[key] = value
  else delete next[key]
  store.setElementStyle(element.value.id, Object.keys(next).length > 0 ? next : undefined)
}

function toggleBold() {
  if (!element.value) return
  const next: Style = { ...element.value.style }
  if (next.bold) delete next.bold
  else next.bold = true
  store.setElementStyle(element.value.id, Object.keys(next).length > 0 ? next : undefined)
}

function onRemove() {
  if (element.value) store.removeElement(element.value.id)
}
</script>

<template>
  <section class="properties" aria-labelledby="properties-heading">
    <h2 id="properties-heading">Properties</h2>

    <div v-if="!element" class="empty-properties">
      <div class="empty-icon" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M17 9h14m-7-1v12m0 0 5-5m-5 5-5-5M10 31v6h28v-6M10 27l-3 8m31-8 3 8"
          />
        </svg>
      </div>
      <p>You have not selected an element.</p>
      <p class="muted">Click on an element in your prompt to change its properties.</p>
    </div>

    <div v-else class="properties-body">
      <div class="selected-head">
        <span class="selected-title">{{ title }}</span>
        <code v-if="meta" class="syntax">{{ meta.syntax }}</code>
      </div>
      <p v-if="meta" class="description">{{ meta.description }}</p>

      <div v-if="element.kind === 'text'" class="group">
        <h3>Text</h3>
        <textarea
          :value="inputValue"
          rows="2"
          spellcheck="false"
          placeholder="Literal text"
          @input="onInput(textGate, $event)"
          @compositionstart="textGate.start()"
          @compositionend="onCompositionEnd(textGate, $event)"
          @blur="store.breakHistoryCoalescing()"
        />
      </div>

      <div v-else-if="element.kind === 'newline'" class="group">
        <h3>New line</h3>
        <p class="detail">Exports as <code>\n</code> inside the <code>\set</code> value.</p>
      </div>

      <div
        v-else-if="
          element.escape === 'variable' ||
          element.escape === 'command' ||
          element.escape === 'octal'
        "
        class="group"
      >
        <h3>
          {{
            element.escape === 'variable'
              ? 'Variable'
              : element.escape === 'command'
                ? 'Command'
                : 'Octal code'
          }}
        </h3>
        <input
          :value="inputValue"
          :placeholder="
            element.escape === 'variable'
              ? 'VERSION_NAME'
              : element.escape === 'command'
                ? 'date +%H:%M'
                : '033'
          "
          spellcheck="false"
          @input="onInput(valueGate, $event)"
          @compositionstart="valueGate.start()"
          @compositionend="onCompositionEnd(valueGate, $event)"
          @blur="store.breakHistoryCoalescing()"
        />
      </div>

      <div v-if="element.kind !== 'newline'" class="group">
        <h3>Colors</h3>
        <div class="style-grid">
          <ColorPicker v-model="fg" label="Foreground" />
          <ColorPicker v-model="bg" label="Background" />
        </div>
      </div>

      <div v-if="element.kind !== 'newline'" class="group">
        <h3>Display</h3>
        <label class="checkbox">
          <input :checked="bold" type="checkbox" @change="toggleBold" />
          Bold
        </label>
      </div>

      <div v-if="warnings.length > 0" class="warnings">
        <div v-for="(warning, index) in warnings" :key="index" :class="warning.severity">
          <span>{{ warning.severity === 'warning' ? '!' : 'i' }}</span>
          <p>{{ warning.message }}</p>
        </div>
      </div>

      <div class="group actions">
        <h3>Actions</h3>
        <button type="button" class="delete-button" @click="onRemove">Delete element</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
h2 {
  margin: 0 0 1.1rem;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.empty-properties {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 1.2rem 0;
  color: var(--text-soft);
  text-align: center;
}

.empty-properties p {
  margin: 0.18rem 0;
  font-size: 0.82rem;
}

.empty-icon {
  color: var(--faint);
  margin-bottom: 0.35rem;
}

.empty-icon svg {
  width: 2.8rem;
  height: 2.8rem;
}

.properties-body {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.selected-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.selected-title {
  font-size: 0.92rem;
  font-weight: 700;
}

.syntax {
  color: var(--accent-text);
  font-size: 0.75rem;
}

.description {
  margin: -0.55rem 0 0;
  color: var(--muted);
  font-size: 0.76rem;
  line-height: 1.45;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

h3 {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 700;
}

input:not([type='checkbox']),
textarea {
  width: 100%;
  padding: 0.4rem 0.45rem;
  border: 1px solid var(--border);
  border-radius: 2px;
  background: var(--input-bg);
  color: var(--text);
  font-size: 0.8rem;
  outline: none;
}

textarea {
  min-height: 4rem;
  resize: vertical;
  font-family: var(--font-mono);
}

input:not([type='checkbox']):focus,
textarea:focus {
  border-color: var(--accent-text);
}

.style-grid {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.checkbox {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--text-soft);
  font-size: 0.8rem;
  cursor: pointer;
}

.checkbox input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--accent-text);
}

.detail {
  margin: 0;
  color: var(--muted);
  font-size: 0.75rem;
}

.detail code {
  color: var(--text-soft);
}

.warnings {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.warnings > div {
  display: flex;
  gap: 0.4rem;
  color: var(--muted);
  font-size: 0.73rem;
  line-height: 1.45;
}

.warnings > div > span {
  display: grid;
  place-items: center;
  width: 1rem;
  height: 1rem;
  flex: 0 0 auto;
  margin-top: 0.05rem;
  border-radius: 50%;
  background: var(--yellow);
  color: #1f1f1f;
  font-size: 0.62rem;
  font-weight: 800;
}

.warnings > div.info > span {
  background: var(--blue);
  color: #fff;
}

.warnings p {
  margin: 0;
}

.actions {
  padding-top: 0.2rem;
}

.delete-button {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--danger);
  font-size: 0.78rem;
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
