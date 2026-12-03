import { useEffect } from 'react'
import { clientPortalUrl } from '../config/site'

export default function PortalRedirect() {
  useEffect(() => {
    window.location.replace(clientPortalUrl)
  }, [])
  return (
    <div className="portal-page">
      <main className="portal-content">
        <p>Redirecting to the secure client portal...</p>
      </main>
    </div>
  )
}
