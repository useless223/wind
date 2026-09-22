# 风电智慧养护云平台 · 演示原型

对标「智能公路管理系统 · 智慧养护云平台」的风电场版本，包含两部分：

1. **管理端主框架**（`/`）——浅色主题，左侧菜单 + 顶栏 + tabs + 内容区
2. **3D 驾驶舱**（`/cockpit`）——深色大屏，从管理端菜单「驾驶舱 ↗」新窗口打开

演示数据为**真实参数驱动的离线仿真数据集**（`src/mock/*.js`）：真实机型功率曲线 + Weibull 风速分布 + AR(1) 时序自相关 + 行业缺陷分布，全部确定性生成（同一天多次打开结果一致，按日期滚动）。**数据为演示数据，非现场实测。**

## 运行

```bash
npm install
npm run dev        # 前端 dev server，默认 http://localhost:7100
npm run dev:api    # 可选：零依赖 Node 鉴权服务，默认 http://localhost:7101
npm run build      # 生产构建到 dist/
npm start          # 生产模式（Node 托管 dist + 鉴权 API）
```

部署 / 生产运行时需要注入登录凭据，见 `.env.example`：

```bash
cp .env.example .env   # 填入 ADMIN_PASSWORD 与 AUTH_SECRET（openssl rand -hex 32）
```

`docker-compose.yml` 已用 `${ADMIN_PASSWORD:?}` 强制要求注入——不设置会直接启动失败，不会静默退回代码里的公开默认口令。

管理端任意分辨率可用；驾驶舱按 1920×1080 基准整体等比缩放，建议 1920×1080 全屏。

## 路由与模块

| 路由 | 模块 | 状态 |
|---|---|---|
| `/login` | 登录 | ✅ |
| `/home` | 分析页 · 数据看板 | ✅ |
| `/cockpit` | 3D 驾驶舱 | ✅ |
| `/iot/turbines` | 机组物联 · 机组台账 | ✅ |
| `/iot/status` | 机组物联 · 机组实时状态 | ✅ |
| `/iot/scada` | 机组物联 · SCADA 遥测 | ✅ |
| `/iot/devices` | 机组物联 · 无人机设备 | ✅ |
| `/iot/tracks` | 机组物联 · 设备轨迹 | ✅ |
| `/iot/vehicles` | 机组物联 · 车辆信息 | ✅ |
| `/diz/images` | 缺陷管理 · 巡检影像 | ✅ |
| `/diz/audit` | 缺陷管理 · 数据审核 | ✅ |
| `/diz/events` | 缺陷管理 · 缺陷事件 | ✅ |
| `/diz/rules` | 缺陷管理 · 缺陷规则 | ✅ |
| `/diz/merge` | 缺陷管理 · 合并管理 | ✅ |
| `/biz/orders` | 检修作业 · 工单列表 | ✅ |
| `/biz/remind` | 检修作业 · 工单催办 | ✅ |
| `/check/plans` | 巡检管理 · 巡检计划 | ✅ |
| `/check/tasks` | 巡检管理 · 巡检任务 | ✅ |
| `/check/schedules` | 巡检管理 · 巡检排班 | ✅ |
| `/ana/patrol` | 决策分析 · 巡检统计报告 | ✅ |
| `/ana/health` | 决策分析 · 机组健康度报告 | ✅ |
| `/ana/report` | 决策分析 · 统计报表 | ✅ |
| `/gis/farms` | 场站空间 · 风场信息 | ✅ |
| `/gis/fence` | 场站空间 · 电子围栏 | ✅ |
| `/gis/points` | 场站空间 · 定点坐标 | ✅ |
| `/sys/users` | 系统管理 · 用户管理 | ✅ |
| `/sys/roles` | 系统管理 · 角色管理 | ✅ |
| `/sys/depts` | 系统管理 · 部门管理 | ✅ |
| `/sys/notices` | 系统管理 · 通知公告 | ✅ |

余下未列路径统一落到 `PlaceholderView`。

## 演示数据集（`src/mock/`）

