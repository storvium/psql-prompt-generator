import { isStyleEmpty, type Style } from './colors'
import { escapeSupported } from './escapes'
import type { EscapeCode, PromptElement, PromptKey, PromptSet, SessionContext } from './model'

type Prompt1Variant =
  'idle' | 'transaction' | 'failed' | 'disconnected' | 'singleline' | 'inactive-if'

type Prompt2Variant = 'command' | 'comment' | 'string' | 'identifier' | 'dollar' | 'paren'

type Prompt3Variant = 'copy'

export type PreviewVariant = Prompt1Variant | Prompt2Variant | Prompt3Variant

interface PreviewState {
  id: PreviewVariant
  label: string
  hint: string
}

export const PREVIEW_STATES: Record<PromptKey, readonly PreviewState[]> = {
  prompt1: [
    { id: 'idle', label: 'Idle', hint: '%R = =' },
    { id: 'transaction', label: 'In transaction', hint: '%R = =, %x = *' },
    { id: 'failed', label: 'Failed', hint: '%R = =, %x = !' },
    { id: 'disconnected', label: 'Disconnected', hint: '%R = !' },
    { id: 'singleline', label: 'Single-line', hint: '%R = ^' },
    { id: 'inactive-if', label: 'Inactive \\if', hint: '%R = @' },
  ],
  prompt2: [
    { id: 'command', label: 'Incomplete', hint: '%R = -' },
    { id: 'comment', label: 'Comment', hint: '%R = *' },
    { id: 'string', label: 'String', hint: "%R = '" },
    { id: 'identifier', label: 'Identifier', hint: '%R = "' },
    { id: 'dollar', label: 'Dollar quote', hint: '%R = $' },
    { id: 'paren', label: 'Paren', hint: '%R = (' },
  ],
  prompt3: [{ id: 'copy', label: 'COPY FROM STDIN', hint: '%R is empty' }],
}

export interface RenderRun {
  text: string
  fg?: Style['fg']
  bg?: Style['bg']
  bold?: boolean
  /** Runs that occupy no terminal columns (e.g. raw control characters). */
  zeroWidth?: boolean
}

export type RenderLine = RenderRun[]

interface RenderResult {
  lines: RenderLine[]
  /** Width of the final rendered line, excluding zero-width runs. */
  lastLineWidth: number
  totalWidth: number
}

interface EffectiveState {
  txnState: SessionContext['txnState']
  disconnected: boolean
  singleline: boolean
  inInactiveIf: boolean
  prompt2Variant?: Prompt2Variant
}

function effectiveState(context: SessionContext, variant: PreviewVariant): EffectiveState {
  const state: EffectiveState = {
    txnState: context.txnState,
    disconnected: context.disconnected,
    singleline: context.singleline,
    inInactiveIf: context.inInactiveIf,
  }

  switch (variant) {
    case 'idle':
      state.txnState = 'idle'
      state.disconnected = false
      state.singleline = false
      state.inInactiveIf = false
      break
    case 'transaction':
      state.txnState = 'in'
      state.disconnected = false
      state.singleline = false
      state.inInactiveIf = false
      break
    case 'failed':
      state.txnState = 'failed'
      state.disconnected = false
      state.singleline = false
      state.inInactiveIf = false
      break
    case 'disconnected':
      state.txnState = 'idle'
      state.disconnected = true
      state.singleline = false
      state.inInactiveIf = false
      break
    case 'singleline':
      state.txnState = 'idle'
      state.disconnected = false
      state.singleline = true
      state.inInactiveIf = false
      break
    case 'inactive-if':
      state.txnState = 'idle'
      state.disconnected = false
      state.singleline = false
      state.inInactiveIf = true
      break
    case 'command':
    case 'comment':
    case 'string':
    case 'identifier':
    case 'dollar':
    case 'paren':
      state.prompt2Variant = variant
      break
    case 'copy':
      break
  }
  return state
}

function contextMarker(prompt: PromptKey, state: EffectiveState): string {
  if (prompt === 'prompt3') return ''
  if (prompt === 'prompt1') {
    if (state.disconnected) return '!'
    if (state.inInactiveIf) return '@'
    if (state.singleline) return '^'
    return '='
  }
  switch (state.prompt2Variant) {
    case 'comment':
      return '*'
    case 'string':
      return "'"
    case 'identifier':
      return '"'
    case 'dollar':
      return '$'
    case 'paren':
      return '('
    default:
      return '-'
  }
}

function txnMarker(state: EffectiveState): string {
  switch (state.txnState) {
    case 'in':
      return '*'
    case 'failed':
      return '!'
    case 'unknown':
      return '?'
    default:
      return ''
  }
}

function octalToChar(digits: string): string {
  if (!/^[0-7]+$/.test(digits)) return ''
  const code = Number.parseInt(digits, 8)
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return ''
  return String.fromCodePoint(code)
}

