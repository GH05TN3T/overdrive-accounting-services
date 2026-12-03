import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? files(path) : [path]
  })
}

const sources = files('src').map((path) => [path, readFileSync(path, 'utf8')])

test('every referenced image exists in public/images', () => {
  let references = 0
  for (const [path, content] of sources) {
    for (const [reference] of content.matchAll(/\/images\/[A-Za-z0-9._-]+\.(?:png|jpg)/g)) {
      references++
      assert.ok(existsSync(join('public', reference)), `${path} references missing ${reference}`)
    }
  }
  assert.ok(references > 0)
})

test('no asset depends on the old WordPress installation', () => {
  for (const [path, content] of sources) assert.ok(!content.includes('/wp-content/'), path)
})

test('every local blog entry has a matching article', () => {
  const articles = JSON.parse(readFileSync('src/data/blogContent.json', 'utf8'))
  const insights = readFileSync('src/data/insights.js', 'utf8')
  const slugs = [...insights.matchAll(/sourceUrl: 'https:\/\/overdriveaccountingservices\.com\/([a-z0-9-]+)\/'/g)].map((match) => match[1])
  assert.ok(slugs.length > 0)
  for (const slug of slugs) assert.ok(articles[slug], slug)
})
