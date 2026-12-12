export default function Page() {
  return (
    <ul>
      <li><a href="/ssg">SSG: built once</a></li>
      <li><a href="/isr">ISR: edit demo/cdn/kinds/product-list.json and reload</a></li>
      <li><a href="/ssr?q=boots">SSR: rendered per request</a></li>
      <li><a href="/csr">CSR: rendered in the browser</a></li>
    </ul>
  )
}
