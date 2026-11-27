import { Link } from 'react-router'
import { Layout } from '../components/Layout'
import { Panel } from '../components/Panel'

type RecordMissingProps = { kind: 'organization' | 'contact' | 'deal'; table: string; tableName: string }

/** "This deal doesn't exist any more." with a link back to its table (spec 3.8). */
export function RecordMissing({ kind, table, tableName }: RecordMissingProps) {
  return (
    <Layout title={`${kind[0]!.toUpperCase()}${kind.slice(1)} not found`}>
      <Panel>
        <p className="m-0 text-[16px]">This {kind} doesn't exist any more.</p>
        <p className="m-0 mt-2">
          <Link to={table} className="font-semibold text-primary-text hover:underline">
            Go to {tableName}
          </Link>
        </p>
      </Panel>
    </Layout>
  )
}

/** While a record page's data loads. */
export function RecordLoading() {
  return (
    <Layout title={<span className="text-ink-on-dark-dim">Loading…</span>}>
      <Panel>
        <p className="m-0 text-ink-muted">Loading…</p>
      </Panel>
    </Layout>
  )
}
