import { CalendarDays, ExternalLink, FolderOpen, LayoutDashboard, LogOut, Mail, Settings } from 'lucide-react'

export default function DashboardFrame({ children, session, activeView = 'overview', onNavigate, onSignOut }) {
  return (
    <div className="dashboard-page dashboard-shell">
      <aside className="dashboard-sidebar">
        <a href="/" className="portal-logo">
          <img src="/images/WebLogo_White.png" alt="Overdrive Accounting Services" />
        </a>
        <div className="sidebar-label">Workspace</div>
        <nav className="dashboard-nav">
          <button className={activeView === 'overview' ? 'active' : ''} onClick={() => onNavigate?.('overview')}>
            <LayoutDashboard size={16} /> Overview
          </button>
          <button className={activeView === 'appointments' ? 'active' : ''} onClick={() => onNavigate?.('appointments')}>
            <CalendarDays size={16} /> Appointments
          </button>
          <button className={activeView === 'documents' ? 'active' : ''} onClick={() => onNavigate?.('documents')}>
            <FolderOpen size={16} /> Documents
          </button>
          <button className={activeView === 'calendar' ? 'active' : ''} onClick={() => onNavigate?.('calendar')}>
            <CalendarDays size={16} /> Calendar
          </button>
          <button className={activeView === 'clients' ? 'active' : ''} onClick={() => onNavigate?.('clients')}>
            <Mail size={16} /> Clients & inbox
          </button>
          <a href="/">
            <ExternalLink size={16} /> Public website
          </a>
        </nav>
        <div className="sidebar-footer">
          <span>
            <span className="status-dot" /> Systems online
          </span>
          <small>D1 + R2 workspace</small>
          <a href="mailto:Info@OverdriveAccountingServices.com">
            <Settings size={14} /> Get support
          </a>
        </div>
      </aside>
      <div className="dashboard-main">
        <header className="dashboard-header">
          <div className="dashboard-breadcrumb">
            <span>Overdrive</span>
            <strong>Operations</strong>
          </div>
          <div className="dashboard-user">
            {session?.email && (
              <>
                <span>{session.email}</span>
                <button onClick={onSignOut}>
                  <LogOut size={15} /> Sign out
                </button>
              </>
            )}
          </div>
        </header>
        <main className="dashboard-content">{children}</main>
      </div>
    </div>
  )
}
