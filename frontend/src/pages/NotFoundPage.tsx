import { Link } from 'react-router'
import { Layout } from '../components/Layout'
import { Panel } from '../components/Panel'

export function NotFoundPage() {
  return (
    <Layout title="Page not found">
      <Panel>
        <p className="m-0">There's no page at this address.</p>
        <p className="m-0 mt-2">
          <Link to="/" className="font-semibold text-primary-text underline-offset-2 hover:underline">
            Go to the dashboard
          </Link>
        </p>
      </Panel>
    </Layout>
  )
}
