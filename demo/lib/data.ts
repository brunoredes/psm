export const getProducts = () => fetch('http://localhost:4100/api/products.json').then((res) => res.json())
export const getFaq = () => import('./faq.json').then((m) => m.default)
