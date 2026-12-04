import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowDownToLine, ArrowLeftRight, ArrowUpRight, ArrowUpFromLine, Database, FileClock, MapPin, PackagePlus, Plus, RefreshCw, Search, Truck, Warehouse } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { DataTable, EmptyState, ErrorState, LoadingState, Modal, Panel, SuccessState, TechnicalDisclosure } from '../../components/ui'
import { request, ApiError } from '../../services/api'
import { useLoad } from '../../hooks/useLoad'
import type { Row } from '../../types'

function formatMoney(value: unknown) { return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(value || 0)) }
function formatTime(value: string) { return value ? new Date(value).toLocaleString() : '—' }
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label> }
function SelectField({ label, value, onChange, options, placeholder = 'Choose an option' }: { label: string; value: string; onChange: (value: string) => void; options: [string | number, string][]; placeholder?: string }) {
  return <Field label={label}><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">{placeholder}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
}

export function OverviewPage() {
  const { data, error, loading, reload } = useLoad<any>('/dashboard')
  const metrics = data?.metrics || {}
  const low = Number(metrics.low_stock_products || 0)
  return <div className="page-content">
    <div className="page-toolbar"><span className="data-source"><span className="live-dot"/>Live inventory data</span><button className="secondary-button" onClick={reload} aria-label="Refresh overview"><RefreshCw size={15}/>Refresh</button><Link className="primary-button" to="/stock"><ArrowLeftRight size={16}/>Record stock movement</Link></div>
    <ErrorState error={error}/>{loading && !data ? <LoadingState label="Loading inventory overview…"/> : <>
      <section className="summary-strip" aria-label="Inventory summary">
        {[["Active products", metrics.active_products, 'products'], ['Available units', Number(metrics.total_units || 0).toLocaleString(), 'across warehouses'], ['Inventory value', formatMoney(metrics.inventory_value), 'at current unit cost'], ['Warehouses', metrics.warehouses, 'locations']].map(([label, value, detail]) => <div className="summary-metric" key={String(label)}><span>{label}</span><strong>{value ?? '—'}</strong><small>{detail}</small></div>)}
        <div className={`summary-metric low-metric ${low ? 'has-warning' : ''}`}><span>Low-stock products</span><strong>{metrics.low_stock_products ?? '—'}</strong><small>{low ? 'Review replenishment' : 'No current alerts'}</small></div>
      </section>
      <div className="overview-main">
        <Panel title="Stock by warehouse" description="Current units on hand by location." className="overview-chart-panel">
          {data?.by_warehouse?.length ? <div className="chart-wrap" role="img" aria-label={`Stock by warehouse chart: ${data.by_warehouse.map((item: Row) => `${item.warehouse_name}, ${Number(item.units).toLocaleString()} units`).join('; ')}`}><ResponsiveContainer width="100%" height="100%"><BarChart data={data.by_warehouse} margin={{ top: 12, right: 16, left: 0, bottom: 6 }}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="warehouse_name"/><YAxis allowDecimals={false}/><Tooltip formatter={(value) => [Number(value).toLocaleString(), 'Units']}/><Bar dataKey="units" fill="#087f70" radius={[4, 4, 0, 0]} maxBarSize={64}/></BarChart></ResponsiveContainer></div> : <EmptyState title="No warehouse stock to chart" detail="Add stock positions to see a warehouse comparison."/>}
          <div className="chart-links"><Link to="/warehouses">View warehouses</Link><Link to="/products">Browse products</Link><Link to="/reports">Review low stock</Link></div>
        </Panel>
        <aside className="overview-aside">
          <section className={`health-summary ${low ? 'needs-attention' : ''}`}><div><span className="section-kicker">INVENTORY HEALTH</span><strong>{low ? `${low} item${low === 1 ? '' : 's'} need review` : 'Stock levels are on track'}</strong><p>{low ? 'Check the reorder threshold and available stock before placing replenishment orders.' : 'No active products are currently at or below their reorder level.'}</p></div><Link to="/reports">Open stock report <span aria-hidden="true">→</span></Link></section>
          <Panel title="Recent movements" description="Latest stock changes recorded by the database." className="recent-panel">
            {loading && !data ? <LoadingState/> : <MovementRows rows={data?.recent || []} compact/>}
            <Link className="panel-link" to="/history">View movement history <span aria-hidden="true">→</span></Link>
          </Panel>
        </aside>
      </div>
      <TechnicalDisclosure title="Database behind this page"><p>PostgreSQL joins products and warehouse stock, groups balances by warehouse, and uses reporting views to calculate value and low-stock metrics.</p><Link to="/lab">Inspect query processing</Link></TechnicalDisclosure>
    </>}
  </div>
}

function ProductForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { data: reference, error: referenceError } = useLoad<any>('/reference')
  const [form, setForm] = useState({ sku: '', product_name: '', category_id: '', supplier_id: '', description: '', unit_price: '', reorder_level: '0' })
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(null); setPending(true)
    try {
      await request('/products', { method: 'POST', body: JSON.stringify({ ...form, category_id: form.category_id ? Number(form.category_id) : null, supplier_id: form.supplier_id ? Number(form.supplier_id) : null, unit_price: Number(form.unit_price), reorder_level: Number(form.reorder_level) }) })
      onDone()
    } catch (reason) { setError(reason instanceof ApiError ? reason : new ApiError('Product could not be created', 0, String(reason))) }
    finally { setPending(false) }
  }
  return <Modal title="Add product" description="Add a product to the operational catalog." onClose={onCancel}><form className="form-grid" onSubmit={submit}>
    <Field label="Product name"><input autoFocus required maxLength={200} value={form.product_name} onChange={(e) => setForm({ ...form, product_name: e.target.value })}/></Field>
    <Field label="SKU"><input required maxLength={80} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })}/></Field>
    <SelectField label="Category" value={form.category_id} onChange={(category_id) => setForm({ ...form, category_id })} options={(reference?.categories || []).map((item: Row) => [item.category_id, item.category_name])}/>
    <SelectField label="Supplier" value={form.supplier_id} onChange={(supplier_id) => setForm({ ...form, supplier_id })} options={(reference?.suppliers || []).map((item: Row) => [item.supplier_id, item.supplier_name])}/>
    <Field label="Unit price"><input required type="number" min="0" step="0.01" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })}/></Field>
    <Field label="Reorder level"><input required type="number" min="0" step="1" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })}/></Field>
    <Field label="Description"><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/></Field>
    <ErrorState error={referenceError} title="Could not load product categories and suppliers"/><ErrorState error={error} title="Product was not added"/>
    <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="primary-button" disabled={pending}>{pending ? 'Adding…' : 'Add product'}</button></div>
  </form></Modal>
}

export function ProductsPage() {
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [success, setSuccess] = useState(false)
  const { data, error, loading, reload } = useLoad<Row[]>(`/products?search=${encodeURIComponent(search)}`)
  return <div className="page-content">
    <div className="page-toolbar"><span className="result-count">{loading && !data ? 'Loading products…' : `${data?.length ?? 0} products in this result`}</span><button className="primary-button" onClick={() => { setSuccess(false); setShowForm(true) }}><Plus size={16}/>Add product</button></div>
    {success && <SuccessState>Product added to the catalog.</SuccessState>}<ErrorState error={error}/>
    <Panel className="directory-panel" title="Product directory" description="Search by SKU or product name. Search runs against the current catalog.">
      <div className="directory-tools"><label className="search-field"><Search size={17}/><span className="sr-only">Search products</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search SKU or product name"/><button type="button" aria-label="Clear search" onClick={() => setSearch('')} disabled={!search}>Clear</button></label><button className="icon-button" aria-label="Refresh products" onClick={reload}><RefreshCw size={16}/></button></div>
      {loading && !data ? <LoadingState label="Loading products…"/> : <DataTable columns={[["product_name", "Product"], ["sku", "SKU"], ["category_name", "Category"], ["supplier_name", "Supplier"], ["unit_price", "Unit price"], ["total_quantity", "Available stock"], ["reorder_level", "Reorder level"]]} rows={(data || []).map((row) => ({ ...row, unit_price: formatMoney(row.unit_price) }))} emptyTitle={search ? 'No matching products' : 'No products in the catalog'} emptyDetail={search ? 'Try a different SKU or product name.' : 'Add a product to begin building the catalog.'}/ >}
    </Panel>
    <TechnicalDisclosure title="Database behind product search and creation"><p>Search text is bound as a query parameter and matched with PostgreSQL <code>ILIKE</code> substring selection. Results join product, supplier, category and stock records. Unique SKU, foreign-key and nonnegative price constraints are enforced by PostgreSQL; substring search is not guaranteed to use a B-tree index.</p><div className="inline-links"><Link to="/lab">Query performance</Link><Link to="/security">Security &amp; access</Link></div></TechnicalDisclosure>
    {showForm && <ProductForm onCancel={() => setShowForm(false)} onDone={() => { setShowForm(false); setSuccess(true); reload() }}/ >}
  </div>
}

function friendlyOperationError(error: ApiError) {
  const text = error.detail.toLowerCase()
  if (text.includes('insufficient') || text.includes('available quantity')) return 'There is not enough stock at the selected warehouse.'
  if (text.includes('warehouse') || text.includes('different warehouses')) return 'Choose two different warehouses and check the selected locations.'
  return error.status === 0 ? 'StockBase could not reach the API.' : 'The stock operation was rejected. Check the selected product, warehouse and quantity.'
}

