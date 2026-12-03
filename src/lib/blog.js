import blogContent from '../data/blogContent.json'

// Local articles are keyed by the last segment of their original URL.
export function findArticle(post) {
  const slug = post.sourceUrl.split('/').filter(Boolean).pop()
  return blogContent[slug] || null
}
