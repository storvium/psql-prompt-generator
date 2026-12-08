<script setup lang="ts">
import { computed, ref, watch, type CSSProperties } from 'vue'
import { useConfigStore } from '@/store/config'
import { COLOR_CSS } from '@/domain/colors'
import { PREVIEW_STATES, renderPrompt, type PreviewVariant, type RenderRun } from '@/domain/render'

const store = useConfigStore()
const activeState = ref<PreviewVariant>('idle')

const states = computed(() => PREVIEW_STATES[store.currentPrompt])

watch(
  () => store.currentPrompt,
  () => {
    activeState.value = states.value[0]?.id ?? 'idle'
  },
)

const activeStateMeta = computed(
  () => states.value.find((state) => state.id === activeState.value) ?? states.value[0],
)

const rendered = computed(() =>
  renderPrompt(store.prompts, store.currentPrompt, activeState.value, store.context),
)

const idlePrompt1 = computed(() => {
  const result = renderPrompt(store.prompts, 'prompt1', 'idle', store.context)
  return result.lines[result.lines.length - 1] ?? []
})

interface Demo {
  before: string[]
  after: string
  title: string
}

const demo = computed<Demo>(() => {
  if (store.currentPrompt === 'prompt2') {
    switch (activeState.value) {
      case 'comment':
        return { before: ['select 1 /* waiting for'], after: 'comment */;', title: 'comment' }
      case 'string':
        return { before: ["select 'it"], after: "s ok';", title: 'string literal' }
      case 'identifier':
        return { before: ['select "odd'], after: 'name" from t;', title: 'quoted identifier' }
      case 'dollar':
        return { before: ['select $$hello'], after: '$$;', title: 'dollar-quoted string' }
      case 'paren':
        return { before: ['select (1,'], after: '2);', title: 'unbalanced parenthesis' }
      default:
        return {
          before: ['select id,'],
          after: 'status from orders;',
          title: 'incomplete statement',
        }
    }
  }

  if (store.currentPrompt === 'prompt3') {
    return { before: ['copy orders from stdin;'], after: '1\tpaid', title: 'COPY FROM STDIN' }
  }

  switch (activeState.value) {
    case 'transaction':
      return {
        before: [],
        after: "update orders set status = 'paid';",
        title: 'inside a transaction',
      }
    case 'failed':
      return {
        before: ['select * from missing_table;'],
        after: 'rollback;',
        title: 'failed transaction',
      }
    case 'disconnected':
      return {
        before: ['\\connect missing_db'],
        after: 'select 1;',
        title: 'no database connection',
      }
    case 'singleline':
      return { before: [], after: 'select 1;', title: 'single-line mode (-S)' }
    case 'inactive-if':
      return {
        before: ['\\if :enabled'],
        after: '-- inactive \\if branch',
        title: 'inactive \\if branch',
      }
    default:
      return { before: [], after: 'select * from orders;', title: 'ready for input' }
  }
})

function runStyle(run: RenderRun): CSSProperties {
  return {
    color: run.fg ? COLOR_CSS[run.fg] : undefined,
    backgroundColor: run.bg ? COLOR_CSS[run.bg] : undefined,
    fontWeight: run.bold ? 700 : undefined,
  }
}

function isLastLine(index: number): boolean {
  return index === rendered.value.lines.length - 1
}

function beforeRuns(line: string, index: number): RenderRun[] {
  if (index > 0) return [{ text: line }]
  return [...idlePrompt1.value, { text: line }]
}
</script>