export function StockPage() {
  const { data: products, error: productOptionsError } = useLoad<Row[]>('/products')
  const { data: reference, error: warehouseOptionsError } = useLoad<any>('/reference')
  const { data: rows, error: loadError, loading, reload } = useLoad<Row[]>('/stock')
  const [operation, setOperation] = useState<'in' | 'out' | 'transfer'>('in')
  const [productId, setProductId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [destinationId, setDestinationId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [remarks, setRemarks] = useState('')
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<ApiError | null>(null)
  const [success, setSuccess] = useState('')
  const stockAt = (id: string) => Number(rows?.find((item) => item.product_id === Number(productId) && item.warehouse_id === Number(id))?.quantity || 0)
  const amount = Math.max(0, Number(quantity) || 0)
  const sourceBalance = operation === 'transfer' ? stockAt(sourceId) : stockAt(warehouseId)
  const destinationBalance = stockAt(destinationId)
  const previewSource = operation === 'in' ? sourceBalance + amount : sourceBalance - amount

  async function submit(event: FormEvent) {
    event.preventDefault(); setPending(true); setFailure(null); setSuccess('')
    let endpoint = `/stock/${operation}`
    const body = operation === 'transfer'
      ? { product_id: Number(productId), source_warehouse_id: Number(sourceId), destination_warehouse_id: Number(destinationId), quantity: amount, remarks: remarks || null }
      : { product_id: Number(productId), warehouse_id: Number(warehouseId), quantity: amount, remarks: remarks || null }
    try {
      const result = await request<any>(endpoint, { method: 'POST', body: JSON.stringify(body) })
      setSuccess(operation === 'in' ? 'Stock receipt recorded.' : operation === 'out' ? 'Stock issue recorded.' : `Transfer ${result.transfer_id} completed.`)
      await reload()
    } catch (reason) { setFailure(reason instanceof ApiError ? reason : new ApiError('Stock operation failed', 0, String(reason))) }
    finally { setPending(false) }
  }

  const warehouseOptions = (reference?.warehouses || []).map((item: Row) => [item.warehouse_id, item.warehouse_name] as [number, string])
  const productOptions = (products || []).map((item: Row) => [item.product_id, `${item.sku} · ${item.product_name}`] as [number, string])
  return <div className="page-content">
    <div className="operation-tabs" role="group" aria-label="Stock operation"><button type="button" aria-pressed={operation === 'in'} className={operation === 'in' ? 'active' : ''} onClick={() => { setOperation('in'); setFailure(null); setSuccess('') }}><ArrowDownToLine size={16}/>Receive stock</button><button type="button" aria-pressed={operation === 'out'} className={operation === 'out' ? 'active' : ''} onClick={() => { setOperation('out'); setFailure(null); setSuccess('') }}><ArrowUpFromLine size={16}/>Issue stock</button><button type="button" aria-pressed={operation === 'transfer'} className={operation === 'transfer' ? 'active' : ''} onClick={() => { setOperation('transfer'); setFailure(null); setSuccess('') }}><ArrowLeftRight size={16}/>Transfer stock</button></div>
    <ErrorState error={productOptionsError} title="Could not load products for stock operations"/><ErrorState error={warehouseOptionsError} title="Could not load warehouse options"/>
    <section className="operation-workspace"><div className="operation-intro"><span className="section-kicker">{operation === 'in' ? 'STOCK RECEIPT' : operation === 'out' ? 'STOCK ISSUE' : 'WAREHOUSE TRANSFER'}</span><h2>{operation === 'in' ? 'Receive inventory' : operation === 'out' ? 'Issue inventory' : 'Move inventory between warehouses'}</h2><p>{operation === 'in' ? 'Record units received into a warehouse.' : operation === 'out' ? 'Record units leaving a warehouse.' : 'Move units while keeping both warehouse balances in one transaction.'}</p></div>
      <form className="stock-form" onSubmit={submit}>
        <SelectField label="Product" value={productId} onChange={setProductId} options={productOptions}/>
        {operation !== 'transfer' && <SelectField label="Warehouse" value={warehouseId} onChange={setWarehouseId} options={warehouseOptions}/>}
        {operation === 'transfer' && <div className="transfer-fields"><SelectField label="Source warehouse" value={sourceId} onChange={setSourceId} options={warehouseOptions}/><div className="transfer-arrow" aria-hidden="true"><ArrowLeftRight size={20}/></div><SelectField label="Destination warehouse" value={destinationId} onChange={setDestinationId} options={warehouseOptions}/></div>}
        <div className="stock-entry-row"><Field label="Quantity"><input required type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)}/></Field><Field label="Note (optional)"><input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Reference or reason"/></Field></div>
        {productId && (operation === 'transfer' ? sourceId && destinationId : warehouseId) && <div className="balance-preview" aria-live="polite"><span>{operation === 'transfer' ? 'Source balance now' : 'Available now'} <strong>{sourceBalance.toLocaleString()}</strong></span><span>Preview after operation <strong className={previewSource < 0 ? 'text-error' : ''}>{Math.max(0, previewSource).toLocaleString()}{previewSource < 0 ? ' · insufficient' : ''}</strong></span>{operation === 'transfer' && <span>Destination preview <strong>{(destinationBalance + amount).toLocaleString()}</strong></span>}<small>Preview only. PostgreSQL checks and commits the final balances.</small></div>}
        {failure && <div className="operation-error" role="alert"><strong>{friendlyOperationError(failure)}</strong><details><summary>Technical details</summary><code>{failure.detail}</code></details></div>}
        {success && <SuccessState>{success}</SuccessState>}
        <button className="primary-button submit-operation" disabled={pending || !productId || amount < 1 || (operation === 'transfer' ? !sourceId || !destinationId || sourceId === destinationId : !warehouseId)}>{pending ? 'Submitting…' : operation === 'in' ? 'Record receipt' : operation === 'out' ? 'Record issue' : 'Complete transfer'}</button>
      </form>
    </section>
    <ErrorState error={loadError}/>
    <Panel title="Stock positions" description="Current product quantity by warehouse." action={<button className="secondary-button" onClick={reload}><RefreshCw size={15}/>Refresh balances</button>}>
      {loading && !rows ? <LoadingState/> : <DataTable columns={[["product_name", "Product"], ["sku", "SKU"], ["warehouse_name", "Warehouse"], ["quantity", "Available units"], ["updated_at", "Last updated"]]} rows={(rows || []).map((item) => ({ ...item, updated_at: formatTime(item.updated_at) }))} emptyTitle="No stock positions yet" emptyDetail="Record a receipt to create the first balance."/>}
    </Panel>
    <TechnicalDisclosure title="Database behind stock operations"><p>Receipts and issues call <code>inventory.adjust_stock</code>. Transfers call <code>inventory.transfer_stock</code>, which locks the two stock rows in stable ID order, validates availability and commits the balance and movement changes atomically. Constraints prevent negative quantities; a database trigger records audit rows.</p><Link to="/transactions">Inspect transaction and audit behavior</Link></TechnicalDisclosure>
  </div>
}