| 文件 | 内容 |
|---|---|
| `rng.js` | 确定性伪随机（mulberry32）、Weibull 采样、日期工具（TODAY 按当天滚动） |
| `farm.js` | 6 个张北坝上风场、7 种真实国产机型参数、164 台机组台账（797.25 MW） |
| `scada.js` | 机型功率曲线（切入 3 / 额定 10.5~11.5 / 切出 25 m/s）、单机快照、AR(1) 时序、风速直方图 |
| `patrol.js` | 无人机/机场/班组、4 类航线模板、月度+季度计划、近 30 天架次、任务、排班 |
| `defect.js` | 14 条缺陷规则（分级阈值 + AI 模型 + 处理时限）、影像台账（含 AI 检出与人工复核通过率）、缺陷事件、同机位收敛合并 |
| `order.js` | 缺陷转工单（危急 100% / 严重 70% / 一般 8%）+ 计划性检修、7 道工序、催办与逾期 |
| `iot.js` | 物联设备台账、物联网卡、车辆 + 车辆日志、飞行轨迹航点、心跳 |
| `gis.js` | 风场围栏多边形、禁飞区、定点坐标（升压站/测风塔/道路入口等） |
| `analysis.js` | 机组健康度评分（缺陷扣分 + 遥测扣分 + 可用率系数）、月度报表、巡检统计 |
| `sys.js` | 部门树、角色权限矩阵、用户、通知公告 |
| `data.js` | BI 聚合层，统一对外导出（后端替换点集中在此） |

数据量级：164 台机组 / 11,489 张影像 / 1,557 个缺陷事件 / 548 张工单 / 近 30 天 389 架次。

## 已实现要点

### 管理端

- **业务闭环贯通**：巡检影像 → AI 检出 → 人工复核（审核页支持确认/驳回写操作）→ 缺陷事件（转工单写操作）→ 同机位同部件合并 → 工单派单/验收/催办 → 巡检计划/任务/排班
- **机组物联**：实时状态卡片墙（按时间桶刷新）、SCADA 风场功率曲线 + 风速直方图 + 测点表、无人机/机场/机器人/测风塔台账 + 物联网卡、飞行轨迹回放（SVG 平面图 + 航点表）、车辆台账 + 行驶日志
- **决策分析**：巡检统计报告（架次/影像/检出/闭环/覆盖率多维）、机组健康度报告（评分分档 + 场站/厂商排名 + 评分因子）、统计报表（风场维度汇总 + 合计行）
- **场站空间**：风场信息（经纬度范围 + 机型构成 + 容量）、电子围栏（多边形顶点表 + 禁飞区）、定点坐标（分类 + 坐标表）
- **系统管理**：用户、角色（权限矩阵）、部门（三级树 + 人数）、通知公告

### 3D 驾驶舱（重点）

- **3D 场景**：three.js 程序化风机（按真实机型比例）、叶片随风速旋转、状态光环/光柱 shader/顶部辉光、发光网格地面 + 扫描扩散环、场区边界线、升压站 + 飞线流动光点、CSS2D 机位标签；**严重/危急缺陷机位带外扩呼吸警示环**
- **场站切换**：左下 6 个场站芯片，切换即重建机组阵列 + 边界 + 航线 + 相机复位（含标签 DOM 彻底回收，无泄漏）
- **全量可点击下钻**（不再只是可转的 3D 图）：
  - 顶部 4 张统计卡 → 影像/覆盖/缺陷/工单明细层
  - 左侧：数据流转漏斗 3 段 → 影像层 / AI 检出台账 / 确认事件层；巡检覆盖排行 → 机位覆盖明细；缺陷发展趋势（ECharts）点数据点 → 当日缺陷清单；场站巡检详情 6 格 → 对应明细
  - 右侧：缺陷事件排行、部件构成环图、工单统计柱图、重点事件滚动条 → 各自明细
  - **3D 机位点击** → 相机推进 + 机位档案（实时遥测 + 24h 遥测曲线 + 评分影响因子 + 机组档案 + 在办缺陷）
  - 明细层内点击任意行继续下钻：影像 → 影像档案 / 缺陷事件详情；机位 → 该机位缺陷明细；工单 → 工单详情；缺陷 ↔ 工单互跳
  - 栈式导航（可逐层返回）+ 每层底部「在管理端打开该模块 ↗」**深链跳转**，带筛选参数（如 `/iot/turbines?turbine=ZB1-F08`）
- **三种模式**：全局概览 / 智慧巡检（航线 + 巡航无人机）/ 云巡检（心跳表 + 叶片实时画面 AI 标注）

## 截图

