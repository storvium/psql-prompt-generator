import { escapeMeta, escapeSupported } from './escapes'
import { PROMPT_KEYS, PROMPT_LABELS } from './model'
import type { Config, PromptElement, PromptKey } from './model'

type WarningSeverity = 'warning' | 'info'

export interface ConfigWarning {
  code:
    | 'raw-ansi'
    | 'unsupported-version'
    | 'server-degraded'
    | 'width-outside-prompt2'
    | 'unknown-escape'
  severity: WarningSeverity
  message: string
  prompt?: PromptKey
  elementId?: string
}

const ESCAPE_CHAR = String.fromCharCode(27)
const RAW_ANSI_RE = new RegExp(`(?:${ESCAPE_CHAR}|%0?33)\\[[0-9;]*m`)

function rawAnsiInText(element: PromptElement): boolean {
  if (element.kind !== 'text') return false
  return RAW_ANSI_RE.test(element.value)
}

function rawAnsiOctal(element: PromptElement): boolean {
  return (
    element.kind === 'escape' &&
    element.escape === 'octal' &&
    element.value.replace(/^0+/, '') === '33'
  )
}

export function elementWarnings(
  config: Config,
  prompt: PromptKey,
  element: PromptElement,
): ConfigWarning[] {
  const warnings: ConfigWarning[] = []
  const context = config.context
  const label = PROMPT_LABELS[prompt]

  if (rawAnsiInText(element) || rawAnsiOctal(element)) {
    warnings.push({
      code: 'raw-ansi',
      severity: 'warning',
      prompt,
      elementId: element.id,
      message:
        'Raw ANSI escape outside a styled segment. It is not marked zero-width. Use the color controls on an element instead.',
    })
  }

  if (element.kind === 'escape' && element.escape) {
    const meta = escapeMeta(element.escape)
    if (!escapeSupported(element.escape, context.psqlVersion)) {
      warnings.push({
        code: 'unsupported-version',
        severity: 'warning',
        prompt,
        elementId: element.id,
        message: `${meta.syntax} is not supported by psql ${context.psqlVersion}. psql will print the escape without the leading %.`,
      })
    }
    if (element.escape === 'width' && prompt !== 'prompt2') {
      warnings.push({
        code: 'width-outside-prompt2',
        severity: 'warning',
        prompt,
        elementId: element.id,
        message: `%w is only meaningful in PROMPT2, but it is used in ${label}.`,
      })
    }
    if (element.escape === 'searchPath' && context.serverVersion < 18) {
      warnings.push({
        code: 'server-degraded',
        severity: 'info',
        prompt,
        elementId: element.id,
        message: `%S renders ? against PostgreSQL ${context.serverVersion}; it needs a server 18 or newer.`,
      })
    }
    if (element.escape === 'primaryStandby' && context.serverVersion < 14) {
      warnings.push({
        code: 'server-degraded',
        severity: 'info',
        prompt,
        elementId: element.id,
        message: `%i renders ? against PostgreSQL ${context.serverVersion}; it needs a server 14 or newer.`,
      })
    }
    if (element.escape === 'command') {
      warnings.push({
        code: 'unknown-escape',
        severity: 'info',
        prompt,
        elementId: element.id,
        message:
          'Shell command output cannot run in a browser; the preview shows the sample command text.',
      })
    }
  }

  if (element.raw) {
    warnings.push({
      code: 'unknown-escape',
      severity: 'info',
      prompt,
      elementId: element.id,
      message:
        'Unrecognized escape imported verbatim. psql drops the % and prints the following character.',
    })
  }

  return warnings
}

export function collectWarnings(config: Config): ConfigWarning[] {
  const warnings: ConfigWarning[] = []
  for (const prompt of PROMPT_KEYS) {
    for (const element of config.prompts[prompt]) {
      warnings.push(...elementWarnings(config, prompt, element))
    }
  }
  return warnings
}
