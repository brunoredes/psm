import { getFaq, getProducts } from '../../lib/data'
import { Template } from '../../lib/template'

export const revalidate = 5 // seconds

export default function Page() {
  return (
    <Template
      kind="product-list"
      details={{ title: 'Shoes', products: getProducts(), faq: getFaq() }}
      slot={<p>Built at {new Date().toISOString()}</p>}
    />
  )
}
