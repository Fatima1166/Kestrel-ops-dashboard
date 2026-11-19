import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../utils/api.js'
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
  const logout = async () => { await api('/api/logout', { method: 'POST' }).catch(() => {}); setUser(null) }

  if (user === undefined) return <div className="min-h-screen bg-app" />
  if (!user) return <Login onLogin={login} />
  return <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>
}
