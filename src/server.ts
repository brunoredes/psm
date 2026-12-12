// Server Components get this half through the "react-server" export condition; none of it reaches the browser.
import type { ReactNode } from 'react'
import { checkKind } from './core.ts'
import { draw, type Options, type TemplateProps } from './react.ts'

export type { Options, TemplateProps }

/** Binds a loader and your components to a `<Template>`. */
export function createTemplate(options: Options) {
  return async function Template({ kind, details, slot }: TemplateProps): Promise<ReactNode> {
    checkKind(kind)
    const [file, data] = await Promise.all([options.load(kind), settle(details, slot)])
    return draw(file, data, options)
  }
}

async function settle(details: TemplateProps['details'], slot: unknown) {
  const entries = Object.entries({ ...(await details), slot: slot ?? null })
  return Object.fromEntries(await Promise.all(entries.map(async ([k, v]) => [k, await v] as const)))
}
