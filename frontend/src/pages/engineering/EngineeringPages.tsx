import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Database, Play, RefreshCw } from 'lucide-react'
import { DataTable, EmptyState, ErrorState, LoadingState, SuccessState, TechnicalDisclosure } from '../../components/ui'
import { ExecutionPlanTree } from '../../components/ExecutionPlanTree'
import { BitmapPipeline, BufferSummary, ExperimentLayout, ExperimentResultSummary, JoinFlowDiagram, PartitionTree, PlanOverview, ResultInterpretation, RowEstimationComparison, StrategyExecutionChart, WorkerSummary } from '../../components/ExperimentVisuals'
import { useLoad } from '../../hooks/useLoad'
import { ApiError, request } from '../../services/api'
import type { ExplainResult, PlanNode, Row } from '../../types'

type ExperimentTab = 'selection' | 'joins' | 'bitmap' | 'query-plans'
const experimentTabs: [ExperimentTab, string][] = [['selection', 'Selection'], ['joins', 'Joins'], ['bitmap', 'Bitmap scans'], ['query-plans', 'Query plans']]
type PlanKind = 'product-search' | 'warehouse-join' | 'partition-history'
const planKinds: [PlanKind, string][] = [['product-search', 'Product search'], ['warehouse-join', 'Warehouse stock'], ['partition-history', 'Recent history']]

function flattenPlan(node?: PlanNode): PlanNode[] { return node ? [node, ...(node.Plans || []).flatMap(flattenPlan)] : [] }

