<template>
  <section class="page evidence-kit">
    <header class="page-head">
      <div>
        <h2>影像证据取件</h2>
        <p class="page-desc">
          打开原取件单复看下载的原件；按「树 + 拍摄方位」查原件，并依据时点与角度把图证分入
          <strong>前态 / 现状 / 仍缺方位</strong>，只导出符合时点、角度且签认有效的现状图证。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn" type="button" data-testid="refresh" @click="reload">重新评估</button>
      </div>
    </header>

    <form class="filter-bar" @submit.prevent="selectRequest">
      <label class="filter-item">
        <span>取件单</span>
        <select v-model="selectedNo" data-testid="request-select">
          <option v-for="item in options" :key="item.requestNo" :value="item.requestNo">
            {{ item.requestNo }}｜{{ item.treeCode }}
          </option>
        </select>
      </label>
      <button class="btn primary" type="submit" data-testid="open-request">打开取件单</button>
    </form>

    <template v-if="assessment">
      <!-- 取件单与签认效力 -->
      <article class="kit-card">
        <h3>取件单 {{ assessment.requestNo }}</h3>
        <dl class="kit-grid">
          <div><dt>树木编号</dt><dd>{{ assessment.treeCode }}</dd></div>
          <div><dt>关联破坏事件</dt><dd>{{ assessment.damageEventId }}</dd></div>
          <div><dt>损伤事件时点</dt><dd>{{ assessment.damageAt }}</dd></div>
          <div><dt>取件方位</dt><dd>{{ assessment.requestedBearings.join('、') }}</dd></div>
          <div><dt>签收时间</dt><dd>{{ assessment.signoff.signedAt || '未签收' }}</dd></div>
          <div><dt>签收人</dt><dd>{{ assessment.signoff.signer || '—' }}</dd></div>
        </dl>
        <p class="signoff" :class="{ invalid: !assessment.signoff.effective }" data-testid="signoff">
          <strong>范围签认：{{ assessment.signoff.effective ? '有效' : '失效' }}</strong>
          <span v-if="assessment.signoff.invalidatedBearings.length">
            （失效方位：{{ assessment.signoff.invalidatedBearings.join('、') }}）
          </span>
          —— {{ assessment.signoff.reason }}
        </p>
        <details class="download-list">
          <summary>原取件单下载的原件（{{ assessment.downloadedFiles.length }} 个文件，可复看）</summary>
          <ul>
            <li v-for="file in assessment.downloadedFiles" :key="file">{{ file }}</li>
          </ul>
        </details>
      </article>

      <!-- 三分区证据 -->
      <div class="zone-row">
        <article v-for="zone in zoneOrder" :key="zone" class="zone-card" :data-zone="zone" :data-testid="`zone-${zone}`">
          <header class="zone-head">
            <h3>{{ zone }}</h3>
            <span class="zone-count">{{ assessment.zones[zone].length }}</span>
          </header>
          <p v-if="!assessment.zones[zone].length" class="zone-empty">本分区无条目</p>
          <ul v-else class="zone-list">
            <li v-for="(item, index) in assessment.zones[zone]" :key="index" class="zone-item">
              <template v-if="'photoId' in item">
                <div class="zone-title">
                  <span class="bearing-tag">{{ item.bearing }}</span>
                  <span>{{ item.file }}</span>
                </div>
                <small>
                  影像#{{ item.photoId }}｜角度：{{ item.angleComplete ? '完整' : '不完整' }}
                  ｜原时刻：{{ item.recordedShotAt }} → 采用时刻：{{ item.shotAt }}
                  <template v-if="item.correctionId">｜{{ item.correctionId }}（{{ item.correctionTiming }}）</template>
                </small>
                <p class="zone-reason">{{ item.reason }}</p>
              </template>
              <template v-else>
                <div class="zone-title">
                  <span class="bearing-tag">{{ item.bearing }}</span>
                  <span class="missing-tag">缺原件</span>
                </div>
                <p class="zone-reason">{{ item.reason }}</p>
              </template>
            </li>
          </ul>
        </article>
      </div>

      <footer class="kit-summary" data-testid="summary">
        前态 {{ assessment.summary.preStateCount }} 张 ｜ 现状
        {{ assessment.summary.currentCount }} 张（实际采纳
        {{ assessment.summary.adoptedFileCount }} 张）｜ 仍缺方位
        {{ assessment.summary.missingCount }} 项
      </footer>

      <div class="page-actions kit-actions">
        <button class="btn primary" type="button" data-testid="export-package" @click="exportPackage">
          导出完整证据包（三分区）
        </button>
        <button class="btn" type="button" data-testid="export-adopted" @click="exportAdopted">
          导出实际采用图片清单
        </button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { downloadEvidenceCsv } from '@/api/local-service'
