'use client'
import { Suspense, useState } from 'react'
import { getFaq, getProducts } from '../../lib/data'
import { Template } from '../../lib/template'

export default function Page() {
  const [details, setDetails] = useState<Record<string, unknown>>()
  // Created on click, not during render: React needs the same promises on every render.
  const open = () => setDetails({ title: 'Opened in the browser', products: getProducts(), faq: getFaq() })
  return (
    <>
      <button onClick={open}>Open</button>
      {details && (
        <Suspense fallback={<p>Loading…</p>}>
          <Template kind="product-list" details={details} slot={{ $type: 'Buy Button', label: 'From JSON', variant: 'primary' }} />
        </Suspense>
      )}
    </>
  )
}
