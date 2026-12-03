// Refreshes the local blog snapshot from the original WordPress site, including its images.
// Set BLOG_SOURCE if WordPress is no longer served from the main domain.
import { mkdir, writeFile } from 'node:fs/promises'

const source = (process.env.BLOG_SOURCE || 'https://overdriveaccountingservices.com').replace(/\/$/, '')

const slugs = [
  '2025-tax-season-checklist-is-your-business-ready',
  'avoid-these-common-tax-filing-mistakes-and-save-big-this-year',
  'top-tax-deductions-every-small-business-should-know-for-2025',
  'from-payroll-to-taxes-how-we-handle-it-all',
  'big-league-financial-expertise-at-a-fraction-of-the-price',
  'the-benefits-of-an-all-in-one-accounting-service',
  'the-smart-way-to-manage-payroll-taxes-and-bookkeeping',
  'the-hidden-costs-of-in-house-accounting',
  'why-outsourcing-your-accounting-is-like-hiring-a-full-department',
]

const IMAGE_URL = /https?:\/\/overdriveaccountingservices\.com\/wp-content\/uploads\/([A-Za-z0-9._/-]+\.(?:png|jpg))/g

function internalLink(path) {
  if (path.includes('/consultation/')) return '/#appointment'
  if (path.includes('/about-us/')) return '/#about'
  if (path.includes('/services/')) return '/#services'
  if (path.includes('/blog/')) return '/insights'
  return '/#appointment'
}

function cleanHtml(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(["']).*?\1/gi, '')
    .replace(/\s(?:srcset|sizes)="[^"]*"/gi, '')
    .replace(/development@sharpshelldigital\.com/gi, 'Ghostnet')
    .replace(/Sharpshell Digital/gi, 'Ghostnet')
    .replace(
      /href=["']https?:\/\/overdriveaccountingservices\.com(?!\/wp-content)([^"']*)["']/gi,
      (_match, path) => `href="${internalLink(path)}"`,
    )
}

async function download(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not fetch ${url}: ${response.status}`)
  return response
}

await mkdir('public/images', { recursive: true })

async function localizeImages(html) {
  for (const [, path] of html.matchAll(IMAGE_URL)) {
    const bytes = Buffer.from(await (await download(`${source}/wp-content/uploads/${path}`)).arrayBuffer())
    await writeFile(`public/images/${path.split('/').pop()}`, bytes)
  }
  return html.replace(IMAGE_URL, (_match, path) => `/images/${path.split('/').pop()}`)
}

const posts = {}
for (const slug of slugs) {
  const items = await (await download(`${source}/wp-json/wp/v2/posts?slug=${slug}&_fields=title,content,date`)).json()
  if (!items[0]) throw new Error(`Post not found: ${slug}`)
  const content = await localizeImages(cleanHtml(items[0].content.rendered))
  posts[slug] = { title: items[0].title.rendered, date: items[0].date, author: 'Ghostnet', content }
}

await writeFile('src/data/blogContent.json', `${JSON.stringify(posts, null, 2)}\n`)
console.log(`Synced ${Object.keys(posts).length} blog posts into src/data/blogContent.json`)
