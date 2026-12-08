import { describe, expect, it } from 'vitest'
import { collectWarnings, elementWarnings } from '../validate'
import { createDefaultConfig, type Config, type PromptElement, type PromptKey } from '../model'
import { escapeElement, textElement } from './fixtures'

function configWith(element: PromptElement, prompt: PromptKey = 'prompt1'): Config {
  const config = createDefaultConfig()
  config.prompts[prompt] = [element]
  return config
}

function codes(config: Config, prompt: PromptKey = 'prompt1', element?: PromptElement) {
  return elementWarnings(config, prompt, element ?? config.prompts[prompt][0]).map(
    (item) => item.code,
  )
}

describe('warnings', () => {
  it('reports raw ANSI text and raw octal ESC', () => {
    expect(codes(configWith(textElement('%033[31mred')))).toContain('raw-ansi')
    expect(codes(configWith(textElement('\u001b[31mred')))).toContain('raw-ansi')
    expect(codes(configWith(escapeElement('octal', '033')))).toContain('raw-ansi')
    expect(codes(configWith(textElement('plain')))).not.toContain('raw-ansi')
  })

  it('reports escapes unsupported by the selected psql version', () => {
    const config = configWith(escapeElement('service'))
    config.context.psqlVersion = 17
    expect(codes(config)).toContain('unsupported-version')
  })

  it('reports %w outside PROMPT2', () => {
    expect(codes(configWith(escapeElement('width')), 'prompt1')).toContain('width-outside-prompt2')
    expect(codes(configWith(escapeElement('width')), 'prompt2')).not.toContain(
      'width-outside-prompt2',
    )
  })

  it('adds informational notes for server degradation and shell commands', () => {
    const config = createDefaultConfig()
    config.context.serverVersion = 13
    config.prompts.prompt1 = [escapeElement('searchPath'), escapeElement('primaryStandby')]
    const warnings = collectWarnings(config)
    expect(warnings.filter((warning) => warning.code === 'server-degraded')).toHaveLength(2)
    expect(warnings.every((warning) => warning.severity === 'info')).toBe(true)

    const commandConfig = configWith(escapeElement('command', 'date'))
    expect(codes(commandConfig)).toContain('unknown-escape')
  })

  it('notes raw imported escapes', () => {
    const raw = textElement('%q')
    raw.raw = true
    expect(codes(configWith(raw))).toContain('unknown-escape')
  })

  it('returns no warnings for the default demo config', () => {
    expect(collectWarnings(createDefaultConfig())).toEqual([])
  })

  it('scopes warnings to the prompt and element', () => {
    const element = escapeElement('width')
    const config = configWith(element)
    const warning = elementWarnings(config, 'prompt1', element)[0]
    expect(warning.prompt).toBe('prompt1')
    expect(warning.elementId).toBe(element.id)
  })
})
