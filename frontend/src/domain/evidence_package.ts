import type { EntryRow } from '@/data/types'

export const MODULE = 'evidence_package'
export const ENTITY = '影像证据包'
export const NAME = '影像证据包'
export const OPERATION_TERM = "提交确认"
export const FIELDS = ["证据包编号", "关联取件单", "树木编号", "损伤事件", "证据分区", "影像ID", "文件路径", "拍摄方位", "拍摄时刻", "采纳结论", "结论依据"]
export const REQUIRED_FIELDS = ["证据包编号", "关联取件单", "树木编号", "证据分区", "采纳结论"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"提交确认": "待确认", "封存证据包": "已确认", "撤回记录": "已撤回"}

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
