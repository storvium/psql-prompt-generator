<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useConfigStore } from '@/store/config'
import { exportPsqlrc } from '@/domain/export'
import { PROMPT_KEYS, PROMPT_LABELS } from '@/domain/model'
import { copyText } from '@/lib/clipboard'

const emit = defineEmits<{
  notify: [message: string, tone?: 'success' | 'error' | 'info']
}>()

const store = useConfigStore()
const copied = ref<string | null>(null)
let timer: number | undefined

const lines = computed(() => store.exportedLines)
const all = computed(() => exportPsqlrc(store.prompts))
const warnings = computed(() => store.warnings)

async function copy(value: string, key: string, message: string) {
  const ok = await copyText(value)
  if (!ok) {
    emit('notify', 'Clipboard access was blocked. Select the text and copy it manually.', 'error')
    return
  }
  copied.value = key
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    copied.value = null
  }, 1800)
  emit('notify', message, 'success')
}

onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
})
</script>

<template>
  <section class="output" aria-labelledby="output-heading">
    <div class="section-head">
      <h2 id="output-heading">Output</h2>
      <button
        type="button"
        class="copy-all"
        @click="copy(all, 'all', 'Full .psqlrc block copied.')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          aria-hidden="true"
        >
          <rect x="9" y="9" width="11" height="11" rx="1.5" />
          <path stroke-linecap="round" d="M5 15V5a2 2 0 0 1 2-2h8" />
        </svg>
        {{ copied === 'all' ? 'Copied' : 'Copy all' }}
      </button>
    </div>

    <p class="hint">Paste these lines into your <code>~/.psqlrc</code> to apply the prompt.</p>

    <div class="output-lines">
      <div v-for="key in PROMPT_KEYS" :key="key" class="output-line">
        <div class="line-head">
          <span>{{ PROMPT_LABELS[key] }}</span>
          <button
            type="button"
            class="copy-line"
            :aria-label="`Copy ${PROMPT_LABELS[key]} line`"
            @click="copy(lines[key], key, `${PROMPT_LABELS[key]} line copied.`)"
          >
            {{ copied === key ? 'Copied' : 'Copy' }}
          </button>
        </div>
        <pre>{{ lines[key] }}</pre>
      </div>
    </div>

    <ul v-if="warnings.length > 0" class="warnings">
      <li v-for="(warning, index) in warnings" :key="index" :class="warning.severity">
        <span class="marker" aria-hidden="true">{{
          warning.severity === 'warning' ? '!' : 'i'
        }}</span>
        <span>{{ warning.message }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

h2 {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.copy-all {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.55rem;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--accent-text);
  font-size: 0.78rem;
  font-weight: 600;
}

.copy-all svg {
  width: 1rem;
  height: 1rem;
}

.copy-all:hover {
  background: var(--accent-soft);
}

.hint {
  margin: 0.7rem 0 0.85rem;
  color: var(--muted);
  font-size: 0.79rem;
}

.hint code {
  color: var(--text-soft);
}

.output-lines {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.output-line {
  min-width: 0;
}

.line-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.22rem;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.copy-line {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--faint);
  font-size: 0.7rem;
}

.copy-line:hover {
  color: var(--accent-text);
}

pre {
  margin: 0;
  padding: 0.65rem 0.75rem;
  overflow-x: auto;
  border-radius: 3px;
  background: var(--code-bg);
  color: var(--code-text);
  font-size: 0.7rem;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.warnings {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin: 1rem 0 0;
  padding: 0;
  list-style: none;
}

.warnings li {
  display: flex;
  gap: 0.45rem;
  color: var(--muted);
  font-size: 0.74rem;
  line-height: 1.45;
}

.marker {
  display: grid;
  place-items: center;
  width: 1.05rem;
  height: 1.05rem;
  flex: 0 0 auto;
  margin-top: 0.05rem;
  border-radius: 50%;
  background: var(--yellow);
  color: #1f1f1f;
  font-size: 0.65rem;
  font-weight: 800;
  font-style: normal;
}

.warnings li.info .marker {
  background: var(--blue);
  color: #fff;
}
</style>
