import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ExplainResult, PlanNode } from '../types'
import { RawJsonInspector, SqlInspector } from './ExperimentVisuals'

const metrics = [
  ['Startup Cost', 'Startup cost'], ['Total Cost', 'Total cost'], ['Plan Rows', 'Estimated rows'],
  ['Actual Rows', 'Actual rows'], ['Actual Startup Time', 'Actual startup time (ms)'],
  ['Actual Total Time', 'Actual total time (ms)'], ['Actual Loops', 'Loops'],
  ['Shared Hit Blocks', 'Shared hits'], ['Shared Read Blocks', 'Shared reads'],
  ['Workers Planned', 'Workers planned'], ['Workers Launched', 'Workers launched'],
] as const

function paths(node: PlanNode, path = '0'): string[] { return [path, ...(node.Plans || []).flatMap((child, index) => paths(child, `${path}.${index}`))] }
function showValue(value: unknown) { return typeof value === 'string' ? value : JSON.stringify(value) }

function Node({ node, path, expanded, setExpanded }: { node: PlanNode; path: string; expanded: Record<string, boolean>; setExpanded: (path: string, value: boolean) => void }) {
  const children = Array.isArray(node.Plans) ? node.Plans : []
  const open = expanded[path] ?? false
  const title = node['Node Type'] || 'Plan node'
  const target = node['Relation Name'] ? `${node.Schema ? `${node.Schema}.` : ''}${node['Relation Name']}` : node['Index Name']
  const excluded = new Set([...metrics.map(([key]) => key), 'Plans', 'Node Type', 'Relation Name', 'Index Name', 'Schema', 'Alias', 'Parent Relationship'])
  const extra = Object.entries(node).filter(([key, value]) => !excluded.has(key) && value != null && !Array.isArray(value) && (/^Join Type$/.test(key) || /cond|filter|removed|hash|heap|workers|sort|memory|batch|parallel|unique|recheck|presort/i.test(key)))
  return <div className="plan-node-wrap">
    <article className={`plan-node ${open ? 'is-expanded' : ''}`}>
      <button className="plan-toggle" type="button" onClick={() => setExpanded(path, !open)} aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${title}`}>
        {open ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}
      </button>
      <div className="plan-node-main"><strong>{title}</strong>{target && <span className="plan-target">{target}</span>}<span className="plan-node-actual">{node['Actual Rows'] == null ? 'Actual rows not returned' : `${Number(node['Actual Rows']).toLocaleString()} actual rows`} · {node['Actual Total Time'] == null ? 'time not returned' : `${Number(node['Actual Total Time']).toFixed(3)} ms`}</span></div>
    </article>
    {open && <div className="plan-node-expanded"><dl className="plan-detail-grid">{metrics.filter(([key]) => node[key] != null).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{showValue(node[key])}</dd></div>)}</dl>{extra.length > 0 && <dl className="plan-detail-extra">{extra.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{showValue(value)}</dd></div>)}</dl>}</div>}
    {open && children.length > 0 && <div className="plan-children">{children.map((child, index) => <Node key={`${path}.${index}`} node={child} path={`${path}.${index}`} expanded={expanded} setExpanded={setExpanded}/>)}</div>}
  </div>
}

export function ExecutionPlanTree({ result, sql }: { result: ExplainResult | null; sql?: string }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  if (!result?.Plan) return <div className="empty-state"><span>No execution plan was returned.</span></div>
  const allPaths = paths(result.Plan)
  return <details className="technical-disclosure plan-disclosure"><summary>Execution plan · {result.Plan['Node Type'] || 'Plan root'}</summary>
    <div className="plan-inspector">
      <div className="plan-summary"><span><small>Planning time</small><b>{result['Planning Time'] == null ? 'Not returned' : `${Number(result['Planning Time']).toFixed(3)} ms`}</b></span><span><small>Execution time</small><b>{result['Execution Time'] == null ? 'Not returned' : `${Number(result['Execution Time']).toFixed(3)} ms`}</b></span></div>
      <div className="plan-tree-controls"><button type="button" className="text-button" onClick={() => setExpanded(Object.fromEntries(allPaths.map((path) => [path, true])))}>Expand all nodes</button><button type="button" className="text-button" onClick={() => setExpanded({})}>Collapse all nodes</button></div>
      <div className="plan-tree"><Node node={result.Plan} path="0" expanded={expanded} setExpanded={(path, value) => setExpanded((current) => ({ ...current, [path]: value }))}/></div>
      <SqlInspector sql={sql}/><RawJsonInspector value={result}/>
    </div>
  </details>
}
