// Used inside 'use client' files and in React apps without Server Components.
import { use, type ReactNode } from 'react'
import { checkKind } from './core.ts'
import { draw, type Options, type TemplateProps } from './react.ts'

export type { Options, TemplateProps }

const RETRY_AFTER_MS = 5_000

/** Binds a loader and your components to a `<Template>`. Wrap it in `<Suspense>`; promises in `details` must be stable between renders. */
export function createTemplate(options: Options) {
  const cache = new Map<string, Promise<unknown>>()

  async function load(kind: string) {
    return options.load(kind)
  }

  function cached(kind: string) {
    // On the server this Map would outlive every revalidation, so only the browser keeps kinds in memory.
    if (typeof window === 'undefined') return load(kind)
    let file = cache.get(kind)
    if (!file) {
      file = load(kind)
      // React re-renders after an error, so forgetting a failure at once would refetch in a tight loop.
      file.catch(() => setTimeout(() => cache.delete(kind), RETRY_AFTER_MS))
      cache.set(kind, file)
    }
    return file
  }

  return function Template({ kind, details, slot }: TemplateProps): ReactNode {
    checkKind(kind)
    const file = use(cached(kind))
    const entries = Object.entries({ ...read(details), slot: slot ?? null })
    return draw(file, Object.fromEntries(entries.map(([k, v]) => [k, read(v)])), options)
  }
}

const read = <T>(value: T | Promise<T>): T => (value instanceof Promise ? use(value) : value)
