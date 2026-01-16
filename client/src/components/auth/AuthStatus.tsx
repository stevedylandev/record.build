import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export function AuthStatus() {
  const { authenticated, handle, did, loading, logout } = useAuth()

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        Checking auth...
      </div>
    )
  }

  if (!authenticated) {
    return null
  }

  return (
    <div className="flex items-center gap-3">
      <Badge variant="secondary" className="font-mono text-xs">
        {handle || did?.slice(0, 20) + '...'}
      </Badge>
      <Button variant="outline" size="sm" onClick={logout}>
        Sign out
      </Button>
    </div>
  )
}
