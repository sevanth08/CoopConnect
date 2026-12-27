import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type AppRole = 'customer' | 'worker' | 'admin'
export type UserProfile = { id: string; email: string; full_name: string | null; role: AppRole; phone: string | null; address: string | null; avatar_url: string | null }
type AuthContextValue = { session: Session; profile: UserProfile; refreshProfile: () => Promise<void>; signOut: () => Promise<void> }
const AuthContext = createContext<AuthContextValue | null>(null)
const ROLE_KEY = 'coopconnect:login-role'
const roleOptions: { role: AppRole; title: string; description: string; icon: string }[] = [
  { role: 'customer', title: 'Customer', description: 'Book local services and manage your requests.', icon: '⌂' },
  { role: 'worker', title: 'Cooperative worker', description: 'View assigned work and track your earnings.', icon: '✳' },
  { role: 'admin', title: 'Cooperative admin', description: 'Manage members, allocate jobs and oversee records.', icon: '▦' },
]
const validRole = (value: string | null): value is AppRole => value === 'customer' || value === 'worker' || value === 'admin'
const currentLoginRole = (): AppRole | null => {
  if (typeof window === 'undefined') return null
  const segment = window.location.pathname.split('/').filter(Boolean).pop() || ''
  return segment.startsWith('login-') && validRole(segment.slice(6)) ? segment.slice(6) as AppRole
    : window.location.pathname.startsWith('/login/') && validRole(segment) ? segment : null
}
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthGate')
  return value
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const pathRole = currentLoginRole()
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [selectedRole, setSelectedRole] = useState<AppRole>(() => {
    const saved = typeof window === 'undefined' ? null : window.sessionStorage.getItem(ROLE_KEY)
    return pathRole || (validRole(saved) ? saved : 'customer')
  })
  const [roleIntent, setRoleIntent] = useState<AppRole | null>(() => {
    const saved = typeof window === 'undefined' ? null : window.sessionStorage.getItem(ROLE_KEY)
    return pathRole || (validRole(saved) ? saved : null)
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    // Supabase returns OAuth errors in the URL fragment. Surface them instead of
    // leaving the user on the login screen with no explanation.
    const callbackParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const callbackError = callbackParams.get('error_description') || callbackParams.get('error')
    if (callbackError) {
      setError(callbackError)
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search)
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setProfileLoading(Boolean(nextSession))
      setSession(nextSession)
      if (!nextSession) setProfile(null)
    })
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return
      if (sessionError) setError(sessionError.message)
      setProfileLoading(Boolean(data.session))
      setSession(data.session)
      setSessionLoading(false)
    }).catch((reason: unknown) => {
      if (!mounted) return
      setError(reason instanceof Error ? reason.message : 'Unable to check your login session.')
      setSessionLoading(false)
    })
    return () => { mounted = false; subscription.unsubscribe() }
  }, [])

  const loadProfile = async () => {
    if (!session) return
    setProfileLoading(true)
    setError('')
    const { data, error: profileError } = await supabase.from('profiles')
      .select('id,email,full_name,role,phone,address,avatar_url').eq('id', session.user.id).maybeSingle()
    if (profileError) {
      setProfile(null)
      setError('Database setup is incomplete. Run supabase/migrations/202612090001_coopconnect.sql in Supabase SQL Editor. Details: ' + profileError.message)
    } else if (!data) {
      setProfile(null)
      setError('Your Google account is authenticated, but no CoopConnect profile was found. Run the migration, then sign out and sign in again.')
    } else {
      setProfile(data as UserProfile)
    }
    setProfileLoading(false)
  }

  useEffect(() => {
    if (session) void loadProfile()
    else setProfile(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id])

  const signOut = async () => {
    await supabase.auth.signOut()
    window.sessionStorage.removeItem(ROLE_KEY)
    setRoleIntent(null)
    setProfile(null)
    setSession(null)
  }
  const signIn = async () => {
    setBusy(true)
    setError('')
    window.sessionStorage.setItem(ROLE_KEY, selectedRole)
    setRoleIntent(selectedRole)
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          // Use the current Vercel/local origin; it must be allowed in Supabase Auth URL Configuration.
          redirectTo: window.location.origin,
          // Always let users choose an account, including when Google has an existing session.
          queryParams: { prompt: 'select_account' },
        },
      })
      if (oauthError) setError(oauthError.message)
    } catch (reason: unknown) {
      setError(reason instanceof Error
        ? reason.message
        : 'Google sign-in could not start. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const contextValue = useMemo(() => {
    if (!session || !profile) return null
    return { session, profile, refreshProfile: loadProfile, signOut }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, profile])

  if (sessionLoading || (session && profileLoading)) {
    return <div className="auth-loading"><div className="auth-loading-mark">co</div><strong>Opening your cooperative workspace…</strong><span>Checking your secure session</span></div>
  }

  if (!session) {
    if (!pathRole) {
      return <main className="auth-screen auth-screen-portal">
        <section className="auth-panel">
          <div className="auth-brand"><span className="auth-logo">co</span><span><strong>coopconnect</strong><small>WORKER-OWNED SERVICES</small></span></div>
          <div className="auth-eyebrow">WELCOME TO YOUR COOPERATIVE</div>
          <h1>Choose your<br /><em>workspace.</em></h1>
          <p className="auth-intro">Choose the portal you need. Google sign-in verifies your account and the cooperative database decides which workspace you can access.</p>
          <div className="auth-role-grid">{roleOptions.map((option) => <a key={option.role} className="auth-role-card" href={'/login/' + option.role}>
            <span className="auth-role-icon">{option.icon}</span><strong>{option.title}</strong><small>{option.description}</small><span className="auth-role-radio">Continue →</span>
          </a>)}</div>
          <p className="auth-footnote">Customer accounts can register. Worker and admin roles must be activated by a cooperative administrator.</p>
        </section>
        <aside className="auth-aside"><div className="auth-aside-orb orb-a"/><div className="auth-aside-orb orb-b"/><div className="auth-quote-mark">“</div><h2>Fair work.<br />Shared prosperity.<br /><em>Stronger communities.</em></h2><p>One cooperative platform for household services, worker welfare and community trust.</p><div className="auth-aside-bottom"><span>VERIFIED MEMBERS</span><span>TRANSPARENT EARNINGS</span><span>COMMUNITY FIRST</span></div></aside>
      </main>
    }
    const selected = roleOptions.find((option) => option.role === pathRole)!
    return <main className="auth-screen">
      <section className="auth-panel">
        <a className="auth-back-link" href="/">← All workspaces</a>
        <div className="auth-brand"><span className="auth-logo">co</span><span><strong>coopconnect</strong><small>WORKER-OWNED SERVICES</small></span></div>
        <div className="auth-eyebrow">{selected.title.toUpperCase()} PORTAL</div>
        <h1>{pathRole === 'customer' ? <>Find help.<br /><em>Support fair work.</em></> : pathRole === 'worker' ? <>Your skills.<br /><em>Your livelihood.</em></> : <>Lead together.<br /><em>Serve fairly.</em></>}</h1>
        <p className="auth-intro">{selected.description} Sign in with Google to continue to your {selected.title.toLowerCase()} workspace.</p>
        <div className="auth-selected-role"><span className="auth-role-icon">{selected.icon}</span><div><strong>{selected.title}</strong><small>Selected sign-in portal</small></div></div>
        <button className="auth-google-button" type="button" onClick={signIn} disabled={busy}><span className="google-g">G</span>{busy ? 'Redirecting to Google…' : 'Continue with Google'}</button>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <p className="auth-footnote">{pathRole === 'customer' ? 'New customer accounts are created automatically.' : 'This portal does not grant permissions. Your existing cooperative role must already be activated by an administrator.'}</p>
      </section>
      <aside className="auth-aside"><div className="auth-aside-orb orb-a"/><div className="auth-aside-orb orb-b"/><div className="auth-quote-mark">“</div><h2>{pathRole === 'customer' ? <>Services that<br /><em>strengthen community.</em></> : pathRole === 'worker' ? <>Fair work.<br /><em>Shared prosperity.</em></> : <>Trust grows<br /><em>with transparency.</em></>}</h2><p>CoopConnect connects local service needs with verified cooperative members.</p><div className="auth-aside-bottom"><span>VERIFIED MEMBERS</span><span>FAIR WAGES</span><span>COMMUNITY FIRST</span></div></aside>
    </main>
  }

  if (profile && roleIntent && profile.role !== roleIntent) {
    const actual = roleOptions.find((row) => row.role === profile.role)?.title || profile.role
    const requested = roleOptions.find((row) => row.role === roleIntent)?.title || roleIntent
    return <main className="auth-screen auth-screen-compact"><section className="auth-panel auth-panel-message"><div className="auth-brand"><span className="auth-logo">co</span><span><strong>coopconnect</strong><small>WORKER-OWNED SERVICES</small></span></div><div className="auth-error-icon">!</div><div className="auth-eyebrow">WORKSPACE ACCESS CHECK</div><h1>This account is registered as <em>{actual}.</em></h1><p className="auth-intro">You selected {requested}, but this Google account is assigned to {actual}. Choosing a login portal cannot promote an account to a different role.</p><button className="auth-google-button" onClick={() => { window.sessionStorage.removeItem(ROLE_KEY); setRoleIntent(null); setSelectedRole(profile.role) }}>Continue to my {actual} workspace</button><button className="auth-text-button" onClick={signOut}>Sign out and use another account</button></section><aside className="auth-aside auth-aside-small"><h2>Right access,<br /><em>right workspace.</em></h2><p>Every role is checked against the cooperative database.</p></aside></main>
  }

  if (session && !profile) {
    return <main className="auth-screen auth-screen-compact"><section className="auth-panel auth-panel-message"><div className="auth-brand"><span className="auth-logo">co</span><span><strong>coopconnect</strong><small>WORKER-OWNED SERVICES</small></span></div><div className="auth-eyebrow">PROFILE SETUP REQUIRED</div><h1>One database step remains.</h1><p className="auth-intro">{error || 'Your account could not be matched to a member profile.'}</p><button className="auth-google-button" onClick={loadProfile}>Retry profile check</button><button className="auth-text-button" onClick={signOut}>Sign out</button></section><aside className="auth-aside auth-aside-small"><h2>Your cooperative<br /><em>workspace is next.</em></h2><p>Run the supplied Supabase migration once to create the secure member and booking tables.</p></aside></main>
  }
  if (contextValue) return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  return <div className="auth-loading">Preparing your workspace…</div>
}
