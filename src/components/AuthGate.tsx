
import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export default function AuthGate({
  children,
}: {
  children: ReactNode
}) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return

      setSession(session)
      setLoading(false)
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return

      if (error) setError(error.message)

      setSession(data.session)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  async function handleGoogleSignIn() {
    setBusy(true)
    setError('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    })

    if (error) {
      setError(error.message)
      setBusy(false)
    }
  }

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut()

    if (error) setError(error.message)
  }

  if (loading) {
    return <div style={{ padding: 40 }}>Checking login...</div>
  }

  if (!session) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        background: '#f6f8f6',
        fontFamily: 'Arial, sans-serif',
      }}>
        <div style={{
          background: 'white',
          padding: 40,
          borderRadius: 16,
          textAlign: 'center',
          width: 'min(380px, 85vw)',
          boxShadow: '0 8px 35px rgba(0,0,0,0.08)',
        }}>
          <h1 style={{ color: '#245b46' }}>CoopConnect</h1>

          <p>Welcome to your cooperative service platform.</p>

          <button
            onClick={handleGoogleSignIn}
            disabled={busy}
            style={{
              padding: '13px 22px',
              borderRadius: 8,
              border: '1px solid #ddd',
              background: 'white',
              cursor: busy ? 'wait' : 'pointer',
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            {busy ? 'Redirecting...' : 'G  Continue with Google'}
          </button>

          {error && (
            <p style={{ color: 'red', marginTop: 15 }}>
              {error}
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <div style={{
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 16,
        padding: '10px 20px',
        background: '#ffffff',
        borderBottom: '1px solid #eeeeee',
        fontFamily: 'Arial, sans-serif',
      }}>
        <span style={{ fontSize: 13 }}>
          Signed in as {session.user.email}
        </span>

        <button onClick={handleSignOut}>
          Sign out
        </button>
      </div>

      {error && (
        <p role="alert" style={{ color: 'red', padding: 10 }}>
          {error}
        </p>
      )}

      {children}
    </>
  )
}