function parsePoint(value: string): [number, number] | null { const match = value?.match(/\(?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)?/); return match ? [Number(match[1]), Number(match[2])] : null }
function WarehousePlot({ warehouses }: { warehouses: Row[] }) {
  const points: (Row & { point: [number, number] | null })[] = warehouses.map((item) => ({ ...item, point: parsePoint(item.coordinates) })).filter((item) => item.point)
  if (!points.length) return <EmptyState title="No coordinates available" detail="Add warehouse Cartesian coordinates to plot locations."/>
  const xs = points.flatMap((item) => [item.point![0], 0]), ys = points.flatMap((item) => [item.point![1], 0])
  const minX = Math.min(...xs) - 1, maxX = Math.max(...xs) + 1, minY = Math.min(...ys) - 1, maxY = Math.max(...ys) + 1
  const px = (x: number) => 40 + ((x - minX) / (maxX - minX || 1)) * 460
  const py = (y: number) => 255 - ((y - minY) / (maxY - minY || 1)) * 215
  return <div className="coordinate-chart"><svg viewBox="0 0 540 300" role="img" aria-labelledby="warehouse-plot-title warehouse-plot-desc"><title id="warehouse-plot-title">Warehouse Cartesian coordinates</title><desc id="warehouse-plot-desc">Warehouse positions and the fixed reference point zero, zero. Distances are illustrative Cartesian units.</desc>
    {Array.from({ length: 5 }, (_, i) => <g key={i}><line x1={40 + i * 115} x2={40 + i * 115} y1="20" y2="255"/><line x1="40" x2="500" y1={20 + i * 58} y2={20 + i * 58}/></g>)}
    <line className="plot-axis" x1={px(0)} x2={px(0)} y1="20" y2="255"/><line className="plot-axis" x1="40" x2="500" y1={py(0)} y2={py(0)}/>
    <text className="plot-label" x="496" y="286">X coordinate</text><text className="plot-label" x="8" y="17">Y</text>
    <circle className="plot-origin" cx={px(0)} cy={py(0)} r="10"/>
    {points.map((item) => { const atOrigin = item.point![0] === 0 && item.point![1] === 0; return <g key={item.warehouse_id}><circle className="plot-point" cx={px(item.point![0])} cy={py(item.point![1])} r="6"/><text className="plot-label" x={px(item.point![0]) + (atOrigin ? 13 : 9)} y={py(item.point![1]) + (atOrigin ? 20 : -8)}>{item.warehouse_name}</text></g> })}
  </svg><p><span className="origin-key" aria-hidden="true"/>Ring marks the (0,0) reference · X/Y coordinates · illustrative Cartesian distance units</p></div>
}

