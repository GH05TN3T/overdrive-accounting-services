import { ArrowUpRight } from 'lucide-react'

export default function CloudflareSetup({ message }) {
  return (
    <div className="setup-notice">
      <span className="portal-eyebrow">Dashboard not connected</span>
      <h1>Connect Cloudflare D1 and R2.</h1>
      <p>
        {message ||
          'Create the D1 database and R2 bucket, add their bindings to wrangler.jsonc, run cloudflare/schema.sql, then deploy again.'}
      </p>
      <a className="button button-accent" href="https://dash.cloudflare.com" target="_blank" rel="noreferrer">
        Open Cloudflare <ArrowUpRight size={16} />
      </a>
    </div>
  )
}
