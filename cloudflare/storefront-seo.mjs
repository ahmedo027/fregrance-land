import {
  storefrontCategory, storefrontCopy, storefrontLanguage, storefrontMoney, storefrontPath,
  storefrontPrice, storefrontProductSubtitle,
} from '../src/storefront.mjs'

const cacheLifetime = 60
const logo = '/assets/fragrance-land-logo.png'

export const storefrontRoutes = [
  '/', '/ar', '/ar/', '/ar/cart', '/ar/cart/*', '/robots.txt', '/sitemap.xml',
  '/index.html', '/cart', '/cart/*', '/admin', '/admin/*',
  '/products', '/products/*', '/orders', '/orders/*', '/accountant-test', '/accountant-test/*',
]

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

function scriptJson(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
}

function metadataText(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  return text.length > 155 ? text.slice(0, 152).trimEnd() + '…' : text
}

function imageUrls(product, origin) {
  return [...new Set((product.images || []).flatMap(source => {
    if (typeof source !== 'string' || !source.trim()) return []
    try {
      const image = new URL(source, origin)
      return image.protocol === 'https:' ? [image.href] : []
    } catch { return [] }
  }))]
}

function responseWithHeaders(response, headers, status = response.status) {
  const next = new Headers(response.headers)
  for (const [key, value] of Object.entries(headers)) next.set(key, value)
  next.delete('Content-Length')
  next.delete('ETag')
  return new Response(response.body, { status, headers: next })
}

async function publicCatalog(url, coordinator, context) {
  const cacheKey = new Request(new URL('/.shop-public-catalog-cache', url.origin))
  const cached = await caches.default.match(cacheKey)
  if (cached) return cached.json()
  const catalog = await coordinator.catalog()
  const response = Response.json(catalog, { headers: { 'Cache-Control': 'public, max-age=' + cacheLifetime } })
  context.waitUntil(caches.default.put(cacheKey, response).catch(() => undefined))
  return catalog
}

function sitemap(catalog, origin) {
  const ids = ['', ...catalog.products.map(product => product.id)]
  const entries = ids.flatMap(id => ['en', 'ar'].map(language => {
    const english = escapeHtml(origin + storefrontPath('en', id))
    const arabic = escapeHtml(origin + storefrontPath('ar', id))
    const location = language === 'ar' ? arabic : english
    return `<url><loc>${location}</loc><xhtml:link rel="alternate" hreflang="en" href="${english}"/><xhtml:link rel="alternate" hreflang="ar" href="${arabic}"/><xhtml:link rel="alternate" hreflang="x-default" href="${english}"/></url>`
  }))
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + entries.join('\n') + '\n</urlset>\n'
}

function storefrontSchema(product, catalog, { canonical, language, origin }) {
  if (!product) {
    return {
      '@context': 'https://schema.org', '@type': 'WebSite',
      name: 'Saif’s', alternateName: 'سيف للعطور', url: origin + '/', inLanguage: language,
    }
  }
  const images = imageUrls(product, origin)
  if (!images.length) return null
  const category = storefrontCategory(product, catalog.categories, language)
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: storefrontProductSubtitle(product, language) + (product.description ? '\n' + product.description : ''),
    image: images,
    sku: product.id,
    brand: { '@type': 'Brand', name: 'Saif’s' },
    ...(category ? { category } : {}),
    offers: {
      '@type': 'Offer',
      url: canonical,
      priceCurrency: 'AED',
      price: storefrontPrice(product).toFixed(2),
      availability: 'https://schema.org/' + (product.stock > 0 ? 'InStock' : 'OutOfStock'),
      itemCondition: 'https://schema.org/NewCondition',
    },
  }
}