export function QueryProcessingPage() {
  const [tab, setTab] = useState<ExperimentTab>('selection')
  const [bucket, setBucket] = useState('7')
  const [planKind, setPlanKind] = useState<PlanKind>('product-search')
  const [planValue, setPlanValue] = useState('PAP')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<{ kind: ExperimentTab; value: any } | null>(null)
  const [runError, setRunError] = useState<ApiError | null>(null)
  const [seedPending, setSeedPending] = useState(false)
  const [seedRows, setSeedRows] = useState<number | null>(null)
  const [seedError, setSeedError] = useState<ApiError | null>(null)
  const { data: capabilities, loading: capsLoading, error: capsError, reload: reloadCapabilities } = useLoad<any>('/lab/capabilities')

  async function run(path: string, kind: ExperimentTab) {
    setRunning(true); setResult(null); setRunError(null)
    try { setResult({ kind, value: await request(path) }) }
    catch (reason) { setRunError(reason instanceof ApiError ? reason : new ApiError('Experiment failed', 0, String(reason))) }
    finally { setRunning(false) }
  }
  async function prepareData() {
    setSeedPending(true); setSeedError(null); setSeedRows(null)
    try { const response = await request<{ inserted_per_table: number }>('/lab/seed-experiments?rows=1000', { method: 'POST' }); setSeedRows(response.inserted_per_table) }
    catch (reason) { setSeedError(reason instanceof ApiError ? reason : new ApiError('Experiment data request failed', 0, String(reason))) }
    finally { setSeedPending(false) }
  }
  function changeTab(next: ExperimentTab) { setTab(next); setResult(null); setRunError(null) }

  return <div className="page-content engineering-page query-performance-page">
    <nav className="experiment-tabs" aria-label="Query performance experiments">{experimentTabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} className={tab === id ? 'active' : ''} onClick={() => changeTab(id)}>{label}</button>)}</nav>
    {runError && <ErrorState error={runError} title="Query did not run"/>}
    {tab === 'selection' && <ExperimentLayout title="Selection" description="Compare PostgreSQL’s selected plan with a sequential-scan run." controls={<div className="experiment-control-row"><label>Bucket<input aria-label="Bucket value" type="number" step="1" value={bucket} onChange={(event) => setBucket(event.target.value)}/></label><button className="primary-button" type="button" onClick={() => void run(`/lab/selection?bucket=${encodeURIComponent(bucket || '7')}`, 'selection')} disabled={running || bucket === ''}><Play size={16}/>{running ? 'Running…' : 'Run'}</button></div>}>
      {result?.kind === 'selection' && (() => {
        const plans = result.value.plans as Record<string, ExplainResult>
        const selected = plans?.['planner-default'], comparison = plans?.['sequential-scan-experiment']
        const root = selected?.Plan
        const selectedNode = root?.['Node Type'] || 'Not returned'
        const actualRows = root?.['Actual Rows']
        return <>
          <ExperimentResultSummary items={[{ label: 'Planner-selected node', value: selectedNode, detail: root?.['Relation Name'] || root?.['Index Name'] }, { label: 'Actual rows', value: actualRows == null ? 'Not returned' : Number(actualRows).toLocaleString() }]}/>
          <StrategyExecutionChart strategies={[{ label: 'Planner default', execution: selected?.['Execution Time'] }, { label: 'Sequential scan', execution: comparison?.['Execution Time'] }]}/>
          <ResultInterpretation items={[root?.['Plan Rows'] == null || actualRows == null ? null : Number(root['Plan Rows']) === Number(actualRows) ? `Estimated rows matched the ${Number(actualRows).toLocaleString()} rows returned.` : `Estimated ${Number(root['Plan Rows']).toLocaleString()} rows; returned ${Number(actualRows).toLocaleString()}.`]}/>
          <TechnicalDisclosure title="Costs, buffers, SQL and full plans">{Object.entries(plans || {}).map(([key, plan]) => <section className="plan-detail-section" key={key}><h4>{key === 'planner-default' ? 'Planner default' : 'Sequential-scan comparison'}</h4><RowEstimationComparison node={plan.Plan}/><BufferSummary node={plan.Plan}/><ExecutionPlanTree result={plan} sql={`SELECT * FROM lab.selection_rows WHERE bucket = ${Number(bucket || 7)}`}/></section>)}<p>Estimated cost is planner output; elapsed time is measured execution. Neither run proves a strategy is always faster.</p></TechnicalDisclosure>
        </>
      })()}
      {!result && !running && <p className="experiment-ready">Run the query to see its plan and timing comparison.</p>}
    </ExperimentLayout>}
    {tab === 'joins' && <ExperimentLayout title="Joins" description="Inspect the join algorithm and input paths chosen by PostgreSQL." controls={<button className="primary-button" type="button" onClick={() => void run('/lab/joins', 'joins')} disabled={running}><Play size={16}/>{running ? 'Running…' : 'Run'}</button>}>
      {result?.kind === 'joins' && (() => {
        const plan = result.value.plan as ExplainResult
        const root = plan?.Plan
        const algorithm = root?.['Node Type'] || 'Not returned'
        const actual = result.value.result?.joined_rows ?? root?.['Actual Rows']
        const hash = flattenPlan(root).find((node) => node['Node Type'] === 'Hash')
        const estimate = root?.['Plan Rows']
        return <>
          <ExperimentResultSummary items={[{ label: 'Join algorithm', value: algorithm, detail: root?.['Join Type'] ? `${root['Join Type']} join` : undefined }, { label: 'Output rows', value: actual == null ? 'Not returned' : Number(actual).toLocaleString() }, { label: 'Execution time', value: plan?.['Execution Time'] == null ? 'Not returned' : `${Number(plan['Execution Time']).toFixed(3)} ms` }]}/>
          <JoinFlowDiagram plan={plan}/>
          <ResultInterpretation items={[hash ? `${hash['Parent Relationship'] || 'Input'} input built a hash with ${hash['Actual Rows'] == null ? 'an unreported row count' : `${Number(hash['Actual Rows']).toLocaleString()} rows`}.` : estimate == null || root?.['Actual Rows'] == null ? null : Number(estimate) === Number(root['Actual Rows']) ? `Estimated and actual output counts both equal ${Number(estimate).toLocaleString()}.` : `Estimated ${Number(estimate).toLocaleString()} rows and returned ${Number(root['Actual Rows']).toLocaleString()}.`]}/>
          <TechnicalDisclosure title="Planning time, row estimates, buffers and full plan"><dl className="technical-metrics"><div><dt>Planning time</dt><dd>{plan?.['Planning Time'] == null ? 'Not returned' : `${Number(plan['Planning Time']).toFixed(3)} ms`}</dd></div><div><dt>Estimated output rows</dt><dd>{estimate ?? 'Not returned'}</dd></div><div><dt>Actual output rows</dt><dd>{root?.['Actual Rows'] ?? 'Not returned'}</dd></div></dl><BufferSummary node={root}/><WorkerSummary plan={plan}/><ExecutionPlanTree result={plan}/><p>Output can exceed either input count when matching keys form multiple row combinations.</p></TechnicalDisclosure>
        </>
      })()}
      {!result && !running && <p className="experiment-ready">Run the join to inspect its current plan.</p>}
    </ExperimentLayout>}
    {tab === 'bitmap' && <ExperimentLayout title="Bitmap scans" description="Run the indexed status and region filter against the lab table." controls={<button className="primary-button" type="button" onClick={() => void run('/lab/bitmap', 'bitmap')} disabled={running}><Play size={16}/>{running ? 'Running…' : 'Run'}</button>}>
      {result?.kind === 'bitmap' && (() => {
        const plan = result.value.plan as ExplainResult
        const nodes = flattenPlan(plan?.Plan)
        const heap = nodes.find((node) => node['Node Type'] === 'Bitmap Heap Scan')
        const index = nodes.find((node) => node['Node Type'] === 'Bitmap Index Scan')
        return <>
          <ExperimentResultSummary items={[{ label: 'Matching rows', value: result.value.result?.matches == null ? 'Not returned' : Number(result.value.result.matches).toLocaleString() }, { label: 'Plan root', value: plan?.Plan?.['Node Type'] || 'Not returned' }, { label: 'Execution time', value: plan?.['Execution Time'] == null ? 'Not returned' : `${Number(plan['Execution Time']).toFixed(3)} ms` }]}/>
          <BitmapPipeline plan={plan}/>
          <ResultInterpretation items={[index && heap ? `The returned plan contains both ${index['Node Type']} and ${heap['Node Type']}.` : 'The current plan did not return both bitmap scan nodes.']}/>
          <TechnicalDisclosure title="Filters, buffers, SQL and full plan"><RowEstimationComparison node={plan?.Plan}/><BufferSummary node={plan?.Plan}/><ExecutionPlanTree result={plan} sql="SELECT * FROM lab.bitmap_demo WHERE status = 'LOW' AND region = 'EAST'"/><p>Bitmap scans build a runtime bitmap from ordinary indexes; PostgreSQL does not store a standalone bitmap index.</p></TechnicalDisclosure>
        </>
      })()}
      {!result && !running && <p className="experiment-ready">Run the filter to see returned rows and bitmap nodes.</p>}
    </ExperimentLayout>}
    {tab === 'query-plans' && <ExperimentLayout title="Query plans" description="Run a supported operational query and inspect its returned plan." controls={<div className="experiment-control-row"><label>Query<select value={planKind} onChange={(event) => setPlanKind(event.target.value as PlanKind)}>{planKinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>{planKind !== 'partition-history' && <label>Search value<input value={planValue} onChange={(event) => setPlanValue(event.target.value)}/></label>}<button className="primary-button" type="button" onClick={() => void run(`/lab/query-plan?kind=${planKind}&value=${encodeURIComponent(planValue)}`, 'query-plans')} disabled={running}><Play size={16}/>{running ? 'Running…' : 'Run'}</button></div>}>
      {result?.kind === 'query-plans' && (() => {
        const response = result.value
        const plan = response.plan as ExplainResult
        return <><ExperimentResultSummary items={[{ label: 'Plan root', value: plan?.Plan?.['Node Type'] || 'Not returned', detail: plan?.Plan?.['Relation Name'] || plan?.Plan?.['Index Name'] }, { label: 'Rows returned', value: response.row_count ?? 'Not returned' }, { label: 'Execution time', value: plan?.['Execution Time'] == null ? 'Not returned' : `${Number(plan['Execution Time']).toFixed(3)} ms` }]}/><PlanOverview plan={plan}/><ResultInterpretation items={[plan?.Plan ? `${plan.Plan['Node Type'] || 'Plan'} returned ${response.row_count ?? 'an unreported number of'} rows.` : null]}/><TechnicalDisclosure title="SQL, plan metrics and full execution tree"><pre>{response.sql || 'SQL text was not returned.'}</pre><RowEstimationComparison node={plan?.Plan}/><BufferSummary node={plan?.Plan}/><ExecutionPlanTree result={plan} sql={response.sql}/></TechnicalDisclosure></>})()}
      {!result && !running && <p className="experiment-ready">Choose a query and run it to inspect the plan.</p>}
    </ExperimentLayout>}
    <details className="technical-disclosure experiment-setup-disclosure"><summary>Experiment data and server capabilities</summary><div className="experiment-tools"><div><h3>Lab data</h3><p>Seed isolated experiment tables with 1,000 generated rows per table.</p><button className="secondary-button" type="button" onClick={() => void prepareData()} disabled={seedPending}><Database size={15}/>{seedPending ? 'Preparing…' : 'Prepare data'}</button>{seedError && <ErrorState error={seedError}/ >}{seedRows !== null && <SuccessState>Endpoint reported {seedRows.toLocaleString()} rows per table.</SuccessState>}</div><div><div className="section-heading"><h3>PostgreSQL capabilities</h3><button className="secondary-button" type="button" onClick={reloadCapabilities}><RefreshCw size={15}/>Refresh</button></div><ErrorState error={capsError}/>{capsLoading ? <LoadingState/> : <dl className="capability-list">{(capabilities?.extensions || []).map((item: Row) => <div key={item.name}><dt>{item.name}</dt><dd>{item.installed_version ? `Installed · ${item.installed_version}` : item.default_version ? `Available · ${item.default_version}` : 'Unavailable'}</dd></div>)}<div><dt>Parallel workers per gather</dt><dd>{capabilities?.settings?.max_parallel_workers_per_gather ?? 'Not returned'}</dd></div></dl>}</div></div></details>
  </div>
}

