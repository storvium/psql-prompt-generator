<script setup lang="ts">
import { computed, ref } from 'vue'
import draggable from 'vuedraggable'
import { useConfigStore } from '@/store/config'
import { elementSyntax } from '@/domain/export'
import { escapeMeta } from '@/domain/escapes'
import { PROMPT_KEYS, PROMPT_LABELS, type PromptElement } from '@/domain/model'

const store = useConfigStore()
const isDragOver = ref(false)

const elements = computed<PromptElement[]>({
  get: () => store.currentElements,
  set: (value) => store.setElements(store.currentPrompt, value),
})

function elementTitle(element: PromptElement): string {
  if (element.kind === 'text') {
    if (element.value === ' ') return 'space'
    if (element.value.trim() === '') return 'whitespace'
    const visible = element.value.replace(/ /g, '␣').replace(/\t/g, '⇥').replace(/\n/g, '↵')
    return visible.length > 18 ? `${visible.slice(0, 18)}…` : visible
  }
  if (element.kind === 'newline') return 'Newline'
  if (!element.escape) return 'Escape'
  return escapeMeta(element.escape).label
}

function elementTooltip(element: PromptElement): string {
  if (element.kind === 'text') return `Text: ${element.value}`
  if (element.kind === 'newline') return 'New line'
  return elementSyntax(element)
}

function warningCount(element: PromptElement): number {
  return store
    .warningsForElement(store.currentPrompt, element.id)
    .filter((warning) => warning.severity === 'warning').length
}

function onChipKeydown(event: KeyboardEvent, element: PromptElement) {
  if (event.target !== event.currentTarget) return
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    store.removeElement(element.id)
    return
  }
  if (event.altKey && event.key === 'ArrowUp') {
    event.preventDefault()
    store.moveElement(element.id, -1)
    return
  }
  if (event.altKey && event.key === 'ArrowDown') {
    event.preventDefault()
    store.moveElement(element.id, 1)
  }
}

function isPaletteDrag(event: DragEvent): boolean {
  return Boolean(event.dataTransfer?.types.includes('application/x-psql-element'))
}

function onDragOver(event: DragEvent) {
  if (!isPaletteDrag(event)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  isDragOver.value = true
}

function onDrop(event: DragEvent) {
  isDragOver.value = false
  const raw = event.dataTransfer?.getData('application/x-psql-element')
  if (!raw) return
  event.preventDefault()
  try {
    const parsed = JSON.parse(raw) as PromptElement
    store.addElement(parsed)
  } catch {
    // Ignore malformed third-party drag data.
  }
}
</script>

<template>
  <section class="editor" aria-labelledby="editor-heading">
    <div class="section-head">
      <h2 id="editor-heading">Your Prompt</h2>
      <button
        type="button"
        class="clear-button"
        :disabled="elements.length === 0"
        title="Clear prompt"
        aria-label="Clear prompt"
        @click="store.clearCurrentPrompt()"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          aria-hidden="true"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5"
          />
        </svg>
      </button>
    </div>

    <div class="tabs" role="tablist" aria-label="Prompt to edit">
      <button
        v-for="key in PROMPT_KEYS"
        :key="key"
        type="button"
        role="tab"
        class="tab"
        :class="{ active: store.currentPrompt === key }"
        :aria-selected="store.currentPrompt === key"
        @click="store.setPrompt(key)"
      >
        {{ PROMPT_LABELS[key] }}
      </button>
    </div>

    <p class="hint">Drag elements to reorder or click × to remove. Click an element to edit it.</p>

    <div
      class="prompt-list"
      :class="{ 'drag-over': isDragOver }"
      @dragover="onDragOver"
      @dragleave.self="isDragOver = false"
      @drop="onDrop"
    >
      <draggable
        v-if="elements.length > 0"
        v-model="elements"
        item-key="id"
        class="prompt-chips"
        :animation="140"
        ghost-class="chip-ghost"
        chosen-class="chip-chosen"
        role="list"
        aria-label="Prompt elements"
        @start="store.beginHistoryTransaction()"
        @end="store.commitHistoryTransaction()"
      >
        <template #item="{ element }">
          <div
            class="prompt-chip"
            :class="{ selected: store.selectedId === element.id }"
            role="listitem"
            tabindex="0"
            :title="elementTooltip(element)"
            @click="store.selectElement(element.id)"
            @keydown="onChipKeydown($event, element)"
          >
            <span class="chip-label">{{ elementTitle(element) }}</span>
            <span v-if="warningCount(element) > 0" class="chip-warning" title="Warning">!</span>
            <button
              type="button"
              class="chip-remove"
              aria-label="Remove element"
              title="Remove"
              @click.stop="store.removeElement(element.id)"
            >
              ×
            </button>
          </div>
        </template>
      </draggable>

      <div v-else class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M17 9h14m-7-1v12m0 0 5-5m-5 5-5-5M10 31v6h28v-6M10 27l-3 8m31-8 3 8"
            />
          </svg>
        </div>
        <p>You have not added any elements to this prompt yet.</p>
        <p class="muted">Click a prompt element on the left to start, or drag one here.</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

h2 {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.clear-button {
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--faint);
}

.clear-button svg {
  width: 1.18rem;
  height: 1.18rem;
}

.clear-button:hover:not(:disabled) {
  color: var(--danger);
  background: var(--danger-soft);
}

.clear-button:disabled {
  opacity: 0.3;
}

.tabs {
  display: flex;
  gap: 1.2rem;
  margin-top: 0.85rem;
  border-bottom: 1px solid var(--border);
}

.tab {
  position: relative;
  padding: 0.35rem 0 0.45rem;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 0.79rem;
  font-weight: 600;
}

.tab:hover {
  color: var(--text);
}

.tab.active {
  color: var(--text);
}

.tab.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--accent);
}