export function WarehousesPage() {
  const { data: warehouses, error, loading, reload } = useLoad<Row[]>('/warehouses')
  const { data: nearest, error: nearError } = useLoad<Row[]>('/reports/nearby?x=0&y=0')
  const { data: stock, error: stockError } = useLoad<Row[]>('/stock')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ warehouse_name: '', location: '', x: '0', y: '0' })
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<ApiError | null>(null)
  const [success, setSuccess] = useState(false)
  const cards: Row[] = useMemo(() => (warehouses || []).map((item) => ({ ...item, units: (stock || []).filter((position) => position.warehouse_id === item.warehouse_id).reduce((sum, position) => sum + Number(position.quantity), 0) })), [warehouses, stock])
  async function add(event: FormEvent) { event.preventDefault(); setPending(true); setFailure(null); try { await request('/warehouses', { method: 'POST', body: JSON.stringify({ ...form, x: Number(form.x), y: Number(form.y) }) }); setShowForm(false); setSuccess(true); setForm({ warehouse_name: '', location: '', x: '0', y: '0' }); await reload() } catch (reason) { setFailure(reason instanceof ApiError ? reason : new ApiError('Warehouse was not added', 0, String(reason))) } finally { setPending(false) } }
  return <div className="page-content">
    <div className="page-toolbar"><span className="result-count">{loading && !warehouses ? 'Loading warehouses…' : `${warehouses?.length ?? 0} warehouse locations`}</span><button className="primary-button" onClick={() => { setFailure(null); setShowForm(true) }}><Plus size={16}/>Add warehouse</button></div>
    {success && <SuccessState>Warehouse added.</SuccessState>}<ErrorState error={error}/><ErrorState error={stockError} title="Could not load warehouse stock totals"/><ErrorState error={nearError} title="Could not load warehouse proximity"/>
    <div className="warehouse-directory">{loading && !warehouses ? <LoadingState/> : cards.length ? cards.map((item) => <article className="warehouse-directory-card" key={item.warehouse_id}><div className="warehouse-card-icon"><Warehouse size={20}/></div><div className="warehouse-card-copy"><h2>{item.warehouse_name}</h2><p>{item.location}</p><span><MapPin size={13}/>{item.coordinates}</span></div><div className="warehouse-stock-total"><strong>{Number(item.units).toLocaleString()}</strong><small>units on hand</small></div></article>) : <EmptyState title="No warehouses yet" detail="Add a location to begin organizing stock."/>}</div>
    <section className="proximity-section"><div className="section-heading"><div><span className="section-kicker">SPATIAL LOOKUP</span><h2>Warehouse proximity</h2><p>Nearest-warehouse ordering and locations relative to a fixed reference.</p></div><span className="coordinate-badge">Cartesian points</span></div>
      <div className="proximity-layout"><WarehousePlot warehouses={warehouses || []}/><ol className="nearest-list">{(nearest || []).map((item, index) => <li key={item.warehouse_id}><span className="nearest-index">{index + 1}</span><span><strong>{item.warehouse_name}</strong><small>{item.coordinates} · {Number(item.distance).toFixed(2)} units away</small></span></li>)}</ol></div>
    </section>
    <TechnicalDisclosure title="Database behind warehouse proximity"><p>Warehouse coordinates use PostgreSQL <code>POINT</code>. A GiST index can support the distance operator and nearest-neighbor ordering; the PostgreSQL planner decides whether to use it. Distances use the illustrative Cartesian coordinate system, not a geographic map.</p><Link to="/architecture">Inspect the database architecture</Link></TechnicalDisclosure>
    {showForm && <Modal title="Add warehouse" description="Use a labelled location and illustrative Cartesian coordinates." onClose={() => setShowForm(false)}><form className="form-grid" onSubmit={add}><Field label="Warehouse name"><input autoFocus required value={form.warehouse_name} onChange={(e) => setForm({ ...form, warehouse_name: e.target.value })}/></Field><Field label="Location label"><input required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}/></Field><Field label="X coordinate"><input required type="number" step="any" value={form.x} onChange={(e) => setForm({ ...form, x: e.target.value })}/></Field><Field label="Y coordinate"><input required type="number" step="any" value={form.y} onChange={(e) => setForm({ ...form, y: e.target.value })}/></Field>{failure && <ErrorState error={failure} title="Warehouse was not added"/>}<div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button><button className="primary-button" disabled={pending}>{pending ? 'Adding…' : 'Add warehouse'}</button></div></form></Modal>}
  </div>
}

