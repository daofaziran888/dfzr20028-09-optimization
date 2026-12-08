/**
 * 影像证据取件评估。
 *
 * 背景：手机上的受损树照片经常补录日期，取证员翻原影像档时会把「修正前的照片」当成现状。
 * 本模块在保留「按树 + 拍摄方位查原件」习惯的前提下，引入两条硬规则：
 *
 * 1. 时点规则：只有拍摄时刻晚于损伤事件发生时刻的影像，才可能证明「现状」；
 *    早于（或等于）损伤时刻的影像只能归入「前态」。拍摄时刻以更正后的时刻为准，
 *    但更正是否可信要看它相对取件单签收的先后（见下）。
 * 2. 角度规则：影像必须覆盖完整拍摄方位（方位完整性＝完整）才可作为现状图证；
 *    局部补照角度不全的，即使时点符合，也只能列为「仍缺方位」，不能冒充现状。
 *
 * 范围签认效力：取件单签收后才发生的拍摄时刻更正，签收时所依据的时刻已被改写，
 * 原范围签认对该方位失效；签收前完成的更正，签收时依据的就是更正后的时刻，签认仍然有效。
 */
import { listRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'

/** 证据分区：前态 / 现状 / 仍缺方位。 */
export type EvidenceZone = '前态' | '现状' | '仍缺方位'

/** 更正相对签收的时点。 */
export type CorrectionTiming = '签收前更正' | '签收后更正' | '无更正'

/** 单张原件影像的评估结果。 */
export interface PhotoEvidence {
  photoId: number
  treeCode: string
  file: string
  angle: string
  bearing: string
  /** 评估时采用的拍摄时刻（更正后的时刻）。 */
  shotAt: string
  /** 影像元数据里登记的原始拍摄时刻。 */
  recordedShotAt: string
  angleComplete: boolean
  timing: '损伤前' | '损伤后'
  correctionId: string
  correctionTiming: CorrectionTiming
  zone: EvidenceZone
  adoptable: boolean
  reason: string
}

/** 某个方位的缺口说明。 */
export interface MissingBearing {
  bearing: string
  reason: string
}

/** 一张取件单的完整评估结论。 */
export interface EvidenceAssessment {
  requestId: string
  requestNo: string
  treeCode: string
  damageEventId: string
  damageAt: string
  requestedBearings: string[]
  signoff: {
    signed: boolean
    signedAt: string
    signer: string
    /** 范围签认是否对各方位真正生效。 */
    effective: boolean
    invalidatedBearings: string[]
    reason: string
  }
  downloadedFiles: string[]
  photos: PhotoEvidence[]
  missing: MissingBearing[]
  zones: Record<EvidenceZone, (PhotoEvidence | MissingBearing)[]>
  summary: {
    preStateCount: number
    currentCount: number
    missingCount: number
    adoptedFileCount: number
  }
}

function text(row: EntryRow, field: string): string {
  return String(row[field] ?? '').trim()
}

/** 解析取件方位字段（支持「北侧、东侧」这类顿号/逗号分隔）。 */
export function parseBearings(raw: string): string[] {
  return raw
    .split(/[、,，\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

/** 还原取件单签收时实际下载留存的原件文件清单。 */
export function parseDownloadList(raw: string): string[] {
  return raw
    .split(/[;；\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

/** 找到影像对应的、已确认的最近一次拍摄时刻更正。 */
function latestCorrection(photoId: number, requestNo: string): EntryRow | undefined {
  return listRows('photo_correction')
    .filter(
      (row) =>
        Number(row['影像ID']) === photoId &&
        row.status === '已确认' &&
        (text(row, '关联取件单') === '' || text(row, '关联取件单') === requestNo),
    )
    .sort((a, b) => text(b, '更正操作时间').localeCompare(text(a, '更正操作时间')))[0]
}

/**
 * 判定一次更正相对取件单签收的时点。
 * 没有签收时间视为尚未签收，任何更正都按「签收后」处理，避免提前放行。
 */
export function classifyCorrectionTiming(
  correctionAt: string,
  signedAt: string,
): CorrectionTiming {
  if (!correctionAt) return '无更正'
  if (!signedAt) return '签收后更正'
  return correctionAt.localeCompare(signedAt) < 0 ? '签收前更正' : '签收后更正'
}

/**
 * 范围签认效力：签收后被更正的方位，原签认失效。
 * 返回收效方位清单与整体是否仍然有效。
 */
export function evaluateSignoff(
  requestNo: string,
  requestedBearings: string[],
  signedAt: string,
): { effective: boolean; invalidatedBearings: string[]; reason: string } {
  const invalidated = new Set<string>()
  for (const correction of listRows('photo_correction').filter(
    (row) => row.status === '已确认' && text(row, '关联取件单') === requestNo,
  )) {
    const timing = classifyCorrectionTiming(text(correction, '更正操作时间'), signedAt)
    if (timing === '签收后更正') {
      invalidated.add(text(correction, '拍摄方位'))
    }
  }
  const hit = requestedBearings.filter((bearing) => invalidated.has(bearing))
  if (hit.length) {
    return {
      effective: false,
      invalidatedBearings: hit,
      reason: `取件单签收后，${hit.join('、')}影像的拍摄时刻被更正，签收时依据的时刻已被改写，原范围签认对这些方位失效`,
    }
  }
  if (!signedAt) {
    return { effective: false, invalidatedBearings: [], reason: '取件单尚未签收，范围签认未生效' }
  }
  return { effective: true, invalidatedBearings: [], reason: '全部更正在签收前完成，签收依据的是更正后的时刻，范围签认有效' }
}

/**
 * 按树与拍摄方位调取原件——保留取证员既有习惯。
 * 只返回取件单下载清单里实际留存过的文件，避免翻到未取件的影像。
 */
export function findOriginalPhotos(treeCode: string, bearing: string, downloadedFiles: string[]): EntryRow[] {
  return listRows('photo').filter(
    (row) =>
      text(row, '树木编号') === treeCode &&
      text(row, '拍摄方位') === bearing &&
      downloadedFiles.includes(text(row, '文件路径')),
  )
}

function assessPhoto(
  row: EntryRow,
  damageAt: string,
  requestNo: string,
  signedAt: string,
  bearingSignoffEffective: boolean,
): PhotoEvidence {
  const photoId = Number(row.id)
  const file = text(row, '文件路径')
  const angle = text(row, '拍摄角度')
  const bearing = text(row, '拍摄方位')
  const angleComplete = text(row, '方位完整性') === '完整'

  const correction = latestCorrection(photoId, requestNo)
  const correctionId = correction ? text(correction, '更正编号') : ''
  const correctionTiming = correction
    ? classifyCorrectionTiming(text(correction, '更正操作时间'), signedAt)
    : '无更正'

  // 原始拍摄时刻：有更正就取台账里留痕的「原拍摄时刻」，否则取影像登记时刻。
  const recordedShotAt = correction ? text(correction, '原拍摄时刻') : text(row, '拍摄日期')
  // 采用时刻：有已确认更正就用更正后时刻，否则用影像登记时刻。
  const shotAt = correction ? text(correction, '更正后拍摄时刻') : recordedShotAt
  const timing: '损伤前' | '损伤后' =
    shotAt.localeCompare(damageAt) > 0 ? '损伤后' : '损伤前'

  let zone: EvidenceZone
  let adoptable = false
  let reason = ''

  if (timing === '损伤前') {
    zone = '前态'
    reason = correction
      ? `拍摄时刻经${correctionId}更正为${shotAt}，仍早于损伤事件${damageAt}，只能证明损伤前状态`
      : `拍摄时刻${shotAt}早于损伤事件${damageAt}，只能证明损伤前状态`
  } else if (!angleComplete) {
    zone = '仍缺方位'
    reason = `拍摄时刻${shotAt}晚于损伤事件，但${angle}为局部补照、拍摄角度不完整，不能作为${bearing}现状图证`
  } else if (!bearingSignoffEffective) {
    zone = '仍缺方位'
    reason = `时点与角度虽符合，但${bearing}范围签认因签收后更正已失效，本轮不可作为现状证据`
  } else {
    zone = '现状'
    adoptable = true
    reason = `拍摄时刻${shotAt}晚于损伤事件${damageAt}，${bearing}方位角度完整且范围签认有效，采纳为现状图证`
  }

  return {
    photoId,
    treeCode: text(row, '树木编号'),
    file,
    angle,
    bearing,
    shotAt,
    recordedShotAt,
    angleComplete,
    timing,
    correctionId,
    correctionTiming,
    zone,
    adoptable,
    reason,
  }
}

/** 评估一张取件单，产出可直接导出的三分区证据结论。 */
export function assessEvidenceRequest(requestNo: string): EvidenceAssessment {
  const request = listRows('evidence_request').find(
    (row) => text(row, '取件单编号') === requestNo,
  )
  if (!request) {
    throw new Error(`没有找到取件单 ${requestNo}`)
  }

  const treeCode = text(request, '树木编号')
  const damageEventId = text(request, '关联破坏事件')
  const requestedBearings = parseBearings(text(request, '取件方位'))
  const downloadedFiles = parseDownloadList(text(request, '原件下载清单'))
  const signedAt = text(request, '签收时间')
  const signer = text(request, '签收人')

  const damageEvent = listRows('damage').find(
    (row) => text(row, '树木编号') === treeCode && String(row.id) === damageEventId.replace(/^DAMAGE-0*/, ''),
  ) || listRows('damage').find((row) => text(row, '树木编号') === treeCode)
  const damageAt = damageEvent ? text(damageEvent, '事件日期') : ''

  const signoff = evaluateSignoff(requestNo, requestedBearings, signedAt)
  const invalidatedSet = new Set(signoff.invalidatedBearings)

  const photos: PhotoEvidence[] = []
  const coveredBearings = new Set<string>()
  for (const bearing of requestedBearings) {
    // 范围签认效力按方位判定：已签收且该方位不在「签收后更正」失效集合内才有效。
    const bearingSignoffEffective = Boolean(signedAt) && !invalidatedSet.has(bearing)
    const originals = findOriginalPhotos(treeCode, bearing, downloadedFiles)
    for (const row of originals) {
      const assessed = assessPhoto(row, damageAt, requestNo, signedAt, bearingSignoffEffective)
      photos.push(assessed)
      if (assessed.zone === '现状') coveredBearings.add(bearing)
    }
  }

  const missing: MissingBearing[] = []
  for (const bearing of requestedBearings) {
    const bearingPhotos = photos.filter((photo) => photo.bearing === bearing)
    if (bearingPhotos.some((photo) => photo.zone === '现状')) continue
    if (bearingPhotos.length === 0) {
      missing.push({ bearing, reason: `取件方位${bearing}在下载清单内没有任何原件影像，现状图证缺失` })
    } else {
      const blocker = bearingPhotos
        .map((photo) => photo.reason)
        .find((reasonText) => reasonText.includes('不完整') || reasonText.includes('失效'))
        || bearingPhotos[0].reason
      missing.push({ bearing, reason: blocker })
    }
  }

  const zones: Record<EvidenceZone, (PhotoEvidence | MissingBearing)[]> = {
    前态: photos.filter((photo) => photo.zone === '前态'),
    现状: photos.filter((photo) => photo.zone === '现状'),
    仍缺方位: [
      ...photos.filter((photo) => photo.zone === '仍缺方位'),
      ...missing.filter((gap) => !photos.some((photo) => photo.bearing === gap.bearing && photo.zone === '仍缺方位')),
    ],
  }

  return {
    requestId: String(request.id),
    requestNo,
    treeCode,
    damageEventId,
    damageAt,
    requestedBearings,
    signoff: {
      signed: Boolean(signedAt),
      signedAt,
      signer,
      effective: signoff.effective,
      invalidatedBearings: signoff.invalidatedBearings,
      reason: signoff.reason,
    },
    downloadedFiles,
    photos,
    missing,
    zones,
    summary: {
      preStateCount: zones['前态'].length,
      currentCount: zones['现状'].length,
      missingCount: zones['仍缺方位'].length,
      adoptedFileCount: photos.filter((photo) => photo.adoptable).length,
    },
  }
}

/** 汇总所有取件单，供工作台列表展示。 */
export function assessAllRequests(): EvidenceAssessment[] {
  return listRows('evidence_request')
    .map((row) => text(row, '取件单编号'))
    .filter(Boolean)
    .map(assessEvidenceRequest)
}

function csvCell(value: unknown): string {
  let content = value === null || value === undefined ? '' : String(value)
  if (/^[=+@-]/.test(content)) content = `'${content}`
  return `"${content.replace(/"/g, '""')}"`
}

const ZONE_LABELS: EvidenceZone[] = ['前态', '现状', '仍缺方位']

/**
 * 导出取件单实际采用的图片证据。
 * 前态、现状、仍缺方位在同一份 CSV 中用「证据分区」列严格分开，
 * 养护组带去现场核范围时不会把损伤前照片误读成现状。
 */
export function exportEvidencePackage(
  requestNo: string,
): { filename: string; content: string } {
  const assessment = assessEvidenceRequest(requestNo)
  const header = [
    '证据分区', '影像ID', '树木编号', '拍摄方位', '拍摄角度', '方位完整性',
    '原始拍摄时刻', '采用拍摄时刻', '更正编号', '更正时点', '是否采纳',
    '文件路径', '结论依据',
  ]
  const lines = [
    [`# 取件单 ${requestNo}｜${assessment.treeCode}｜损伤事件 ${assessment.damageAt}`].map(csvCell).join(','),
    [`# 范围签认：${assessment.signoff.effective ? '有效' : '失效'}｜${assessment.signoff.reason}`].map(csvCell).join(','),
    header.map(csvCell).join(','),
  ]

  for (const zone of ZONE_LABELS) {
    for (const item of assessment.zones[zone]) {
      if ('photoId' in item) {
        lines.push(
          [
            zone, item.photoId, item.treeCode, item.bearing, item.angle,
            item.angleComplete ? '完整' : '不完整', item.recordedShotAt, item.shotAt,
            item.correctionId || '—', item.correctionTiming,
            item.adoptable ? '采纳' : '不采纳', item.file, item.reason,
          ].map(csvCell).join(','),
        )
      } else {
        lines.push(
          [
            zone, '—', assessment.treeCode, item.bearing, '—', '—', '—', '—',
            '—', '—', '不采纳', '（无原件）', item.reason,
          ].map(csvCell).join(','),
        )
      }
    }
  }

  lines.push(
    [`# 小计｜前态 ${assessment.summary.preStateCount} 张｜现状 ${assessment.summary.currentCount} 张（实际采纳 ${assessment.summary.adoptedFileCount} 张）｜仍缺方位 ${assessment.summary.missingCount} 项`].map(csvCell).join(','),
  )
  return { filename: `evidence-package-${requestNo}.csv`, content: `﻿${lines.join('\n')}` }
}

/** 仅导出实际采纳（现状分区）的图片文件清单，便于打包拷给养护组。 */
export function exportAdoptedFiles(requestNo: string): { filename: string; content: string } {
  const assessment = assessEvidenceRequest(requestNo)
  const adopted = assessment.photos.filter((photo) => photo.adoptable)
  const header = ['影像ID', '树木编号', '拍摄方位', '拍摄时刻', '文件路径', '结论依据']
  const lines = [header.map(csvCell).join(',')]
  for (const photo of adopted) {
    lines.push(
      [photo.photoId, photo.treeCode, photo.bearing, photo.shotAt, photo.file, photo.reason].map(csvCell).join(','),
    )
  }
  if (!adopted.length) {
    lines.push(['—', assessment.treeCode, '—', '—', '（本轮无符合时点与角度的现状图证）', '见完整证据包的仍缺方位分区'].map(csvCell).join(','))
  }
  return { filename: `adopted-files-${requestNo}.csv`, content: `﻿${lines.join('\n')}` }
}