.hint {
  margin: 0.7rem 0 0;
  color: var(--muted);
  font-size: 0.79rem;
}

.prompt-list {
  min-height: 8.5rem;
  margin-top: 0.5rem;
  border-radius: 4px;
  transition: background 0.12s ease;
}

.prompt-list.drag-over {
  background: var(--accent-soft);
  outline: 1px dashed var(--accent);
  outline-offset: 4px;
}

.prompt-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  min-height: 2.4rem;
  padding: 0.25rem 0;
}

.prompt-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 100%;
  padding: 0.3rem 0.45rem 0.3rem 0.55rem;
  border: 1px solid transparent;
  border-radius: 2px;
  background: var(--chip-bg);
  color: var(--chip-text);
  cursor: grab;
  user-select: none;
}

.prompt-chip:active {
  cursor: grabbing;
}

.prompt-chip.selected {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.chip-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.8rem;
}

.chip-warning {
  display: grid;
  place-items: center;
  width: 1rem;
  height: 1rem;
  border-radius: 50%;
  background: var(--yellow);
  color: #1f1f1f;
  font-size: 0.65rem;
  font-weight: 800;
}

.chip-remove {
  display: grid;
  place-items: center;
  width: 1.15rem;
  height: 1.15rem;
  padding: 0;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: color-mix(in srgb, var(--chip-text) 60%, transparent);
  font-size: 1rem;
  line-height: 1;
}

.chip-remove:hover {
  background: rgba(255, 255, 255, 0.15);
  color: var(--chip-text);
}

.chip-ghost {
  opacity: 0.35;
}

.chip-chosen {
  box-shadow: 0 5px 16px rgba(0, 0, 0, 0.22);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 8.5rem;
  padding: 1.3rem 1rem;
  border: 1px dashed var(--border);
  border-radius: 4px;
  color: var(--text-soft);
  text-align: center;
}

.empty-state p {
  margin: 0.15rem 0;
  font-size: 0.84rem;
}

.empty-icon {
  color: var(--faint);
  margin-bottom: 0.35rem;
}

.empty-icon svg {
  width: 2.8rem;
  height: 2.8rem;
}
</style>
