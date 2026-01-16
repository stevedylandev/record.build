import type { LexiconSchema, BlobRef } from './types'

/**
 * site.standard.document lexicon schema
 * A published article, blog post, or other content
 */
export const documentSchema: LexiconSchema = {
  id: 'site.standard.document',
  name: 'Document',
  description: 'A published article, blog post, or other content',
  fields: {
    title: {
      type: 'string',
      required: true,
      maxLength: 1280,
      maxGraphemes: 128,
      description: 'The title of the document.',
      placeholder: 'Document Title',
    },
    coverImage: {
      type: 'blob',
      required: false,
      accept: ['image/*'],
      maxSize: 1000000,
      description: 'Image used for thumbnail or cover image (max 1MB).',
    },
    site: {
      type: 'uri',
      required: true,
      description: 'URI pointing to a publication record or URL.',
      placeholder: 'at://did:plc:.../site.standard.publication/...',
    },
    publishedAt: {
      type: 'datetime',
      required: true,
      auto: true,
      description: 'When the document was published.',
    },
    path: {
      type: 'string',
      description: 'URL path component for the canonical URL.',
      placeholder: '/blog/my-article',
    },
    description: {
      type: 'textarea',
      maxLength: 3000,
      maxGraphemes: 300,
      description: 'A brief excerpt or summary of the document.',
      placeholder: 'A brief description of the document...',
      rows: 3,
    },
    content: {
      type: 'textarea',
      description: 'The main content of the document (markdown supported).',
      placeholder: 'Write your content here...',
      rows: 10,
    },
    textContent: {
      type: 'textarea',
      description: 'Plaintext representation without formatting.',
      placeholder: 'Plaintext content...',
      rows: 6,
    },
    tags: {
      type: 'array',
      items: 'string',
      maxItemLength: 100,
      description: 'Tags for categorization.',
      placeholder: 'tag',
    },
    updatedAt: {
      type: 'datetime',
      description: 'When the document was last updated.',
    },
  },
  fieldOrder: [
    'title',
    'coverImage',
    'site',
    'path',
    'description',
    'content',
    'textContent',
    'tags',
    'publishedAt',
    'updatedAt',
  ],
}

/**
 * Build a document record from form data
 */
export function buildDocumentRecord(formData: Record<string, unknown>): Record<string, unknown> {
  const record: Record<string, unknown> = {
    $type: 'site.standard.document',
    title: formData.title,
    site: formData.site,
    publishedAt: formData.publishedAt || new Date().toISOString(),
  }

  // Add optional fields if they have values
  if (formData.path) {
    record.path = formData.path
  }

  if (formData.description) {
    record.description = formData.description
  }

  if (formData.content) {
    // Content is an open union in the lexicon, we'll use a simple string wrapper
    record.content = formData.content
  }

  if (formData.textContent) {
    record.textContent = formData.textContent
  }

  if (Array.isArray(formData.tags) && formData.tags.length > 0) {
    record.tags = formData.tags
  }

  if (formData.updatedAt) {
    record.updatedAt = formData.updatedAt
  }

  // Handle coverImage blob
  if (formData.coverImage && typeof formData.coverImage === 'object' && '$type' in (formData.coverImage as object)) {
    record.coverImage = formData.coverImage as BlobRef
  }

  return record
}
