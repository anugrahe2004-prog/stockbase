import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Activity, ArrowLeftRight, Boxes, ChevronDown, Database, FileClock, FileText, LayoutDashboard, Menu, Package, RefreshCw, ShieldCheck, Truck, Warehouse, X } from 'lucide-react'
import { PageHeader } from '../components/ui'
import { ApiError, request } from '../services/api'

const inventoryGroups = [
  { title: 'GENERAL', links: [['/', 'Overview', LayoutDashboard]] },
  { title: 'INVENTORY', links: [['/products', 'Products', Package], ['/stock', 'Stock operations', ArrowLeftRight], ['/warehouses', 'Warehouses', Warehouse]] },
  { title: 'RECORDS & REPORTING', links: [['/history', 'Movement history', FileClock], ['/suppliers', 'Suppliers & catalogs', Truck], ['/reports', 'Reports', FileText]] },
] as const
const engineeringLinks = [['/lab', 'Query performance', Activity], ['/security', 'Security & access', ShieldCheck], ['/architecture', 'Storage & partitioning', Boxes], ['/distributed', 'Database connections', Database], ['/xml', 'XML processing', FileText], ['/transactions', 'Transactions & audit', ArrowLeftRight]] as const
const pageInfo: Record<string, { title: string; description: string; inspect?: string }> = {
  '/': { title: 'Inventory overview', description: 'Monitor stock levels, inventory value and warehouse activity.', inspect: '/lab' },
  '/products': { title: 'Products', description: 'Find products and maintain the catalog.', inspect: '/security' },
  '/stock': { title: 'Stock operations', description: 'Receive, issue or transfer inventory between warehouses.', inspect: '/transactions' },
  '/warehouses': { title: 'Warehouses', description: 'Manage warehouse locations and compare their proximity.', inspect: '/architecture' },
  '/history': { title: 'Movement history', description: 'Review the latest stock movements recorded by the database.', inspect: '/architecture' },
  '/suppliers': { title: 'Suppliers & catalogs', description: 'Maintain suppliers and import validated XML catalogs.', inspect: '/xml' },
  '/reports': { title: 'Stock reports', description: 'Find products that need a replenishment review.', inspect: '/lab' },
  '/lab': { title: 'Query performance', description: 'Compare live PostgreSQL plans and measured query timings.' },
  '/security': { title: 'Security & access', description: 'Review the application role, bound queries, constraints and audit controls.' },
  '/architecture': { title: 'Storage & partitioning', description: 'Inspect attached partitions and the recent-history query plan.' },
  '/distributed': { title: 'Database connections', description: 'Check FDW availability and configured foreign tables.' },
  '/xml': { title: 'XML processing', description: 'Review supplier catalog imports and their stored results.' },
  '/transactions': { title: 'Transactions & audit', description: 'Review database-generated stock balance changes.' },
}

function ConnectionStatus() {
  const [status, setStatus] = useState<'checking' | 'connected' | 'offline'>('checking')
  const [checkedAt, setCheckedAt] = useState<Date | null>(null)
  const [busy, setBusy] = useState(false)
  async function check() {
    setBusy(true)
    try { await request('/health'); setStatus('connected') }
    catch { setStatus('offline') }
    finally { setCheckedAt(new Date()); setBusy(false) }
  }
  useEffect(() => { void check() }, [])
  return <div className="connection-status" title={checkedAt ? `Last checked ${checkedAt.toLocaleTimeString()}` : 'Checking API health'}>
    <span className={`connection-dot ${status}`} aria-hidden="true"/>
    <span>{status === 'checking' ? 'Checking connection' : status === 'connected' ? 'Database connected' : 'Connection unavailable'}</span>
    <button className="icon-button status-refresh" onClick={() => void check()} disabled={busy} aria-label="Refresh database connection status"><RefreshCw size={14} className={busy ? 'spin' : ''}/></button>
  </div>
}

export default function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const engineering = location.pathname.startsWith('/lab') || ['/security', '/architecture', '/distributed', '/xml', '/transactions'].includes(location.pathname)
  const info = pageInfo[location.pathname] || pageInfo['/']
  const groups = engineering ? [{ title: 'ENGINEERING LAB', links: engineeringLinks }] : inventoryGroups
  const navClass = `sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`

  return <div className="app-shell">
    <aside className={navClass} aria-label={`${engineering ? 'Engineering Lab' : 'Inventory Workspace'} navigation`}>
      <div className="brand"><div className="brand-icon"><Boxes size={20}/></div>{!collapsed && <div><b>StockBase</b><small>INVENTORY MANAGEMENT</small></div>}</div>
      {!collapsed && <div className="workspace-switcher" aria-label="Workspace">
        <span className="switcher-label">WORKSPACE</span>
        <button className={!engineering ? 'selected' : ''} onClick={() => { navigate('/'); setMobileOpen(false) }} aria-pressed={!engineering}><Warehouse size={16}/>Inventory</button>
        <button className={engineering ? 'selected' : ''} onClick={() => { navigate('/lab'); setMobileOpen(false) }} aria-pressed={engineering}><Database size={16}/>Engineering Lab</button>
      </div>}
      {collapsed && <div className="workspace-switcher-mini"><button title="Switch workspace" aria-label={`Switch to ${engineering ? 'Inventory' : 'Engineering Lab'}`} onClick={() => { navigate(engineering ? '/' : '/lab'); setMobileOpen(false) }}>{engineering ? <Warehouse size={18}/> : <Database size={18}/>}</button></div>}
      <nav className="sidebar-nav">{groups.map((group) => <section className="nav-group" key={group.title}><h2>{!collapsed && group.title}</h2>{group.links.map(([to, label, Icon]: any) => <NavLink onClick={() => setMobileOpen(false)} title={collapsed ? label : undefined} key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17}/>{!collapsed && <span>{label}</span>}</NavLink>)}</section>)}</nav>
      <div className="sidebar-foot">{!collapsed && <span>PostgreSQL · local database</span>}<button className="collapse-button desktop-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}><ChevronDown size={15}/></button></div>
    </aside>
    {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)}/>}
    <main className="main-area">
      <header className="topbar"><button className="mobile-toggle" onClick={() => { if (!mobileOpen) setCollapsed(false); setMobileOpen(!mobileOpen) }} aria-label={mobileOpen ? 'Close menu' : 'Open menu'}>{mobileOpen ? <X size={20}/> : <Menu size={20}/>}</button><div className="topbar-title">{info.title}</div><div className="top-actions"><ConnectionStatus/>{info.inspect && <NavLink className="inspect-link" to={info.inspect}><Database size={15}/>How this works</NavLink>}</div></header>
      <div className="page-wrap"><PageHeader title={info.title} description={info.description}/><Outlet/></div>
    </main>
  </div>
}
