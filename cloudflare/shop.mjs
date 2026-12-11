import { DurableObject } from 'cloudflare:workers'
import { httpServerHandler } from 'cloudflare:node'
import { createShopServer, getPublicStorefrontCatalog, loadWorkerStore } from '../shop-server.js'
import { serveStorefront } from './storefront-seo.mjs'

const maxRequestBytes = 12_000_000

function errorResponse(status, error) {
  return Response.json({ error }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

function expiringRecords(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS request_records (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires_at INTEGER NOT NULL)')
  sql.exec('CREATE INDEX IF NOT EXISTS request_records_expiry ON request_records(expires_at)')
  return {
    get(key) {
      const record = sql.exec('SELECT value FROM request_records WHERE key = ? AND expires_at > ?', key, Date.now()).toArray()[0]
      return record ? JSON.parse(record.value) : null
    },
    set(key, record) {
      sql.exec('DELETE FROM request_records WHERE expires_at <= ?', Date.now())
      sql.exec(
        'INSERT INTO request_records VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at',
        key, JSON.stringify(record), record.expiresAt,
      )
    },
    delete(key) {
      sql.exec('DELETE FROM request_records WHERE key = ?', key)
    },
  }
}

// Each store has one coordinator. Static assets are served at the edge.
export class ShopCoordinator extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const records = expiringRecords(ctx.storage.sql)
    this.app = httpServerHandler(createShopServer({ attempts: records, actions: records }))
    this.pending = Promise.resolve()
  }

  withStore(operation) {
    const response = this.pending.then(async () => {
      await loadWorkerStore()
      return operation()
    })
    this.pending = response.then(() => undefined, () => undefined)
    return response
  }

  respond(request) {
    return this.withStore(() => this.app.fetch(request)).catch(error => {
      console.error('Shop backend unavailable:', error.message)
      return errorResponse(503, 'The shop is temporarily unavailable. Please try again.')
    })
  }

  catalog() {
    return this.withStore(getPublicStorefrontCatalog)
  }
}

async function bufferedBody(request) {
  if (!request.body) return null
  const reader = request.body.getReader()
  let size = 0
  const chunks = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return new Blob(chunks)
      size += value.byteLength
      if (size > maxRequestBytes) {
        await reader.cancel()
        throw new RangeError('Request too large.')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/uploads/')) {
      const filename = url.pathname.slice('/uploads/'.length)
      if (!env.SUPABASE_URL || !/^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) {
        return errorResponse(404, 'Image not found.')
      }
      const bucket = encodeURIComponent(env.SUPABASE_STORAGE_BUCKET || 'fragrance-products')
      return Response.redirect(new URL(`/storage/v1/object/public/${bucket}/${encodeURIComponent(filename)}`, env.SUPABASE_URL))
    }
    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
      return serveStorefront(request, env, context, env.SHOP_COORDINATOR.getByName('fragrance-land'))
    }
    if (env.SHOP_READ_ONLY === 'true' &&
      (request.method !== 'GET' || url.pathname === '/api/checkout/complete')) {
      return errorResponse(503, 'This preview is read-only.')
    }
    if (Number(request.headers.get('Content-Length')) > maxRequestBytes) {
      return errorResponse(413, 'Request too large.')
    }
    let body
    try {
      body = await bufferedBody(request)
    } catch (error) {
      return errorResponse(error instanceof RangeError ? 413 : 400, 'Unable to read the request body.')
    }
    const headers = new Headers(request.headers)
    headers.delete('forwarded')
    headers.delete('x-forwarded-for')
    headers.delete('content-length')
    headers.set('x-forwarded-for', request.headers.get('CF-Connecting-IP') || 'unknown')
    const checkoutOrigin = new URL(env.SHOP_ORIGIN || 'https://www.saifs.shop')
    headers.set('x-forwarded-host', checkoutOrigin.host)
    headers.set('x-forwarded-proto', checkoutOrigin.protocol.slice(0, -1))
    const apiRequest = new Request(url, { method: request.method, headers, body })
    return env.SHOP_COORDINATOR.getByName('fragrance-land').respond(apiRequest)
  },
}
