# 古树名木巡查记录助手

巡查员在野外记录古树的生长数据、病虫害与养护措施，支持离线录入与数据导出。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 树木档案 | `tree` | 古树 | 树种、树龄、树高 |
| 生长监测 | `growth` | 生长数据 | 树木编号、测量日期、树高 |
| 病虫害记录 | `pest` | 病虫害 | 树木编号、发现日期、病虫害种类 |
| 防治措施 | `control` | 防治记录 | 病虫害编号、防治方法、用药名称 |
| 土壤检测 | `soil` | 土壤数据 | 树木编号、检测日期、pH值 |
| 养护记录 | `maintain` | 养护日志 | 树木编号、养护日期、养护内容 |
| 巡查路线 | `route` | 巡查路线 | 路线编号、路线名称、途经树木 |
| 巡查记录 | `patrol` | 巡查日志 | 路线编号、巡查日期、巡查员 |
| 破坏事件 | `damage` | 破坏记录 | 树木编号、事件日期、破坏类型 |
| 复壮工程 | `restore` | 复壮方案 | 树木编号、方案日期、复壮措施 |
| 标识牌管理 | `signboard` | 标识牌 | 树木编号、牌面内容、安装日期 |
| 影像档案 | `photo` | 影像记录 | 树木编号、拍摄日期、影像类型 |
| 围栏管理 | `fence` | 保护围栏 | 树木编号、围栏类型、安装日期 |
| 风险评估 | `hazard` | 风险评估 | 树木编号、评估日期、风险类别 |
| 苗木繁育 | `seedling` | 繁育记录 | 母树编号、繁育方式、繁育数量 |
| 离线草稿 | `draft` | 草稿 | 路线编号、创建时间、记录内容 |
| 专家会诊 | `expert` | 会诊记录 | 树木编号、会诊日期、参与专家 |
| 认养记录 | `donation` | 认养登记 | 树木编号、认养单位、认养人 |
| 环境记录 | `env_data` | 环境数据 | 记录日期、温度、降水情况 |
| 导出报告 | `export` | 巡查报告 | 报告名称、报告周期、生成日期 |
| 证据取件单 | `evidence_request` | 取件单 | 树木编号、取件方位、原件下载清单、签收时间 |
| 拍摄时刻更正台账 | `photo_correction` | 时刻更正 | 影像ID、原拍摄时刻、更正后时刻、更正操作时间 |
| 离线破坏报告 | `damage_report` | 离线报告 | 树木编号、圈定方位、圈定范围说明 |
| 影像证据包 | `evidence_package` | 证据包 | 证据分区（前态/现状/仍缺方位）、采纳结论 |

## 影像证据取件

手机补录日期的受损树照片，更正拍摄时刻后原件往往只能证明损伤前状态，翻原影像档时容易把
「修正前的照片」当成现状。影像证据取件流程（侧边栏「影像证据取件」，路由 `/evidence-kit`）在保留
**按树 + 拍摄方位查原件** 习惯的前提下，用两条硬规则给图证分区：

- **时点规则**：拍摄时刻以更正后的时刻为准；晚于损伤事件才可能作「现状」，否则归入「前态」。
- **角度规则**：方位完整性为「完整」才可作现状图证；局部补照角度不全的列为「仍缺方位」。
- **范围签认效力**：取件单签收之后才发生的拍摄时刻更正，签收依据的时刻已被改写，原范围签认对该
  方位失效（按方位判定，不牵连其他方位）；签收前完成的更正，签认仍有效。

核心计算在 `frontend/src/business/evidence-kit.ts`：`assessEvidenceRequest(取件单编号)` 产出
前态 / 现状 / 仍缺方位三分区结论，`exportEvidencePackage` 导出带分区与签认说明的完整证据包，
`exportAdoptedFiles` 只导出实际采纳的现状图片清单。养护组带去现场核范围时，前态、现状和仍缺的方位
在同一份 CSV 里严格分开。对应测试见 `frontend/src/__tests__/evidence-kit.test.ts`。

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `ancient-tree-patrol:entries` 这一项，或调用 `resetModule(模块)`。

## 工作台使用

移动入口 /desk/index.html。使用 HTTPS 或 localhost 首次在线打开。草稿存于 localStorage，确认的日志存于 IndexedDB。支持定位、离线重开及 JSON 导出，数据按设备及站点保留。
