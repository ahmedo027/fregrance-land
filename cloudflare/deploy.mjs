import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { extname, join, relative, resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { build } from 'esbuild'
import { storefrontRoutes } from './storefront-seo.mjs'

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
const token = process.env.CLOUDFLARE_API_TOKEN
const target = process.argv[2] || 'saifs-shop-preview'
const production = target === 'fregrance-land'
const apiRoot = 'https://api.cloudflare.com/client/v4'
const requiredSecrets = ['ADMIN_EMAIL', 'ADMIN_PASSWORD', 'SESSION_SECRET', 'SUPABASE_SECRET_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']
const runtimeSecrets = [...requiredSecrets, 'OPENAI_API_KEY']
const mimeTypes = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml',
}

if (!/^[0-9a-f]{32}$/.test(accountId || '') || !token) {
  throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN before deploying.')
}
if (!['saifs-shop-preview', 'fregrance-land'].includes(target)) {
  throw new Error('Choose either saifs-shop-preview or fregrance-land.')
}
if (production && process.argv[3] !== '--activate-production') {
  throw new Error('Use --activate-production when the production cutover is ready.')
}

async function api(method, path, body, authorization = token) {
  const headers = { Authorization: `Bearer ${authorization}` }
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }
  const response = await fetch(apiRoot + path, { method, headers, body, signal: AbortSignal.timeout(90_000) })
  const result = await response.json()
  if (!response.ok || !result.success) {
    const errors = result.errors?.map(({ code, message }) => `${code}: ${message}`).join('; ')
    throw new Error(`${method} ${path} failed with HTTP ${response.status}${errors ? `: ${errors}` : ''}`)
  }
  return result.result
}

async function frontendFiles() {
  const directory = resolve('dist')
  const manifest = {}
  const content = new Map()
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue
    const file = join(entry.parentPath, entry.name)
    const name = '/' + relative(directory, file).replaceAll('\\', '/')
    const bytes = await readFile(file)
    const extension = extname(name)
    const base64 = bytes.toString('base64')
    const hash = createHash('sha256').update(base64 + extension.slice(1)).digest('hex').slice(0, 32)
    manifest[name] = { hash, size: bytes.length }
    content.set(hash, { base64, type: mimeTypes[extension] || 'application/octet-stream' })
  }
  if (!manifest['/index.html']) throw new Error('Build the storefront before deploying.')
  return { manifest, content }
}

async function uploadAssets(workerPath, accountPath) {
  const { manifest, content } = await frontendFiles()
  const registration = await api('POST', workerPath + '/assets-upload-session', { manifest })
  let completionToken = registration.jwt
  for (const bucket of registration.buckets || []) {
    const form = new FormData()
    for (const hash of bucket) {
      const file = content.get(hash)
      form.append(hash, new Blob([file.base64], { type: file.type }), hash)
    }
    const uploaded = await api('POST', accountPath + '/assets/upload?base64=true', form, registration.jwt)
    completionToken = uploaded?.jwt || completionToken
  }
  return completionToken
}

const accountPath = `/accounts/${accountId}/workers`
const workerPath = `${accountPath}/scripts/${target}`
const workers = await api('GET', accountPath + '/workers?per_page=100')
const worker = (Array.isArray(workers) ? workers : workers.workers).find(item => item.name === target)
if (!worker) throw new Error(`Create ${target} in Cloudflare before deploying it.`)

const settings = worker.deployed_on ? await api('GET', workerPath + '/settings') : { bindings: [] }
const importPath = process.env.CLOUDFLARE_RUNTIME_SECRETS_FILE
const imported = importPath ? parseEnv(await readFile(importPath, 'utf8')) : {}
const importedBindings = runtimeSecrets
  .filter(name => imported[name]?.trim())
  .map(name => ({ type: 'secret_text', name, text: imported[name] }))
if (production) {
  const secrets = await api('GET', workerPath + '/secrets')
  const names = new Set([...secrets, ...importedBindings].map(secret => secret.name))
  const missing = requiredSecrets.filter(name => !names.has(name))
  if (missing.length) throw new Error('Missing Cloudflare secrets: ' + missing.join(', '))
}
function hasCoordinator(bindings) {
  return bindings?.some(binding => binding.type === 'durable_object_namespace' && binding.name === 'SHOP_COORDINATOR')
}
let firstCoordinator = !hasCoordinator(settings.bindings)
if (firstCoordinator && worker.deployed_on) {
  const { deployments } = await api('GET', workerPath + '/deployments')
  const activeVersion = deployments?.[0]?.versions?.[0]?.version_id
  if (activeVersion) {
    const version = await api('GET', workerPath + '/versions/' + activeVersion)
    firstCoordinator = !hasCoordinator(version.resources?.bindings)
  }
}
const { outputFiles } = await build({
  entryPoints: ['cloudflare/shop.mjs'], bundle: true, write: false, minify: true,
  platform: 'node', format: 'esm', target: 'es2022',
  external: ['cloudflare:*'], conditions: ['workerd', 'worker'], legalComments: 'eof',
})
const assetToken = await uploadAssets(workerPath, accountPath)
const filename = 'shop.mjs'
const vars = {
  APP_RUNTIME: 'cloudflare',
  SUPABASE_URL: process.env.SUPABASE_URL || imported.SUPABASE_URL || 'https://yjkhkryplqwxfxmozpox.supabase.co',
  SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET || imported.SUPABASE_STORAGE_BUCKET || 'fragrance-products',
  ACCOUNTANT_ENABLED: process.env.ACCOUNTANT_ENABLED || imported.ACCOUNTANT_ENABLED || 'false',
  OPENAI_MODEL: process.env.OPENAI_MODEL || imported.OPENAI_MODEL || 'gpt-5-mini',
  SHOP_ORIGIN: production ? 'https://www.saifs.shop' : 'https://saifs-shop-preview.maison-rose.workers.dev',
  SHOP_READ_ONLY: production ? 'false' : 'true',
}
const metadata = {
  main_module: filename,
  compatibility_date: '2026-12-03',
  keep_bindings: ['secret_text'],
  bindings: [
    { type: 'assets', name: 'ASSETS' },
    { type: 'durable_object_namespace', name: 'SHOP_COORDINATOR', class_name: 'ShopCoordinator' },
    ...Object.entries(vars).map(([name, text]) => ({ type: 'plain_text', name, text })),
    ...importedBindings,
  ],
  assets: {
    jwt: assetToken,
    config: { not_found_handling: 'single-page-application', run_worker_first: ['/api', '/api/*', '/uploads/*', ...storefrontRoutes] },
  },
  ...(firstCoordinator ? {
    migrations: { new_tag: 'shop-coordinator-v1', steps: [{ new_sqlite_classes: ['ShopCoordinator'] }] },
  } : {}),
}
const form = new FormData()
form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }))
form.append(filename, new Blob([outputFiles[0].contents], { type: 'application/javascript+module' }), filename)
await api('PUT', workerPath, form)
console.log(`Deployed the standalone shop to ${target}.`)
