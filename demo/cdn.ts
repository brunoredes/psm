// Stands in for the CDN and a product API while the command after it runs: node demo/cdn.ts next dev demo
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'

const TYPES: Record<string, string> = { json: 'application/json', svg: 'image/svg+xml', png: 'image/png' }

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  const body = await readFile(new URL(`./cdn${pathname}`, import.meta.url)).catch(() => null)
  res.writeHead(body ? 200 : 404, {
    'access-control-allow-origin': '*',
    'content-type': TYPES[pathname.split('.').pop() ?? ''] ?? 'text/plain',
  })
  res.end(body)
}).listen(4100, 'localhost', () => {
  const [command = 'next', ...args] = process.argv.slice(2)
  spawn(command, args, { stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 1))
})
