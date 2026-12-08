import type { RenderLine } from '../render'
import type { Style } from '../colors'
import { createElement, type EscapeCode, type PromptElement } from '../model'

export function textElement(value: string, style?: Style, id?: string): PromptElement {
  const element = createElement('text', value, { style })
  if (id) element.id = id
  return element
}

export function escapeElement(
  escape: EscapeCode,
  value = '',
  style?: Style,
  id?: string,
): PromptElement {
  const element = createElement('escape', value, { escape, style })
  if (id) element.id = id
  return element
}

export function newlineElement(style?: Style, id?: string): PromptElement {
  const element = createElement('newline', '', { style })
  if (id) element.id = id
  return element
}

export function runsToText(lines: RenderLine[]): string[] {
  return lines.map((line) => line.map((run) => run.text).join(''))
}
