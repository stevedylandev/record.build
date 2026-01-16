import type { LexiconSchema, BlobRef } from './types'

/**
 * app.bsky.feed.post lexicon schema
 * Supports text posts with optional image embeds
 */
export const postSchema: LexiconSchema = {
  id: 'app.bsky.feed.post',
  name: 'Bluesky Post',
  description: 'A Bluesky post/status update',
  fields: {
    text: {
      type: 'textarea',
      required: false,
      maxLength: 3000,
      maxGraphemes: 300,
      description: 'The primary post content. May be an empty string if there are embeds.',
      placeholder: "What's happening?",
      rows: 4,
    },
    image: {
      type: 'blob',
      required: false,
      accept: ['image/*'],
      maxSize: 1000000,
      description: 'Optional image to attach to the post (max 1MB).',
    },
    imageAlt: {
      type: 'string',
      required: false,
      maxLength: 2000,
      description: 'Alt text for the image (for accessibility).',
      placeholder: 'Describe the image...',
    },
    createdAt: {
      type: 'datetime',
      required: true,
      auto: true,
      description: 'Client-declared timestamp when this post was originally created.',
    },
    langs: {
      type: 'array',
      items: 'string',
      maxItems: 3,
      description: 'Language codes (e.g., "en", "es", "ja"). Indicates the language(s) of the post.',
      placeholder: 'en',
    },
    tags: {
      type: 'array',
      items: 'string',
      maxItems: 8,
      maxItemLength: 640, // 64 graphemes approx
      description: 'Hashtags for the post (without # symbol).',
      placeholder: 'tag',
    },
  },
  fieldOrder: ['text', 'image', 'imageAlt', 'langs', 'tags', 'createdAt'],
}

/**
 * Build a post record from form data
 */
export function buildPostRecord(formData: Record<string, unknown>): Record<string, unknown> {
  const record: Record<string, unknown> = {
    $type: 'app.bsky.feed.post',
    text: formData.text || '',
    createdAt: formData.createdAt || new Date().toISOString(),
  }

  // Only add optional fields if they have values
  if (Array.isArray(formData.langs) && formData.langs.length > 0) {
    record.langs = formData.langs
  }

  if (Array.isArray(formData.tags) && formData.tags.length > 0) {
    record.tags = formData.tags
  }

  // Handle image embed
  if (formData.image && typeof formData.image === 'object' && '$type' in (formData.image as object)) {
    const imageBlob = formData.image as BlobRef
    record.embed = {
      $type: 'app.bsky.embed.images',
      images: [
        {
          alt: (formData.imageAlt as string) || '',
          image: imageBlob,
        },
      ],
    }
  }

  return record
}