export function SecurityPage() {
  return <div className="page-content engineering-page">
    <section className="security-controls"><h2>Implemented controls</h2><dl className="security-control-list">
      <div><dt>Parameterized SQL</dt><dd>API query values are passed separately through Psycopg.</dd></div>
      <div><dt>Database constraints</dt><dd>Unique keys, foreign keys and quantity/price checks protect stored records.</dd></div>
      <div><dt>Application role</dt><dd>No superuser, database-create, role-create or inventory-schema-create privilege in the configured local setup.</dd></div>
      <div><dt>Audit records</dt><dd>Stock triggers write balance changes to the audit log.</dd></div>
    </dl>
    <TechnicalDisclosure title="Local role and SQL details"><p>Current local database role: <code>stockbase_app</code>. Read-only checks confirmed superuser, CREATEDB, CREATEROLE and inventory schema CREATE are false; audit SELECT is allowed and audit UPDATE is denied. These values depend on each clone's local database grants.</p><pre>{"cur.execute(\n  'SELECT ... WHERE sku = %s',\n  (sku,)\n)"}</pre><p><code>database/003_security.sql</code> is an optional administrator-run role exercise; the page does not switch users or run permission probes.</p></TechnicalDisclosure></section>
  </div>
}

function scanNames(node: PlanNode | undefined, attached: Set<string>): string[] {
  if (!node) return []
  const relation = node['Relation Name']?.replace(/^inventory\./, '')
  const current = relation && attached.has(relation) ? [relation] : []
  return [...current, ...(node.Plans || []).flatMap((child) => scanNames(child, attached))]
}