function escapeValue(
  element: PromptElement,
  prompt: PromptKey,
  context: SessionContext,
  state: EffectiveState,
  prompt1Width: number,
): { text: string; zeroWidth?: boolean } {
  const code = element.escape
  if (!code) return { text: '' }
  if (!escapeSupported(code, context.psqlVersion)) {
    return { text: fallbackSyntax(code, element.value) }
  }

  switch (code) {
    case 'user':
      return { text: context.user }
    case 'database':
      return { text: context.database }
    case 'databaseTilde':
      return { text: context.isDefaultDb ? '~' : context.database }
    case 'hostShort':
      return { text: context.hostShort }
    case 'hostFull':
      return { text: context.hostFull }
    case 'port':
      return { text: String(context.port) }
    case 'superuser':
      return { text: context.superuser ? '#' : '>' }
    case 'r':
      return { text: contextMarker(prompt, state) }
    case 'txnStatus':
      return { text: txnMarker(state) }
    case 'pid':
      return { text: '99672' }
    case 'service':
      return { text: context.service }
    case 'searchPath':
      return { text: context.serverVersion >= 18 ? context.searchPath : '?' }
    case 'primaryStandby':
      return { text: context.serverVersion >= 14 ? context.role : '?' }
    case 'pipeline':
      return { text: context.pipeline }
    case 'lineNumber':
      return { text: String(context.lineNumber) }
    case 'variable':
      if (element.value === 'VERSION_NAME') return { text: `${context.serverVersion}.0` }
      if (element.value === 'DBNAME') return { text: context.database }
      if (element.value === 'USER') return { text: context.user }
      if (element.value === 'HOST') return { text: context.hostFull }
      if (element.value === 'PORT') return { text: String(context.port) }
      return { text: '' }
    case 'command':
      return { text: context.sampleCommand }
    case 'width':
      return { text: prompt === 'prompt2' ? ' '.repeat(prompt1Width) : '' }
    case 'octal': {
      const char = octalToChar(element.value || '033')
      if (!char) return { text: `%${element.value}` }
      const codePoint = char.codePointAt(0) ?? 0
      const isControl = codePoint <= 0x1f || codePoint === 0x7f
      return { text: isControl ? '' : char, zeroWidth: isControl }
    }
    case 'percent':
      return { text: '%' }
    default:
      return { text: '' }
  }
}

function fallbackSyntax(code: EscapeCode, value: string): string {
  if (code === 'variable') return `:${value}:`
  if (code === 'command') return `\`${value}\``
  if (code === 'octal') return value
  const syntax: Record<EscapeCode, string> = {
    user: 'n',
    database: '/',
    databaseTilde: '~',
    hostShort: 'm',
    hostFull: 'M',
    port: '>',
    superuser: '#',
    r: 'R',
    txnStatus: 'x',
    pid: 'p',
    service: 's',
    searchPath: 'S',
    primaryStandby: 'i',
    pipeline: 'P',
    lineNumber: 'l',
    variable: '',
    command: '',
    width: 'w',
    octal: '',
    percent: '%',
  }
  return syntax[code] ?? ''
}

function runStyle(element: PromptElement): Pick<RenderRun, 'fg' | 'bg' | 'bold'> {
  if (isStyleEmpty(element.style)) return {}
  return {
    ...(element.style?.fg ? { fg: element.style.fg } : {}),
    ...(element.style?.bg ? { bg: element.style.bg } : {}),
    ...(element.style?.bold ? { bold: true } : {}),
  }
}

function appendRun(line: RenderLine, run: RenderRun): void {
  if (!run.text) return
  const previous = line[line.length - 1]
  if (
    previous &&
    !previous.zeroWidth &&
    !run.zeroWidth &&
    previous.fg === run.fg &&
    previous.bg === run.bg &&
    previous.bold === run.bold
  ) {
    previous.text += run.text
    return
  }
  line.push(run)
}

function appendText(line: RenderLine, text: string, style: Pick<RenderRun, 'fg' | 'bg' | 'bold'>) {
  if (!text) return
  appendRun(line, { text, ...style })
}

function measure(lines: RenderLine[]): { lastLineWidth: number; totalWidth: number } {
  let total = 0
  let last = 0
  for (const line of lines) {
    let width = 0
    for (const run of line) {
      if (run.zeroWidth) continue
      width += Array.from(run.text).length
    }
    total += width
    last = width
  }
  return { lastLineWidth: last, totalWidth: total }
}

export function renderPrompt(
  prompts: PromptSet,
  prompt: PromptKey,
  variant: PreviewVariant,
  context: SessionContext,
): RenderResult {
  const state = effectiveState(context, variant)
  const prompt1Width =
    prompt === 'prompt2' ? renderPrompt(prompts, 'prompt1', 'idle', context).lastLineWidth : 0

  const lines: RenderLine[] = [[]]

  for (const element of prompts[prompt]) {
    const style = runStyle(element)
    if (element.kind === 'newline') {
      lines.push([])
      continue
    }
    if (element.kind === 'text') {
      // Unknown imported escapes are displayed the way psql prints them: the %
      // is dropped. The raw bytes are still preserved by the exporter.
      const display =
        element.raw && element.value.startsWith('%') ? element.value.slice(1) : element.value
      const pieces = display.split('\n')
      pieces.forEach((piece, index) => {
        if (index > 0) lines.push([])
        appendText(lines[lines.length - 1], piece, style)
      })
      continue
    }
    const value = escapeValue(element, prompt, context, state, prompt1Width)
    const activeLine = lines[lines.length - 1]
    appendRun(activeLine, {
      text: value.text,
      ...style,
      ...(value.zeroWidth ? { zeroWidth: true } : {}),
    })
  }

  const { lastLineWidth, totalWidth } = measure(lines)
  return { lines, lastLineWidth, totalWidth }
}