const movementStyle: Record<string, { label: string; icon: typeof ArrowDownLeft; kind: string }> = {
  STOCK_IN: { label: 'Stock received', icon: ArrowDownLeft, kind: 'movement-in' }, STOCK_OUT: { label: 'Stock issued', icon: ArrowUpRight, kind: 'movement-out' },
  TRANSFER_IN: { label: 'Transfer received', icon: ArrowDownLeft, kind: 'movement-transfer' }, TRANSFER_OUT: { label: 'Transfer sent', icon: ArrowUpRight, kind: 'movement-transfer' },
}
function MovementRows({ rows, compact = false }: { rows: Row[]; compact?: boolean }) {
  if (!rows.length) return <EmptyState title="No stock movements recorded" detail="Receipts, issues and transfers will appear here."/>
  return <div className={`movement-list ${compact ? 'compact' : ''}`}>
    {rows.map((row, index) => { const style = movementStyle[row.transaction_type] || { label: row.transaction_type, icon: ArrowLeftRight, kind: 'movement-transfer' }; const Icon = style.icon; const inbound = row.transaction_type === 'STOCK_IN' || row.transaction_type === 'TRANSFER_IN'; return <article className="movement-row" key={`${row.transaction_id}-${row.created_at}-${index}`}><span className={`movement-icon ${style.kind}`}><Icon size={17}/></span><div className="movement-summary"><strong>{row.product_name || row.sku || 'Stock movement'}</strong><span>{style.label} · {row.warehouse_name || 'Warehouse'}</span><small>{formatTime(row.created_at)}{row.remarks ? ` · ${row.remarks}` : ''}</small></div><b className={`movement-quantity ${inbound ? 'positive' : 'negative'}`}>{inbound ? '+' : '−'}{Number(row.quantity).toLocaleString()}</b></article> })}
  </div>
}

export function HistoryPage() {
  const { data, error, loading, reload } = useLoad<Row[]>('/history')
  return <div className="page-content"><div className="page-toolbar"><span className="result-count">Latest 200 records · timestamp ordered</span><button className="secondary-button" onClick={reload}><RefreshCw size={15}/>Refresh ledger</button></div><ErrorState error={error}/><Panel className="ledger-panel" title="Stock movement ledger" description="Business records of receipts, issues and both legs of warehouse transfers.">{loading && !data ? <LoadingState label="Loading movement history…"/> : <MovementRows rows={data || []}/>}</Panel><div className="page-footnote"><FileClock size={16}/> This endpoint returns the latest 200 movements; it does not provide full-history pagination or date filters. <Link to="/transactions">View database audit history</Link></div><TechnicalDisclosure title="Movement history and partitioning"><p>The ledger is stored in the timestamp-partitioned <code>inventory.stock_transactions</code> table. A query joins stock positions to products and warehouses, orders by creation time, and limits the result to 200 rows. Movement history records business changes; audit history records database-triggered before/after balance changes.</p><Link to="/architecture">Inspect partitions and query plans</Link></TechnicalDisclosure></div>
}

