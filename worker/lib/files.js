import { HttpError } from './http.js'
import { textField } from './validation.js'

export const MAX_FILE_BYTES = 25 * 1024 * 1024

const startsWith =
  (...signature) =>
  (bytes) =>
    signature.every((byte, index) => bytes[index] === byte)

const isZip = startsWith(0x50, 0x4b, 0x03, 0x04)

const isLegacyOffice = startsWith(0xd0, 0xcf, 0x11, 0xe0)

const isJpeg = startsWith(0xff, 0xd8, 0xff)

const isPlainText = (bytes) => !bytes.includes(0)

const FILE_TYPES = {
  pdf: { mime: 'application/pdf', preview: true, matches: startsWith(0x25, 0x50, 0x44, 0x46) },
  png: { mime: 'image/png', preview: true, matches: startsWith(0x89, 0x50, 0x4e, 0x47) },
  jpg: { mime: 'image/jpeg', preview: true, matches: isJpeg },
  jpeg: { mime: 'image/jpeg', preview: true, matches: isJpeg },
  gif: { mime: 'image/gif', preview: true, matches: startsWith(0x47, 0x49, 0x46, 0x38) },
  webp: {
    mime: 'image/webp',
    preview: true,
    matches: (bytes) => startsWith(0x52, 0x49, 0x46, 0x46)(bytes) && startsWith(0x57, 0x45, 0x42, 0x50)(bytes.subarray(8)),
  },
  txt: { mime: 'text/plain; charset=utf-8', matches: isPlainText },
  csv: { mime: 'text/csv; charset=utf-8', matches: isPlainText },
  doc: { mime: 'application/msword', matches: isLegacyOffice },
  xls: { mime: 'application/vnd.ms-excel', matches: isLegacyOffice },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', matches: isZip },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', matches: isZip },
}

function fileType(name) {
  const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : ''
  return Object.hasOwn(FILE_TYPES, extension) ? FILE_TYPES[extension] : null
}

export function safeFileName(name) {
  const cleaned = String(name).replace(/[^a-zA-Z0-9._-]/g, '-')
  // Keeps the extension when a long name has to be shortened.
  return cleaned.length > 150 ? cleaned.slice(-150) : cleaned
}

// The content type comes from the extension and the file bytes, never from the uploader.
export async function inspectUpload(file) {
  if (!(file instanceof File) || !file.size) throw new HttpError(400, 'Choose a file to upload.')
  if (file.size > MAX_FILE_BYTES) throw new HttpError(413, 'Files must be smaller than 25 MB.')
  const type = fileType(file.name)
  if (!type) throw new HttpError(415, 'This file type is not allowed.')
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
  if (!type.matches(head)) throw new HttpError(415, 'The file content does not match its extension.')
  return {
    mime: type.mime,
    displayName: textField(file.name.replace(/[\\/]/g, '-').slice(-200), 'File name', { max: 200, required: true }),
  }
}

export function documentResponse(object, fileName, forceDownload) {
  const type = fileType(fileName)
  const inline = Boolean(type?.preview) && !forceDownload
  const isPdf = type?.mime === 'application/pdf'
  let policy = "default-src 'none'; frame-ancestors 'none'; sandbox"
  // Browser PDF viewers do not run inside a sandbox.
  if (inline && isPdf) policy = "script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  else if (inline) policy = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox"
  return new Response(object.body, {
    headers: {
      'Content-Type': type?.mime || 'application/octet-stream',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${safeFileName(fileName)}"`,
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': policy,
    },
  })
}
