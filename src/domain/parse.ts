import { parseAnsiCodes, type Style } from './colors'
import {
  createElement,
  type EscapeCode,
  type PromptElement,
  type PromptKey,
  type PromptSet,
} from './model'
import { syntaxToEscape } from './escapes'

interface IgnoredLine {
  line: number
  text: string
}

interface ParseResult {
  prompts: Partial<PromptSet>
  ignored: IgnoredLine[]
  errors: string[]
}

const PROMPT_KEY_BY_NAME: Record<string, PromptKey> = {
  PROMPT1: 'prompt1',
  PROMPT2: 'prompt2',
  PROMPT3: 'prompt3',
}

function decodeBackslash(source: string, index: number): { text: string; next: number } {
  const nextChar = source[index + 1]
  if (nextChar === undefined) return { text: '\\', next: index + 1 }
  switch (nextChar) {
    case 'n':
      return { text: '\n', next: index + 2 }
    case 't':
      return { text: '\t', next: index + 2 }
    case 'r':
      return { text: '\r', next: index + 2 }
    case '\\':
      return { text: '\\', next: index + 2 }
    case 'x': {
      const hex = source.slice(index + 2, index + 4)
      if (/^[0-9a-fA-F]{1,2}$/.test(hex)) {
        return {
          text: String.fromCodePoint(Number.parseInt(hex, 16)),
          next: index + 2 + hex.length,
        }
      }
      return { text: '\\x', next: index + 3 }
    }
    default: {
      if (/[0-7]/.test(nextChar)) {
        let digits = nextChar
        let cursor = index + 2
        while (cursor < source.length && digits.length < 3 && /[0-7]/.test(source[cursor])) {
          digits += source[cursor]
          cursor += 1
        }
        return { text: String.fromCodePoint(Number.parseInt(digits, 8)), next: cursor }
      }
      // psql leaves unknown backslash sequences alone; keep both characters.
      return { text: `\\${nextChar}`, next: index + 2 }
    }
  }
}

interface QuotedResult {
  value: string
  rest: string
  closed: boolean
}

export function readQuoted(raw: string, quote: "'" | '"'): QuotedResult {
  let value = ''
  let index = 1
  while (index < raw.length) {
    const char = raw[index]
    if (char === quote) {
      if (raw[index + 1] === quote) {
        value += quote
        index += 2
        continue
      }
      return { value, rest: raw.slice(index + 1), closed: true }
    }
    if (char === '\\') {
      const decoded = decodeBackslash(raw, index)
      value += decoded.text
      index = decoded.next
      continue
    }
    value += char
    index += 1
  }
  return { value, rest: '', closed: false }
}

function unescapeUnquoted(raw: string): string {
  let out = ''
  let index = 0
  while (index < raw.length) {
    if (raw[index] === '\\') {
      const decoded = decodeBackslash(raw, index)
      out += decoded.text
      index = decoded.next
    } else {
      out += raw[index]
      index += 1
    }
  }
  return out
}

/**
 * Decode the argument of `\set PROMPTn …` to the string psql stores in the
 * variable. Handles quotes, doubled quotes and psql's backslash escapes.
 */
export function parseSetValue(rawValue: string): { value: string; error?: string } {
  const raw = rawValue.trimEnd()
  if (raw.startsWith("'") || raw.startsWith('"')) {
    const quote = raw[0] as "'" | '"'
    const parsed = readQuoted(raw, quote)
    if (!parsed.closed) {
      return { value: parsed.value, error: 'Unterminated quoted prompt value' }
    }
    return { value: parsed.value }
  }
  return { value: unescapeUnquoted(raw.trim()) }
}

interface ColorWrapper {
  consumed: number
  style?: Style
  reset: boolean
}

const ESCAPE_CHAR = String.fromCharCode(27)

function ansiCodesFromContent(content: string): string | null {
  let codes: string
  if (content.startsWith('%033[')) codes = content.slice(5)
  else if (content.startsWith(`${ESCAPE_CHAR}[`)) codes = content.slice(2)
  else return null
  if (!codes.endsWith('m')) return null
  codes = codes.slice(0, -1)
  return /^[0-9;]*$/.test(codes) ? codes : null
}

function matchColorWrapper(value: string, index: number): ColorWrapper | null {
  if (!value.startsWith('%[', index)) return null
  const close = value.indexOf('%]', index + 2)
  if (close === -1) return null
  const rawCodes = ansiCodesFromContent(value.slice(index + 2, close))
  if (rawCodes === null) return null

  const codes = rawCodes
    ? rawCodes
        .split(';')
        .filter(Boolean)
        .map((part) => Number.parseInt(part, 10))
    : [0]
  if (codes.every((code) => code === 0)) {
    return { consumed: close + 2 - index, reset: true }
  }
  const style = parseAnsiCodes(codes)
  if (!style.fg && !style.bg && !style.bold) return { consumed: close + 2 - index, reset: true }
  return { consumed: close + 2 - index, style, reset: false }
}

