# msp

Renders Figma-exported JSON in Next 16 / React 19, under SSG, ISR, SSR and CSR.

```tsx
// lib/template.tsx (not app/template.tsx: Next reserves that name)
import { createTemplate } from 'msp'

export const Template = createTemplate({
  async load(kind) {
    const res = await fetch(`${CDN}/kinds/${kind}.json`)
    if (!res.ok) throw new Error(`Template "${kind}": HTTP ${res.status}`)
    return res.json()
  },
  components: { 'Buy Button': BuyButton }, // Figma component name -> your component
  assetUrl: (file) => `${CDN}/img/${file}`,
})
```

```tsx
<Template
  kind="product-list"
  details={{ title: 'Shoes', products: getProducts() }} // values or promises
  slot={<Newsletter />}
/>
```

`load` returns one node of Figma's format: `{ document, components, componentSets }`. Throwing on a failed request matters: under ISR, Next then keeps serving the last good page.

Why it works this way: [ADR 0001](docs/adr/0001-render-figma-json-at-runtime.md). What comes next: [RFC 0001](docs/rfc/0001-check-templates-before-publish.md) and [next steps](NEXT_STEPS.md).

## Rules for designers

End a layer name with `{name}` to fill it from `details.name`:

| Value | Result |
|---|---|
| Text or number | Replaces the text |
| List | Repeats the first layer inside, once per item; the other layers are only samples |
| Object | Feeds the layers inside, or becomes the props of a code component |
| Image URL or `{ src, alt }` | Replaces the picture |
| JSX or `{ "$type": "Badge" }` | Fills the layer (text layers accept JSX only) |
| `true` | Keeps the design as it is |
| `null` or `false` | Hides the layer |
| Missing | Error that names the layer |

- `{slot}` is the layer filled by the `slot` prop.
- Start a name with a tag to set the HTML: `h1 {title}`, `ul {products}`, `li`, `section`, `nav`.
- Use horizontal or vertical auto layout on every frame with more than one layer.

## Not supported yet

Grid layout is an error. Borders, shadows, gradients, rotation, text links and mixed text styles are ignored. Load the design's fonts in your app.

## Development

```sh
npm run demo   # http://localhost:3000, with sample data
npm test
npm run check
```
