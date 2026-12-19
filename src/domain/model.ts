import type { Style } from './colors'

export const ESCAPE_CODES = [
  'user',
  'database',
  'databaseTilde',
  'hostShort',
  'hostFull',
  'port',
  'superuser',
  'r',
  'txnStatus',
  'pid',
  'service',
  'searchPath',
  'primaryStandby',
  'pipeline',
  'lineNumber',
  'variable',
  'command',
  'width',
  'octal',
  'percent',
] as const

export type EscapeCode = (typeof ESCAPE_CODES)[number]

export type PromptKey = 'prompt1' | 'prompt2' | 'prompt3'

export const PROMPT_KEYS: readonly PromptKey[] = ['prompt1', 'prompt2', 'prompt3']

export const PROMPT_LABELS: Record<PromptKey, string> = {
  prompt1: 'PROMPT1',
  prompt2: 'PROMPT2',
  prompt3: 'PROMPT3',
}

type PromptElementKind = 'text' | 'escape' | 'newline'

export interface PromptElement {
  id: string
  kind: PromptElementKind
  /** text: literal content; escape: variable name / shell command / octal digits. */
  value: string
  escape?: EscapeCode
  style?: Style
  /**
   * Imported color blocks that originally wrapped several tokens. Elements sharing
   * a group are exported inside a single `%[ … %]` wrapper, preserving round-trips.
   * UI-created elements have no group and are wrapped individually.
   */
  styleGroup?: string
  /** True for an unknown imported `%x` escape that must be re-exported verbatim. */
  raw?: boolean
}

export type PromptSet = {
  prompt1: PromptElement[]
  prompt2: PromptElement[]
  prompt3: PromptElement[]
}

export type Theme = 'light' | 'dark'

export type PsqlVersion = 13 | 14 | 15 | 16 | 17 | 18 | 19
export type ServerVersion = 13 | 14 | 15 | 16 | 17 | 18 | 19

export const PSQL_VERSIONS: readonly PsqlVersion[] = [13, 14, 15, 16, 17, 18, 19]
export const SERVER_VERSIONS: readonly ServerVersion[] = [13, 14, 15, 16, 17, 18, 19]

type TxnState = 'idle' | 'in' | 'failed' | 'unknown'
type PipelineState = 'off' | 'on' | 'abort'
type StandbyRole = 'primary' | 'standby'

export interface SessionContext {
  user: string
  database: string
  isDefaultDb: boolean
  hostShort: string
  hostFull: string
  port: number
  superuser: boolean
  txnState: TxnState
  singleline: boolean
  disconnected: boolean
  inInactiveIf: boolean
  pipeline: PipelineState
  searchPath: string
  role: StandbyRole
  lineNumber: number
  service: string
  psqlVersion: PsqlVersion
  serverVersion: ServerVersion
  sampleCommand: string
}

export interface Config {
  prompts: PromptSet
  context: SessionContext
  theme: Theme
}

export const DEFAULT_CONTEXT: SessionContext = {
  user: 'app_admin',
  database: 'shop',
  isDefaultDb: false,
  hostShort: 'db1',
  hostFull: 'db1.example.com',
  port: 5432,
  superuser: false,
  txnState: 'idle',
  singleline: false,
  disconnected: false,
  inInactiveIf: false,
  pipeline: 'off',
  searchPath: '"$user", public',
  role: 'primary',
  lineNumber: 1,
  service: 'mypg',
  psqlVersion: 19,
  serverVersion: 18,
  sampleCommand: 'date +%H:%M',
}

let idCounter = 0

function newElementId(prefix = 'el'): string {
  idCounter += 1
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : Math.random().toString(36).slice(2)
  return `${prefix}-${idCounter}-${random}`
}

export function createElement(
  kind: PromptElementKind,
  value = '',
  options: { escape?: EscapeCode; style?: Style; styleGroup?: string; raw?: boolean } = {},
): PromptElement {
  return {
    id: newElementId(kind),
    kind,
    value,
    ...(options.escape ? { escape: options.escape } : {}),
    ...(options.style ? { style: { ...options.style } } : {}),
    ...(options.styleGroup ? { styleGroup: options.styleGroup } : {}),
    ...(options.raw ? { raw: true } : {}),
  }
}

export function isPromptKey(value: unknown): value is PromptKey {
  return typeof value === 'string' && (PROMPT_KEYS as readonly string[]).includes(value)
}

export function cloneElement(element: PromptElement, newId = true): PromptElement {
  const clone: PromptElement = {
    ...element,
    id: newId ? newElementId(element.kind) : element.id,
    value: element.value,
  }
  if (element.style) clone.style = { ...element.style }
  else delete clone.style
  return clone
}

export function clonePrompts(prompts: PromptSet): PromptSet {
  return {
    prompt1: prompts.prompt1.map((element) => cloneElement(element, false)),
    prompt2: prompts.prompt2.map((element) => cloneElement(element, false)),
    prompt3: prompts.prompt3.map((element) => cloneElement(element, false)),
  }
}

export function createDefaultConfig(theme: Theme = 'dark'): Config {
  const text = (value: string): PromptElement => createElement('text', value)
  const esc = (escape: EscapeCode, style?: Style): PromptElement =>
    createElement('escape', '', { escape, style })

  return {
    prompts: {
      prompt1: [
        esc('user', { fg: 'brightCyan', bold: true }),
        text('@'),
        esc('hostShort', { fg: 'white' }),
        text(':'),
        esc('database', { fg: 'brightYellow' }),
        text(' '),
        esc('r'),
        esc('superuser'),
        text(' '),
      ],
      prompt2: [esc('width'), esc('r'), esc('superuser'), text(' ')],
      prompt3: [text('copy> ')],
    },
    context: { ...DEFAULT_CONTEXT },
    theme,
  }
}
