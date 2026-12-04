import { useEffect, useState } from 'react'
import { ArrowUpRight, LoaderCircle } from 'lucide-react'
import { apiRequest } from '../lib/api'
import ClientWorkspace from '../components/portal/ClientWorkspace'
import TurnstileWidget from '../components/TurnstileWidget'

const emptyAuth = { email: '', password: '' }

// Not routed: the public site sends clients to SecureFilePro. Requires CLIENT_PORTAL_ENABLED on the Worker.
export default function ClientPortal() {
  const [session, setSession] = useState(null)
  const [state, setState] = useState({ loading: true, error: '', configured: true })
  const [authForm, setAuthForm] = useState(emptyAuth)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileReset, setTurnstileReset] = useState(0)

  const loadPortal = async () => {
    try {
      const currentSession = await apiRequest('/api/client/session')
      const configured =
        currentSession.configured?.database && currentSession.configured?.documents && currentSession.configured?.clientAccounts
      setSession(currentSession)
      setState({ loading: false, error: '', configured })
    } catch (error) {
      setState({ loading: false, error: error.message, configured: false })
    }
  }

  useEffect(() => {
    loadPortal()
  }, [])

  const signIn = async (event) => {
    event.preventDefault()
    setState((current) => ({ ...current, error: '' }))
    try {
      await apiRequest('/api/client/login', { method: 'POST', body: JSON.stringify({ ...authForm, turnstile_token: turnstileToken }) })
      setAuthForm(emptyAuth)
      await loadPortal()
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
      setTurnstileReset((current) => current + 1)
    }
  }

  const signOut = async () => {
    await apiRequest('/api/client/logout', { method: 'POST' })
    window.location.reload()
  }

  if (state.loading)
    return (
      <PortalFrame>
        <LoaderCircle className="spin" />
      </PortalFrame>
    )
  if (!state.configured)
    return (
      <PortalFrame>
        <PortalNotice message={state.error} />
      </PortalFrame>
    )
  if (session?.authenticated) return <ClientWorkspace session={session} onSignOut={signOut} />

  const update = (field, value) => setAuthForm((current) => ({ ...current, [field]: value }))
  return (
    <PortalFrame>
      <div className="portal-auth">
        <span className="portal-eyebrow">Client portal</span>
        <h1>Welcome back.</h1>
        <p>Sign in to upload documents and manage your secure client files.</p>
        <form onSubmit={signIn}>
          <label>
            Email address
            <input type="email" value={authForm.email} onChange={(event) => update('email', event.target.value)} required />
          </label>
          <label>
            Password
            <input type="password" value={authForm.password} onChange={(event) => update('password', event.target.value)} required />
          </label>
          <TurnstileWidget action="client_login" onToken={setTurnstileToken} resetSignal={turnstileReset} />
          {state.error && <p className="form-error">{state.error}</p>}
          <button className="button button-accent" type="submit">
            Sign in <ArrowUpRight size={16} />
          </button>
        </form>
        <a className="back-link" href="/">
          <ArrowUpRight size={15} /> Back to website
        </a>
      </div>
    </PortalFrame>
  )
}

function PortalFrame({ children }) {
  return (
    <div className="portal-page">
      <header className="portal-header">
        <a href="/" className="portal-logo">
          <img src="/images/WebLogo_White.png" alt="Overdrive Accounting Services" />
        </a>
      </header>
      <main className="portal-content">{children}</main>
    </div>
  )
}
function PortalNotice({ message }) {
  return (
    <div className="portal-notice">
      <strong>The client portal is not enabled.</strong>
      <p>{message || 'Clients use the SecureFilePro portal.'}</p>
      <a className="text-link" href="/">
        Return to website <ArrowUpRight size={15} />
      </a>
    </div>
  )
}
