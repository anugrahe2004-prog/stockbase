import type { ReactNode } from 'react'
import type { ExplainResult, PlanNode, Row } from '../types'

export function ExperimentLayout({ title, description, controls, children }: { title: string; description: string; controls: ReactNode; children?: ReactNode }) {
  return <section className="experiment-layout"><header className="experiment-heading"><div><h2>{title}</h2><p>{description}</p></div></header><div className="experiment-controls">{controls}</div>{children && <div className="experiment-results">{children}</div>}</section>
}

export function ExperimentResultSummary({ items }: { items: { label: string; value: ReactNode; detail?: ReactNode }[] }) {
  return <dl className="experiment-result-summary">{items.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd>{item.detail != null && <small>{item.detail}</small>}</div>)}</dl>
}

export function ResultInterpretation({ items }: { items: (string | null | undefined)[] }) {
  const present = items.filter((item): item is string => Boolean(item))
  return present.length ? <p className="result-interpretation">{present.join(' ')}</p> : null
}

export function StrategyExecutionChart({ strategies }: { strategies: { label: string; execution?: number }[] }) {
  const max = Math.max(0, ...strategies.map((item) => Number(item.execution) || 0))
  return <div className="query-performance" role="img" aria-label={strategies.map((item) => `${item.label}: ${item.execution ?? 'not returned'} milliseconds`).join('; ')}>
    <h3>Execution time</h3>{strategies.map((item, index) => <div className="time-bar-row" key={item.label}><span>{item.label}</span><div className="time-bar-track"><i className={index === 0 ? 'execution-bar' : 'comparison-bar'} style={{ width: item.execution == null || !max ? '0%' : `${Math.max(1, 100 * item.execution / max)}%` }}/></div><b>{item.execution == null ? 'Not returned' : `${Number(item.execution).toFixed(3)} ms`}</b></div>)}</div>
}

function flatten(node?: PlanNode): PlanNode[] { return node ? [node, ...(node.Plans || []).flatMap(flatten)] : [] }
function relationNodes(node?: PlanNode): PlanNode[] { return flatten(node).filter((item) => item['Relation Name'] || item['Index Name']) }
function relationLabel(node: PlanNode) { return `${node.Schema ? `${node.Schema}.` : ''}${node['Relation Name'] || node['Index Name']}` }

export function JoinFlowDiagram({ plan }: { plan?: ExplainResult }) {
  const join = flatten(plan?.Plan).find((node) => /join/i.test(node['Node Type'] || ''))
  if (!join) return <div className="visual-empty">No join node was returned.</div>
  const inputs = (join.Plans || []).map((node, index) => {
    const relations = relationNodes(node)
    const operators = flatten(node).filter((item) => !item['Relation Name'] && !item['Index Name'] && !/^(Seq Scan|Index Scan|Index Only Scan|Bitmap Index Scan|Bitmap Heap Scan|Tid Scan|Tid Range Scan|Foreign Scan|Function Scan|Values Scan|CTE Scan|WorkTable Scan|Table Function Scan)$/.test(item['Node Type'] || ''))
    return { node, index, relations, operators }
  })
  const algorithm = join['Node Type'] || 'Join'
  return <div className="join-flow" role="group" aria-label={`${algorithm} with ${inputs.length} plan inputs`}>
    <div className="join-flow-inputs">{inputs.map(({ node, index, relations, operators }) => <div className="join-input" key={`${node['Node Type']}-${index}`}><span>{node['Parent Relationship'] || `Input ${index + 1}`}</span>{relations.length ? relations.map((relation, itemIndex) => <div className="join-relation" key={`${relation['Node Type']}-${itemIndex}`}><strong>{relationLabel(relation)}</strong><small>{relation['Node Type']} · {relation['Actual Rows'] == null ? 'rows unavailable' : `${Number(relation['Actual Rows']).toLocaleString()} rows`}</small></div>) : <div className="join-relation"><strong>{node['Node Type'] || 'Plan node'}</strong><small>{node['Actual Rows'] == null ? 'Rows unavailable' : `${Number(node['Actual Rows']).toLocaleString()} rows`}</small></div>}{operators.map((operator, itemIndex) => <div className="join-stage" key={`${operator['Node Type']}-${itemIndex}`}><b>{operator['Node Type'] === 'Hash' ? 'Hash build' : operator['Node Type'] || 'Plan operation'}</b><small>{operator['Node Type']}{operator['Actual Rows'] == null ? '' : ` · ${Number(operator['Actual Rows']).toLocaleString()} rows`}</small></div>)}</div>)}</div>
    <div className="join-flow-connector" aria-hidden="true">↓</div><div className="join-operator"><strong>{algorithm}{join['Join Type'] ? ` · ${join['Join Type']}` : ''}</strong><span>Joined output</span></div>
  </div>
}

