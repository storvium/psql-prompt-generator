<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ColorPicker from './ColorPicker.vue'
import { useConfigStore } from '@/store/config'
import {
  escapeAvailableInPrompt,
  escapeMeta,
  defaultValueForEscape,
  type EscapeMeta,
} from '@/domain/escapes'
import { createElement, type EscapeCode, type PromptElement } from '@/domain/model'
import type { Style } from '@/domain/colors'
import type { ColorId } from '@/domain/colors'

const store = useConfigStore()
const fg = ref<ColorId | undefined>(undefined)
const bg = ref<ColorId | undefined>(undefined)
const bold = ref(false)

const groups: { codes: EscapeCode[] }[] = [
  {
    codes: [
      'user',
      'hostShort',
      'hostFull',
      'port',
      'database',
      'databaseTilde',
      'superuser',
      'pid',
      'service',
    ],
  },
  { codes: ['r', 'txnStatus', 'lineNumber'] },
  { codes: ['searchPath', 'primaryStandby', 'pipeline', 'width', 'percent'] },
  { codes: ['variable', 'command'] },
]

const draftStyle = computed<Style | undefined>(() => {
  const style: Style = {}
  if (fg.value) style.fg = fg.value
  if (bg.value) style.bg = bg.value
  if (bold.value) style.bold = true
  return Object.keys(style).length > 0 ? style : undefined
})

const styleSummary = computed(() => {
  if (!draftStyle.value) return 'none'
  const parts: string[] = []
  if (draftStyle.value.bold) parts.push('bold')
  if (draftStyle.value.fg) parts.push(draftStyle.value.fg)
  if (draftStyle.value.bg) parts.push(`bg ${draftStyle.value.bg}`)
  return parts.join(', ')
})

const notice = ref('')
const symbols = ['@', ':', '/', '-', '.', '>'] as const

watch(
  () => `${store.currentPrompt}-${store.context.psqlVersion}`,
  () => {
    notice.value = ''
  },
)

function metaByCode(code: EscapeCode): EscapeMeta {
  return escapeMeta(code)
}

function availability(meta: EscapeMeta): { supported: boolean; reason: string } {
  const supported = escapeAvailableInPrompt(
    meta.code,
    store.currentPrompt,
    store.context.psqlVersion,
  )
  if (supported) return { supported: true, reason: '' }
  if (meta.promptOnly && meta.promptOnly !== store.currentPrompt) {
    return {
      supported: false,
      reason: `Only available in ${meta.promptOnly.replace('prompt', 'PROMPT')}`,
    }
  }
  return { supported: false, reason: `Requires psql ${meta.minPsqlVersion}+` }
}

function escapeTemplate(code: EscapeCode): PromptElement {
  return createElement('escape', defaultValueForEscape(code), {
    escape: code,
    style: draftStyle.value,
  })
}

function addEscape(code: EscapeCode) {
  notice.value = ''
  store.addElement(escapeTemplate(code))
}

function onEscapeClick(meta: EscapeMeta) {
  const state = availability(meta)
  if (!state.supported) {
    notice.value = `${meta.label}: ${state.reason}.`
    return
  }
  addEscape(meta.code)
}

function addText() {
  store.addElement(createElement('text', 'text', { style: draftStyle.value }))
}

function addSpace() {
  store.addElement(createElement('text', ' ', { style: draftStyle.value }))
}

function addSymbol(symbol: string) {
  store.addElement(createElement('text', symbol, { style: draftStyle.value }))
}

function addNewline() {
  store.addElement(createElement('newline', '', { style: draftStyle.value }))
}

function onDragStart(event: DragEvent, element: PromptElement) {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('application/x-psql-element', JSON.stringify(element))
}

function resetStyle() {
  fg.value = undefined
  bg.value = undefined
  bold.value = false
}
</script>

