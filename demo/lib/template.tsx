// Not in app/: Next reserves the file name app/template.tsx.
// Server pages and 'use client' files both import this; each gets the matching half of msp.
import { createTemplate } from 'msp'
import { BuyButton } from './buy-button'

const CDN = 'http://localhost:4100'

export const Template = createTemplate({
  async load(kind) {
    const res = await fetch(`${CDN}/kinds/${kind}.json`)
    if (!res.ok) throw new Error(`Template "${kind}": HTTP ${res.status}`)
    return res.json()
  },
  components: { 'Buy Button': BuyButton },
  assetUrl: (file) => `${CDN}/img/${file}`,
})
