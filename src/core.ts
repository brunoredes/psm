// No React in this file: it calls an injected `h`, so a web component can reuse it with the DOM.
import type { GetFileNodesResponse, InstanceNode, Node } from '@figma/rest-api-spec'

export type FigmaExport = Pick<GetFileNodesResponse['nodes'][string], 'document' | 'components' | 'componentSets'>
export type Data = Record<string, unknown>
export interface Env<E> {
  h(type: unknown, props: Data, ...children: unknown[]): E
  isElement(value: unknown): boolean
  /** Figma component name -> whatever `h` accepts. Nothing else can be rendered from JSON. */
  components: Data
  /** Figma's JSON only holds ids for images and icons; this turns an exported file name into its URL. */
  assetUrl(file: string): string
}

const TAGS = new Set('h1 h2 h3 h4 h5 h6 p ul ol li section article header footer main nav aside figure'.split(' '))
const DRAWN = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'ELLIPSE', 'REGULAR_POLYGON'])
const BANNED_KEYS = ['dangerouslySetInnerHTML', '__proto__']

/** `kind` ends up in a URL or file path, so "../x" or "https://evil.test/x" must not get that far. */
export function checkKind(kind: string) {
  if (!/^[a-z0-9-]+$/.test(kind)) throw new Error(`Invalid template kind ${JSON.stringify(kind)}`)
}

/**
 * Draws a Figma export. A layer named `{x}` takes its content from `data.x`:
 * text replaces the text, a list repeats the first layer inside, an element or `{ $type }` JSON fills the layer,
 * an object feeds the layers inside, `true` keeps the design as is, null/false hides it, and a missing value throws.
 * A name starting with an HTML tag (`h1 {title}`) also picks the tag.
 *
 * shortcut: borders, shadows, gradients, rotation and per-character text styles are ignored, add them when a real export needs them.
 */
