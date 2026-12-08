import { describe, it, expect } from 'vitest'

import {
  assessEvidenceRequest,
  assessAllRequests,
  evaluateSignoff,
  classifyCorrectionTiming,
  findOriginalPhotos,
  parseBearings,
  parseDownloadList,
  exportEvidencePackage,
  exportAdoptedFiles,
} from '@/business/evidence-kit'

describe('拍摄时刻更正的时点判定', () => {
  it('区分签收前更正与签收后更正', () => {
    expect(classifyCorrectionTiming('2026-12-04 10:00', '2026-12-04 16:00')).toBe('签收前更正')
    expect(classifyCorrectionTiming('2026-12-06 11:00', '2026-12-04 16:00')).toBe('签收后更正')
    // 同一时刻视为签收后，保守处理
    expect(classifyCorrectionTiming('2026-12-04 16:00', '2026-12-04 16:00')).toBe('签收后更正')
    // 未签收时不提前放行
    expect(classifyCorrectionTiming('2026-12-04 10:00', '')).toBe('签收后更正')
    expect(classifyCorrectionTiming('', '2026-12-04 16:00')).toBe('无更正')
  })
})

describe('范围签认效力', () => {
  it('树15取件单：北侧签收后更正，原范围签认对北侧失效', () => {
    const result = evaluateSignoff('RQ-2026-015', ['北侧', '南侧'], '2026-12-04 16:00')
    expect(result.effective).toBe(false)
    expect(result.invalidatedBearings).toContain('北侧')
    expect(result.invalidatedBearings).not.toContain('南侧')
  })

  it('树16取件单：更正在签收前，范围签认仍然有效', () => {
    const result = evaluateSignoff('RQ-2026-016', ['东侧'], '2026-11-30 16:00')
    expect(result.effective).toBe(true)
    expect(result.invalidatedBearings).toHaveLength(0)
  })

  it('未签收的取件单签认不生效', () => {
    const result = evaluateSignoff('RQ-2026-015', ['北侧'], '')
    expect(result.effective).toBe(false)
  })
})

describe('按树与拍摄方位调取原件', () => {
  it('只返回下载清单内、树与方位都匹配的原件', () => {
    const north = findOriginalPhotos('TREE-015', '北侧', [
      'photos/TREE015_N_20261201_501.jpg',
      'photos/TREE015_N_20261205_502.jpg',
      'photos/TREE015_S_20261202_503.jpg',
    ])
    expect(north.map((r) => Number(r.id)).sort()).toEqual([501, 502])

    // 不在下载清单里的影像不会被翻出来
    const filtered = findOriginalPhotos('TREE-015', '北侧', ['photos/not-downloaded.jpg'])
    expect(filtered).toHaveLength(0)
  })
})

describe('树15取件单三分区评估', () => {
  const assessment = assessEvidenceRequest('RQ-2026-015')

  it('锚定损伤事件时点', () => {
    expect(assessment.treeCode).toBe('TREE-015')
    expect(assessment.damageAt).toBe('2026-11-28')
    expect(assessment.requestedBearings).toEqual(['北侧', '南侧'])
  })

  it('更正后的北侧原件只能证明损伤前状态，归入前态', () => {
    const pre = assessment.zones['前态']
    expect(pre).toHaveLength(1)
    const photo = pre[0]
    expect('photoId' in photo && photo.photoId).toBe(501)
    if ('photoId' in photo) {
      expect(photo.shotAt).toBe('2026-11-20 10:00')
      // 审计轨迹保留更正前的原始时刻，而非影像当前登记值
      expect(photo.recordedShotAt).toBe('2026-12-03 14:00')
      expect(photo.timing).toBe('损伤前')
      expect(photo.zone).toBe('前态')
      expect(photo.adoptable).toBe(false)
      expect(photo.correctionId).toBe('PC-2026-001')
      expect(photo.correctionTiming).toBe('签收后更正')
    }
  })

  it('局部补照角度不完整，即使时点符合也列为仍缺方位', () => {
    const incomplete = assessment.photos.find((p) => p.photoId === 502)
    expect(incomplete).toBeDefined()
    expect(incomplete?.angleComplete).toBe(false)
    expect(incomplete?.zone).toBe('仍缺方位')
    expect(incomplete?.adoptable).toBe(false)
  })

  it('南侧完整方位照采纳为现状', () => {
    const current = assessment.zones['现状']
    expect(current).toHaveLength(1)
    const photo = current[0]
    expect('photoId' in photo && photo.photoId).toBe(503)
    if ('photoId' in photo) {
      expect(photo.timing).toBe('损伤后')
      expect(photo.adoptable).toBe(true)
    }
  })

  it('仍缺方位清单点出北侧缺口', () => {
    const missingBearings = assessment.missing.map((m) => m.bearing)
    expect(missingBearings).toContain('北侧')
    expect(missingBearings).not.toContain('南侧')
  })

  it('前态、现状、缺失三类计数分开', () => {
    expect(assessment.summary).toEqual({
      preStateCount: 1,
      currentCount: 1,
      missingCount: 1,
      adoptedFileCount: 1,
    })
  })
})

describe('树16对照组：签收前更正可作现状', () => {
  const assessment = assessEvidenceRequest('RQ-2026-016')

  it('更正早于签收，影像采纳为现状', () => {
    expect(assessment.signoff.effective).toBe(true)
    const photo = assessment.photos[0]
    expect(photo.photoId).toBe(601)
    expect(photo.correctionTiming).toBe('签收前更正')
    expect(photo.zone).toBe('现状')
    expect(photo.adoptable).toBe(true)
    expect(assessment.summary.adoptedFileCount).toBe(1)
  })
})

describe('证据导出', () => {
  it('完整证据包把前态、现状、仍缺方位分区写出', () => {
    const { filename, content } = exportEvidencePackage('RQ-2026-015')
    expect(filename).toBe('evidence-package-RQ-2026-015.csv')
    expect(content).toContain('前态')
    expect(content).toContain('现状')
    expect(content).toContain('仍缺方位')
    // 前态原件与采纳的现状原件都在
    expect(content).toContain('photos/TREE015_N_20261201_501.jpg')
    expect(content).toContain('photos/TREE015_S_20261202_503.jpg')
    // 失效说明进入签认头
    expect(content).toContain('失效')
  })

  it('采纳清单只导出实际采用的现状图片', () => {
    const { content } = exportAdoptedFiles('RQ-2026-015')
    expect(content).toContain('photos/TREE015_S_20261202_503.jpg')
    expect(content).not.toContain('TREE015_N_20261201_501')
    expect(content).not.toContain('TREE015_N_20261205_502')
  })

  it('汇总全部取件单', () => {
    const all = assessAllRequests()
    const nos = all.map((a) => a.requestNo)
    expect(nos).toContain('RQ-2026-015')
    expect(nos).toContain('RQ-2026-016')
  })
})

describe('字段解析', () => {
  it('解析多方位与下载清单', () => {
    expect(parseBearings('北侧、南侧，东侧')).toEqual(['北侧', '南侧', '东侧'])
    expect(parseDownloadList('a.jpg;b.jpg；c.jpg')).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
  })
})
