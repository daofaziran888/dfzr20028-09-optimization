import type { EntryRow } from '@/data/types'

export const MODULE = 'evidence_request'
export const ENTITY = '取件单'
export const NAME = '证据取件单'
export const OPERATION_TERM = "提交确认"
export const FIELDS = ["取件单编号", "树木编号", "关联破坏事件", "取件方位", "原件下载清单", "建单时间", "签收时间", "签收人", "签收状态"]
export const REQUIRED_FIELDS = ["取件单编号", "树木编号", "取件方位", "建单时间"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"提交确认": "待确认", "签收取件单": "已确认", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}
