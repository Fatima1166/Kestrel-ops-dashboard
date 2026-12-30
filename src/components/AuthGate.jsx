import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api } from '../utils/api.js'
import { cancelPendingSave, flushSave } from '../utils/storage.js'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = still checking session
  const [googleEnabled, setGoogleEnabled] = useState(false)

  const refreshSession = useCallback(async () => {
    try {
      const d = await api('/api/session')
      setUser(d.user ?? null)
      setGoogleEnabled(Boolean(d.googleEnabled))
      return d
    } catch {
      setUser(null)
      setGoogleEnabled(false)
      return null
    }
  }, [])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  const updateProfile = useCallback(async ({ displayName }) => {
    try {
      const d = await api('/api/account', { method: 'PATCH', body: { displayName } })
      setUser(d.user)
      return null
    } catch (e) {
      return e.message
    }
  }, [])

  const logout = useCallback(async () => {
    await flushSave()
    cancelPendingSave()
    await api('/api/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
  }, [])

  const expireSession = useCallback(() => {
    cancelPendingSave()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading: user === undefined,
      googleEnabled,
      logout,
      expireSession,
      refreshSession,
      updateProfile,
    }),
    [user, googleEnabled, logout, expireSession, refreshSession, updateProfile]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-app">
        <div className="flex flex-col items-center gap-3 text-mute">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-accent" />
          <p className="text-xs font-medium">Loading workspace…</p>
        </div>
      </div>
    )
  }

  if (!user) {
    const next = location.pathname && location.pathname !== '/' ? `?next=${encodeURIComponent(location.pathname)}` : ''
    return <Navigate to={`/${next}`} replace />
  }

  return children
}

export default AuthProvider