function storefrontHead(catalog, page) {
  const { canonical, product, language, origin, indexable } = page
  const copy = storefrontCopy[language]
  const category = product ? storefrontCategory(product, catalog.categories, language) : ''
  const title = product ? [product.name, category, copy.brand].filter(Boolean).join(' | ') : copy.title
  const description = product
    ? metadataText(storefrontProductSubtitle(product, language) || product.description)
    : copy.description
  const image = product ? imageUrls(product, origin)[0] : origin + logo
  const schema = indexable ? storefrontSchema(product, catalog, page) : null
  const metadata = [
    ['name', 'description', description],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:type', product ? 'product' : 'website'],
    ['property', 'og:url', canonical],
    ['property', 'og:site_name', copy.brand],
    ['property', 'og:locale', language === 'ar' ? 'ar_AE' : 'en_AE'],
    ['name', 'twitter:card', image ? 'summary_large_image' : 'summary'],
    ...(image ? [['property', 'og:image', image]] : []),
  ]
  const head = metadata.map(([attribute, key, value]) => `<meta ${attribute}="${key}" content="${escapeHtml(value)}">`)
  head.push(`<link rel="canonical" href="${escapeHtml(canonical)}">`)
  if (indexable) {
    const id = product?.id
    const english = escapeHtml(origin + storefrontPath('en', id))
    const arabic = escapeHtml(origin + storefrontPath('ar', id))
    head.push(`<link rel="alternate" hreflang="en" href="${english}"><link rel="alternate" hreflang="ar" href="${arabic}"><link rel="alternate" hreflang="x-default" href="${english}">`)
  }
  if (schema) head.push(`<script type="application/ld+json">${scriptJson(schema)}</script>`)
  return { title: indexable ? title : page.problem || title, head: head.join('\n') }
}

function productHtml(product, catalog, page) {
  const { language, origin } = page
  const copy = storefrontCopy[language]
  const images = imageUrls(product, origin)
  const name = escapeHtml(product.name)
  const category = escapeHtml(storefrontCategory(product, catalog.categories, language))
  const sizes = product.sizes.map(size => `${size.value} ${size.unit}`).join(' · ')
  return `<article class="seo-product">
    ${images[0] ? `<img src="${escapeHtml(images[0])}" alt="${name}" width="480" height="480">` : ''}
    <div><p>${category}</p><h1 dir="auto">${name}</h1>
    <p dir="auto">${escapeHtml(storefrontProductSubtitle(product, language))}</p>
    <p dir="auto">${escapeHtml(product.description)}</p>
    <p>${escapeHtml(sizes)}</p>
    <p><strong dir="ltr">${storefrontMoney(storefrontPrice(product))}</strong>${product.stock < 1 ? ' · ' + copy.soldOut : ''}</p>
    <a href="${storefrontPath(language)}#collection">${copy.home}</a></div></article>`
}

function storefrontHtml(catalog, page) {
  const { language, product, problem } = page
  const copy = storefrontCopy[language]
  const otherLanguage = language === 'ar' ? 'en' : 'ar'
  const languageHref = escapeHtml(storefrontPath(otherLanguage, product?.id))
  const cartHref = language === 'ar' ? '/ar/cart' : '/cart'
  const content = problem ? `<h1>${escapeHtml(problem)}</h1><p><a href="${storefrontPath(language)}">${copy.home}</a></p>`
    : product ? productHtml(product, catalog, page)
      : `<h1>${copy.heading}</h1><p>${copy.description}</p><h2 id="collection">${copy.collection}</h2>
        <ul>${catalog.products.map(item => `<li><a href="${escapeHtml(storefrontPath(language, item.id))}" dir="auto">${escapeHtml(item.name)}</a>
        <span dir="ltr">${storefrontMoney(storefrontPrice(item))}</span></li>`).join('')}</ul>`
  return `<header class="site-header seo-header">
    <a class="brand" href="${storefrontPath(language)}"><img src="${logo}" alt="${copy.brand}"></a>
    <nav class="main-nav" aria-label="${language === 'ar' ? 'القائمة الرئيسية' : 'Primary'}">
      <a class="nav-link language-link" href="${languageHref}" lang="${otherLanguage}" hreflang="${otherLanguage}">${otherLanguage === 'ar' ? 'العربية' : 'English'}</a>
      <a class="cart-pill" href="${cartHref}" aria-label="${copy.cart}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg><span class="cart-label">${copy.cart}</span></a>
    </nav></header>
    <main class="wrap seo-shell">
    ${content}
    <section class="seo-delivery"><h2>${copy.shipping}</h2><p>${copy.shippingDetails}</p></section>
    </main>`
}