export function SuppliersPage() {
  const [tab, setTab] = useState<'suppliers' | 'catalogs'>('suppliers')
  const [showSupplier, setShowSupplier] = useState(false)
  const [name, setName] = useState('')
  const [supplierError, setSupplierError] = useState<ApiError | null>(null)
  const [supplierPending, setSupplierPending] = useState(false)
  const [supplierSuccess, setSupplierSuccess] = useState(false)
  const { data: suppliers, error: supplierLoadError, loading: suppliersLoading, reload: reloadSuppliers } = useLoad<Row[]>('/suppliers')
  const { data: catalogs, error: catalogError, loading: catalogsLoading, reload: reloadCatalogs } = useLoad<Row[]>('/catalogs')
  const { data: reference, error: referenceError, reload: reloadReference } = useLoad<any>('/reference')
  const [supplierId, setSupplierId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [catalogFailure, setCatalogFailure] = useState<ApiError | null>(null)
  const [catalogPending, setCatalogPending] = useState(false)
  const [catalogResult, setCatalogResult] = useState<number | null>(null)

  async function addSupplier(event: FormEvent) { event.preventDefault(); setSupplierPending(true); setSupplierError(null); try { await request('/suppliers', { method: 'POST', body: JSON.stringify({ supplier_name: name }) }); setName(''); setShowSupplier(false); setSupplierSuccess(true); await Promise.all([reloadSuppliers(), reloadReference()]) } catch (reason) { setSupplierError(reason instanceof ApiError ? reason : new ApiError('Supplier could not be added', 0, String(reason))) } finally { setSupplierPending(false) } }
  async function importCatalog(event: FormEvent) { event.preventDefault(); if (!file || !supplierId) return; setCatalogPending(true); setCatalogFailure(null); setCatalogResult(null); try { const body = new FormData(); body.append('file', file); const response = await request<{ imported_product_count: number }>(`/catalogs?supplier_id=${encodeURIComponent(supplierId)}`, { method: 'POST', body }); setCatalogResult(response.imported_product_count); setFile(null); await reloadCatalogs() } catch (reason) { setCatalogFailure(reason instanceof ApiError ? reason : new ApiError('Catalog import failed', 0, String(reason))) } finally { setCatalogPending(false) } }
  const fileTooLarge = Boolean(file && file.size > 2_000_000)
  return <div className="page-content">
    <div className="page-toolbar"><span className="result-count">Suppliers and supplier-provided catalog records</span>{tab === 'suppliers' && <button className="primary-button" onClick={() => { setSupplierError(null); setShowSupplier(true) }}><Plus size={16}/>Add supplier</button>}</div>
    <div className="tab-list" role="tablist" aria-label="Supplier workspace" onKeyDown={(event) => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')); const index = buttons.indexOf(event.target as HTMLButtonElement); const next = buttons[(index + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length]; next?.focus(); next?.click() } }}><button role="tab" id="suppliers-tab" aria-controls="suppliers-panel" aria-selected={tab === 'suppliers'} tabIndex={tab === 'suppliers' ? 0 : -1} className={tab === 'suppliers' ? 'active' : ''} onClick={() => setTab('suppliers')}>Suppliers <span>{suppliers?.length ?? ''}</span></button><button role="tab" id="catalogs-tab" aria-controls="catalogs-panel" aria-selected={tab === 'catalogs'} tabIndex={tab === 'catalogs' ? 0 : -1} className={tab === 'catalogs' ? 'active' : ''} onClick={() => setTab('catalogs')}>Catalog imports <span>{catalogs?.length ?? ''}</span></button></div>
    {supplierSuccess && <SuccessState>Supplier added.</SuccessState>}
    {tab === 'suppliers' ? <section role="tabpanel" id="suppliers-panel" aria-labelledby="suppliers-tab"><ErrorState error={supplierLoadError}/><Panel className="directory-panel" title="Supplier directory" description="Suppliers associated with the product catalog.">{suppliersLoading && !suppliers ? <LoadingState/> : <DataTable columns={[["supplier_name", "Supplier"], ["email", "Email"], ["phone", "Phone"], ["address", "Address"]]} rows={suppliers || []} emptyTitle="No suppliers yet" emptyDetail="Add a supplier to connect product and catalog records."/>}</Panel></section> : <section role="tabpanel" id="catalogs-panel" aria-labelledby="catalogs-tab">
      <ErrorState error={catalogError}/><ErrorState error={referenceError} title="Could not load the supplier selector"/><Panel className="catalog-import-panel" title="Import supplier catalog" description="Upload the documented XML format. Validation and import happen together when you submit.">
        <form className="catalog-import-form" onSubmit={importCatalog}><SelectField label="Supplier" value={supplierId} onChange={setSupplierId} options={(reference?.suppliers || []).map((item: Row) => [item.supplier_id, item.supplier_name])}/>
          <label className="file-drop"><input type="file" accept=".xml,text/xml,application/xml" onChange={(event) => { setFile(event.target.files?.[0] || null); setCatalogFailure(null); setCatalogResult(null) }}/><span className="file-drop-icon"><Truck size={22}/></span><strong>{file?.name || 'Choose an XML catalog'}</strong><small>XML only · maximum 2 MB</small></label>
          {fileTooLarge && <p className="form-hint text-error">This file is larger than 2 MB. Choose a smaller XML file.</p>}
          <details className="sample-xml"><summary>View accepted XML example</summary><pre>{`<catalog>\n  <item sku="DEMO-PART-01">\n    <name>Replacement part</name>\n    <price>12.50</price>\n  </item>\n</catalog>`}</pre><p>Existing product SKUs are skipped. The original validated XML is retained with its catalog record.</p></details>
          {catalogFailure && <ErrorState error={catalogFailure} title="Catalog was not imported"/>}{catalogResult !== null && <SuccessState>Catalog imported. {catalogResult} new product{catalogResult === 1 ? '' : 's'} added; existing SKUs were skipped.</SuccessState>}
          <button className="primary-button" disabled={!file || !supplierId || fileTooLarge || catalogPending}>{catalogPending ? 'Validating and importing…' : 'Import catalog'}</button>
        </form>
      </Panel>
      <Panel className="catalog-history-panel" title="Catalog history" description="Previously uploaded and imported catalogs.">{catalogsLoading && !catalogs ? <LoadingState/> : <DataTable columns={[["catalog_name", "Catalog file"], ["supplier_id", "Supplier ID"], ["validation_status", "Status"], ["imported_product_count", "New products"], ["uploaded_at", "Uploaded"], ["imported_at", "Imported"]]} rows={(catalogs || []).map((row) => ({ ...row, uploaded_at: formatTime(row.uploaded_at), imported_at: formatTime(row.imported_at) }))} emptyTitle="No catalogs imported yet" emptyDetail="Select a supplier and upload a supported XML catalog."/>}</Panel>
    </section>}
    <TechnicalDisclosure title="XML import implementation"><p>The API parses with network and external entities disabled, validates against an XSD, stores the original PostgreSQL XML document, and maps items with <code>XMLTABLE</code>. Validation and import are one request; PostgreSQL uses <code>ON CONFLICT</code> to skip duplicate SKUs.</p><Link to="/xml">Explore XML and semi-structured data</Link></TechnicalDisclosure>
    {showSupplier && <Modal title="Add supplier" description="Add a supplier name to the normalized supplier directory." onClose={() => setShowSupplier(false)}><form className="form-grid" onSubmit={addSupplier}><Field label="Supplier name"><input autoFocus required maxLength={200} value={name} onChange={(event) => setName(event.target.value)}/></Field>{supplierError && <ErrorState error={supplierError} title="Supplier was not added"/>}<div className="form-actions"><button className="secondary-button" type="button" onClick={() => setShowSupplier(false)}>Cancel</button><button className="primary-button" disabled={supplierPending}>{supplierPending ? 'Adding…' : 'Add supplier'}</button></div></form></Modal>}
  </div>
}

export function ReportsPage() {
  const { data, error, loading, reload } = useLoad<Row[]>('/reports/low-stock')
  const count = data?.length ?? 0
  return <div className="page-content"><div className="page-toolbar"><span className="report-rule">Low stock means total available units across all warehouses are <strong>less than or equal to</strong> the reorder level.</span><Link className="primary-button" to="/stock"><ArrowDownToLine size={16}/>Receive stock</Link></div><ErrorState error={error}/>
    <section className={`report-summary ${count ? 'has-warning' : ''}`}><div><span className="section-kicker">REPLENISHMENT REVIEW</span><h2>{count ? `${count} product${count === 1 ? '' : 's'} at or below reorder level` : 'No low-stock products'}</h2><p>{count ? 'Review warehouse balances and decide whether to receive stock.' : 'Current active product totals are above their reorder thresholds.'}</p></div><strong>{loading && !data ? '…' : count}</strong></section>
    <Panel title="Products to review" description="Totals are summed across all warehouse stock positions." action={<button className="icon-button" aria-label="Refresh low-stock report" onClick={reload}><RefreshCw size={16}/></button>}>
      {loading && !data ? <LoadingState/> : <div className="report-table-wrap">{count ? <div className="table-scroll"><table><thead><tr><th>Product</th><th>SKU</th><th>Available now</th><th>Reorder level</th><th>Units below threshold</th><th>Status</th></tr></thead><tbody>{data!.map((item) => { const total = Number(item.total_quantity); const threshold = Number(item.reorder_level); const shortage = Math.max(0, threshold - total); const percent = threshold > 0 ? Math.min(100, 100 * total / threshold) : 0; return <tr key={item.product_id}><td><strong>{item.product_name}</strong></td><td><code>{item.sku}</code></td><td>{total.toLocaleString()}</td><td>{threshold.toLocaleString()}</td><td>{shortage.toLocaleString()}</td><td><span className="low-status"><i/>At or below reorder</span><div className="threshold-bar" role="img" aria-label={`${percent.toFixed(0)} percent of reorder level`}><span style={{ width: `${percent}%` }}/></div></td></tr> })}</tbody></table></div> : <EmptyState title="All active products are above their reorder levels" detail="This report uses the current PostgreSQL low-stock view."/>}</div>}
    </Panel>
    <TechnicalDisclosure title="Database rule behind this report"><p>The <code>inventory.low_stock</code> view groups stock by product and compares the resulting total with the reorder threshold using <code>total_quantity &lt;= reorder_level</code>.</p><Link to="/lab">Explore query processing</Link></TechnicalDisclosure>
  </div>
}