export function render<E>(file: FigmaExport, data: Data, env: Env<E>): E | null {
  const { h, isElement, components, assetUrl } = env
  if (!isRecord(file) || !isRecord(file.document)) throw new Error('Not a Figma export: it has no "document"')
  return renderNode(file.document, data, file.document.name, { isRoot: true })

  function renderNode(
    node: Node,
    scope: Data,
    path: string,
    { isRoot = false, key, item }: { isRoot?: boolean; key?: unknown; item?: Data } = {},
  ): E | null {
    if ('visible' in node && node.visible === false) return null
    const name = /\{(\w+)\}\s*$/.exec(node.name)?.[1]
    if (!name && node.name.includes('{')) throw new Error(`${path}: the layer name must end in one {name}`)
    const value = name && Object.hasOwn(scope, name) ? scope[name] : undefined
    if (name && value === undefined)
      throw new Error(`${path}: no "${name}" in details (it has: ${Object.keys(scope).join(', ') || 'nothing'})`)
    if (value === null || value === false) return null

    const word = /^[a-z]\w*/.exec(node.name)?.[0] ?? ''
    const tag = TAGS.has(word) ? word : undefined
    const keyed: Data = key === undefined ? {} : { key }
    const props: Data = { ...keyed, style: toStyle(node, isRoot, assetUrl) }

    if (node.type === 'TEXT') {
      // Text never accepts JSON objects: that is what stops HTTP data from injecting a component.
      if (name && typeof value !== 'string' && typeof value !== 'number' && !isElement(value))
        throw new Error(`${path}: needs text, got ${typeof value}`)
      return h(tag ?? 'span', props, name ? value : node.characters)
    }

    const bound = name !== undefined && value !== true
    if (bound && (isElement(value) || isComponentJson(value))) return h(tag ?? 'div', props, fromJson(value, path))

    if (node.type === 'INSTANCE') {
      const component = componentName(node)
      if (Object.hasOwn(components, component)) {
        if (bound && !isRecord(value)) throw new Error(`${path}: needs an object of ${component} props`)
        const own = fromJson(bound ? value : (item ?? {}), path) as Data
        return h(components[component], { ...instanceProps(node), ...own, ...keyed })
      }
    }

    const layers: readonly Node[] = 'children' in node && !DRAWN.has(node.type) ? node.children : []
    const picture = pictureFile(node)
    if (picture && !layers.length) {
      const given = bound ? fromJson(value, path) : { src: assetUrl(picture), alt: DRAWN.has(node.type) ? '' : node.name }
      if (typeof given !== 'string' && !(isRecord(given) && typeof given.src === 'string'))
        throw new Error(`${path}: needs an image URL or { src, alt }`)
      return h('img', { alt: '', ...props, ...(typeof given === 'string' ? { src: given } : given) })
    }
    if (!('children' in node) && node.type !== 'RECTANGLE') throw new Error(`${path}: ${node.type} layers are not supported`)

    const layout = 'layoutMode' in node ? node.layoutMode : undefined
    if (layout === 'GRID') throw new Error(`${path}: grid layout is not supported yet, use horizontal or vertical auto layout`)
    if (layers.length > 1 && layout !== 'HORIZONTAL' && layout !== 'VERTICAL') throw new Error(`${path}: needs auto layout`)

    const draw = (inner: Data) => layers.map((child) => renderNode(child, inner, `${path} > ${child.name}`))
    let content: unknown[]
    if (!bound) content = draw(scope)
    else if (Array.isArray(value)) content = value.map((entry, i) => renderItem(entry, i, layers[0], `${path}[${i}]`))
    else content = isRecord(value) ? draw(value) : [value]
    return h(tag ?? 'div', tag === 'ul' || tag === 'ol' ? { ...props, style: { ...(props.style as Data), listStyle: 'none' } } : props, ...content)
  }

  function renderItem(entry: unknown, index: number, sample: Node | undefined, path: string) {
    if (!isRecord(entry) || isElement(entry) || isComponentJson(entry)) return fromJson(entry, path)
    if (!sample) throw new Error(`${path}: a list needs one sample layer inside`)
    return renderNode(sample, entry, `${path} > ${sample.name}`, { key: entry.id ?? index, item: entry })
  }

  function componentName(node: InstanceNode) {
    const component = file.components?.[node.componentId]
    const set = component?.componentSetId ? file.componentSets?.[component.componentSetId] : undefined
    return set?.name ?? component?.name ?? node.name
  }

  /** Turns `{ "$type": "Badge", ... }` into a registered component and leaves other data alone. */
  function fromJson(value: unknown, path: string): unknown {
    if (Array.isArray(value)) return value.map((v, i) => fromJson(v, `${path}[${i}]`))
    if (!isRecord(value) || isElement(value)) return value
    const banned = BANNED_KEYS.find((k) => Object.hasOwn(value, k))
    if (banned) throw new Error(`${path}: "${banned}" is not allowed`)
    const { $type, ...rest } = value
    const props = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, fromJson(v, `${path}.${k}`)]))
    if ($type === undefined) return props
    if (typeof $type !== 'string' || !Object.hasOwn(components, $type))
      throw new Error(`${path}: component ${JSON.stringify($type)} is not registered`)
    const { children, ...attrs } = props
    return h(components[$type], attrs, ...(Array.isArray(children) ? children : [children]))
  }
}

const isRecord = (v: unknown): v is Data =>
  typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype
const isComponentJson = (v: unknown) => isRecord(v) && Object.hasOwn(v, '$type')

const imageFill = (node: Node) => {
  const fill = 'fills' in node ? node.fills?.find((f) => f.type === 'IMAGE' && f.visible !== false) : undefined
  return fill?.type === 'IMAGE' ? fill : undefined
}

/** File name the export must provide: images by Figma's imageRef, icons by layer id. */
function pictureFile(node: Node) {
  if (DRAWN.has(node.type)) return `${node.id.replace(/\W/g, '-')}.svg`
  const image = imageFill(node)
  return image && `${image.imageRef}.png`
}

