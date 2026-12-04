import { useState } from 'react'
import { ArrowUpRight, CheckCircle2, LoaderCircle } from 'lucide-react'
import { apiRequest } from '../lib/api'
import TurnstileWidget from './TurnstileWidget'

const initialForm = { name: '', email: '', business: '', service: 'Accounting & bookkeeping', appointment_date: '', notes: '' }

// Earliest selectable day, in the visitor's own time zone.
const today = () => new Date().toLocaleDateString('en-CA')

export default function AppointmentForm() {
  const [form, setForm] = useState(initialForm)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileReset, setTurnstileReset] = useState(0)
  const [state, setState] = useState({ loading: false, error: '', submitted: false })

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

  const submitAppointment = async (event) => {
    event.preventDefault()
    setState({ loading: true, error: '', submitted: false })

    try {
      await apiRequest('/api/appointments', { method: 'POST', body: JSON.stringify({ ...form, turnstile_token: turnstileToken }) })
    } catch (error) {
      setState({ loading: false, error: error.message, submitted: false })
      setTurnstileReset((current) => current + 1)
      return
    }

    setForm(initialForm)
    setTurnstileToken('')
    setState({ loading: false, error: '', submitted: true })
  }

  if (state.submitted) {
    return (
      <div className="appointment-success">
        <CheckCircle2 size={28} />
        <div>
          <strong>Request received.</strong>
          <p>Our team will review your request and follow up within 24 hours.</p>
          <button className="text-link" onClick={() => setState({ loading: false, error: '', submitted: false })}>
            Send another request <ArrowUpRight size={16} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="appointment-form" onSubmit={submitAppointment}>
      <div className="form-field">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" value={form.name} onChange={updateField} placeholder="Alex Morgan" maxLength="120" required />
      </div>
      <div className="form-field">
        <label htmlFor="email">Email address</label>
        <input
          id="email"
          name="email"
          type="email"
          value={form.email}
          onChange={updateField}
          placeholder="alex@business.com"
          maxLength="254"
          required
        />
      </div>
      <div className="form-field">
        <label htmlFor="business">Business name</label>
        <input id="business" name="business" value={form.business} onChange={updateField} placeholder="Your company" maxLength="160" />
      </div>
      <div className="form-field">
        <label htmlFor="appointment_date">Preferred date</label>
        <input
          id="appointment_date"
          name="appointment_date"
          type="date"
          min={today()}
          value={form.appointment_date}
          onChange={updateField}
          required
        />
      </div>
      <div className="form-field form-field-wide">
        <label htmlFor="service">What can we help with?</label>
        <select id="service" name="service" value={form.service} onChange={updateField}>
          <option>Accounting & bookkeeping</option>
          <option>Tax preparation & filing</option>
          <option>Payroll management</option>
          <option>Fractional CFO</option>
          <option>Business advisory</option>
        </select>
      </div>
      <div className="form-field form-field-wide">
        <label htmlFor="notes">Anything we should know?</label>
        <textarea
          id="notes"
          name="notes"
          value={form.notes}
          onChange={updateField}
          placeholder="Tell us a little about what you need."
          rows="4"
          maxLength="2000"
        />
      </div>
      <TurnstileWidget action="appointment" onToken={setTurnstileToken} resetSignal={turnstileReset} />
      {state.error && <p className="form-error">{state.error}</p>}
      <button className="button button-accent" disabled={state.loading} type="submit">
        {state.loading ? (
          <>
            <LoaderCircle className="spin" size={17} /> Sending request
          </>
        ) : (
          <>
            Request a consultation <ArrowUpRight size={17} />
          </>
        )}
      </button>
    </form>
  )
}
