import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import AboutPage from './pages/AboutPage'
import AdminDashboard from './pages/AdminDashboard'
import FaqPage from './pages/FaqPage'
import MarketingSite from './pages/MarketingSite'
import PortalRedirect from './pages/PortalRedirect'
import ResourcesPage from './pages/ResourcesPage'
import './styles/styles.css'
import './styles/portal.css'

function App() {
  const route = window.location.pathname.replace(/\/+$/, '') || '/'
  if (route === '/admin') return <AdminDashboard />
  if (route === '/about') return <AboutPage />
  if (route === '/insights') return <ResourcesPage />
  if (route === '/faq') return <FaqPage />
  if (route === '/portal') return <PortalRedirect />
  return <MarketingSite />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