<template>
  <section class="palette" aria-labelledby="palette-heading">
    <h2 id="palette-heading">Prompt Elements</h2>

    <p v-if="notice" class="palette-notice" role="status">{{ notice }}</p>

    <div class="chip-row">
      <button type="button" class="chip" title="Literal text" @click="addText">Text</button>
      <button type="button" class="chip" title="A single space" @click="addSpace">Space</button>
      <button type="button" class="chip" title="Line break (\\n)" @click="addNewline">
        Newline
      </button>
    </div>
    <div class="chip-row symbol-row">
      <button
        v-for="symbol in symbols"
        :key="symbol"
        type="button"
        class="chip symbol-chip"
        :title="`Literal ${symbol}`"
        @click="addSymbol(symbol)"
      >
        {{ symbol }}
      </button>
    </div>

    <template v-for="(group, groupIndex) in groups" :key="groupIndex">
      <div class="separator" aria-hidden="true" />
      <div class="chip-row">
        <button
          v-for="meta in group.codes.map(metaByCode)"
          :key="meta.code"
          type="button"
          class="chip"
          :class="{ disabled: !availability(meta).supported }"
          :data-gated="!availability(meta).supported"
          :draggable="availability(meta).supported"
          :title="
            availability(meta).supported
              ? `${meta.syntax} — ${meta.description} Example: ${meta.example}`
              : `${availability(meta).reason}. Click for details.`
          "
          @click="onEscapeClick(meta)"
          @dragstart="onDragStart($event, escapeTemplate(meta.code))"
        >
          {{ meta.label }}<span v-if="meta.promptOnly" class="chip-note">P2</span>
        </button>
      </div>
    </template>

    <details class="advanced-elements">
      <summary>Advanced</summary>
      <div class="chip-row">
        <button
          type="button"
          class="chip"
          :title="escapeMeta('octal').description"
          @click="onEscapeClick(escapeMeta('octal'))"
        >
          Octal character
        </button>
      </div>
      <p class="advanced-note">
        Manual control characters by octal code. <code>%033</code> is ESC; normal colors are easier
        with the color controls.
      </p>
    </details>

    <details class="new-style">
      <summary>
        New element style: <span>{{ styleSummary }}</span>
      </summary>
      <div class="style-controls">
        <div class="style-grid">
          <ColorPicker v-model="fg" label="Foreground" />
          <ColorPicker v-model="bg" label="Background" />
        </div>
        <div class="style-actions">
          <button
            type="button"
            class="mini-toggle"
            :class="{ active: bold }"
            :aria-pressed="bold"
            @click="bold = !bold"
          >
            Bold
          </button>
          <button type="button" class="mini-link" @click="resetStyle">Reset</button>
        </div>
      </div>
    </details>
  </section>
</template>

<style scoped>
.palette {
  min-width: 0;
}

h2 {
  margin: 0 0 1rem;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.28rem;
}

.chip {
  padding: 0.3rem 0.5rem;
  border: 1px solid transparent;
  border-radius: 2px;
  background: var(--chip-bg);
  color: var(--chip-text);
  font-size: 0.8rem;
  font-weight: 500;
  line-height: 1.25;
  white-space: nowrap;
  transition:
    background 0.12s ease,
    color 0.12s ease;
}

.chip:hover:not(:disabled) {
  background: var(--accent);
  color: var(--accent-contrast);
}

.chip:active:not(:disabled) {
  transform: translateY(1px);
}

.chip.disabled {
  opacity: 0.38;
  cursor: help;
}

.chip-note {
  margin-left: 0.22rem;
  padding: 0 0.2rem;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.16);
  font-size: 0.58rem;
  font-weight: 700;
  vertical-align: 0.08em;
}

.palette-notice {
  margin: 0 0 0.8rem;
  padding: 0.45rem 0.55rem;
  border-left: 2px solid var(--accent);
  background: var(--accent-soft);
  color: var(--text-soft);
  font-size: 0.76rem;
  line-height: 1.4;
}

.separator {
  height: 0.85rem;
  border-top: 1px solid var(--border);
  margin: 0.5rem 0;
}

.symbol-row {
  margin-top: 0.3rem;
}

.symbol-chip {
  min-width: 1.9rem;
  padding-right: 0.4rem;
  padding-left: 0.4rem;
  font-family: var(--font-mono);
  text-align: center;
}

.advanced-elements,
.new-style {
  margin-top: 1.2rem;
  border-top: 1px solid var(--border);
  padding-top: 0.8rem;
  font-size: 0.78rem;
  color: var(--muted);
}

.new-style {
  margin-top: 0.85rem;
}

.advanced-elements summary,
.new-style summary {
  cursor: pointer;
  user-select: none;
}

.new-style summary span {
  color: var(--text-soft);
}

.advanced-elements .chip-row {
  margin-top: 0.55rem;
}

.advanced-note {
  margin: 0.45rem 0 0;
  font-size: 0.69rem;
  line-height: 1.45;
}

.advanced-note code {
  color: var(--text-soft);
}

.style-controls {
  margin-top: 0.7rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.style-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4rem;
}

.style-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.mini-toggle {
  padding: 0.28rem 0.55rem;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--muted);
  font-size: 0.75rem;
}

.mini-toggle.active {
  border-color: var(--accent-text);
  color: var(--accent-text);
}

.mini-link {
  border: 0;
  background: none;
  padding: 0;
  color: var(--muted);
  font-size: 0.75rem;
  text-decoration: underline;
}

@media (max-width: 720px) {
  .palette {
    padding-bottom: 0.5rem;
  }
}
</style>