/** Figma suffixes property names with an id ("Label#12:0" -> "label"). */
function instanceProps(node: InstanceNode): Data {
  return Object.fromEntries(
    Object.entries(node.componentProperties ?? {}).map(([name, { value }]) => {
      const clean = name.replace(/#.*$/, '')
      return [clean.charAt(0).toLowerCase() + clean.slice(1), value]
    }),
  )
}

const ALIGN = { MIN: 'flex-start', CENTER: 'center', MAX: 'flex-end', SPACE_BETWEEN: 'space-between', BASELINE: 'baseline' }
const px = (n: number | undefined) => (n ? `${n}px` : undefined)

function toStyle(node: Node, isRoot: boolean, assetUrl: Env<unknown>['assetUrl']): Data {
  const s: Data = { margin: '0', padding: '0', boxSizing: 'border-box' }
  if ('layoutMode' in node && (node.layoutMode === 'HORIZONTAL' || node.layoutMode === 'VERTICAL')) {
    s.display = 'flex'
    s.flexDirection = node.layoutMode === 'HORIZONTAL' ? 'row' : 'column'
    s.flexWrap = node.layoutWrap === 'WRAP' ? 'wrap' : undefined
    s.gap = node.layoutWrap === 'WRAP' ? `${node.counterAxisSpacing ?? node.itemSpacing ?? 0}px ${node.itemSpacing ?? 0}px` : px(node.itemSpacing)
    s.justifyContent = ALIGN[node.primaryAxisAlignItems ?? 'MIN']
    s.alignItems = ALIGN[node.counterAxisAlignItems ?? 'MIN']
    s.padding = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map((p) => `${p ?? 0}px`).join(' ')
  }
  if ('layoutGrow' in node && node.layoutGrow === 1) s.flex = '1 1 0'
  if ('layoutAlign' in node && node.layoutAlign === 'STRETCH') s.alignSelf = 'stretch'

  const image = imageFill(node)
  const isPicture = DRAWN.has(node.type) || (image !== undefined && !('children' in node && node.children.length))
  // The root fills its container: a template drawn 1440px wide must still fit a phone.
  if ((!isRoot || isPicture) && 'absoluteBoundingBox' in node && node.absoluteBoundingBox) {
    const { width, height } = node.absoluteBoundingBox
    const sizing = (axis: 'layoutSizingHorizontal' | 'layoutSizingVertical') =>
      (axis in node ? (node as { [A in typeof axis]?: string })[axis] : undefined) ?? (isPicture ? 'FIXED' : undefined)
    if (sizing('layoutSizingHorizontal') === 'FIXED') s.width = px(width)
    if (sizing('layoutSizingVertical') === 'FIXED') s.height = px(height)
  }
  if ('cornerRadius' in node) s.borderRadius = px(node.cornerRadius)
  if ('opacity' in node && node.opacity !== undefined) s.opacity = String(node.opacity)

  const fit = image?.scaleMode === 'FIT' ? 'contain' : 'cover'
  if (image && isPicture) s.objectFit = fit
  else if (image) {
    s.backgroundImage = `url(${JSON.stringify(assetUrl(`${image.imageRef}.png`))})`
    s.backgroundSize = fit
    s.backgroundPosition = 'center'
  }
  const solid = !isPicture && 'fills' in node ? node.fills?.find((f) => f.type === 'SOLID' && f.visible !== false) : undefined
  if (solid?.type === 'SOLID') {
    const { r, g, b, a } = solid.color
    const rgb = [r, g, b].map((c) => Math.round(c * 255)).join(', ')
    s[node.type === 'TEXT' ? 'color' : 'backgroundColor'] = `rgba(${rgb}, ${a * (solid.opacity ?? 1)})`
  }
  if (node.type === 'TEXT') {
    s.fontFamily = node.style.fontFamily && JSON.stringify(node.style.fontFamily)
    s.fontWeight = node.style.fontWeight === undefined ? undefined : String(node.style.fontWeight)
    s.fontSize = px(node.style.fontSize)
    s.lineHeight = px(node.style.lineHeightPx)
    s.letterSpacing = px(node.style.letterSpacing)
    s.textAlign = node.style.textAlignHorizontal?.replace('JUSTIFIED', 'justify').toLowerCase()
  }
  return Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined))
}