export function BitmapPipeline({ plan }: { plan?: ExplainResult }) {
  const nodes = flatten(plan?.Plan)
  const index = nodes.find((node) => node['Node Type'] === 'Bitmap Index Scan')
  const heap = nodes.find((node) => node['Node Type'] === 'Bitmap Heap Scan')
  const stages = [
    { title: 'Index lookup', observed: index?.['Node Type'] || 'Not reported' },
    { title: 'Runtime bitmap', observed: index && heap ? 'Implied by bitmap scan nodes' : 'Not established by this plan' },
    { title: 'Heap retrieval', observed: heap?.['Node Type'] || 'Not reported' },
  ]
  return <div className="bitmap-pipeline" role="group" aria-label="Bitmap scan stages and observed plan nodes">{stages.map((stage, index) => <div className="bitmap-stage" key={stage.title}><span>0{index + 1}</span><strong>{stage.title}</strong><small>{stage.observed}</small></div>)}</div>
}

export function PlanOverview({ plan }: { plan?: ExplainResult }) {
  const root = plan?.Plan
  if (!root) return <div className="visual-empty">No execution-plan hierarchy was returned.</div>
  const children = root.Plans || []
  return <div className="plan-overview" role="group" aria-label="Returned execution plan overview">
    <div className="plan-overview-node"><span>Plan root</span><strong>{root['Node Type'] || 'Plan node'}</strong>{root['Relation Name'] && <code>{root.Schema ? `${root.Schema}.` : ''}{root['Relation Name']}</code>}</div>
    {children.length > 0 && <div className="plan-overview-children">{children.map((node, index) => <div className="plan-overview-node" key={`${node['Node Type']}-${index}`}><span>{node['Parent Relationship'] || `Input ${index + 1}`}</span><strong>{node['Node Type'] || 'Plan node'}</strong>{(node['Relation Name'] || node['Index Name']) && <code>{node.Schema ? `${node.Schema}.` : ''}{node['Relation Name'] || node['Index Name']}</code>}</div>)}</div>}
  </div>
}

export function PartitionTree({ parent, partitions }: { parent: string; partitions: Row[] }) {
  return <div className="partition-tree"><div className="partition-parent">{parent}</div><ul className="partition-children">{partitions.map((item) => <li className="partition-child" key={item.partition}><code>{String(item.partition).replace(/^inventory\./, '')}</code></li>)}</ul>{!partitions.length && <div className="visual-empty">No attached partitions.</div>}</div>
}

export function RowEstimationComparison({ node }: { node?: PlanNode }) {
  return <dl className="technical-metrics"><div><dt>Estimated rows</dt><dd>{node?.['Plan Rows'] ?? 'Not returned'}</dd></div><div><dt>Actual rows</dt><dd>{node?.['Actual Rows'] ?? 'Not returned'}</dd></div><div><dt>Estimated total cost</dt><dd>{node?.['Total Cost'] ?? 'Not returned'}</dd></div><div><dt>Actual total time</dt><dd>{node?.['Actual Total Time'] == null ? 'Not returned' : `${node['Actual Total Time']} ms`}</dd></div><div><dt>Loops</dt><dd>{node?.['Actual Loops'] ?? 'Not returned'}</dd></div></dl>
}

export function BufferSummary({ node }: { node?: PlanNode }) {
  return <dl className="technical-metrics"><div><dt>Shared buffer hits · top node</dt><dd>{node?.['Shared Hit Blocks'] ?? 'Not returned'}</dd></div><div><dt>Shared buffer reads · top node</dt><dd>{node?.['Shared Read Blocks'] ?? 'Not returned'}</dd></div></dl>
}

export function WorkerSummary({ plan }: { plan?: ExplainResult }) {
  const workers = flatten(plan?.Plan).filter((node) => node['Workers Planned'] != null || node['Workers Launched'] != null)
  if (!workers.length) return <p className="worker-status">No parallel-worker fields in the returned plan.</p>
  return <ul className="worker-status">{workers.map((node, index) => <li key={index}>{node['Node Type'] || 'Plan node'}: {node['Workers Planned'] ?? 'Not returned'} planned · {node['Workers Launched'] ?? 'Not returned'} launched</li>)}</ul>
}

export function SqlInspector({ sql }: { sql?: string }) {
  if (!sql) return null
  return <details className="technical-disclosure"><summary>SQL statement</summary><pre>{sql}</pre></details>
}

export function RawJsonInspector({ value }: { value: unknown }) {
  return <details className="technical-disclosure"><summary>Raw plan response</summary><pre>{JSON.stringify(value, null, 2)}</pre></details>
}