export function ArchitecturePage() {
  const { data: partitions, error: partitionError, loading: partitionsLoading } = useLoad<Row[]>('/lab/partitions')
  const { data: query, error: queryError, loading: queryLoading } = useLoad<any>('/lab/query-plan?kind=partition-history')
  const root = query?.plan?.Plan as PlanNode | undefined
  const attached = useMemo(() => new Set((partitions || []).map((item) => String(item.partition).replace(/^inventory\./, ''))), [partitions])
  const scanned = useMemo(() => [...new Set(scanNames(root, attached))], [root, attached])
  const waiting = partitionsLoading || queryLoading
  return <div className="page-content engineering-page">
    <ErrorState error={partitionError}/><ErrorState error={queryError}/>
    {waiting ? <LoadingState label="Loading storage metadata and recent-history plan…"/> : <>
      <dl className="storage-summary"><div><dt>Strategy</dt><dd>RANGE · created_at</dd></div><div><dt>Attached partitions</dt><dd>{partitions?.length ?? 0}</dd></div><div><dt>Recent-history rows</dt><dd>{query?.row_count ?? 'Not returned'}</dd></div><div><dt>Plan-reported child scans</dt><dd>{scanned.length} / {partitions?.length ?? 0}</dd></div></dl>
      <section className="storage-section"><header><h2>Transaction partitions</h2></header><PartitionTree parent="inventory.stock_transactions" partitions={partitions || []}/></section>
      <section className="storage-section storage-observation"><header><h2>Recent-history query</h2><span>{query?.plan?.Plan?.['Node Type'] || 'Plan root not returned'} · {query?.plan?.['Execution Time'] == null ? 'time not returned' : `${Number(query.plan['Execution Time']).toFixed(3)} ms`}</span></header><div className="partition-scan-summary"><strong>{scanned.length} of {partitions?.length ?? 0} attached child names appear in the returned plan.</strong>{scanned.length > 0 && <ul>{scanned.map((name) => <li key={name}><code>{name}</code></li>)}</ul>}</div><div className="storage-worker-status"><strong>Parallel execution</strong><WorkerSummary plan={query?.plan as ExplainResult}/></div></section>
      <TechnicalDisclosure title="Partition bounds, maintenance and query plan"><p>The metadata endpoint returns attached partition names, not range bounds or an explicit excluded-partition list. The scan count above includes only child relation names present in the recent-history plan.</p><p>Create next-year partitions with <code>database/005_future_partition.sql</code>.</p><ExecutionPlanTree result={query?.plan as ExplainResult} sql={query?.sql}/></TechnicalDisclosure>
    </>}
  </div>
}

