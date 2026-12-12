import { getFaq, getProducts } from '../../lib/data'
import { Template } from '../../lib/template'

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = 'everything' } = await searchParams
  return <Template kind="product-list" details={{ title: `Results for ${q}`, products: getProducts(), faq: getFaq() }} />
}
