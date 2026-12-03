import { useState } from 'react'

export default function CalendarView({ appointments, onSelectAppointment }) {
  const [month, setMonth] = useState(() => new Date())
  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const firstDay = new Date(year, monthIndex, 1).getDay()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const cells = Array.from({ length: 42 }, (_, index) => {
    const dayNumber = index - firstDay + 1
    return dayNumber > 0 && dayNumber <= daysInMonth ? new Date(year, monthIndex, dayNumber) : null
  })
  const keyFor = (date) =>
    date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : ''
  const monthName = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  return (
    <div>
      <div className="calendar-heading">
        <div>
          <span className="portal-eyebrow">Planning view</span>
          <h2>Consultation calendar</h2>
          <p>Click any appointment to manage its meeting details.</p>
        </div>
        <div className="calendar-controls">
          <button onClick={() => setMonth(new Date(year, monthIndex - 1, 1))} aria-label="Previous month">
            ←
          </button>
          <strong>{monthName}</strong>
          <button onClick={() => setMonth(new Date(year, monthIndex + 1, 1))} aria-label="Next month">
            →
          </button>
        </div>
      </div>
      <div className="calendar-weekdays">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="calendar-grid">
        {cells.map((date, index) => {
          const dayAppointments = date ? appointments.filter((appointment) => appointment.appointment_date === keyFor(date)) : []
          return (
            <div
              className={`calendar-day ${date ? '' : 'is-empty'} ${date && date.toDateString() === new Date().toDateString() ? 'is-today' : ''}`}
              key={`${keyFor(date)}-${index}`}
            >
              {date && (
                <>
                  <span className="calendar-day-number">{date.getDate()}</span>
                  <div className="calendar-events">
                    {dayAppointments.slice(0, 3).map((appointment) => (
                      <button
                        className={`calendar-event event-${appointment.status}`}
                        key={appointment.id}
                        onClick={() => onSelectAppointment(appointment)}
                      >
                        <span>{appointment.appointment_time || 'Consult'}</span> {appointment.name}
                      </button>
                    ))}
                    {dayAppointments.length > 3 && <small>+{dayAppointments.length - 3} more</small>}
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
