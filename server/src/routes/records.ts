import { Hono } from 'hono'
import type { Env } from '../types'
import { requireSession, pdsRequest, ensureFreshToken } from '../lib/session'
import {
  supportedLexiconIds,
  buildPostRecord,
  buildDocumentRecord,
} from 'shared'

const records = new Hono<{ Bindings: Env }>()

interface CreateRecordRequest {
  collection: string
  record: Record<string, unknown>
  rkey?: string
}

interface CreateRecordResponse {
  uri: string
  cid: string
}

/**
 * Create a new record
 */
records.post('/create', async (c) => {
  try {
    // Require authentication
    let session = await requireSession(c)

    // Ensure token is fresh
    session = await ensureFreshToken(c, session)

    // Parse request body
    const body = await c.req.json<CreateRecordRequest>()

    // Validate collection
    if (!body.collection) {
      return c.json({ error: 'collection is required' }, 400)
    }

    if (!supportedLexiconIds.includes(body.collection)) {
      return c.json(
        {
          error: `Unsupported collection: ${body.collection}. Supported: ${supportedLexiconIds.join(', ')}`,
        },
        400
      )
    }

    if (!body.record || typeof body.record !== 'object') {
      return c.json({ error: 'record is required' }, 400)
    }

    // Build the proper record based on collection type
    let record: Record<string, unknown>
    switch (body.collection) {
      case 'app.bsky.feed.post':
        record = buildPostRecord(body.record)
        break
      case 'site.standard.document':
        record = buildDocumentRecord(body.record)
        break
      default:
        return c.json({ error: 'Unknown collection' }, 400)
    }

    // Create the record on the PDS
    const createRecordBody: Record<string, unknown> = {
      repo: session.did,
      collection: body.collection,
      record,
    }

    // Add rkey if provided
    if (body.rkey) {
      createRecordBody.rkey = body.rkey
    }

    const { data } = await pdsRequest<CreateRecordResponse>(c, session, {
      method: 'POST',
      path: '/xrpc/com.atproto.repo.createRecord',
      body: createRecordBody,
    })

    return c.json({
      success: true,
      uri: data.uri,
      cid: data.cid,
    })
  } catch (error) {
    console.error('Create record error:', error)

    if (error instanceof Error && error.message === 'Unauthorized') {
      return c.json({ error: 'Unauthorized' }, 401)
    }

    return c.json(
      { error: error instanceof Error ? error.message : 'Failed to create record' },
      500
    )
  }
})

/**
 * Get supported lexicons
 */
records.get('/lexicons', (c) => {
  return c.json({
    lexicons: supportedLexiconIds,
  })
})

interface UploadBlobResponse {
  blob: {
    $type: 'blob'
    ref: {
      $link: string
    }
    mimeType: string
    size: number
  }
}

/**
 * Upload a blob to the user's PDS
 */
records.post('/upload-blob', async (c) => {
  try {
    // Require authentication
    let session = await requireSession(c)

    // Ensure token is fresh
    session = await ensureFreshToken(c, session)

    // Get the content type from the request
    const contentType = c.req.header('Content-Type')
    if (!contentType) {
      return c.json({ error: 'Content-Type header is required' }, 400)
    }

    // Validate it's an image type
    if (!contentType.startsWith('image/')) {
      return c.json({ error: 'Only image uploads are supported' }, 400)
    }

    // Get the raw body as ArrayBuffer
    const rawBody = await c.req.arrayBuffer()

    // Validate size (1MB max for images)
    if (rawBody.byteLength > 1000000) {
      return c.json({ error: 'File too large. Maximum size is 1MB' }, 400)
    }

    // Upload to PDS
    const { data } = await pdsRequest<UploadBlobResponse>(c, session, {
      method: 'POST',
      path: '/xrpc/com.atproto.repo.uploadBlob',
      rawBody: new Uint8Array(rawBody),
      contentType,
    })

    return c.json({
      success: true,
      blob: data.blob,
    })
  } catch (error) {
    console.error('Upload blob error:', error)

    if (error instanceof Error && error.message === 'Unauthorized') {
      return c.json({ error: 'Unauthorized' }, 401)
    }

    return c.json(
      { error: error instanceof Error ? error.message : 'Failed to upload blob' },
      500
    )
  }
})

export default records
