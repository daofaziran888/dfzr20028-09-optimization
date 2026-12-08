import type { EntryRow } from '@/data/types'

export const MODULE = 'damage_report'
export const ENTITY = '离线破坏报告'
export const NAME = '离线破坏报告'
export const OPERATION_TERM = "提交确认"
export const FIELDS = ["报告编号", "树木编号", "关联破坏事件", "圈定方位", "圈定范围说明", "报告形成时间", "录入设备", "经办人"]
export const REQUIRED_FIELDS = ["报告编号", "树木编号", "圈定方位", "报告形成时间"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"提交确认": "待确认", "提交离线报告": "已确认", "撤回记录": "已撤回"}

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
