import { Link, Outlet } from 'react-router'
import { AuthStatus } from '@/components/auth/AuthStatus'

export function Layout() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="text-xl font-bold hover:opacity-80">
            record.build
          </Link>
          <AuthStatus />
        </div>
      </header>
      <main className="container mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
