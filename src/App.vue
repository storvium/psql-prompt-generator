<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Palette from './components/Palette.vue'
import PromptEditor from './components/PromptEditor.vue'
import PropertiesPanel from './components/PropertiesPanel.vue'
import PreviewPane from './components/PreviewPane.vue'
import ExportPanel from './components/ExportPanel.vue'
import ImportDialog from './components/ImportDialog.vue'
import HelpDialog from './components/HelpDialog.vue'
import ContextPanel from './components/ContextPanel.vue'
import { useConfigStore } from './store/config'
import { decodeConfig, encodeShareUrl } from './domain/codec'
import { copyText } from './lib/clipboard'

const store = useConfigStore()
const importOpen = ref(false)
const helpOpen = ref(false)
const toast = ref<{ message: string; tone: 'success' | 'error' | 'info' } | null>(null)
let toastTimer: number | undefined

const themeLabel = computed(() =>
  store.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
)

function notify(message: string, tone: 'success' | 'error' | 'info' = 'info') {
  toast.value = { message, tone }
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = null
  }, 3800)
}

async function share() {
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`
  const url = encodeShareUrl(store.config, base)
  const copied = await copyText(url)
  if (!copied) {
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#${url.split('#')[1]}`,
      )
    } catch {
      // History replacement can fail in sandboxed frames.
    }
  }
  notify(
    copied
      ? 'Share link copied to clipboard.'
      : 'Share link is in the address bar (clipboard blocked).',
    copied ? 'success' : 'info',
  )
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)

  if (window.location.hash.length > 1) {
    const result = decodeConfig(window.location.hash)
    if (result.ok) {
      store.applyConfig(result.config)
      notify('Loaded shared configuration.', 'success')
    } else {
      notify(result.error, 'error')
    }
    try {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    } catch {
      // Ignore history failures in sandboxed frames.
    }
  }
})

watch(
  () => store.theme,
  (theme) => {
    document.documentElement.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#1f1f1f' : '#f4f4f4')
  },
  { immediate: true },
)

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (importOpen.value) importOpen.value = false
    if (helpOpen.value) helpOpen.value = false
    return
  }
  if (event.defaultPrevented || event.isComposing) return
  if (isEditableTarget(event.target)) return
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return
  const key = event.key.toLowerCase()
  if (key === 'z') {
    event.preventDefault()
    if (event.shiftKey) store.redo()
    else store.undo()
    return
  }
  if (key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey) {
    event.preventDefault()
    store.redo()
  }
}

onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown))
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-actions">
          <button
            type="button"
            class="icon-button"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            :disabled="!store.canUndo"
            @click="store.undo()"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9 7 5 11l4 4M5 11h9a5 5 0 0 1 5 5v1"
              />
            </svg>
          </button>
          <button
            type="button"
            class="icon-button"
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            :disabled="!store.canRedo"
            @click="store.redo()"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="m15 7 4 4-4 4M19 11h-9a5 5 0 0 0-5 5v1"
              />
            </svg>
          </button>
          <button
            type="button"
            class="icon-button"
            title="Help"
            aria-label="Help"
            @click="helpOpen = true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9.6 9a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"
              />
            </svg>
          </button>
          <button
            type="button"
            class="icon-button"
            title="Import .psqlrc"
            aria-label="Import .psqlrc"
            @click="importOpen = true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
              />
            </svg>
          </button>
          <button
            type="button"
            class="icon-button"
            title="Share configuration"
            aria-label="Share configuration"
            @click="share"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 16V3m0 0L8 7m4-4 4 4M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
              />
            </svg>
          </button>
          <button
            type="button"
            class="icon-button"
            :title="themeLabel"
            :aria-label="themeLabel"
            @click="store.toggleTheme()"
          >
            <svg
              v-if="store.theme === 'dark'"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4" />
              <path
                stroke-linecap="round"
                d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"
              />
            </svg>
            <svg
              v-else
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.7 6.7 0 0 0 9.8 9.8Z"
              />
            </svg>
          </button>
        </div>

        <h1 class="brand">psql prompt generator</h1>

        <div class="topbar-actions topbar-right">
          <a
            class="icon-button"
            href="https://github.com/storvium/psql-prompt-generator"
            target="_blank"
            rel="noopener noreferrer"
            title="View source on GitHub"
            aria-label="View source on GitHub"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 .8a11.2 11.2 0 0 0-3.5 21.8c.6.1.8-.2.8-.5v-2c-3.3.7-4-1.4-4-1.4-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.6.1-3.2 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.9.1 3.2.8.8 1.2 1.8 1.2 3.1 0 4.5-2.8 5.5-5.5 5.8.4.4.8 1.1.8 2.2v3.2c0 .3.2.6.8.5A11.2 11.2 0 0 0 12 .8Z"
              />
            </svg>
          </a>
        </div>
      </div>
    </header>

    <main class="workspace">
      <Palette />
      <div class="prompt-column">
        <PromptEditor />
        <ExportPanel @notify="notify" />
        <PreviewPane />
      </div>
      <aside class="properties-column">
        <PropertiesPanel />
        <ContextPanel />
      </aside>
    </main>

    <footer class="footer">
      Built by
      <a
        href="https://github.com/storvium/psql-prompt-generator"
        target="_blank"
        rel="noopener noreferrer"
        >the psql Prompt Generator project</a
      >
      · MIT.
    </footer>

    <ImportDialog :open="importOpen" @close="importOpen = false" @notify="notify" />
    <HelpDialog :open="helpOpen" @close="helpOpen = false" />

    <Transition name="toast">
      <div v-if="toast" class="toast" :class="toast.tone" role="status" aria-live="polite">
        <span>{{ toast.message }}</span>
        <button
          type="button"
          class="toast-close"
          aria-label="Dismiss notification"
          @click="toast = null"
        >
          ×
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.topbar {
  background: #1f1f1f;
  color: #d6d6d6;
}

