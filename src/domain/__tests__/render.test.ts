import { describe, expect, it } from 'vitest'
import { renderPrompt } from '../render'
import { DEFAULT_CONTEXT, type PromptElement, type PromptSet, type SessionContext } from '../model'
import { escapeElement, newlineElement, runsToText, textElement } from './fixtures'

function set(
  prompt1: PromptElement[] = [],
  prompt2: PromptElement[] = [],
  prompt3: PromptElement[] = [],
): PromptSet {
  return { prompt1, prompt2, prompt3 }
}

function context(patch: Partial<SessionContext> = {}): SessionContext {
  return { ...DEFAULT_CONTEXT, ...patch }
}

function text(
  prompts: PromptSet,
  prompt: 'prompt1' | 'prompt2' | 'prompt3',
  variant: Parameters<typeof renderPrompt>[2],
  ctx = context(),
): string[] {
  return runsToText(renderPrompt(prompts, prompt, variant, ctx).lines)
}

describe('renderPrompt basic values', () => {
  it('renders every context escape', () => {
    const prompts = set([
      escapeElement('user'),
      textElement('|'),
      escapeElement('database'),
      textElement('|'),
      escapeElement('databaseTilde'),
      textElement('|'),
      escapeElement('hostShort'),
      textElement('|'),
      escapeElement('hostFull'),
      textElement('|'),
      escapeElement('port'),
      textElement('|'),
      escapeElement('superuser'),
      textElement('|'),
      escapeElement('pid'),
      textElement('|'),
      escapeElement('service'),
      textElement('|'),
      escapeElement('searchPath'),
      textElement('|'),
      escapeElement('primaryStandby'),
      textElement('|'),
      escapeElement('pipeline'),
      textElement('|'),
      escapeElement('lineNumber'),
      textElement('|'),
      escapeElement('percent'),
    ])
    expect(text(prompts, 'prompt1', 'idle')).toEqual([
      'app_admin|shop|shop|db1|db1.example.com|5432|>|99672|mypg|"$user", public|primary|off|1|%',
    ])
  })

  it('renders tilde for the default database', () => {
    expect(
      text(
        set([escapeElement('databaseTilde')]),
        'prompt1',
        'idle',
        context({ isDefaultDb: true }),
      ),
    ).toEqual(['~'])
  })

  it('renders superuser marker', () => {
    expect(
      text(set([escapeElement('superuser')]), 'prompt1', 'idle', context({ superuser: true })),
    ).toEqual(['#'])
  })

  it('renders known psql variables and blanks unknown ones', () => {
    const prompts = set([
      escapeElement('variable', 'VERSION_NAME'),
      textElement('|'),
      escapeElement('variable', 'DBNAME'),
      textElement('|'),
      escapeElement('variable', 'USER'),
      textElement('|'),
      escapeElement('variable', 'HOST'),
      textElement('|'),
      escapeElement('variable', 'PORT'),
      textElement('|'),
      escapeElement('variable', 'MISSING'),
    ])
    expect(text(prompts, 'prompt1', 'idle')).toEqual(['18.0|shop|app_admin|db1.example.com|5432|'])
  })

  it('uses the sample command for shell escapes', () => {
    expect(text(set([escapeElement('command', 'date')]), 'prompt1', 'idle')).toEqual([
      'date +%H:%M',
    ])
  })

  it('renders octal characters and hides control characters', () => {
    expect(text(set([escapeElement('octal', '101')]), 'prompt1', 'idle')).toEqual(['A'])
    expect(text(set([escapeElement('octal', '033'), textElement('x')]), 'prompt1', 'idle')).toEqual(
      ['x'],
    )
    expect(text(set([escapeElement('octal', '9')]), 'prompt1', 'idle')).toEqual(['%9'])
  })
})

