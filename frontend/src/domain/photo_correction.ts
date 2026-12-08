import type { EntryRow } from '@/data/types'

export const MODULE = 'photo_correction'
export const ENTITY = '拍摄时刻更正'
export const NAME = '拍摄时刻更正台账'
export const OPERATION_TERM = "提交确认"
export const FIELDS = ["更正编号", "影像ID", "树木编号", "拍摄方位", "原拍摄时刻", "更正后拍摄时刻", "更正操作时间", "更正人", "更正原因", "关联取件单"]
export const REQUIRED_FIELDS = ["更正编号", "影像ID", "原拍摄时刻", "更正后拍摄时刻", "更正操作时间"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"提交确认": "待确认", "确认更正": "已确认", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  const missing = REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
  if (!missing.length && values['更正后拍摄时刻']?.trim() && values['原拍摄时刻']?.trim()
      && values['更正后拍摄时刻'].trim() === values['原拍摄时刻'].trim()) {
    return ['更正后拍摄时刻与原拍摄时刻相同，未发生更正']
  }
  return missing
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
