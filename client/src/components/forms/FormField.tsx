import type { FormField as FormFieldType } from 'shared'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ArrayInput } from './ArrayInput'
import { BlobInput } from './BlobInput'

interface FormFieldProps {
  name: string
  field: FormFieldType
  value: unknown
  onChange: (value: unknown) => void
  error?: string
}

export function FormField({ name, field, value, onChange, error }: FormFieldProps) {
  const label = formatLabel(name)
  const isRequired = field.required

  return (
    <div className="space-y-2">
      <Label htmlFor={name} className="flex items-center gap-1">
        {label}
        {isRequired && <span className="text-destructive">*</span>}
      </Label>

      {renderInput(name, field, value, onChange)}

      {field.description && (
        <p className="text-xs text-muted-foreground">{field.description}</p>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

function renderInput(
  name: string,
  field: FormFieldType,
  value: unknown,
  onChange: (value: unknown) => void
) {
  switch (field.type) {
    case 'string':
      return (
        <Input
          id={name}
          type="text"
          value={(value as string) || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          maxLength={field.maxLength}
        />
      )

    case 'textarea':
      return (
        <Textarea
          id={name}
          value={(value as string) || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          maxLength={field.maxLength}
          rows={field.rows || 4}
        />
      )

    case 'datetime':
      return (
        <Input
          id={name}
          type="datetime-local"
          value={formatDateTimeLocal((value as string) || '')}
          onChange={(e) => onChange(new Date(e.target.value).toISOString())}
        />
      )

    case 'uri':
      return (
        <Input
          id={name}
          type="url"
          value={(value as string) || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
        />
      )

    case 'array':
      return (
        <ArrayInput
          value={(value as string[]) || []}
          onChange={onChange}
          placeholder={field.placeholder}
          maxItems={field.maxItems}
          maxItemLength={field.maxItemLength}
        />
      )

    case 'integer':
      return (
        <Input
          id={name}
          type="number"
          value={(value as number) ?? ''}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
          min={field.minimum}
          max={field.maximum}
        />
      )

    case 'boolean':
      return (
        <div className="flex items-center gap-2">
          <input
            id={name}
            type="checkbox"
            checked={(value as boolean) || false}
            onChange={(e) => onChange(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          <Label htmlFor={name} className="text-sm font-normal">
            Enable
          </Label>
        </div>
      )

    case 'blob':
      return (
        <BlobInput
          value={value as File | null}
          onChange={onChange}
          accept={field.accept}
          maxSize={field.maxSize}
        />
      )

    default:
      return (
        <Input
          id={name}
          type="text"
          value={(value as string) || ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )
  }
}

function formatLabel(name: string): string {
  return name
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (str) => str.toUpperCase())
    .trim()
}

function formatDateTimeLocal(isoString: string): string {
  if (!isoString) return ''
  try {
    const date = new Date(isoString)
    return date.toISOString().slice(0, 16)
  } catch {
    return ''
  }
}