describe('%R and %x by state', () => {
  const prompts = set([escapeElement('r'), escapeElement('txnStatus')])

  it('renders PROMPT1 context markers', () => {
    expect(text(prompts, 'prompt1', 'idle')).toEqual(['='])
    expect(text(prompts, 'prompt1', 'transaction')).toEqual(['=*'])
    expect(text(prompts, 'prompt1', 'failed')).toEqual(['=!'])
    expect(text(prompts, 'prompt1', 'disconnected')).toEqual(['!'])
    expect(text(prompts, 'prompt1', 'singleline')).toEqual(['^'])
    expect(text(prompts, 'prompt1', 'inactive-if')).toEqual(['@'])
  })

  it('renders PROMPT2 context markers', () => {
    const prompt2 = set([], [escapeElement('r'), escapeElement('txnStatus')])
    expect(text(prompt2, 'prompt2', 'command')).toEqual(['-'])
    expect(text(prompt2, 'prompt2', 'comment')).toEqual(['*'])
    expect(text(prompt2, 'prompt2', 'string')).toEqual(["'"])
    expect(text(prompt2, 'prompt2', 'identifier')).toEqual(['"'])
    expect(text(prompt2, 'prompt2', 'dollar')).toEqual(['$'])
    expect(text(prompt2, 'prompt2', 'paren')).toEqual(['('])
  })

  it('renders PROMPT3 without a context marker', () => {
    expect(text(prompts, 'prompt3', 'copy')).toEqual([''])
  })

  it('renders unknown transaction status from context', () => {
    const prompt2 = set([], [escapeElement('r'), escapeElement('txnStatus')])
    expect(text(prompt2, 'prompt2', 'command', context({ txnState: 'unknown' }))).toEqual(['-?'])
  })
})

describe('version gates', () => {
  it('degrades %S and %i by server version', () => {
    const prompts = set([
      escapeElement('searchPath'),
      textElement('|'),
      escapeElement('primaryStandby'),
    ])
    expect(
      text(prompts, 'prompt1', 'idle', context({ psqlVersion: 19, serverVersion: 17 })),
    ).toEqual(['?|primary'])
    expect(
      text(prompts, 'prompt1', 'idle', context({ psqlVersion: 19, serverVersion: 13 })),
    ).toEqual(['?|?'])
  })

  it('prints unsupported escapes without the leading percent', () => {
    const prompts = set([
      escapeElement('service'),
      textElement('|'),
      escapeElement('command', 'date'),
      textElement('|'),
      escapeElement('searchPath'),
    ])
    expect(text(prompts, 'prompt1', 'idle', context({ psqlVersion: 13 }))).toEqual(['s|`date`|S'])
  })

  it('measures %w from the last PROMPT1 line and only in PROMPT2', () => {
    const prompts = set(
      [escapeElement('user'), textElement('@'), escapeElement('hostShort')],
      [escapeElement('width'), textElement('>')],
    )
    expect(renderPrompt(prompts, 'prompt1', 'idle', context()).lastLineWidth).toBe(13)
    expect(text(prompts, 'prompt2', 'command')).toEqual([`${' '.repeat(13)}>`])
    expect(text(set([escapeElement('width')]), 'prompt1', 'idle')).toEqual([''])
  })
})

describe('styles, lines and measurement', () => {
  it('attaches styles to runs and merges adjacent equal runs', () => {
    const prompts = set([
      textElement('a', { fg: 'red' }),
      textElement('b', { fg: 'red' }),
      textElement('c', { fg: 'blue', bold: true }),
      newlineElement(),
      textElement('d'),
    ])
    const result = renderPrompt(prompts, 'prompt1', 'idle', context())
    expect(result.lines).toHaveLength(2)
    expect(result.lines[0]).toEqual([
      { text: 'ab', fg: 'red' },
      { text: 'c', fg: 'blue', bold: true },
    ])
    expect(result.lines[1]).toEqual([{ text: 'd' }])
  })

  it('handles literal newlines inside a text element', () => {
    const prompts = set([textElement('a\nb')])
    const result = renderPrompt(prompts, 'prompt1', 'idle', context())
    expect(runsToText(result.lines)).toEqual(['a', 'b'])
    expect(result.totalWidth).toBe(2)
  })

  it('ignores empty text and elements without an escape', () => {
    const emptyText = textElement('')
    const brokenEscape = { ...escapeElement('user'), escape: undefined }
    const result = renderPrompt(set([emptyText, brokenEscape]), 'prompt1', 'idle', context())
    expect(runsToText(result.lines)).toEqual([''])
  })

  it('renders unknown imported escapes without the leading percent', () => {
    const raw = textElement('%q')
    raw.raw = true
    expect(text(set([raw]), 'prompt1', 'idle')).toEqual(['q'])
  })
})
