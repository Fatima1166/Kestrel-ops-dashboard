import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '../utils/api.js'
import { cancelPendingSave, flushSave } from '../utils/storage.js'
import Login from './Login.jsx'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export default function AuthGate({ children }) {
  const [user, setUser] = useState(undefined) // undefined = still checking the session
  useEffect(() => { api('/api/session').then((d) => setUser(d.user ?? null)).catch(() => setUser(null)) }, [])

  const login = async (username, password) => {
    try { setUser((await api('/api/login', { method: 'POST', body: { username, password } })).user); return null }
    catch (e) { return e.message }
  }
  const logout = useCallback(async () => {
    // Flush any debounced edit before ending the session so the latest change isn't dropped.
    await flushSave()
    cancelPendingSave()
    await api('/api/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
  }, [])
  const expireSession = useCallback(() => {
    cancelPendingSave()
    setUser(null)
  }, [])

  if (user === undefined) return <div className="min-h-screen bg-app" />
  if (!user) return <Login onLogin={login} />
  return <AuthContext.Provider value={{ user, logout, expireSession }}>{children}</AuthContext.Provider>
}
