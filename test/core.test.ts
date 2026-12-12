import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkKind, render, type Data, type FigmaExport } from '../src/core.ts'

class Html {
  text: string
  constructor(text: string) {
    this.text = text
  }
}
const sample = readFileSync(new URL('../demo/cdn/kinds/product-list.json', import.meta.url), 'utf8')
const parse = (json = sample) => JSON.parse(json) as FigmaExport

function draw(data: Data, file = parse(), withStyle = false) {
  const html = render<Html>(file, data, {
    components: { 'Buy Button': 'ds-button', Badge: 'ds-badge' },
    assetUrl: (f) => `/img/${f}`,
    isElement: (v) => v instanceof Html,
    h: (type, { style, key: _, ...props }, ...kids) => {
      const attrs = Object.entries({ ...props, ...(withStyle ? { style } : {}) }).map(([k, v]) => ` ${k}=${JSON.stringify(v)}`)
      return new Html(`<${type}${attrs.join('')}>${kids.flat().map((k) => (k instanceof Html ? k.text : (k ?? ''))).join('')}</${type}>`)
    },
  })
  return html?.text ?? ''
}
const item = { photo: '/p.png', name: 'Boot', price: 9, badge: null, buy: { sku: 'x' } }
const ok: Data = { title: 'Shoes', products: [item], faq: [], slot: null }
const without = (data: Data, key: string) => Object.fromEntries(Object.entries(data).filter(([k]) => k !== key))

/** A one-layer kind: the sample's root with `layer` as its only child. */
function only(layer: object, extra: object = {}): FigmaExport {
  const file = parse()
  return { ...file, document: { ...file.document, name: 'section', children: [layer], ...extra } as FigmaExport['document'] }
}
const box = { absoluteBoundingBox: { x: 0, y: 0, width: 200, height: 100 }, fills: [] }
const text = (name: string) => ({ id: '2:1', type: 'TEXT', name, characters: 'SAMPLE', style: {}, ...box })

test('a list repeats the first sample and ignores the others', () => {
  const html = draw({ ...ok, products: [item, { ...item, name: 'Sandal' }] })
  assert.equal(html.match(/<ds-button/g)?.length, 2)
  assert.match(html, /Boot.*Sandal/)
  assert.doesNotMatch(html, /Sample [ABC]/)
})

test('the layer name picks the tag, and design-only text stays', () => {
  const html = draw(ok)
  assert.match(html, /^<section>.*<h1>Shoes<\/h1>.*Prices include tax/)
})

test('null hides a layer, true keeps the design, 0 is content', () => {
  assert.doesNotMatch(draw(ok), /New/)
  assert.match(draw({ ...ok, products: [{ ...item, price: 0 }] }), /<span>0<\/span>/)
  const frame = { id: '2:2', type: 'FRAME', name: '{promo}', children: [text('note')], ...box }
  assert.match(draw({ promo: true }, only(frame)), /SAMPLE/)
  assert.doesNotMatch(draw({ promo: false }, only(frame)), /SAMPLE/)
})

test('missing values and unreadable layer names fail instead of showing sample text', () => {
  assert.throws(
    () => draw({ ...ok, products: [without(item, 'name')] }),
    /ul \{products\}\[0\] > li > h2 \{name\}: no "name" in details \(it has: photo, price, badge, buy\)/,
  )
  assert.throws(() => draw({ ...ok, title: undefined }), /no "title"/)
  assert.throws(() => draw({}, only(text('{first name}'))), /must end in one \{name\}/)
  assert.equal(draw({ price: '$5' }, only(text('Price {price}'))), '<section><span>$5</span></section>')
})

test('outer values do not leak into list items', () => {
  assert.throws(() => draw({ ...ok, badge: 'OUTER', products: [without(item, 'badge')] }), /no "badge"/)
})

test('a list whose sample is a registered component passes each item as props', () => {
  const instance = { id: '2:3', type: 'INSTANCE', name: 'any', componentId: '9:1', children: [], ...box }
  const list = { id: '2:4', type: 'FRAME', name: 'ul {links}', children: [instance], ...box }
  assert.match(draw({ links: [{ label: 'A' }, { label: 'B' }] }, only(list)), /<ds-button label="A"><\/ds-button><ds-button label="B">/)
})

test('a frame with an image fill keeps its children and becomes a background', () => {
  const hero = { id: '2:5', type: 'FRAME', name: 'hero', children: [text('{title}')], ...box, fills: [{ type: 'IMAGE', scaleMode: 'FILL', imageRef: 'abc' }] }
  const html = draw({ title: 'Hi' }, only(hero), true)
  assert.match(html, /\/img\/abc\.png/)
  assert.match(html, /Hi/)
})

test('an icon exported on its own keeps its size', () => {
  const icon = { id: '1:1', type: 'VECTOR', name: 'Vector 1', absoluteBoundingBox: { x: 0, y: 0, width: 64, height: 104 }, fills: [] }
  const html = draw({}, { ...parse(), document: icon as unknown as FigmaExport['document'] }, true)
  assert.match(html, /"width":"64px","height":"104px"/)
  assert.match(html, /src="\/img\/1-1\.svg"/)
})

test('layouts that would render wrongly are refused', () => {
  assert.throws(() => draw({}, only(text('a'), { layoutMode: 'GRID' })), /grid layout is not supported/)
  assert.throws(() => draw({}, only(text('a'), { layoutMode: 'NONE', children: [text('a'), text('b')] })), /needs auto layout/)
  assert.throws(() => draw({}, {} as FigmaExport), /Not a Figma export/)
})

test('HTTP data cannot inject a component or raw HTML', () => {
  const evil = { __html: '<img src=x onerror=alert(1)>' }
  assert.throws(() => draw({ ...ok, title: { $type: 'Badge', children: 'x' } }), /needs text, got object/)
  assert.throws(() => draw({ ...ok, slot: { $type: 'script', children: 'x' } }), /"script" is not registered/)
  assert.throws(() => draw({ ...ok, slot: { $type: 'constructor' } }), /not registered/)
  for (const bad of [
    { products: [{ ...item, buy: { dangerouslySetInnerHTML: evil } }] },
    { products: [{ ...item, buy: JSON.parse('{"__proto__":{"dangerouslySetInnerHTML":{}}}') }] },
    { products: [{ ...item, photo: { src: 'x', dangerouslySetInnerHTML: evil } }] },
    { slot: { $type: 'Badge', box: { dangerouslySetInnerHTML: evil } } },
  ])
    assert.throws(() => draw({ ...ok, ...bad }), /is not allowed/)
  assert.match(draw({ ...ok, slot: { $type: 'Badge', tone: 'green', children: 'New' } }), /<ds-badge tone="green">New<\/ds-badge>/)
})

test('kind cannot leave its folder', () => {
  checkKind('product-list')
  for (const kind of ['../x', 'https://evil.test/x', 'a/b', '']) assert.throws(() => checkKind(kind), /Invalid template kind/)
})