| 文件 | 内容 |
|---|---|
| `docs/screenshots/01-驾驶舱-全局概览.png` | 驾驶舱全局概览（3D 场区 + 8 面板） |
| `docs/screenshots/02-驾驶舱-下钻-影像明细层.png` | 点漏斗「巡检影像」→ 大屏内明细浮层（统计条 + 筛选 chip + 分页表） |
| `docs/screenshots/03-驾驶舱-下钻-影像档案.png` | 明细内点行 → 单张影像档案（检测框 + 14 项字段） |
| `docs/screenshots/04-驾驶舱-3D机位-机组档案.png` | 点 3D 风机 → 机组档案（遥测曲线 + 评分因子 + 缺陷 + 关联工单） |
| `docs/screenshots/05-驾驶舱-场站切换.png` | 场站切换（重建阵列 + 边界 + 相机复位） |
| `docs/screenshots/06-驾驶舱-云巡检模式.png` | 云巡检模式（心跳表 + 叶片实时画面 AI 标注） |
| `docs/screenshots/07~10-管理端-*.png` | 机组实时状态 / 数据审核 / 工单列表 / 机组健康度报告 |

## 代码结构

```
src/
├─ App.vue                   router-view + 全局样式（含 CSS2D 标签样式）
├─ main.js                   vue-router 全部路由 + 登录守卫
├─ styles/app.css            管理端共用样式（filters/btn/stat-grid/kv 等）
├─ mock/*.js                 仿真数据集（见上表）
├─ components/               通用组件
│  ├─ AppCard.vue            卡片
│  ├─ AppDrawer.vue          抽屉（light / dark 双主题）
│  ├─ DataTable.vue          表格（分页 / 行点击 / 双主题）
│  ├─ LevelTag.vue           缺陷等级标签
│  ├─ DefectThumb.vue        SVG 航拍模拟图（叶片/塔筒/机舱/基础 + 检测框）
│  ├─ DefectDetail.vue       缺陷详情（支撑驾驶舱与事件页共用）
│  ├─ OrderDetail.vue        工单详情（工序流水）
│  └─ TurbineProfile.vue     机位档案（遥测曲线 + 因子 + 缺陷）
├─ layout/AdminLayout.vue    管理端主框架（侧边栏含待办角标）
├─ views/
│  ├─ HomeView.vue           分析页 · 数据看板
│  ├─ TurbineListView.vue    机组台账
│  ├─ ImageWallView.vue      巡检影像卡片墙
│  ├─ PlaceholderView.vue    未列路径兜底页
│  ├─ CockpitPage.vue        驾驶舱 1920×1080 缩放壳
│  ├─ iot/                   Realtime / Scada / Device / Track / Vehicle
│  ├─ defect/                EventList / Audit / Rule / Merge
│  ├─ biz/                   OrderList / Remind
│  ├─ check/                 Plan / Task / Schedule
│  ├─ ana/                   PatrolReport / HealthReport / StatReport
│  ├─ gis/                   Farm / Fence / Point
│  └─ sys/                   User / Role / Dept / Notice
├─ three/WindFarmScene.js    3D 场景类（建模/光柱 shader/飞线/拾取/场站切换/标签回收）
└─ screen/
   ├─ Cockpit.vue            驾驶舱主布局 + 下钻栈 + 场站切换
   ├─ DrillLayer.vue         大屏内下钻浮层（栈式，含 9 种明细层）
   ├─ Panel.vue              科技感面板壳（可下钻态）
   ├─ Chart.vue              ECharts 封装（含 chart-click）
   ├─ LeftPanels.vue / RightPanels.vue   两侧 BI 面板
   └─ CloudPatrol.vue        云巡检模式
```

## 后续接入真实后端的替换点

| 位置 | 替换内容 |
|---|---|
| `src/mock/data.js` 及各 mock 模块 | 改为 `POST /bi/...` 接口请求（契约见 `docs/风电智慧养护系统-设计方案与开发清单.md` 3.4 节） |
| `sceneTurbinesOf()` | 改为风场机位台账接口（经纬度 → 场景坐标） |
| 机组状态四色 | 由 SCADA 心跳实时驱动（SSE 推送） |
| 程序化风机 | 可替换为 glb 精模（GLTFLoader + DracoLoader） |
| 各页写操作（派单/验收/确认/驳回） | 改为真实接口，当前为前端内存态 |
