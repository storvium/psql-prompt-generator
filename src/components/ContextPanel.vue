<script setup lang="ts">
import { computed } from 'vue'
import { useConfigStore } from '@/store/config'
import type { PsqlVersion, ServerVersion } from '@/domain/model'

const store = useConfigStore()

const psqlGroup = computed(() => {
  if (store.context.psqlVersion >= 19) return 19
  if (store.context.psqlVersion >= 18) return 18
  return 17
})

const serverGroup = computed(() => {
  if (store.context.serverVersion >= 19) return 19
  if (store.context.serverVersion >= 18) return 18
  if (store.context.serverVersion >= 14) return 17
  return 13
})

const psqlLabel = computed(() =>
  psqlGroup.value === 17 ? '17 and older' : String(psqlGroup.value),
)

const serverLabel = computed(() => {
  if (serverGroup.value === 13) return '13 and older'
  if (serverGroup.value === 17) return '14–17'
  return String(serverGroup.value)
})

function setPsqlVersion(value: number) {
  store.updateContext({ psqlVersion: value as PsqlVersion })
}

function setServerVersion(value: number) {
  store.updateContext({ serverVersion: value as ServerVersion })
}

function numberValue(event: Event): number {
  const value = Number((event.target as HTMLInputElement).value)
  return Number.isFinite(value) ? value : 0
}
</script>

<template>
  <details class="context">
    <summary>
      <span>Session settings</span>
      <span class="summary-meta">psql {{ psqlLabel }} · server {{ serverLabel }}</span>
      <span class="chevron" aria-hidden="true">▾</span>
    </summary>

    <div class="context-body">
      <div class="grid">
        <label>
          <span>psql version</span>
          <select
            :value="psqlGroup"
            @change="setPsqlVersion(Number(($event.target as HTMLSelectElement).value))"
          >
            <option :value="17">17 and older</option>
            <option :value="18">18</option>
            <option :value="19">19</option>
          </select>
        </label>
        <label>
          <span>Server version</span>
          <select
            :value="serverGroup"
            @change="setServerVersion(Number(($event.target as HTMLSelectElement).value))"
          >
            <option :value="13">13 and older</option>
            <option :value="17">14–17</option>
            <option :value="18">18</option>
            <option :value="19">19</option>
          </select>
        </label>
        <p class="version-note">
          Prompt escapes change at psql 18 (<code>%s</code>, <code>%P</code>) and 19
          (<code>%S</code>, <code>%i</code>); server values change at 14 (<code>%i</code>) and 18
          (<code>%S</code>).
        </p>
        <label>
          <span>User</span>
          <input v-model="store.context.user" spellcheck="false" />
        </label>
        <label>
          <span>Database</span>
          <input v-model="store.context.database" spellcheck="false" />
        </label>
        <label>
          <span>Host</span>
          <input v-model="store.context.hostShort" spellcheck="false" />
        </label>
        <label>
          <span>Host (full)</span>
          <input v-model="store.context.hostFull" spellcheck="false" />
        </label>
        <label>
          <span>Port</span>
          <input
            type="number"
            min="1"
            max="65535"
            :value="store.context.port"
            @input="store.updateContext({ port: numberValue($event) })"
          />
        </label>
        <label>
          <span>Role (%i)</span>
          <select
            :value="store.context.role"
            @change="
              store.updateContext({
                role: ($event.target as HTMLSelectElement).value as 'primary' | 'standby',
              })
            "
          >
            <option value="primary">primary</option>
            <option value="standby">standby</option>
          </select>
        </label>
        <label>
          <span>Service (%s)</span>
          <input
            v-model="store.context.service"
            class="mono"
            spellcheck="false"
            placeholder="from service="
            title="Connection service name, from the service= connection parameter or PGSERVICE. psql 18+."
          />
        </label>
        <label class="wide">
          <span>search_path (%S)</span>
          <input v-model="store.context.searchPath" class="mono" spellcheck="false" />
          <small class="field-help">Used by %S on psql 19+ with a server 18+.</small>
        </label>
        <label class="wide">
          <span>Sample %`command` output</span>
          <input v-model="store.context.sampleCommand" class="mono" spellcheck="false" />
          <small class="field-help">Preview only: browsers cannot run shell commands.</small>
        </label>
      </div>

      <div class="checks">
        <label class="checkbox">
          <input v-model="store.context.superuser" type="checkbox" />
          Superuser (<code>%#</code>)
        </label>
        <label class="checkbox">
          <input v-model="store.context.isDefaultDb" type="checkbox" />
          Default database (<code>%~</code>)
        </label>
      </div>
    </div>
  </details>
</template>

<style scoped>
.context {
  border-top: 1px solid var(--border);
  padding-top: 0.9rem;
  color: var(--muted);
  font-size: 0.8rem;
}

summary {
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

summary::-webkit-details-marker {
  display: none;
}

summary > span:first-child {
  color: var(--text-soft);
  font-weight: 600;
}

.summary-meta {
  margin-left: auto;
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: 0.65rem;
}

.chevron {
  color: var(--faint);
  font-size: 0.65rem;
  transition: transform 0.15s ease;
}

.context[open] .chevron {
  transform: rotate(180deg);
}

.context-body {
  margin-top: 0.8rem;
}

.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.55rem;
}

.version-note {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--faint);
  font-size: 0.65rem;
  line-height: 1.4;
}

.version-note code {
  color: var(--accent-text);
}

label {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

label > span {
  color: var(--faint);
  font-size: 0.68rem;
}

.field-help {
  color: var(--faint);
  font-size: 0.64rem;
  line-height: 1.35;
}

.wide {
  grid-column: 1 / -1;
}

input,
select {
  width: 100%;
  min-width: 0;
  padding: 0.32rem 0.38rem;
  border: 1px solid var(--border);
  border-radius: 2px;
  background: var(--input-bg);
  color: var(--text);
  font-size: 0.74rem;
  outline: none;
}

input:focus,
select:focus {
  border-color: var(--accent);
}

.checks {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 0.85rem;
  margin-top: 0.7rem;
}

.checkbox {
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  gap: 0.4rem;
  color: var(--text-soft);
  font-size: 0.74rem;
  cursor: pointer;
}

.checkbox input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--accent);
}

.checkbox code {
  color: var(--muted);
}

.mono {
  font-family: var(--font-mono);
}
</style>
