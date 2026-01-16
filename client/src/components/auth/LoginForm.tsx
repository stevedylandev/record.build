import { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function LoginForm() {
  const { login } = useAuth()
  const [handle, setHandle] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!handle.trim()) return

    setIsLoading(true)
    login(handle.trim())
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Sign in with ATProto</CardTitle>
        <CardDescription>
          Enter your Bluesky handle or DID to authenticate
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="handle">Handle or DID</Label>
            <Input
              id="handle"
              type="text"
              placeholder="user.bsky.social"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              disabled={isLoading}
            />
          </div>
          <Button type="submit" className="w-full" disabled={isLoading || !handle.trim()}>
            {isLoading ? 'Redirecting...' : 'Sign in'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
