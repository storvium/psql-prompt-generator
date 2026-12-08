<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useConfigStore } from '@/store/config'
import { parsePsqlrc } from '@/domain/parse'
import { PROMPT_LABELS, PROMPT_KEYS } from '@/domain/model'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{
  close: []
  notify: [message: string, tone?: 'success' | 'error' | 'info']
}>()

const store = useConfigStore()
const text = ref('')
const fileName = ref('')
const textarea = ref<HTMLTextAreaElement | null>(null)
const showIgnored = ref(false)

const result = computed(() => parsePsqlrc(text.value))
const found = computed(() =>
  PROMPT_KEYS.filter((key) => result.value.prompts[key] !== undefined).map((key) => ({
    key,
    label: PROMPT_LABELS[key],
    count: result.value.prompts[key]?.length ?? 0,
  })),
)

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    showIgnored.value = false
    await nextTick()
    textarea.value?.focus()
  },
)

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  fileName.value = file.name
  text.value = await file.text()
  input.value = ''
}

function doImport() {
  if (found.value.length === 0) return
  store.importPrompts(result.value.prompts)
  emit('notify', `Imported ${found.value.map((item) => item.label).join(', ')}.`, 'success')
  emit('close')
}

function clearAll() {
  text.value = ''
  fileName.value = ''
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="open"
        class="modal-backdrop"
        role="presentation"
        @click.self="emit('close')"
        @keydown="onKeydown"
      >
        <div
          class="modal card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-title"
          aria-describedby="import-description"
        >
          <div class="modal-head">
            <div>
              <h2 id="import-title">Import .psqlrc</h2>
              <p id="import-description" class="modal-sub">
                Paste your existing file. Only <code>\set PROMPT1/2/3</code> lines replace the
                current prompts; everything else is reported and ignored.
              </p>
            </div>
            <button
              type="button"
              class="btn btn-icon btn-ghost"
              aria-label="Close import dialog"
              @click="emit('close')"
            >
              ×
            </button>
          </div>

          <div class="modal-body">
            <div class="import-toolbar">
              <label class="btn file-button">
                <input type="file" accept=".psqlrc,text/plain" @change="onFile" />
                Choose file
              </label>
              <span v-if="fileName" class="file-name mono">{{ fileName }}</span>
              <button v-if="text" type="button" class="btn btn-ghost small" @click="clearAll">
                Clear
              </button>
            </div>

            <label class="sr-only" for="import-text">.psqlrc contents</label>
            <textarea
              id="import-text"
              ref="textarea"
              v-model="text"
              class="textarea import-textarea"
              spellcheck="false"
              placeholder="\set PROMPT1 '%[%033[1m%]%M %n@%/%R%[%033[0m%]%# '
\set PROMPT2 '[more] %R > '
\set PROMPT3 'copy> '"
            />

            <div v-if="text.trim()" class="parse-summary">
              <div class="summary-row">
                <span class="field-label">Detected prompts</span>
                <div v-if="found.length" class="found-list">
                  <span v-for="item in found" :key="item.key" class="badge badge-accent">
                    {{ item.label }} · {{ item.count }} el.
                  </span>
                </div>
                <span v-else class="badge badge-danger">None</span>
              </div>

              <p v-if="result.errors.length" class="parse-error">
                {{ result.errors.join(' ') }}
              </p>

              <div class="summary-row">
                <span class="field-label">Ignored lines</span>
                <button
                  v-if="result.ignored.length"
                  type="button"
                  class="link-button"
                  :aria-expanded="showIgnored"
                  @click="showIgnored = !showIgnored"
                >
                  {{ result.ignored.length }} non-PROMPT line{{
                    result.ignored.length === 1 ? '' : 's'
                  }}
                  {{ showIgnored ? '▴' : '▾' }}
                </button>
                <span v-else class="muted small">None</span>
              </div>
              <ul v-if="showIgnored" class="ignored-list">
                <li v-for="line in result.ignored.slice(0, 60)" :key="line.line">
                  <span class="line-no">{{ line.line }}</span>
                  <code>{{ line.text }}</code>
                </li>
                <li v-if="result.ignored.length > 60">
                  … and {{ result.ignored.length - 60 }} more lines
                </li>
              </ul>
            </div>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn" @click="emit('close')">Cancel</button>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="found.length === 0"
              @click="doImport"
            >
              Import {{ found.length ? found.map((item) => item.label).join(' + ') : '' }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgba(4, 8, 12, 0.68);
  backdrop-filter: blur(4px);
}

.modal {
  width: min(46rem, 100%);
  max-height: min(88vh, 52rem);
  display: flex;
  flex-direction: column;
  background: var(--panel);
  box-shadow: var(--shadow);
  overflow: hidden;
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.1rem 0.8rem;
  border-bottom: 1px solid var(--border);
}

.modal-head h2 {
  margin: 0;
  font-size: 1rem;
}

.modal-sub {
  margin: 0.25rem 0 0;
  max-width: 36rem;
  color: var(--muted);
  font-size: 0.78rem;
  line-height: 1.5;
}

.modal-sub code {
  color: var(--text-soft);
}

.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.85rem 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.import-toolbar {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.file-button {
  position: relative;
  overflow: hidden;
  cursor: pointer;
}

.file-button input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--muted);
  font-size: 0.75rem;
}

.import-textarea {
  min-height: 15rem;
  font-size: 0.78rem;
}

.parse-summary {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.65rem 0.7rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--panel-2);
}

.summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
  min-height: 1.4rem;
}

.found-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  justify-content: flex-end;
}

.parse-error {
  margin: 0;
  padding: 0.4rem 0.5rem;
  border-radius: 4px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 0.72rem;
}

.link-button {
  border: 0;
  background: none;
  padding: 0;
  color: var(--accent-text);
  font-size: 0.74rem;
}

.ignored-list {
  margin: 0;
  padding: 0.4rem 0;
  border-top: 1px solid var(--border);
  list-style: none;
  max-height: 10rem;
  overflow: auto;
}

.ignored-list li {
  display: flex;
  gap: 0.5rem;
  padding: 0.12rem 0;
  color: var(--faint);
  font-size: 0.7rem;
}

.ignored-list code {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.line-no {
  flex: 0 0 2.2rem;
  color: var(--faint);
  font-family: var(--font-mono);
  text-align: right;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1.1rem;
  border-top: 1px solid var(--border);
  background: var(--panel-2);
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.16s ease;
}

.modal-enter-active .modal,
.modal-leave-active .modal {
  transition: transform 0.16s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .modal,
.modal-leave-to .modal {
  transform: translateY(8px) scale(0.99);
}
</style>
