'use client'
import { useState } from 'react'

// Click behaviour lives here because server pages cannot pass functions through `details`.
export function BuyButton({ label, variant, sku }: { label: string; variant: string; sku?: string }) {
  const [added, setAdded] = useState(false)
  return (
    <button className={variant} data-sku={sku} onClick={() => setAdded(true)}>
      {added ? 'Added' : label}
    </button>
  )
}
