import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html>', { url: 'http://localhost/' })
Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true })
const { act, Component, createElement: h, Suspense } = await import('react')
const { createRoot } = await import('react-dom/client')
const { createTemplate } = await import('../src/client.ts')

const kind = JSON.parse(readFileSync(new URL('../demo/cdn/kinds/product-list.json', import.meta.url), 'utf8'))
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

class Boundary extends Component<{ children?: React.ReactNode }> {
  override state = { error: '' }
  static getDerivedStateFromError = (error: Error) => ({ error: error.message })
  override render = () => this.state.error || this.props.children
}

test('a failing CDN shows the error after one request, then a later mount retries', async (t) => {
  const realSetTimeout = setTimeout
  t.mock.method(globalThis, 'setTimeout', (fn: () => void, ms: number) => realSetTimeout(fn, ms === 5_000 ? 300 : ms))
  let calls = 0
  const Template = createTemplate({
    load: async () => {
      if (++calls === 1) throw new Error('HTTP 503')
      return kind
    },
    components: { 'Buy Button': 'button' },
    assetUrl: (file) => `/${file}`,
  })
  const details = { title: Promise.resolve('Shoes'), products: [], faq: [] }
  const mount = async () => {
    const el = document.createElement('div')
    const root = createRoot(el, { onCaughtError() {} })
    await act(async () => root.render(h(Boundary, null, h(Suspense, { fallback: '...' }, h(Template, { kind: 'product-list', details })))))
    await act(() => wait(50))
    return el
  }
  assert.equal((await mount()).textContent, 'HTTP 503')
  assert.equal(calls, 1)
  await wait(350)
  assert.equal((await mount()).querySelector('h1')?.textContent, 'Shoes')
  assert.equal(calls, 2)
})