export function DistributedPage() {
  const { data, error, loading, reload } = useLoad<any>('/lab/federation')
  return <div className="page-content engineering-page">
    <ErrorState error={error}/>{loading && !data ? <LoadingState/> : data && <>
      <section className="connections-architecture"><div>React client</div><span>REST / JSON ↓</span><div>FastAPI</div><span>SQL ↓</span><div className="current-database">PostgreSQL · current primary</div></section>
      <dl className="connection-summary"><div><dt>postgres_fdw</dt><dd>{data.fdw_available ? 'Available' : 'Not installed'}</dd></div><div><dt>Foreign tables</dt><dd>{data.foreign_tables}</dd></div><button className="secondary-button" type="button" onClick={reload}><RefreshCw size={15}/>Refresh</button></dl>
      {Number(data.foreign_tables) === 0 && <EmptyState title="No foreign tables configured" detail="Inventory data is served by the current PostgreSQL database."/>}
      <TechnicalDisclosure title="FDW configuration details"><p>An installed <code>postgres_fdw</code> extension reports availability only; the endpoint counts configured foreign tables. It does not inspect remote health.</p></TechnicalDisclosure>
    </>}
  </div>
}

export function XmlEngineeringPage() {
  const { data: catalogs, error, loading, reload } = useLoad<Row[]>('/catalogs')
  const { data: suppliers, error: supplierError } = useLoad<Row[]>('/suppliers')
  const rows = (catalogs || []).map((item) => ({ ...item, supplier_name: suppliers?.find((supplier) => supplier.supplier_id === item.supplier_id)?.supplier_name || `Supplier #${item.supplier_id}`, imported_at: item.imported_at ? new Date(item.imported_at).toLocaleString() : '—' }))
  return <div className="page-content engineering-page xml-processing-page">
    <div className="xml-pipeline" aria-label="XML to database record flow"><span>XML</span><b aria-hidden="true">→</b><span>Validation</span><b aria-hidden="true">→</b><span>Database records</span></div>
    <section className="xml-import-history"><header><div><h2>Import history</h2><p>Catalog records returned by PostgreSQL.</p></div><button className="secondary-button" type="button" onClick={reload}><RefreshCw size={15}/>Refresh</button></header><ErrorState error={error}/><ErrorState error={supplierError} title="Supplier names could not be loaded"/>{loading && !catalogs ? <LoadingState/> : <DataTable columns={[["catalog_name", "Catalog"], ["supplier_name", "Supplier"], ["validation_status", "Status"], ["imported_product_count", "Products imported"], ["imported_at", "Imported"]]} rows={rows} emptyTitle="No catalog imports" emptyDetail="Import a supplier catalog from the operational Suppliers & catalogs page."/>}</section>
    <Link className="secondary-button xml-open-catalog" to="/suppliers">Open Suppliers & catalogs</Link>
    <TechnicalDisclosure title="XML validation and storage details"><p>Imports are size-limited and XSD-validated before PostgreSQL stores the source XML and uses <code>XMLTABLE</code> to create relational product rows. The database supports XPath/XMLTABLE; it does not execute XQuery.</p><details className="technical-disclosure"><summary>Example input</summary><pre>{`<catalog>\n  <item sku="OFF-ACC-1M">\n    <name>USB-C Charging Cable (1 m)</name>\n    <price>6.75</price>\n  </item>\n</catalog>`}</pre></details></TechnicalDisclosure>
  </div>
}

