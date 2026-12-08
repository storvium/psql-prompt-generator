import { describe, expect, it } from 'vitest'
import {
  elementFragment,
  elementSyntax,
  elementsToPromptValue,
  escapeSetText,
  exportLines,
  exportPromptLine,
  exportPsqlrc,
} from '../export'
import type { PromptElement, PromptSet } from '../model'
import { escapeElement, newlineElement, textElement } from './fixtures'

function promptSet(
  prompt1: PromptElement[] = [],
  prompt2: PromptElement[] = [],
  prompt3: PromptElement[] = [],
): PromptSet {
  return { prompt1, prompt2, prompt3 }
}

describe('escapeSetText', () => {
  it('escapes both psql layers', () => {
    expect(escapeSetText("50% 'quoted' \\ path")).toBe("50%% ''quoted'' \\\\ path")
    expect(escapeSetText('a\nb')).toBe('a\\nb')
    expect(escapeSetText('a\r\nb')).toBe('a\\nb')
    expect(escapeSetText('%n', false)).toBe('%n')
  })
})

describe('elementsToPromptValue', () => {
  it('emits literal text, escapes and newline elements', () => {
    const elements = [
      textElement('Hi '),
      escapeElement('user'),
      textElement(' '),
      escapeElement('percent'),
      newlineElement(),
      escapeElement('database'),
    ]
    expect(elementsToPromptValue(elements)).toBe('Hi %n %%\\n%/')
  })

  it('wraps a styled element in a zero-width ANSI block', () => {
    const element = textElement('ok', { fg: 'red', bg: 'blue', bold: true })
    expect(elementsToPromptValue([element])).toBe('%[%033[31;44;1m%]ok%[%033[0m%]')
  })

  it('does not merge adjacent elements with the same style', () => {
    const style = { fg: 'green' as const }
    expect(elementsToPromptValue([textElement('a', style), textElement('b', style)])).toBe(
      '%[%033[32m%]a%[%033[0m%]%[%033[32m%]b%[%033[0m%]',
    )
  })

  it('merges an imported style group into one wrapper', () => {
    const style = { fg: 'green' as const }
    const a = textElement('a', style)
    const b = textElement('b', style)
    a.styleGroup = 'g1'
    b.styleGroup = 'g1'
    expect(elementsToPromptValue([a, b])).toBe('%[%033[32m%]ab%[%033[0m%]')
  })

  it('handles parameterised escapes and malformed octal values', () => {
    expect(
      elementsToPromptValue([
        escapeElement('variable', 'VERSION_NAME'),
        textElement(' '),
        escapeElement('command', 'date +%H:%M'),
        textElement(' '),
        escapeElement('octal', '033'),
      ]),
    ).toBe('%:VERSION_NAME: %`date +%H:%M` %033')
    expect(elementsToPromptValue([escapeElement('octal', '9')])).toBe('%%9')
  })

  it('exports unknown raw text verbatim at the prompt layer', () => {
    const raw = textElement('%q')
    raw.raw = true
    expect(elementsToPromptValue([raw])).toBe('%q')
  })

  it('exports an empty prompt as an empty string', () => {
    expect(elementsToPromptValue([])).toBe('')
  })
})

describe('prompt lines and full psqlrc', () => {
  const prompts = promptSet(
    [escapeElement('user'), textElement('@'), escapeElement('hostShort')],
    [escapeElement('r'), escapeElement('superuser'), textElement(' ')],
    [textElement('copy> ')],
  )

  it('creates a byte-exact PROMPTn line', () => {
    expect(exportPromptLine('prompt1', prompts.prompt1)).toBe("\\set PROMPT1 '%n@%m'")
    expect(exportLines(prompts)).toEqual({
      prompt1: "\\set PROMPT1 '%n@%m'",
      prompt2: "\\set PROMPT2 '%R%# '",
      prompt3: "\\set PROMPT3 'copy> '",
    })
  })

  it('creates a full psqlrc block with an optional header', () => {
    const block = exportPsqlrc(prompts)
    expect(block.split('\n')).toEqual([
      '-- psql prompt generated with psql Prompt Generator',
      '-- Paste into ~/.psqlrc (or another file sourced by psql).',
      "\\set PROMPT1 '%n@%m'",
      "\\set PROMPT2 '%R%# '",
      "\\set PROMPT3 'copy> '",
    ])
    expect(exportPsqlrc(prompts, { header: false })).not.toContain('--')
  })

  it('creates readable element syntax', () => {
    expect(elementSyntax(textElement('x'))).toBe('x')
    expect(elementSyntax(textElement(''))).toBe('(empty text)')
    expect(elementSyntax(newlineElement())).toBe('\\n')
    expect(elementSyntax(escapeElement('variable', 'DBNAME'))).toBe('%:name:')
    expect(elementSyntax(escapeElement('octal', '033'))).toBe('%033')
    expect(elementSyntax(escapeElement('percent'))).toBe('%%')
  })

  it('fragments newline and unsupported escape elements safely', () => {
    expect(elementFragment(newlineElement())).toBe('\\n')
    expect(elementFragment({ ...textElement('x'), kind: 'escape' })).toBe('')
  })
})

describe('datachomp/dotfiles fixture', () => {
  const source = [
    '\\set QUIET 1',
    "\\set PROMPT1 '%[%033[1m%]%M %n@%/%R%[%033[0m%]%# '",
    "\\set PROMPT2 '[more] %R > '",
  ].join('\n')

  it('round-trips the real PROMPT lines byte-for-byte', async () => {
    const { parsePsqlrc } = await import('../parse')
    const parsed = parsePsqlrc(source)
    expect(parsed.errors).toEqual([])
    expect(exportPromptLine('prompt1', parsed.prompts.prompt1 ?? [])).toBe(
      "\\set PROMPT1 '%[%033[1m%]%M %n@%/%R%[%033[0m%]%# '",
    )
    expect(exportPromptLine('prompt2', parsed.prompts.prompt2 ?? [])).toBe(
      "\\set PROMPT2 '[more] %R > '",
    )
  })
})
