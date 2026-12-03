import { ExternalLink, Save, Trash2, Video, X } from 'lucide-react'

export default function AppointmentDrawer({ appointment, form, setForm, saving, onSave, onDelete, onClose }) {
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }))
  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside className="appointment-drawer" onMouseDown={(event) => event.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <span className="portal-eyebrow">Appointment details</span>
            <h2>{appointment.name}</h2>
            <p>{appointment.email}</p>
          </div>
          <button onClick={onClose} aria-label="Close appointment details">
            <X size={19} />
          </button>
        </div>
        <div className="drawer-client-card">
          <span className="drawer-avatar">
            {appointment.name
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <div>
            <strong>{appointment.business || 'Individual client'}</strong>
            <small>{appointment.service}</small>
          </div>
        </div>
        <form className="drawer-form" onSubmit={onSave}>
          <label>
            Status
            <select value={form.status} onChange={(event) => update('status', event.target.value)}>
              <option value="new">New</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <div className="drawer-two-col">
            <label>
              Meeting date
              <input type="date" value={form.appointment_date} onChange={(event) => update('appointment_date', event.target.value)} />
            </label>
            <label>
              Meeting time
              <input type="time" value={form.appointment_time} onChange={(event) => update('appointment_time', event.target.value)} />
            </label>
          </div>
          <label>
            Video meeting link
            <div className="input-with-icon">
              <Video size={15} />
              <input
                type="url"
                value={form.meeting_url}
                onChange={(event) => update('meeting_url', event.target.value)}
                placeholder="https://meet.google.com/..."
              />
            </div>
          </label>
          <label>
            Meeting notes
            <textarea
              rows="4"
              value={form.meeting_notes}
              onChange={(event) => update('meeting_notes', event.target.value)}
              placeholder="Agenda, preparation, or follow-up notes"
            />
          </label>
          {form.status === 'cancelled' && (
            <label>
              Cancellation reason
              <textarea
                rows="3"
                value={form.cancellation_reason}
                onChange={(event) => update('cancellation_reason', event.target.value)}
                placeholder="Why was this consultation cancelled?"
              />
            </label>
          )}
          <div className="drawer-actions">
            <button className="button button-accent" disabled={saving} type="submit">
              {saving ? 'Saving...' : 'Save changes'} <Save size={16} />
            </button>
            {form.meeting_url && (
              <a className="drawer-meeting-link" href={form.meeting_url} target="_blank" rel="noreferrer">
                <ExternalLink size={15} /> Open meeting
              </a>
            )}
            <button className="drawer-delete" type="button" onClick={() => onDelete(appointment)}>
              <Trash2 size={14} /> Delete permanently
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}
