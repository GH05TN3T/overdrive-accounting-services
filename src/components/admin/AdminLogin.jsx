import { ArrowUpRight } from 'lucide-react'
import TurnstileWidget from '../TurnstileWidget'

export default function AdminLogin({ credentials, setCredentials, error, onSubmit, onToken, resetSignal }) {
  return (
    <div className="admin-login">
      <span className="portal-eyebrow">Overdrive operations</span>
      <h1>Admin sign in.</h1>
      <p>Use the staff credentials configured as Cloudflare Worker secrets.</p>
      <form onSubmit={onSubmit}>
        <label>
          Email address
          <input
            type="email"
            value={credentials.email}
            onChange={(event) => setCredentials({ ...credentials, email: event.target.value })}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={credentials.password}
            onChange={(event) => setCredentials({ ...credentials, password: event.target.value })}
            required
          />
        </label>
        <TurnstileWidget action="admin_login" onToken={onToken} resetSignal={resetSignal} />
        {error && <p className="form-error">{error}</p>}
        <button className="button button-accent" type="submit">
          Sign in <ArrowUpRight size={16} />
        </button>
      </form>
      <a className="back-link" href="/">
        <ArrowUpRight size={15} /> View public website
      </a>
    </div>
  )
}
