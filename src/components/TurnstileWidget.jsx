import { useEffect, useRef } from 'react'

// Public site key of the Turnstile widget. The matching secret key is a Worker secret and never belongs in the code.
const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAGf9K1ZTNnEeB8sZ'

export default function TurnstileWidget({ action, onToken, resetSignal = 0 }) {
  const container = useRef(null)
  const widget = useRef(null)

  useEffect(() => {
    if (!siteKey) return undefined
    let cancelled = false

    const renderWidget = () => {
      if (cancelled || !window.turnstile || !container.current || widget.current !== null) return
      widget.current = window.turnstile.render(container.current, {
        sitekey: siteKey,
        action,
        callback: (token) => onToken(token),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      })
    }

    const existingScript = document.querySelector('script[data-turnstile-script]')
    if (existingScript) {
      existingScript.addEventListener('load', renderWidget, { once: true })
      renderWidget()
    } else {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.dataset.turnstileScript = 'true'
      script.addEventListener('load', renderWidget, { once: true })
      document.head.appendChild(script)
    }

    return () => {
      cancelled = true
      if (widget.current !== null && window.turnstile) window.turnstile.remove(widget.current)
      widget.current = null
    }
  }, [action, onToken])

  // A Turnstile token works only once: request a new one after a failed submission.
  useEffect(() => {
    if (!resetSignal || widget.current === null || !window.turnstile) return
    window.turnstile.reset(widget.current)
    onToken('')
  }, [resetSignal, onToken])

  if (!siteKey) return null
  return <div className="turnstile-widget" ref={container} />
}
