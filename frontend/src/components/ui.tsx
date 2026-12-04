import { useEffect, useRef, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, ChevronDown, LoaderCircle, X } from 'lucide-react'
import type { ApiError } from '../services/api'

export function PageHeader({ title, description, action, contextual }: { title: string; description: string; action?: ReactNode; contextual?: ReactNode }) {
    return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div><div className="page-heading-actions">{contextual}{action}</div></div>
}

export function Panel({ title, description, action, children, className = '' }: { title?: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>
    {(title || description || action) && <div className="panel-head"><div>{title && <h2>{title}</h2>}{description && <p>{description}</p>}</div>{action}</div>}
    {children}
  </section>
}

export function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  return <div className="state-line" role="status"><LoaderCircle className="spin" size={17}/>{label}</div>
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return <div className="empty-state"><span>{title}</span>{detail && <small>{detail}</small>}</div>
}

export function ErrorState({ error, title = 'Could not load this information' }: { error: ApiError | null; title?: string }) {
  if (!error) return null
  const cause = error.status === 0
    ? 'The API could not be reached. Check the API address and whether FastAPI is running.'
    : error.status >= 500
      ? 'The API returned a server error. Check the FastAPI log and database response.'
      : 'The request was rejected. Review the details and correct the input.'
  return <div className="state-error" role="alert"><AlertCircle size={18}/><div><strong>{title}</strong><p>{cause}</p><details><summary>Technical details</summary><code>{error.detail}</code></details></div></div>
}

export function SuccessState({ children }: { children: ReactNode }) {
  return <div className="state-success" role="status"><CheckCircle2 size={17}/>{children}</div>
}

export function StatusLabel({ kind, children }: { kind: 'operational' | 'live' | 'education' | 'capability' | 'unavailable' | 'warning'; children: ReactNode }) {
  return <span className={`status-label status-${kind}`}><i/>{children}</span>
}

export function TechnicalDisclosure({ title = 'How this works', children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return <details className={`technical-disclosure ${className}`}><summary><span>{title}</span><ChevronDown size={15}/></summary><div className="technical-body">{children}</div></details>
}

export function DataTable({ columns, rows, emptyTitle, emptyDetail, rowKey }: { columns: [string, string][]; rows: Record<string, any>[]; emptyTitle: string; emptyDetail?: string; rowKey?: string }) {
  if (!rows?.length) return <EmptyState title={emptyTitle} detail={emptyDetail}/>
  return <div className="table-scroll"><table><thead><tr>{columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead><tbody>
    {rows.map((row, index) => <tr key={rowKey ? row[rowKey] : row.transaction_id || row.product_id || row.inventory_id || row.audit_id || row.catalog_id || index}>{columns.map(([key]) => <td key={key}>{row[key] === null || row[key] === undefined || row[key] === '' ? '—' : String(row[key])}</td>)}</tr>)}
  </tbody></table></div>
}

export function Modal({ title, description, onClose, children }: { title: string; description?: string; onClose: () => void; children: ReactNode }) {
  const modalRef = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const initial = modalRef.current?.querySelector<HTMLElement>('[autofocus],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')
    initial?.focus()
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab' || !modalRef.current) return
      const focusable = Array.from(modalRef.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])'))
      if (!focusable.length) return
      const first = focusable[0], last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => { document.removeEventListener('keydown', handleKeyDown); previous?.focus() }
  }, [])
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section ref={modalRef} className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <header><div><h2 id="modal-title">{title}</h2>{description && <p>{description}</p>}</div><button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog"><X size={18}/></button></header>
      {children}
    </section>
  </div>
}