import {
  assessAllRequests,
  assessEvidenceRequest,
  exportAdoptedFiles,
  exportEvidencePackage,
} from '@/business'
import type { EvidenceAssessment, EvidenceZone } from '@/business'

const zoneOrder: EvidenceZone[] = ['前态', '现状', '仍缺方位']
const options = ref<EvidenceAssessment[]>([])
const selectedNo = ref('')
const assessment = ref<EvidenceAssessment | null>(null)
const errorMessage = ref('')

function reload() {
  options.value = assessAllRequests()
  if (!selectedNo.value && options.value.length) {
    selectedNo.value = options.value[0].requestNo
  }
  if (selectedNo.value) {
    selectRequest()
  }
}

function selectRequest() {
  errorMessage.value = ''
  if (!selectedNo.value) {
    assessment.value = null
    return
  }
  try {
    assessment.value = assessEvidenceRequest(selectedNo.value)
  } catch (error) {
    assessment.value = null
    errorMessage.value = error instanceof Error ? error.message : '取件单评估失败'
  }
}

function exportPackage() {
  if (!selectedNo.value) return
  downloadEvidenceCsv(exportEvidencePackage(selectedNo.value))
}

function exportAdopted() {
  if (!selectedNo.value) return
  downloadEvidenceCsv(exportAdoptedFiles(selectedNo.value))
}

onMounted(reload)
</script>

<style scoped>
.kit-card,
.zone-card {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px 16px;
  margin-bottom: 14px;
}
.kit-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin: 0 0 12px;
}
.kit-grid dt {
  font-size: 12px;
  color: var(--muted);
}
.kit-grid dd {
  margin: 2px 0 0;
  font-size: 13px;
}
.signoff {
  font-size: 13px;
  padding: 10px 12px;
  border-radius: 6px;
  background: #ecfdf3;
  color: #027a48;
  margin: 0 0 10px;
}
.signoff.invalid {
  background: #fef3f2;
  color: #b42318;
}
.download-list summary {
  cursor: pointer;
  font-size: 13px;
  color: var(--brand);
}
.download-list ul {
  margin: 8px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--muted);
}
.zone-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}
.zone-card {
  margin-bottom: 0;
  border-top: 4px solid #94a3b8;
}
.zone-card[data-zone='前态'] {
  border-top-color: #f59e0b;
}
.zone-card[data-zone='现状'] {
  border-top-color: #22c55e;
}
.zone-card[data-zone='仍缺方位'] {
  border-top-color: #ef4444;
}
.zone-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.zone-head h3 {
  margin: 0;
  font-size: 15px;
}
.zone-count {
  background: #f1f5f9;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 12px;
}
.zone-empty {
  color: var(--muted);
  font-size: 12px;
}
.zone-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.zone-item {
  border: 1px solid #eef2f6;
  border-radius: 6px;
  padding: 8px 10px;
}
.zone-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  word-break: break-all;
}
.bearing-tag {
  background: #e0ecff;
  color: #1f6feb;
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 12px;
  white-space: nowrap;
}
.missing-tag {
  color: #b42318;
  font-size: 12px;
}
.zone-item small {
  display: block;
  color: var(--muted);
  font-size: 11px;
  margin-top: 4px;
}
.zone-reason {
  font-size: 12px;
  margin: 6px 0 0;
  color: #334155;
}
.kit-summary {
  background: #f8fafc;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 10px 12px;
  font-size: 13px;
  margin-bottom: 12px;
}
.kit-actions {
  gap: 10px;
}
@media (max-width: 900px) {
  .zone-row,
  .kit-grid {
    grid-template-columns: 1fr;
  }
}
</style>
