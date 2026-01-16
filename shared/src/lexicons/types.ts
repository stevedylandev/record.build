/**
 * Lexicon schema types for dynamic form generation
 */

export type FieldType =
  | 'string'
  | 'textarea'
  | 'datetime'
  | 'uri'
  | 'array'
  | 'integer'
  | 'boolean'
  | 'blob'

export interface BaseField {
  type: FieldType
  required?: boolean
  description?: string
  default?: unknown
}

export interface StringField extends BaseField {
  type: 'string'
  maxLength?: number
  maxGraphemes?: number
  minLength?: number
  placeholder?: string
}

export interface TextAreaField extends BaseField {
  type: 'textarea'
  maxLength?: number
  maxGraphemes?: number
  placeholder?: string
  rows?: number
}

export interface DateTimeField extends BaseField {
  type: 'datetime'
  auto?: boolean // Auto-fill with current time
}

export interface UriField extends BaseField {
  type: 'uri'
  placeholder?: string
}

export interface ArrayField extends BaseField {
  type: 'array'
  items: 'string'
  maxItems?: number
  maxItemLength?: number
  placeholder?: string
}

export interface IntegerField extends BaseField {
  type: 'integer'
  minimum?: number
  maximum?: number
}

export interface BooleanField extends BaseField {
  type: 'boolean'
}

export interface BlobField extends BaseField {
  type: 'blob'
  accept?: string[] // MIME types, e.g. ['image/*', 'image/png']
  maxSize?: number // Max size in bytes
}

export type FormField =
  | StringField
  | TextAreaField
  | DateTimeField
  | UriField
  | ArrayField
  | IntegerField
  | BooleanField
  | BlobField

export interface LexiconSchema {
  id: string
  name: string
  description: string
  fields: Record<string, FormField>
  fieldOrder: string[] // Order to display fields in form
}

export interface SupportedLexicons {
  [key: string]: LexiconSchema
}

/**
 * Blob reference returned from com.atproto.repo.uploadBlob
 */
export interface BlobRef {
  $type: 'blob'
  ref: {
    $link: string // CID
  }
  mimeType: string
  size: number
}