<template>
  <section class="preview" aria-labelledby="preview-heading">
    <div class="section-head">
      <h2 id="preview-heading">Example Preview</h2>
    </div>

    <div class="state-tabs" role="tablist" aria-label="Preview state">
      <button
        v-for="state in states"
        :key="state.id"
        type="button"
        role="tab"
        class="state-tab"
        :class="{ active: activeState === state.id }"
        :aria-selected="activeState === state.id"
        :title="state.hint"
        @click="activeState = state.id"
      >
        {{ state.label }}
      </button>
    </div>

    <div class="terminal">
      <div class="terminal-bar">
        <span class="dot red" aria-hidden="true" />
        <span class="dot yellow" aria-hidden="true" />
        <span class="dot green" aria-hidden="true" />
        <span class="terminal-title">{{ demo.title }}</span>
      </div>
      <div
        class="terminal-body"
        :aria-label="`Preview of ${store.currentPrompt} in state ${activeStateMeta?.label}`"
      >
        <div v-for="(line, index) in demo.before" :key="`before-${index}`" class="term-line dim">
          <span
            v-for="(run, runIndex) in beforeRuns(line, index)"
            :key="runIndex"
            :style="runStyle(run)"
            >{{ run.text }}</span
          >
        </div>
        <div v-for="(line, index) in rendered.lines" :key="`prompt-${index}`" class="term-line">
          <span v-for="(run, runIndex) in line" :key="runIndex" :style="runStyle(run)">{{
            run.text
          }}</span>
          <template v-if="isLastLine(index)">
            <span class="sample">{{ demo.after }}</span>
            <span class="cursor" aria-hidden="true" />
          </template>
        </div>
        <div class="term-line dim">
          <span v-if="activeState === 'failed'" class="error-text"
            >ERROR: relation "missing_table" does not exist</span
          >
          <span v-else-if="activeState === 'disconnected'" class="error-text"
            >connection to server failed</span
          >
          <span v-else>&nbsp;</span>
        </div>
      </div>
    </div>

    <p v-if="store.currentPrompt === 'prompt3'" class="preview-note">
      PROMPT3 is printed while psql reads data for <code>COPY … FROM STDIN</code>. The
      <code>copy&gt;</code> text is just a literal example prompt, not a special escape.
    </p>

    <p class="preview-foot">
      Visible width: <strong>{{ rendered.lastLineWidth }}</strong> columns
      <template v-if="store.currentPrompt === 'prompt2'"> · %w is measured from PROMPT1</template>
    </p>
  </section>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

h2 {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.state-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 0.8rem;
  margin: 0.6rem 0 0.7rem;
}

.state-tab {
  padding: 0.18rem 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 0.73rem;
}

.state-tab:hover {
  color: var(--text);
}

.state-tab.active {
  color: var(--accent-text);
  font-weight: 700;
}

.terminal {
  overflow: hidden;
  border-radius: 4px;
  background: #1f1f1f;
  box-shadow: 0 5px 18px rgba(0, 0, 0, 0.14);
}

.terminal-bar {
  display: flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.45rem 0.6rem;
  border-bottom: 1px solid #333;
  background: #292929;
}

.dot {
  width: 0.52rem;
  height: 0.52rem;
  border-radius: 50%;
}

.dot.red {
  background: #ff5f57;
}

.dot.yellow {
  background: #febc2e;
}

.dot.green {
  background: #28c840;
}

.terminal-title {
  margin-left: 0.35rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #8a8a8a;
  font-family: var(--font-mono);
  font-size: 0.66rem;
}

.terminal-body {
  min-height: 8rem;
  padding: 0.8rem 0.85rem 1.1rem;
  color: #dcdcdc;
  font-family: var(--font-mono);
  font-size: 0.82rem;
  line-height: 1.65;
  white-space: pre;
  overflow-x: auto;
}

.term-line {
  min-height: 1.35rem;
}

.term-line.dim {
  color: #7d7d7d;
}

.preview-note {
  margin: 0.55rem 0 0;
  padding: 0.45rem 0.55rem;
  border-left: 2px solid var(--accent);
  background: var(--accent-soft);
  color: var(--muted);
  font-size: 0.72rem;
  line-height: 1.45;
}

.preview-note code {
  color: var(--text-soft);
}

.sample {
  color: #c9c9c9;
}

.cursor {
  display: inline-block;
  width: 0.52em;
  height: 1.05em;
  margin-left: 1px;
  vertical-align: -0.15em;
  background: var(--header-accent);
  animation: blink 1.15s steps(1, end) infinite;
}

.error-text {
  color: #ff7b86;
}

@keyframes blink {
  0%,
  49% {
    opacity: 1;
  }
  50%,
  100% {
    opacity: 0;
  }
}

.preview-foot {
  margin: 0.45rem 0 0;
  color: var(--faint);
  font-size: 0.68rem;
}

.preview-foot strong {
  color: var(--text-soft);
}
</style>
