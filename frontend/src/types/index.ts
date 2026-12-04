export type Row = Record<string, any>

export type PlanNode = {
  'Node Type'?: string
  'Parent Relationship'?: string
  'Parallel Aware'?: boolean
  'Async Capable'?: boolean
  'Join Type'?: string
  'Relation Name'?: string
  'Schema'?: string
  'Alias'?: string
  'Index Name'?: string
  'Startup Cost'?: number
  'Total Cost'?: number
  'Plan Rows'?: number
  'Plan Width'?: number
  'Actual Startup Time'?: number
  'Actual Total Time'?: number
  'Actual Rows'?: number
  'Actual Loops'?: number
  'Shared Hit Blocks'?: number
  'Shared Read Blocks'?: number
  'Workers Planned'?: number
  'Workers Launched'?: number
  Plans?: PlanNode[]
  [key: string]: unknown
}

export type ExplainResult = {
  Plan: PlanNode
  'Planning Time'?: number
  'Execution Time'?: number
  [key: string]: unknown
}