:root[data-theme='dark'] .topbar {
  background: #151515;
}

.topbar-inner {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 1rem;
  max-width: 1440px;
  min-height: 4.5rem;
  margin: 0 auto;
  padding: 0 1.5rem;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.topbar-right {
  justify-content: flex-end;
}

.icon-button {
  display: grid;
  place-items: center;
  width: 2.6rem;
  height: 2.6rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--header-accent);
  text-decoration: none;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.icon-button svg {
  width: 1.55rem;
  height: 1.55rem;
}

.icon-button:hover:not(:disabled) {
  background: var(--header-accent-soft);
  color: var(--header-accent-strong);
}

.icon-button:disabled {
  opacity: 0.3;
  cursor: default;
}

.brand {
  margin: 0;
  color: #f2f2f2;
  font-size: clamp(1.1rem, 2.1vw, 1.55rem);
  font-weight: 700;
  letter-spacing: -0.015em;
  white-space: nowrap;
}

.workspace {
  flex: 1;
  display: grid;
  grid-template-columns: 17rem minmax(0, 1fr) 19rem;
  gap: 3rem;
  align-items: start;
  width: min(100%, 1440px);
  margin: 0 auto;
  padding: 2rem 1.5rem 4rem;
}

.prompt-column,
.properties-column {
  display: flex;
  flex-direction: column;
  gap: 2.4rem;
  min-width: 0;
}

.properties-column {
  gap: 2rem;
}

.footer {
  padding: 1.1rem 1.5rem;
  background: #1f1f1f;
  color: #9e9e9e;
  font-size: 0.78rem;
  text-align: center;
}

.footer a {
  color: var(--header-accent);
  text-decoration: none;
}

.footer a:hover {
  text-decoration: underline;
}

.toast {
  position: fixed;
  z-index: 120;
  left: 50%;
  bottom: 1.4rem;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.7rem;
  max-width: min(32rem, calc(100vw - 2rem));
  padding: 0.65rem 0.8rem 0.65rem 1rem;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  box-shadow: var(--shadow);
  font-size: 0.84rem;
}

.toast.success {
  border-color: var(--accent);
}

.toast.error {
  border-color: var(--danger);
}

.toast-close {
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 1.15rem;
  line-height: 1;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

@media (max-width: 1200px) {
  .workspace {
    grid-template-columns: 15rem minmax(0, 1fr) 17rem;
    gap: 2.2rem;
  }
}

@media (max-width: 980px) {
  .workspace {
    grid-template-columns: 14rem minmax(0, 1fr);
    gap: 2rem;
  }

  .properties-column {
    grid-column: 1 / -1;
  }
}

@media (max-width: 720px) {
  .topbar-inner {
    grid-template-columns: auto 1fr auto;
    gap: 0.5rem;
    min-height: 4rem;
    padding: 0 0.7rem;
  }

  .topbar-actions {
    gap: 0;
  }

  .icon-button {
    width: 2.25rem;
    height: 2.25rem;
  }

  .icon-button svg {
    width: 1.35rem;
    height: 1.35rem;
  }

  .brand {
    font-size: 0.92rem;
  }

  .workspace {
    grid-template-columns: 1fr;
    gap: 2.2rem;
    padding: 1.3rem 0.9rem 3rem;
  }

  .properties-column {
    grid-column: auto;
  }
}

@media (max-width: 480px) {
  .topbar-right {
    display: none;
  }

  .topbar-inner {
    grid-template-columns: auto 1fr;
  }

  .brand {
    font-size: 0.86rem;
  }
}
</style>
