export * from './types'
export { postSchema, buildPostRecord } from './post'
export { documentSchema, buildDocumentRecord } from './document'

import type { SupportedLexicons } from './types'
import { postSchema } from './post'
import { documentSchema } from './document'

/**
 * All supported lexicon schemas
 */
export const lexicons: SupportedLexicons = {
  'app.bsky.feed.post': postSchema,
  'site.standard.document': documentSchema,
}

/**
 * Get a lexicon schema by ID
 */
export function getLexicon(id: string) {
  return lexicons[id]
}

/**
 * List of supported lexicon IDs
 */
export const supportedLexiconIds = Object.keys(lexicons)
