import { Route, Routes } from 'react-router'
import { useSessionState } from './auth/SessionProvider'
import { ConnectionBanner } from './components/ConnectionBanner'
import { ContactPage } from './pages/ContactPage'
import { ContactsPage } from './pages/ContactsPage'
import { DashboardPage } from './pages/DashboardPage'
import { DealPage } from './pages/DealPage'
import { DealsPage } from './pages/DealsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OrganizationPage } from './pages/OrganizationPage'
import { OrganizationsPage } from './pages/OrganizationsPage'
import { PipelinePage } from './pages/PipelinePage'
import { SignInFrame, SignInPage } from './pages/SignInPage'

/**
 * The addresses of spec 4.4. Each page draws itself inside Layout. Signed out, every address
 * shows the sign-in screen and keeps its address, so the page asked for opens after signing in.
 */
export function App() {
  const session = useSessionState()
  if (session.status === 'starting') {
    // Nothing until /api/config answers, apart from the banner if the server can't be reached.
    if (!session.problem) return <ConnectionBanner />
    return (
      <SignInFrame>
        <p className="m-0 text-ink-muted">{session.problem}</p>
      </SignInFrame>
    )
  }
  if (session.status === 'signed-out') return <SignInPage />
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/organizations" element={<OrganizationsPage />} />
      <Route path="/organizations/:id" element={<OrganizationPage />} />
      <Route path="/contacts" element={<ContactsPage />} />
      <Route path="/contacts/:id" element={<ContactPage />} />
      <Route path="/deals" element={<DealsPage />} />
      <Route path="/deals/:id" element={<DealPage />} />
      <Route path="/pipeline" element={<PipelinePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
