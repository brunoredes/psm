import { createElement, type ElementType, type ReactNode } from 'react'
import { render, type Data, type FigmaExport } from './core.ts'

export interface Options {
  /** Returns the Figma JSON for a kind, or a promise of it. The app owns this, so it decides URLs and caching. */
  load(kind: string): unknown
  /** Figma component name -> your component, HTML tag or custom element name. */
  components: Record<string, ElementType>
  /** Maps an exported file name ("<imageRef>.png", "<layer id>.svg") to its URL. */
  assetUrl(file: string): string
}

export interface TemplateProps {
  kind: string
  /** Values for the `{named}` layers. The whole object, or any entry, may be a promise. */
  details?: Data | Promise<Data>
  /** Content for the layer named `{slot}`: JSX or `{ "$type": ... }` JSON. */
  slot?: unknown
}

// Symbol check, not isValidElement: JSX passed from a server to a client component can arrive as a lazy wrapper.
// JSON cannot contain symbols, so data cannot fake this.
const isElement = (v: unknown) => typeof v === 'object' && v !== null && typeof (v as { $$typeof?: unknown }).$$typeof === 'symbol'

export function draw(file: unknown, data: Data, { components, assetUrl }: Options): ReactNode {
  return render<ReactNode>(file as FigmaExport, data, {
    h: (type, props, ...children) => createElement(type as ElementType, props, ...(children as ReactNode[])),
    isElement,
    components,
    assetUrl,
  })
}
