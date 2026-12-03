import { CATEGORIES } from '../config.js'
import { MAX_FILE_BYTES, documentResponse, inspectUpload, safeFileName } from '../lib/files.js'
import { HttpError, json } from '../lib/http.js'
import { emailField, readUpload } from '../lib/validation.js'
import { requireStorage } from './auth.js'

export async function uploadDocument(request, env, uploader, isAdmin) {
  requireStorage(env)
  const form = await readUpload(request, MAX_FILE_BYTES)
  const file = form.get('file')
  const { mime, displayName } = await inspectUpload(file)
  const clientEmail = isAdmin ? emailField(form.get('client_email')) : uploader
  const category = CATEGORIES.includes(form.get('category')) ? form.get('category') : 'Other'
  const isPublished = isAdmin ? form.get('is_published') === 'true' : true
  const publishedAt = isPublished ? new Date().toISOString() : ''
  const storagePath = `${clientEmail}/${crypto.randomUUID()}-${safeFileName(displayName)}`
  await env.DOCUMENTS.put(storagePath, file.stream(), { httpMetadata: { contentType: mime } })
  const id = crypto.randomUUID()
  try {
    await env.DB.prepare(
      'INSERT INTO documents (id, client_email, file_name, storage_path, category, is_published, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, clientEmail, displayName, storagePath, category, isPublished ? 1 : 0, publishedAt)
      .run()
  } catch (error) {
    await env.DOCUMENTS.delete(storagePath)
    throw error
  }
  return json(
    {
      document: {
        id,
        client_email: clientEmail,
        file_name: displayName,
        category,
        is_published: isPublished ? 1 : 0,
        published_at: publishedAt,
        created_at: new Date().toISOString(),
      },
    },
    201,
  )
}

export async function downloadDocument(env, url, id, ownerEmail) {
  requireStorage(env)
  const document = await env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(id).first()
  if (!document || (ownerEmail && (document.client_email !== ownerEmail || !document.is_published)))
    throw new HttpError(404, 'Document not found.')
  const object = await env.DOCUMENTS.get(document.storage_path)
  if (!object) throw new HttpError(404, 'Stored file not found.')
  return documentResponse(object, document.file_name, url.searchParams.get('download') === '1')
}
