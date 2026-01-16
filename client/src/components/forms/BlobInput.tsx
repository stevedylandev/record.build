import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface BlobInputProps {
  value?: File | null
  onChange: (file: File | null) => void
  accept?: string[]
  maxSize?: number
  error?: string
}

export function BlobInput({ value, onChange, accept, maxSize, error }: BlobInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)

  const acceptString = accept?.join(',') || 'image/*'
  const maxSizeBytes = maxSize || 1000000 // Default 1MB

  const handleFileSelect = (file: File | null) => {
    if (!file) {
      onChange(null)
      setPreview(null)
      return
    }

    // Validate file size
    if (file.size > maxSizeBytes) {
      const sizeMB = (maxSizeBytes / 1000000).toFixed(1)
      alert(`File too large. Maximum size is ${sizeMB}MB`)
      return
    }

    // Validate MIME type if accept is specified
    if (accept && accept.length > 0) {
      const isAccepted = accept.some(type => {
        if (type.endsWith('/*')) {
          const prefix = type.replace('/*', '')
          return file.type.startsWith(prefix)
        }
        return file.type === type
      })
      if (!isAccepted) {
        alert(`Invalid file type. Accepted types: ${accept.join(', ')}`)
        return
      }
    }

    onChange(file)

    // Create preview for images
    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = (e) => {
        setPreview(e.target?.result as string)
      }
      reader.readAsDataURL(file)
    } else {
      setPreview(null)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null
    handleFileSelect(file)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0] || null
    handleFileSelect(file)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(true)
  }

  const handleDragLeave = () => {
    setDragOver(false)
  }

  const handleRemove = () => {
    onChange(null)
    setPreview(null)
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept={acceptString}
        onChange={handleInputChange}
        className="hidden"
      />

      {value ? (
        <div className="space-y-2">
          {preview && (
            <div className="relative">
              <img
                src={preview}
                alt="Preview"
                className="max-h-48 rounded-md border object-contain"
              />
            </div>
          )}
          <div className="flex items-center gap-2 text-sm">
            <span className="truncate">{value.name}</span>
            <span className="text-muted-foreground">
              ({(value.size / 1000).toFixed(1)}KB)
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRemove}
            >
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 cursor-pointer transition-colors",
            dragOver
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-muted-foreground/50",
            error && "border-destructive"
          )}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-muted-foreground"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" x2="12" y1="3" y2="15" />
          </svg>
          <div className="text-sm text-muted-foreground text-center">
            <span className="font-medium text-foreground">Click to upload</span> or drag and drop
          </div>
          <div className="text-xs text-muted-foreground">
            Max size: {(maxSizeBytes / 1000000).toFixed(1)}MB
          </div>
        </div>
      )}
    </div>
  )
}