export async function serveStorefront(request, env, context, coordinator) {
  const url = new URL(request.url)
  const origin = new URL(env.SHOP_ORIGIN || 'https://www.saifs.shop').origin
  const allowedOrigin = env.SHOP_READ_ONLY !== 'true' && url.origin === origin
  const language = storefrontLanguage(url.pathname)
  const copy = storefrontCopy[language]
  const noIndex = { 'X-Robots-Tag': 'noindex, follow' }
  if (url.pathname === '/robots.txt') {
    return new Response(request.method === 'HEAD' ? null : (allowedOrigin
      ? `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`
      : 'User-agent: *\nDisallow: /\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' } })
  }
  if (url.pathname === '/index.html' || url.pathname === '/ar/') {
    return Response.redirect(new URL(storefrontPath(language) + url.search, url), 301)
  }
  if (url.pathname !== '/' && url.pathname !== '/ar' && url.pathname !== '/sitemap.xml') {
    return responseWithHeaders(await env.ASSETS.fetch(request), noIndex)
  }
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  if (url.pathname === '/sitemap.xml' && !allowedOrigin) return new Response(null, { status: 404, headers: noIndex })

  const productId = url.searchParams.get('product')
  const isPaymentReturn = url.searchParams.has('payment') || url.searchParams.has('session_id')
  let catalog
  try {
    catalog = await publicCatalog(url, coordinator, context)
  } catch (error) {
    console.error('Storefront catalog unavailable:', error.message)
  }
  if (url.pathname === '/sitemap.xml') {
    if (!catalog) return new Response(null, { status: 503, headers: { 'Retry-After': '60' } })
    return new Response(request.method === 'HEAD' ? null : sitemap(catalog, origin), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=' + cacheLifetime },
    })
  }
  const assetRequest = new Request(new URL('/', url), { headers: { Accept: 'text/html' } })
  const html = await env.ASSETS.fetch(assetRequest)
  if (!html.ok) return html
  if (isPaymentReturn) return responseWithHeaders(html, { ...noIndex, 'Cache-Control': 'no-store' })

  const available = Boolean(catalog)
  catalog ||= { products: [], categories: [] }
  const product = productId ? catalog.products.find(item => item.id === productId) : null
  const status = !available ? 503 : productId && !product ? 404 : 200
  const indexable = allowedOrigin && status === 200
  const page = {
    product, language, origin, indexable,
    canonical: origin + storefrontPath(language, product?.id),
    problem: status === 503 ? copy.unavailable : status === 404 ? copy.missing : '',
  }
  const { head, title } = storefrontHead(catalog, page)
  const headers = status === 200 ? { 'Cache-Control': 'no-cache' } : { 'Cache-Control': 'no-store' }
  if (status === 503) headers['Retry-After'] = '60'
  if (!indexable) Object.assign(headers, noIndex)

  if (request.method === 'HEAD') {
    await html.body?.cancel()
    return responseWithHeaders(new Response(null, { headers: html.headers }), headers, status)
  }
  const rewriter = new HTMLRewriter()
    .on('html', { element: element => { element.setAttribute('lang', language); element.setAttribute('dir', language === 'ar' ? 'rtl' : 'ltr') } })
    .on('title', { element: element => element.setInnerContent(title) })
    .on('head', { element: element => element.append(head, { html: true }) })
    .on('#root', { element: element => {
      element.setInnerContent(storefrontHtml(catalog, page), { html: true })
      if (available) element.after(`<script type="application/json" id="storefront-catalog">${scriptJson(catalog)}</script>`, { html: true })
    } })
  return responseWithHeaders(rewriter.transform(html), headers, status)
}