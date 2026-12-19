<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { ESCAPE_META } from '@/domain/escapes'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const closeButton = ref<HTMLButtonElement | null>(null)

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    await nextTick()
    closeButton.value?.focus()
  },
)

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
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
          <div class="modal-head">
            <div>
              <h2 id="help-title">Help & escape reference</h2>
              <p>
                Everything you can put into a psql prompt, and what the session settings change.
              </p>
            </div>
            <button
              ref="closeButton"
              type="button"
              class="close"
              aria-label="Close help"
              @click="emit('close')"
            >
              ×
            </button>
          </div>

          <div class="modal-body">
            <section>
              <h3>Quick answers</h3>
              <dl class="faq">
                <div>
                  <dt>How do I add a space or @?</dt>
                  <dd>
                    Use the <strong>Space</strong> and literal symbol chips (<code>@</code>,
                    <code>:</code>, <code>/</code>, …) under Prompt Elements. You can also add
                    <strong>Text</strong> and type any character manually.
                  </dd>
                </div>
                <div>
                  <dt>Why is PROMPT1 width (%w) disabled?</dt>
                  <dd>
                    psql accepts <code>%w</code> only in <strong>PROMPT2</strong>. Switch the tab to
                    PROMPT2 and the chip becomes available. It prints as many spaces as the last
                    line of PROMPT1.
                  </dd>
                </div>
                <div>
                  <dt>Where do I change transaction or pipeline state?</dt>
                  <dd>
                    Transaction states for <code>%x</code> are selected by the Example Preview tabs
                    (Idle, In transaction, Failed, Disconnected, Single-line). Pipeline
                    (<code>%P</code>) is a niche psql 18+ marker; the preview uses the sample value
                    <code>off</code>. Add the “Transaction status” or “Pipeline status” escape to
                    see the marker in the prompt.
                  </dd>
                </div>
                <div>
                  <dt>What is PROMPT3 and the “copy&gt;” text?</dt>
                  <dd>
                    PROMPT3 is printed while psql is reading rows for
                    <code>COPY … FROM STDIN</code>. The “copy&gt;” in the demo is just literal text
                    from the example prompt; it is not a special escape.
                  </dd>
                </div>
                <div>
                  <dt>What is Octal character?</dt>
                  <dd>
                    A character by its octal code. <code>%033</code> is the ESC control character,
                    which starts ANSI color sequences. It lives under <strong>Advanced</strong>
                    because it is rarely needed; the color controls produce the correct zero-width
                    wrappers for you.
                  </dd>
                </div>
                <div>
                  <dt>Database vs Database (~)</dt>
                  <dd>
                    <code>%/</code> always prints the current database name. <code>%~</code> prints
                    <code>~</code> instead when the current database is your default database. Set
                    “Default database” in session settings to demo it.
                  </dd>
                </div>
                <div>
                  <dt>Where does Service (%s) come from?</dt>
                  <dd>
                    From the connection service name in libpq, i.e. the
                    <code>service=</code> parameter in your connection string or
                    <code>PGSERVICE</code>. It is empty when no service is used and requires psql
                    18+. Change it under Session settings.
                  </dd>
                </div>
              </dl>
            </section>

            <section>
              <h3>Escape reference</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Escape</th>
                      <th>Name</th>
                      <th>What it shows</th>
                      <th>Example</th>
                      <th>psql</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="meta in ESCAPE_META" :key="meta.code">
                      <td>
                        <code>{{ meta.syntax }}</code>
                      </td>
                      <td>{{ meta.label }}</td>
                      <td>{{ meta.description }}</td>
                      <td>
                        <code>{{ meta.example }}</code>
                      </td>
                      <td>{{ meta.minPsqlVersion }}+</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h3>Keyboard shortcuts</h3>
              <ul class="shortcuts">
                <li>
                  <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>⌘</kbd> + <kbd>Z</kbd> — undo the last
                  prompt edit.
                </li>
                <li>
                  <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> / <kbd>⌘</kbd> +
                  <kbd>Shift</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd> — redo the undone
                  edit.
                </li>
                <li>
                  <kbd>Alt</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> — move the focused prompt element.
                </li>
                <li><kbd>Delete</kbd> — remove the focused prompt element.</li>
                <li><kbd>Esc</kbd> — close dialogs.</li>
              </ul>
              <p class="shortcut-note">
                While focus is in a text field, Undo and Redo are handled by the field itself.
              </p>
            </section>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-primary" @click="emit('close')">Got it</button>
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
  background: rgba(0, 0, 0, 0.55);
}

.modal {
  display: flex;
  flex-direction: column;
  width: min(58rem, 100%);
  max-height: min(88vh, 54rem);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--panel);
  box-shadow: var(--shadow);
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.1rem 0.85rem;
  border-bottom: 1px solid var(--border);
}

.modal-head h2 {
  margin: 0;
  font-size: 1.15rem;
}

.modal-head p {
  margin: 0.2rem 0 0;
  color: var(--muted);
  font-size: 0.78rem;
}

.close {
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 1.3rem;
  line-height: 1;
}

.close:hover {
  color: var(--text);
}

.modal-body {
  min-height: 0;
  overflow-y: auto;
  padding: 1rem 1.1rem 1.2rem;
}

section + section {
  margin-top: 1.4rem;
  padding-top: 1.1rem;
  border-top: 1px solid var(--border);
}

h3 {
  margin: 0 0 0.55rem;
  font-size: 0.92rem;
}

.faq {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem 1.5rem;
  margin: 0;
}

.faq dt {
  color: var(--text);
  font-size: 0.81rem;
  font-weight: 700;
}

.faq dd {
  margin: 0.18rem 0 0;
  color: var(--muted);
  font-size: 0.76rem;
  line-height: 1.5;
}

.faq code,
.shortcuts code {
  color: var(--text-soft);
}

.table-wrap {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.73rem;
}

th,
td {
  padding: 0.38rem 0.5rem;
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}

th {
  color: var(--faint);
  font-size: 0.65rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

td:first-child {
  white-space: nowrap;
}

td:nth-child(2) {
  white-space: nowrap;
}

td code {
  color: var(--accent-text);
}

.shortcuts {
  margin: 0;
  padding-left: 1.1rem;
  color: var(--muted);
  font-size: 0.77rem;
  line-height: 1.6;
}

.shortcut-note {
  margin: 0.45rem 0 0;
  color: var(--faint);
  font-size: 0.72rem;
}

kbd {
  padding: 0.05rem 0.3rem;
  border: 1px solid var(--border-strong);
  border-radius: 2px;
  background: var(--panel-2);
  color: var(--text-soft);
  font-size: 0.7rem;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  padding: 0.7rem 1.1rem;
  border-top: 1px solid var(--border);
  background: var(--panel-2);
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.15s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

@media (max-width: 700px) {
  .faq {
    grid-template-columns: 1fr;
  }
}
</style>
