import { useEffect, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  Video,
} from 'lucide-react'
import AdminLogin from '../components/admin/AdminLogin'
import AppointmentDrawer from '../components/admin/AppointmentDrawer'
import CalendarView from '../components/admin/CalendarView'
import ClientManagement from '../components/admin/ClientManagement'
import CloudflareSetup from '../components/admin/CloudflareSetup'
import DashboardFrame from '../components/admin/DashboardFrame'
import { apiRequest } from '../lib/api'

const filters = ['all', 'new', 'confirmed', 'completed', 'cancelled']
const blankMeeting = {
  status: 'new',
  appointment_date: '',
  appointment_time: '',
  meeting_url: '',
  meeting_notes: '',
  cancellation_reason: '',
}

export default function AdminDashboard() {
  const [session, setSession] = useState(null)
  const [state, setState] = useState({ loading: true, error: '', configured: true })
  const [appointments, setAppointments] = useState([])
  const [documents, setDocuments] = useState([])
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [documentSearch, setDocumentSearch] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [credentials, setCredentials] = useState({ email: '', password: '' })
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileReset, setTurnstileReset] = useState(0)
  const [selectedAppointment, setSelectedAppointment] = useState(null)
  const [meetingForm, setMeetingForm] = useState(blankMeeting)
  const [savingMeeting, setSavingMeeting] = useState(false)
  const [activeView, setActiveView] = useState('overview')
  const [documentClientEmail, setDocumentClientEmail] = useState('')
  const [documentCategory, setDocumentCategory] = useState('Tax document')
  const [publishDocument, setPublishDocument] = useState(false)
  const [uploadingDocument, setUploadingDocument] = useState(false)

  const loadDashboard = async (manual = false) => {
    if (manual) setRefreshing(true)
    try {
      const currentSession = await apiRequest('/api/admin/session')
      const configured = currentSession.configured?.database && currentSession.configured?.documents
      setSession(currentSession)
      setState((current) => ({ loading: false, error: manual ? '' : current.error, configured }))
      if (!configured || !currentSession.authenticated || !currentSession.isAdmin) return
      const [appointmentData, documentData] = await Promise.all([apiRequest('/api/admin/appointments'), apiRequest('/api/admin/documents')])
      setAppointments(appointmentData.appointments || [])
      setDocuments(documentData.documents || [])
    } catch (error) {
      // Before the first successful load there is nothing to show except the setup notice.
      setState((current) => ({ loading: false, error: error.message, configured: current.loading ? false : current.configured }))
    } finally {
      if (manual) setRefreshing(false)
    }
  }

  useEffect(() => {
    loadDashboard()
    const poll = setInterval(() => loadDashboard(), 30000)
    return () => clearInterval(poll)
  }, [])

  const signIn = async (event) => {
    event.preventDefault()
    setState((current) => ({ ...current, error: '' }))
    try {
      await apiRequest('/api/admin/login', { method: 'POST', body: JSON.stringify({ ...credentials, turnstile_token: turnstileToken }) })
      await loadDashboard(true)
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
      setTurnstileReset((current) => current + 1)
    }
  }

  const updateStatus = async (id, status) => {
    try {
      const result = await apiRequest(`/api/admin/appointments/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      setAppointments((current) => current.map((appointment) => (appointment.id === id ? { ...appointment, status } : appointment)))
      if (result.email_sent === false)
        setState((current) => ({ ...current, error: `Status saved, but the client email was not sent: ${result.email_error}` }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    }
  }

  const openAppointment = (appointment) => {
    setSelectedAppointment(appointment)
    setMeetingForm({
      status: appointment.status || 'new',
      appointment_date: appointment.appointment_date || '',
      appointment_time: appointment.appointment_time || '',
      meeting_url: appointment.meeting_url || '',
      meeting_notes: appointment.meeting_notes || '',
      cancellation_reason: appointment.cancellation_reason || '',
    })
  }

  const saveMeeting = async (event) => {
    event.preventDefault()
    setSavingMeeting(true)
    try {
      const result = await apiRequest(`/api/admin/appointments/${selectedAppointment.id}`, {
        method: 'PATCH',
        body: JSON.stringify(meetingForm),
      })
      setAppointments((current) =>
        current.map((appointment) => (appointment.id === selectedAppointment.id ? { ...appointment, ...meetingForm } : appointment)),
      )
      setSelectedAppointment(null)
      if (result.email_sent === false)
        setState((current) => ({ ...current, error: `Appointment saved, but the client email was not sent: ${result.email_error}` }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    }
    setSavingMeeting(false)
  }

  const deleteAppointment = async (appointment) => {
    if (!window.confirm(`Permanently delete the appointment request from ${appointment.name}?`)) return
    try {
      await apiRequest(`/api/admin/appointments/${appointment.id}`, { method: 'DELETE' })
      setAppointments((current) => current.filter((item) => item.id !== appointment.id))
      setSelectedAppointment(null)
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    }
  }

  const deleteDocument = async (document) => {
    if (!window.confirm(`Permanently delete ${document.file_name}?`)) return
    try {
      await apiRequest(`/api/admin/documents/${document.id}`, { method: 'DELETE' })
      setDocuments((current) => current.filter((item) => item.id !== document.id))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    }
  }

  const uploadDocument = async (event) => {
    const file = event.target.files?.[0]
    if (!file || !documentClientEmail) {
      setState((current) => ({ ...current, error: 'Enter the client email before uploading a document.' }))
      return
    }
    setUploadingDocument(true)
    const form = new FormData()
    form.append('file', file)
    form.append('client_email', documentClientEmail)
    form.append('category', documentCategory)
    form.append('is_published', String(publishDocument))
    try {
      const result = await apiRequest('/api/admin/documents', { method: 'POST', body: form })
      setDocuments((current) => [result.document, ...current])
      setState((current) => ({ ...current, error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    }
    setUploadingDocument(false)
    event.target.value = ''
  }

  const toggleDocumentPublish = async (document) => {
    try {
      await apiRequest(`/api/admin/documents/${document.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ category: document.category, is_published: !document.is_published }),
      })
      setDocuments((current) =>
        current.map((item) =>
          item.id === document.id
            ? { ...item, is_published: item.is_published ? 0 : 1, published_at: item.is_published ? '' : new Date().toISOString() }
            : item,
        ),
      )
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    }
  }

  const navigateDashboard = (view) => {
    setActiveView(view)
    window.requestAnimationFrame(() => document.getElementById(view)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  if (state.loading)
    return (
      <DashboardFrame>
        <LoaderCircle className="spin" />
      </DashboardFrame>
    )
  if (!state.configured)
    return (
      <DashboardFrame>
        <CloudflareSetup message={state.error} />
      </DashboardFrame>
    )
  if (!session?.authenticated || !session?.isAdmin)
    return (
      <DashboardFrame>
        <AdminLogin
          credentials={credentials}
          setCredentials={setCredentials}
          error={state.error}
          onSubmit={signIn}
          onToken={setTurnstileToken}
          resetSignal={turnstileReset}
        />
      </DashboardFrame>
    )

  const activeAppointments = appointments.filter((appointment) => appointment.status !== 'cancelled')
  const newCount = appointments.filter((appointment) => appointment.status === 'new').length
  const confirmedCount = appointments.filter((appointment) => appointment.status === 'confirmed').length
  const visibleAppointments = appointments.filter(
    (appointment) =>
      (filter === 'all' || appointment.status === filter) &&
      `${appointment.name} ${appointment.email} ${appointment.business || ''}`.toLowerCase().includes(search.toLowerCase()),
  )
  const visibleDocuments = documents.filter((document) =>
    `${document.file_name} ${document.client_email}`.toLowerCase().includes(documentSearch.toLowerCase()),
  )

  return (
    <DashboardFrame
      session={session}
      activeView={activeView}
      onNavigate={navigateDashboard}
      onSignOut={async () => {
        await apiRequest('/api/admin/logout', { method: 'POST' })
        window.location.reload()
      }}
    >
      <div className="dashboard-heading" id="overview">
        <div>
          <span className="portal-eyebrow">Cloudflare operations</span>
          <h1>Good morning, Overdrive.</h1>
          <p>Appointments and client documents, together in one place. Data refreshes every 30 seconds.</p>
        </div>
        <button className="dashboard-refresh" onClick={() => loadDashboard(true)}>
          <RefreshCw className={refreshing ? 'spin' : ''} size={16} /> Refresh
        </button>
      </div>
      <div className="dashboard-stats">
        <Stat icon={<CalendarDays />} label="Active consultations" value={activeAppointments.length} />
        <Stat icon={<Clock3 />} label="Needs review" value={newCount} accent />
        <Stat icon={<Video />} label="Scheduled meetings" value={confirmedCount} />
        <Stat
          icon={<CheckCircle2 />}
          label="Completed"
          value={appointments.filter((appointment) => appointment.status === 'completed').length}
        />
      </div>
      {state.error && <p className="form-error dashboard-error">{state.error}</p>}
      <div
        className={`dashboard-grid ${activeView === 'overview' || activeView === 'appointments' || activeView === 'documents' ? '' : 'panel-hidden'}`}
      >
        <section
          className={`dashboard-panel appointments-panel ${activeView === 'overview' || activeView === 'appointments' ? '' : 'panel-hidden'}`}
          id="appointments"
        >
          <div className="panel-heading">
            <div>
              <span className="portal-eyebrow">Live queue</span>
              <h2>Appointments</h2>
            </div>
            <span className="live-pill">
              <span /> Auto refresh
            </span>
          </div>
          <div className="table-tools">
            <div className="search-box">
              <Search size={16} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search clients" />
            </div>
            <div className="filter-tabs">
              {filters.map((item) => (
                <button className={filter === item ? 'active' : ''} key={item} onClick={() => setFilter(item)}>
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="appointment-list">
            {visibleAppointments.length === 0 ? (
              <div className="empty-state">
                <CalendarDays size={28} />
                <p>No appointments match this view.</p>
              </div>
            ) : (
              visibleAppointments.map((appointment) => (
                <div className="appointment-row" key={appointment.id}>
                  <div className="appointment-date">
                    <strong>{new Date(`${appointment.appointment_date}T12:00:00`).toLocaleDateString('en-US', { day: '2-digit' })}</strong>
                    <span>{new Date(`${appointment.appointment_date}T12:00:00`).toLocaleDateString('en-US', { month: 'short' })}</span>
                  </div>
                  <div className="appointment-details">
                    <strong>{appointment.name}</strong>
                    <span>
                      {appointment.business || 'Individual client'} - {appointment.service}
                    </span>
                    <small>
                      {appointment.email}
                      {appointment.appointment_time ? ` - ${appointment.appointment_time}` : ''}
                    </small>
                  </div>
                  <select
                    className={`status-select status-${appointment.status}`}
                    value={appointment.status}
                    onChange={(event) => updateStatus(appointment.id, event.target.value)}
                    aria-label={`Update status for ${appointment.name}`}
                  >
                    <option value="new">New</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <button className="manage-appointment" onClick={() => openAppointment(appointment)}>
                    Manage
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
        <section
          className={`dashboard-panel documents-panel-admin ${activeView === 'overview' || activeView === 'documents' ? '' : 'panel-hidden'}`}
          id="documents"
        >
          <div className="panel-heading">
            <div>
              <span className="portal-eyebrow">Cloudflare R2</span>
              <h2>Client documents</h2>
            </div>
            <span>{documents.length} total</span>
          </div>
          <div className="document-actions">
            <div className="document-search">
              <Search size={15} />
              <input
                value={documentSearch}
                onChange={(event) => setDocumentSearch(event.target.value)}
                placeholder="Search files or clients"
              />
            </div>
            <input
              className="document-client-email"
              type="email"
              value={documentClientEmail}
              onChange={(event) => setDocumentClientEmail(event.target.value)}
              placeholder="Client email for upload"
            />
            <select className="document-category" value={documentCategory} onChange={(event) => setDocumentCategory(event.target.value)}>
              <option>Tax document</option>
              <option>Payroll</option>
              <option>Accounting</option>
              <option>Other</option>
            </select>
            <label className="document-publish-check">
              <input type="checkbox" checked={publishDocument} onChange={(event) => setPublishDocument(event.target.checked)} /> Publish now
            </label>
            <label className="document-upload-button">
              <UploadCloud size={15} />
              {uploadingDocument ? 'Uploading...' : 'Upload file'}
              <input type="file" onChange={uploadDocument} disabled={uploadingDocument} />
            </label>
          </div>
          {visibleDocuments.length === 0 ? (
            <div className="empty-state">
              <FileText size={28} />
              <p>No documents match this search.</p>
            </div>
          ) : (
            <div className="admin-document-list">
              {visibleDocuments.slice(0, 10).map((document) => (
                <div className="admin-document-row" key={document.id}>
                  <span className="document-icon">
                    <FileText size={18} />
                  </span>
                  <span className="admin-document-info">
                    <strong>{document.file_name}</strong>
                    <small>
                      {document.client_email} - {document.category || 'Other'}
                    </small>
                  </span>
                  <span className="document-row-actions">
                    <a
                      href={`/api/admin/documents/${document.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`View ${document.file_name}`}
                    >
                      <Eye size={15} /> View
                    </a>
                    <a href={`/api/admin/documents/${document.id}/download?download=1`} aria-label={`Download ${document.file_name}`}>
                      <Download size={15} /> Download
                    </a>
                  </span>
                  <span className={`document-state ${document.is_published ? 'published' : 'draft'}`}>
                    {document.is_published ? 'Published' : 'Draft'}
                  </span>
                  <button className="publish-document" onClick={() => toggleDocumentPublish(document)}>
                    {document.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button className="delete-document" onClick={() => deleteDocument(document)} aria-label={`Delete ${document.file_name}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <section className={`dashboard-panel calendar-panel ${activeView === 'calendar' ? '' : 'panel-hidden'}`} id="calendar">
        <CalendarView appointments={appointments} onSelectAppointment={openAppointment} />
      </section>
      <div className={activeView === 'clients' ? '' : 'panel-hidden'}>
        <ClientManagement documents={documents} />
      </div>
      {selectedAppointment && (
        <AppointmentDrawer
          appointment={selectedAppointment}
          form={meetingForm}
          setForm={setMeetingForm}
          saving={savingMeeting}
          onSave={saveMeeting}
          onDelete={deleteAppointment}
          onClose={() => setSelectedAppointment(null)}
        />
      )}
    </DashboardFrame>
  )
}

function Stat({ icon, label, value, accent }) {
  return (
    <div className={`dashboard-stat ${accent ? 'is-accent' : ''}`}>
      <span>{icon}</span>
      <strong>{value}</strong>
      <small>{label}</small>
    </div>
  )
}
