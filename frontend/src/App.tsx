import { Route, Routes } from 'react-router'
import { ContactPage } from './pages/ContactPage'
import { ContactsPage } from './pages/ContactsPage'
import { DashboardPage } from './pages/DashboardPage'
import { DealPage } from './pages/DealPage'
import { DealsPage } from './pages/DealsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OrganizationPage } from './pages/OrganizationPage'
import { OrganizationsPage } from './pages/OrganizationsPage'
import { PipelinePage } from './pages/PipelinePage'

/** The addresses of spec 4.4. Each page draws itself inside Layout. */
export function App() {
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
