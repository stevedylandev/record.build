import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from 'react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787'

interface AuthState {
  authenticated: boolean
  did: string | null
  handle: string | null
  loading: boolean
}

interface AuthContextType extends AuthState {
  login: (handle: string) => void
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    authenticated: false,
    did: null,
    handle: null,
    loading: true,
  })

  const checkStatus = async () => {
    try {
      const response = await fetch(`${API_URL}/auth/status`, {
        credentials: 'include',
      })
      const data = await response.json()

      setState({
        authenticated: data.authenticated,
        did: data.did || null,
        handle: data.handle || null,
        loading: false,
      })
    } catch (error) {
      console.error('Auth status check failed:', error)
      setState({
        authenticated: false,
        did: null,
        handle: null,
        loading: false,
      })
    }
  }

  useEffect(() => {
    checkStatus()
  }, [])

  const login = (handle: string) => {
    const returnUrl = window.location.pathname
    window.location.href = `${API_URL}/auth/login?handle=${encodeURIComponent(handle)}&returnUrl=${encodeURIComponent(returnUrl)}`
  }

  const logout = async () => {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      })
    } catch (error) {
      console.error('Logout failed:', error)
    }

    setState({
      authenticated: false,
      did: null,
      handle: null,
      loading: false,
    })
  }

  const refresh = async () => {
    setState((prev) => ({ ...prev, loading: true }))
    await checkStatus()
  }

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        logout,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