const transactionSteps = ['Validate request', 'Lock stock rows', 'Check source quantity', 'Update balances', 'Record movements', 'Write audit rows', 'Commit']
export function TransactionsPage() {
  const { data, error, loading, reload } = useLoad<Row[]>('/audit')
  const rows: Row[] = (data || []).map((item) => ({ ...item, quantity_change: item.old_quantity == null ? `+${item.new_quantity}` : `${Number(item.new_quantity) - Number(item.old_quantity) > 0 ? '+' : ''}${Number(item.new_quantity) - Number(item.old_quantity)}`, changed_at: item.changed_at ? new Date(item.changed_at).toLocaleString() : '—' }))
  return <div className="page-content engineering-page transactions-page">
    <section className="audit-section"><header><div><h2>Stock audit history</h2><p>Database-generated balance changes · latest 200 records</p></div><button className="secondary-button" type="button" onClick={reload}><RefreshCw size={15}/>Refresh</button></header><ErrorState error={error}/>
      {loading && !data ? <LoadingState/> : rows.length ? <div className="audit-table"><div className="table-scroll"><table><thead><tr><th>Timestamp</th><th>Product</th><th>Warehouse</th><th>Previous quantity</th><th>New quantity</th><th>Change</th><th>Database actor</th></tr></thead><tbody>{rows.map((item) => { const change = Number(item.quantity_change); return <tr key={item.audit_id}><td>{item.changed_at}</td><td><strong>{item.product_name}</strong><small className="table-secondary">{item.sku}</small></td><td>{item.warehouse_name}</td><td>{item.old_quantity == null ? '—' : Number(item.old_quantity).toLocaleString()}</td><td>{Number(item.new_quantity).toLocaleString()}</td><td className={change < 0 ? 'text-error' : change > 0 ? 'text-success' : ''}>{item.quantity_change}</td><td><code>{item.changed_by}</code></td></tr> })}</tbody></table></div></div> : <EmptyState title="No audit changes recorded" detail="Stock triggers add records when balances change."/>}
    </section>
    <TechnicalDisclosure title="Stock transfer routine details"><p>This sequence describes the stored routine, not a live execution trace. The transfer validates inputs, locks both stock rows in stable ID order, checks available quantity, updates both balances and commits the movement and audit records atomically.</p><ol className="transaction-flow">{transactionSteps.map((step) => <li key={step}>{step}</li>)}</ol></TechnicalDisclosure>
  </div>
}