/**
 * Tokenise a prompt *value* (the string inside the \set quotes after psql has
 * processed backslash escapes) back into editable elements.
 */
export function tokenizePromptValue(value: string): PromptElement[] {
  const elements: PromptElement[] = []
  let currentStyle: Style | undefined
  let currentGroup: string | undefined
  let groupCounter = 0
  let buffer = ''
  let index = 0

  const flushText = () => {
    if (!buffer) return
    const element = createElement('text', buffer, {
      ...(currentStyle ? { style: currentStyle } : {}),
      ...(currentGroup ? { styleGroup: currentGroup } : {}),
    })
    elements.push(element)
    buffer = ''
  }

  const styleOptions = () => ({
    ...(currentStyle ? { style: currentStyle } : {}),
    ...(currentGroup ? { styleGroup: currentGroup } : {}),
  })

  const pushEscape = (escape: EscapeCode, escapeValue = '') => {
    flushText()
    elements.push(createElement('escape', escapeValue, { escape, ...styleOptions() }))
  }

  const pushNewline = () => {
    flushText()
    elements.push(createElement('newline', '', styleOptions()))
  }

  const pushRawText = (text: string) => {
    flushText()
    elements.push(createElement('text', text, { raw: true, ...styleOptions() }))
  }

  while (index < value.length) {
    const char = value[index]

    if (char === '\n') {
      pushNewline()
      index += 1
      continue
    }

    if (char !== '%') {
      buffer += char
      index += 1
      continue
    }

    const wrapper = matchColorWrapper(value, index)
    if (wrapper) {
      flushText()
      if (wrapper.reset) {
        currentStyle = undefined
        currentGroup = undefined
      } else if (wrapper.style) {
        currentStyle = wrapper.style
        groupCounter += 1
        currentGroup = `style-${groupCounter}`
      }
      index += wrapper.consumed
      continue
    }

    const next = value[index + 1]
    if (next === undefined) {
      buffer += '%'
      index += 1
      continue
    }

    if (next === '%') {
      pushEscape('percent')
      index += 2
      continue
    }
    if (next === '[' || next === ']') {
      // Zero-width marker without a recognized color: keep the content.
      index += 2
      continue
    }
    if (next === ':') {
      const end = value.indexOf(':', index + 2)
      if (end !== -1) {
        pushEscape('variable', value.slice(index + 2, end))
        index = end + 1
        continue
      }
    }
    if (next === '`') {
      const end = value.indexOf('`', index + 2)
      if (end !== -1) {
        pushEscape('command', value.slice(index + 2, end))
        index = end + 1
        continue
      }
    }
    if (/[0-7]/.test(next)) {
      let digits = next
      let cursor = index + 2
      while (cursor < value.length && digits.length < 3 && /[0-7]/.test(value[cursor])) {
        digits += value[cursor]
        cursor += 1
      }
      pushEscape('octal', digits)
      index = cursor
      continue
    }

    const escape = syntaxToEscape(next)
    if (escape) {
      pushEscape(escape)
      index += 2
      continue
    }

    // Unknown escape: psql drops the % and prints the following text. Keep the
    // original bytes so an import/export round-trip is lossless.
    pushRawText(`%${next}`)
    index += 2
  }

  flushText()
  return elements
}

export function parsePsqlrc(source: string): ParseResult {
  const normalized = source.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const prompts: Partial<PromptSet> = {}
  const ignored: IgnoredLine[] = []
  const errors: string[] = []

  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    const match = /^\s*\\set\s+(PROMPT[123])(?:\s+(.*))?$/.exec(line)
    if (!match) {
      if (line.trim()) ignored.push({ line: index + 1, text: line.trim() })
      index += 1
      continue
    }

    const promptName = match[1]
    const key = PROMPT_KEY_BY_NAME[promptName]
    let raw = match[2] ?? ''

    if (raw.startsWith("'") || raw.startsWith('"')) {
      const quote = raw[0] as "'" | '"'
      let parsed = readQuoted(raw, quote)
      while (!parsed.closed && index + 1 < lines.length) {
        index += 1
        raw += `\n${lines[index]}`
        parsed = readQuoted(raw, quote)
      }
      if (!parsed.closed) {
        errors.push(`Line ${index + 1}: unterminated value for ${promptName}`)
        index += 1
        continue
      }
      prompts[key] = tokenizePromptValue(parsed.value)
    } else {
      const parsed = parseSetValue(raw)
      if (parsed.error) {
        errors.push(`Line ${index + 1}: ${parsed.error}`)
      }
      prompts[key] = tokenizePromptValue(parsed.value)
    }
    index += 1
  }

  return { prompts, ignored, errors }
}
