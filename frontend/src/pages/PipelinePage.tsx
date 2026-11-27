import { useState } from 'react'
import { usePipeline } from '../api/queries'
import type { StageKey } from '../api/types'
import { DealForm } from '../components/forms/DealForm'
import { BandFigures, Layout } from '../components/Layout'
import { Panel } from '../components/Panel'
import { Board } from '../components/pipeline/Board'
import { StageBar } from '../components/pipeline/StageBar'
import { usd } from '../lib/format'
import { boardFigures } from '../lib/pipeline'

export function PipelinePage() {
  const pipeline = usePipeline()
  const [adding, setAdding] = useState<StageKey | null>(null)
  const figures = pipeline.data ? boardFigures(pipeline.data) : null

  return (
    <Layout
      title="Pipeline"
      accent="Drag a card to change its stage"
      board
      figures={
        figures && (
          <div data-testid="board-figures">
            <BandFigures
              items={[
                { label: 'Open pipeline', value: usd(figures.total) },
                { label: 'Expected revenue', value: usd(figures.expected) },
                { label: 'Open deals', value: figures.count },
                { label: 'Late', value: figures.late, tone: figures.late > 0 ? 'alert' : undefined },
              ]}
            />
            <StageBar figures={figures} />
          </div>
        )
      }
    >
      {pipeline.data ? (
        <Board board={pipeline.data} onAdd={setAdding} />
      ) : (
        <Panel>
          <p className="m-0 text-ink-muted">Loading the pipeline…</p>
        </Panel>
      )}
      <DealForm
        open={adding !== null}
        onOpenChange={(open) => !open && setAdding(null)}
        defaults={adding ? { stage: adding } : undefined}
      />
    </Layout>
  )
}
