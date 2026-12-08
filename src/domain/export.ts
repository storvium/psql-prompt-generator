import { isStyleEmpty, STYLE_CLOSE_SEQUENCE, styleOpenSequence, stylesEqual } from './colors'
import { escapeMeta, escapeSyntax } from './escapes'
import type { PromptElement, PromptKey, PromptSet } from './model'
import { PROMPT_KEYS, PROMPT_LABELS } from './model'

/**
 * Escape a literal text run for the two psql layers at once:
 * - `\set` layer: `\` -> `\\`, `'` -> `''`, newline -> `\n`
 * - prompt layer: `%` -> `%%` (unless this is a preserved raw unknown escape)
 */
export function escapeSetText(value: string, escapePercent = true): string {
  let out = ''
  for (const char of value) {
    switch (char) {
      case '\\':
        out += '\\\\'
        break
      case "'":
        out += "''"
        break
      case '\n':
        out += '\\n'
        break
      case '\r':
        break
      case '%':
        out += escapePercent ? '%%' : '%'
        break
      default:
        out += char
    }
  }
  return out
}

/** Prompt-layer fragment for one element, before optional style wrappers. */
export function elementFragment(element: PromptElement): string {
  if (element.kind === 'newline') return '\\n'
  if (element.kind === 'text') return escapeSetText(element.value, !element.raw)
  if (!element.escape) return ''
  if (element.escape === 'octal' && !/^[0-7]+$/.test(element.value)) {
    // Never emit a malformed octal escape; fall back to literal text that psql can read.
    return escapeSetText(`%${element.value}`)
  }
  return escapeSyntax(element.escape, element.value)
}

function styleGroupFor(elements: PromptElement[], index: number): number {
  const element = elements[index]
  if (isStyleEmpty(element.style)) return 0
  if (!element.styleGroup) return 0
  let end = index + 1
  while (
    end < elements.length &&
    elements[end].styleGroup === element.styleGroup &&
    stylesEqual(elements[end].style, element.style)
  ) {
    end += 1
  }
  return end - index
}

export function elementsToPromptValue(elements: PromptElement[]): string {
  let out = ''
  let index = 0
  while (index < elements.length) {
    const element = elements[index]
    if (isStyleEmpty(element.style)) {
      out += elementFragment(element)
      index += 1
      continue
    }

    const groupedLength = styleGroupFor(elements, index)
    const fragments = elements
      .slice(index, index + Math.max(groupedLength, 1))
      .map(elementFragment)
      .join('')
    out += `${styleOpenSequence(element.style)}${fragments}${STYLE_CLOSE_SEQUENCE}`
    index += Math.max(groupedLength, 1)
  }
  return out
}

export function exportPromptLine(key: PromptKey, elements: PromptElement[]): string {
  return `\\set ${PROMPT_LABELS[key]} '${elementsToPromptValue(elements)}'`
}

interface PsqlrcOptions {
  /** Include a short generated-file header. Defaults to true. */
  header?: boolean
  /** Extra comment lines placed after the header. */
  notes?: string[]
}

export function exportPsqlrc(prompts: PromptSet, options: PsqlrcOptions = {}): string {
  const lines: string[] = []
  if (options.header !== false) {
    lines.push('-- psql prompt generated with psql Prompt Generator')
    lines.push('-- Paste into ~/.psqlrc (or another file sourced by psql).')
  }
  for (const key of PROMPT_KEYS) lines.push(exportPromptLine(key, prompts[key]))
  return lines.join('\n')
}

export function exportLines(prompts: PromptSet): Record<PromptKey, string> {
  return {
    prompt1: exportPromptLine('prompt1', prompts.prompt1),
    prompt2: exportPromptLine('prompt2', prompts.prompt2),
    prompt3: exportPromptLine('prompt3', prompts.prompt3),
  }
}

/**
 * Human-readable syntax for an element, used by the editor and palette.
 * This is display-only and is never used to produce exported bytes.
 */
export function elementSyntax(element: PromptElement): string {
  if (element.kind === 'newline') return '\\n'
  if (element.kind === 'text') return element.value || '(empty text)'
  if (!element.escape) return ''
  if (element.escape === 'octal') return `%${element.value || '033'}`
  return escapeMeta(element.escape).syntax
}
