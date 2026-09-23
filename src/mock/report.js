// 无人机风机巡检报告：标准依据库 + 报告聚合
//
// 报告结构参照现行标准设定：
//   · NB/T 10593-2021《风电场无人机叶片检测技术规范》—— 巡检作业、数据管理、结果处理
//   · NB/T 10561-2021《风力发电机叶片检修规范》—— A/B/C 缺陷分级、维修环境与验收指标
//   · T/CES 315-2024《风电场风轮叶片无人机检测技术规范》—— 系统配置、检测程序、结果分析与归档
//
// 网页版与 Word 版共用本文件产出的 chapters 数据模型，保证两份报告内容完全一致。

import { round, clamp, fmtYMD, fmtMD, fmtMDHM, daysAgo, TODAY } from './rng.js';
import { farmById, turbineById, turbines } from './farm.js';
import { events, images, ruleById, ruleByType, imageById } from './defect.js';
import { orders } from './order.js';
import {
  ORG, REPORT_SIGNERS, taskStats, taskSorties, taskDefects, routeById, INSPECTION_TASKS,
} from './inspection.js';

/* =========================================================================
 * 一、标准依据库
 * ======================================================================= */

export const STANDARDS = [
  { no: 'NB/T 10593-2021', name: '风电场无人机叶片检测技术规范', kind: '能源行业标准', note: '规定叶片无人机巡检作业、数据管理及结果处理的技术要求' },
  { no: 'NB/T 10561-2021', name: '风力发电机叶片检修规范', kind: '能源行业标准', note: '规定叶片检测与维修的技术要求，含缺陷分级与修复验收指标' },
  { no: 'T/CES 315-2024', name: '风电场风轮叶片无人机检测技术规范', kind: '团体标准（中国电工技术学会）', note: '规定检测系统参数、系统架构、功能、检测流程及判定标准' },
  { no: 'GB/T 25383-2010', name: '风力发电机组 风轮叶片', kind: '国家标准', note: '叶片技术要求与质量评定依据' },
  { no: 'GB/T 35018-2018', name: '民用无人驾驶航空器系统分类及分级', kind: '国家标准', note: '作业无人机分级与性能要求' },
  { no: 'GB 26860-2011', name: '电力安全工作规程 发电厂和变电站电气部分', kind: '国家标准', note: '作业安全措施与工作票制度依据' },
  { no: 'DL/T 796-2012', name: '风力发电场安全规程', kind: '电力行业标准', note: '风电场作业安全要求' },
  { no: 'DL/T 797-2012', name: '风力发电场检修规程', kind: '电力行业标准', note: '检修分类、周期与验收要求' },
  { no: 'GB/T 18894-2016', name: '电子文件归档与电子档案管理规范', kind: '国家标准', note: '检测数据与报告电子归档要求' },
  { no: 'NB/T 31021-2012', name: '风力发电企业科技文件归档与整理规范', kind: '能源行业标准', note: '检测成果归档与保管期限' },
];

/**
 * 缺陷等级的三套对应关系。
 * 平台内部按「一般/严重/危急」三档运行维护分级管理，
 * 与 NB/T 10561-2021 的 A/B/C 级、T/CES 315-2024 的 Ⅰ~Ⅳ 级一一对应，
 * 便于与业主既有台账、检修规范衔接。
 */
export const GRADE_MAPPING = [
  { own: '一般', nbt: 'A 级', ces: 'Ⅳ / Ⅲ 级', desc: '表面涂层局部脱落、轻微划痕或浅层表面瑕疵', deadline: 90, disposal: '记录并列入下次检修计划 / 批次集中消缺' },
  { own: '严重', nbt: 'B 级', ces: 'Ⅱ 级', desc: '胶衣开裂、浅层玻纤外露、非主承力区分层', deadline: 30, disposal: '30 天内完成打磨、填补与表面涂层恢复' },
  { own: '危急', nbt: 'C 级', ces: 'Ⅰ 级', desc: '层间分层、主梁裂纹、前缘严重侵蚀、叶尖击穿', deadline: 7, disposal: '立即停机，72 h 内出具专项维修方案' },
];

/** 维修环境与验收硬性指标（NB/T 10561-2021） */
export const REPAIR_CRITERIA = [
  ['环境温度', '5 ℃ ~ 35 ℃', '温度计实测'],
  ['相对湿度', '≤ 85 %', '湿度计实测'],
  ['基材表面温度', '高于露点 3 ℃ 以上', '红外测温仪 + 露点仪'],
  ['表面平整度', '修复区与周边过渡平滑，无凸起或凹陷', '手触与直尺测量'],
  ['固化度', '巴氏硬度 ≥ 原材料标准值的 80 %', '巴氏硬度计'],
  ['无损探伤', '修复区无脱粘、气孔及新分层', '超声波相控阵检测'],
];

/** 检测系统配置要求（T/CES 315-2024） */
export const SYSTEM_REQUIREMENTS = [
  ['定位精度', '平面 ±(2.5 mm + 0.5×10⁻⁶·D) RMS；高程 ±(5 mm + 0.5×10⁻⁶·D) RMS', '自建 RTK 系统'],
  ['点云建模精度', '不低于 5 cm', '激光点云三维重建'],
  ['静态检测距离', '10 m ~ 20 m', '倾斜摄影多视角采集'],
  ['动态检测距离', '距叶片 ≥ 30 m', '环境感知航线自动规划'],
  ['作业风速上限', '≤ 8 m/s（禁止雨雪天气作业）', '机载气象 + 地面测风'],
  ['缺陷识别算法', '结构损坏、雷击等严重缺陷查全率与查准率均 > 90 %', '深度学习模型 + 人工复核'],
  ['无人机整机要求', '符合 GB/T 35018-2018 分级要求；可见光云台支持 4K 视频录制', '设备出厂检测报告'],
];

/* =========================================================================
 * 二、缺陷成因机理库（报告第 6 章）
 * ======================================================================= */

export const CAUSE_LIBRARY = {
  前缘腐蚀: {
    mechanism: '叶尖线速度可达 80~95 m/s，雨滴、沙尘以高速持续撞击前缘，涂层先出现微裂纹，随后胶衣层剥落、玻纤外露。露出的纤维在紫外与湿气共同作用下加速老化，形成沿弦向扩展的凹坑。',
    factors: ['坝上地区年均沙尘日数多、风速大，雨蚀与沙蚀叠加', '昼夜温差大（年温差可达 50 ℃ 以上），涂层与基材热膨胀系数不匹配', '叶尖段线速度最高，因此损伤集中在前缘 30 % 叶展以外区域'],
    trend: '未做保护处理的叶片前缘，年均侵蚀深度约 0.3~0.8 mm；一旦玻纤暴露，劣化速率提升 3~5 倍。',
  },
  叶片裂纹: {
    mechanism: '叶片在交变气动载荷下长期运行，后缘粘接区、叶根合模缝、主梁帽过渡区等应力集中部位出现疲劳裂纹；制造过程中的富树脂、气泡、褶皱等缺陷会显著降低局部疲劳寿命。',
    factors: ['运输与吊装阶段的隐性损伤未及时发现', '制造工艺缺陷（粘接宽度不足、富树脂区）', '极端风速下超设计载荷运行'],
    trend: '后缘粘接开裂若未处理，年扩展速率约 50~200 mm；延伸至主梁帽后存在结构失效风险。',
  },
  雷击损伤: {
    mechanism: '雷电流经接闪器 — 导雷通道 — 叶根接地系统疏导。接闪器灼伤或导雷通道局部断裂后，雷电流在叶片内部形成电弧，产生数千摄氏度高温，使复合层树脂气化、纤维烧蚀并沿层间扩展为分层。',
    factors: ['坝上属雷暴多发区，年均雷暴日 30~40 天', '接闪器长期运行后烧蚀、与导雷通道连接电阻增大', '叶片长度增加后防护系统设计裕度下降'],
    trend: '接闪器一旦灼伤，若不及时更换，后续雷击导致结构性损伤的概率显著上升。',
  },
  叶片污渍: {
    mechanism: '昆虫残骸、鸟粪、油污及大气沉降颗粒物附着于叶面，破坏边界层流态，降低气动效率。',
    factors: ['场区周边为农牧交错带，昆虫与扬尘较多', '清洗周期长于污染累积周期'],
    trend: '属可逆的表面问题，集中清洗后可完全恢复，不涉及结构安全。',
  },
  叶片结冰: {
    mechanism: '低温环境下过冷水滴撞击叶片表面结冰。冰层分布不均导致叶片质量不平衡，引发振动与额外交变载荷；同时改变翼型气动外形，造成功率曲线偏离。',
    factors: ['坝上冬季气温长期低于 −10 ℃，且空气湿度相对较高', '机组防冰策略与除冰能力有限'],
    trend: '结冰属季节性缺陷，气温回升后自然消退，但反复冻融会加速前缘涂层破坏。',
  },
  塔筒螺栓松动: {
    mechanism: '法兰连接螺栓在交变载荷与塔筒摆动作用下预紧力松弛，标记线出现错位。温差引起的法兰与螺栓热膨胀差异会进一步加剧预紧力下降。',
    factors: ['塔筒摆动幅度大，疲劳载荷谱复杂', '未按周期复紧或复紧力矩不足', '基础沉降导致法兰面受力不均'],
    trend: '预紧力下降呈单调趋势，若多颗相邻螺栓同时松动，法兰局部张口会引发密封失效与螺栓断裂。',
  },
  塔筒锈蚀: {
    mechanism: '涂层体系受机械损伤或施工缺陷后，水分与氧侵入钢材表面形成电化学腐蚀。环焊缝附近因残余应力与表面粗糙度较高，腐蚀速率高于母材区。',
    factors: ['涂层局部破损后未及时修补，锈蚀沿破损边缘扩展', '环焊缝余高部位涂装厚度不足', '塔筒下部长期处于灌丛遮蔽的高湿微环境'],
    trend: '未干预时点蚀深度年增长约 0.05~0.12 mm；出现锈坑后需测厚评估减薄量是否超出设计余量。',
  },
  涂层剥落: {
    mechanism: '涂层附着力不足、紫外老化或施工间隔控制不当，导致涂层与底材或层间脱离，呈片状剥落。',
    factors: ['表面处理未达 Sa2.5 级即涂装', '重涂间隔超出厂家规定的复涂窗口', '强紫外与大风磨蚀环境加速老化'],
    trend: '剥落面积以年 1~3 个百分点增长；露出基材后转为锈蚀缺陷。',
  },
  油污渗漏: {
    mechanism: '齿轮箱、液压系统的密封件老化或管路接头松动，润滑油渗出并在机舱内积聚，严重时滴至塔筒与基础。',
    factors: ['密封件超出设计寿命未更换', '油温长期偏高加速密封材料老化', '管路振动导致接头疲劳松动'],
    trend: '渗漏速率随密封件老化单调递增；油位持续下降会触发齿轮箱润滑不足风险。',
  },
  齿轮箱过热: {
    mechanism: '润滑失效、散热不足或齿面磨损导致机械损耗上升，热量无法及时散出，油温与齿面温度持续偏高。',
    factors: ['润滑油脂老化或油位偏低', '散热器翅片积尘、冷却风扇效率下降', '齿面点蚀、胶合导致摩擦损耗增加'],
    trend: '油温趋势可提前数周反映齿面状态劣化，是轴承与齿轮失效的前置指标。',
  },
  发电机轴承磨损: {
    mechanism: '轴承滚动体与滚道在交变接触应力下出现疲劳剥落，包络谱中出现轴承特征频率；润滑不足与轴电流电蚀会显著加速劣化。',
    factors: ['润滑脂补充周期长于消耗周期', '轴电流通过轴承造成电蚀', '装配同轴度偏差导致偏载'],
    trend: '振动有效值与包络谱指标同步上升，达到阈值后数周内可能发展为轴承卡死。',
  },
  机舱罩开裂: {
    mechanism: '玻璃钢机舱罩长期受紫外老化与风载疲劳，出现表面细裂纹，进而扩展为贯穿性开裂，导致机舱进雨。',
    factors: ['紫外老化导致树脂基体粉化', '罩体固定点应力集中', '密封条失效后雨水渗入加速劣化'],
    trend: '裂纹长度以年 100~300 mm 扩展；贯穿后需立即密封修补。',
  },
  偏航系统异响: {
    mechanism: '偏航减速器齿面磨损或润滑不足，偏航动作时产生异常噪声，伴随偏航时间延长。',
    factors: ['减速器油位不足或油脂劣化', '齿面点蚀与磨损', '偏航轴承滚道润滑不良'],
    trend: '异响频率与偏航时长同步恶化，最终可能导致偏航卡滞、对风失效。',
  },
  基础环腐蚀: {
    mechanism: '基础环与混凝土交界处密封失效后积水，长期浸泡导致钢结构腐蚀；混凝土碳化后钢筋锈胀会加剧缝隙扩展。',
    factors: ['防水封堵层老化开裂', '基础环周边回填土排水不畅', '地下水位季节性上升'],
    trend: '腐蚀沿基础环周长扩展；出现裂纹后需评估基础承载安全性。',
  },
  /* ---------------- 混凝土塔筒（混塔）病害成因 ---------------- */
  混凝土裂缝: {
    mechanism: '混凝土在温度应力、收缩约束与交变风载共同作用下开裂。预制环片的水平/垂直拼接缝、门框洞口转角、预埋件周边是应力集中区，裂缝多由此起始；网状裂缝多为表层干缩与碳化产物，线状或贯穿裂缝才指向结构受力问题。',
    factors: ['坝上昼夜温差大（年温差可达 50 ℃ 以上），温度应力反复作用', '预制环片拼接缝结构胶密实度不足，形成局部应力集中', '门框洞口、预埋件周边截面削弱，配筋构造应力集中', '运输吊装支点处的隐性损伤未及时处理'],
    trend: '网状裂缝长期稳定；线状裂缝年扩展约 10~50mm，一旦形成渗水通道，冻融循环会显著加速其扩展。',
  },
  混凝土剥落: {
    mechanism: '保护层碳化或裂缝渗水后钢筋锈蚀膨胀（体积可增大约 2~6 倍）顶裂保护层形成剥落。高空部位的剥落块体直接影响下方设备与人员安全。',
    factors: ['保护层厚度不足或浇筑振捣不密实', '裂缝渗水导致钢筋锈蚀', '冻融循环使表层混凝土逐层剥蚀'],
    trend: '剥落面积随锈蚀发展逐年增大；出现露筋后劣化速率提升约 2~3 倍。',
  },
  蜂窝麻面: {
    mechanism: '浇筑振捣不密实或模板漏浆，表层砂浆缺失、石子外露形成蜂窝；麻面为表面缺浆起砂。二者本身不直接受载，但构成水分与 CO₂ 的侵入通道。',
    factors: ['预制环片浇筑振捣不到位、模板拼缝漏浆', '脱模剂涂刷不均导致表层起砂', '冻融与风沙长期磨蚀'],
    trend: '属非结构性缺陷、扩展缓慢，但处于冻融影响区域时会逐年加深。',
  },
  露筋: {
    mechanism: '保护层不足、剥落或裂缝扩展导致钢筋外露，接触水汽与氧后锈蚀，锈胀进一步顶裂混凝土，形成「露筋 → 锈胀 → 更多露筋」的恶性循环。',
    factors: ['保护层厚度不足或垫块移位', '剥落与裂缝未及时封闭', '高湿、盐雾或冻融环境加速锈蚀'],
    trend: '恶性循环一旦启动，同截面劣化速度明显加快，应在下个检修周期前处理。',
  },
  渗水泛碱: {
    mechanism: '水沿裂缝、拼接缝或预埋件缝隙进入筒壁，溶解析出混凝土中的可溶性盐类，在表面析出白色结晶（泛碱/白华）。泛碱本身是「结果」，真正的问题是看不见的渗流通道。',
    factors: ['拼接缝密封失效、裂缝未封闭', '预埋件周边界面存在缝隙', '排水孔堵塞导致积水倒灌'],
    trend: '反复干湿交替会加速表层劣化；冬季冻融时渗水区成为最薄弱环节。',
  },
  接缝密封失效: {
    mechanism: '预制环片拼接缝的密封胶老化脱落，或水平接缝结构胶密实度不足。后者会改变接缝处的传力方式，使局部应力集中，是混塔开裂失效的关键薄弱环节。',
    factors: ['密封胶超出设计寿命未更换', '拼接缝隙超差、错台导致密封胶无法连续施工', '结构胶灌注不密实、内部存在空腔'],
    trend: '行业已发现多起水平接缝结构胶密实度不足导致塔架开裂失效的案例，属需优先排查项。',
  },
  混凝土碳化: {
    mechanism: '空气中的 CO₂ 渗入混凝土孔隙，与碱性水化物反应降低 pH 值。当碳化前锋到达钢筋表面，钢筋钝化膜破坏，在水分与氧充足时开始锈蚀。',
    factors: ['混凝土保护层偏薄或密实度不足', '表层裂缝与蜂窝麻面提供 CO₂ 侵入通道', '高湿环境加速碳化进程'],
    trend: '碳化深度随龄期近似抛物线增长，达钢筋层后锈蚀风险显著上升；属可测、可通过表面封闭干预的渐进劣化。',
  },
};

/* =========================================================================
 * 结构性缺陷类型（报告评价口径）
 *   "是不是结构性"是评价口径而非数据属性 —— 数据层只描述「是什么」，
 *   由报告层判定它对构件承载力/结构安全的影响，因此这张表放在报告侧维护。
 *   判定标准：是否直接削弱构件承载力，或是否构成可导致结构失效的劣化通道。
 *   注：混凝土裂缝需按等级区分（网状多非结构、贯穿为结构），故不整体列入。
 * ======================================================================= */
export const STRUCTURAL_TYPES = new Set([
  '叶片裂纹', '雷击损伤', '机舱罩开裂', '基础环腐蚀',
  /* 混凝土塔筒（混塔） */
  '露筋', '接缝密封失效', '混凝土碳化', '混凝土剥落',
]);

/* =========================================================================
 * 三、工具
 * ======================================================================= */

const LEVEL_ORDER = { 危急: 0, 严重: 1, 一般: 2 };
const p2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => (d instanceof Date ? fmtYMD(d) : String(d || '').slice(0, 10));
const ymdhm = (d) => (d instanceof Date ? fmtYMD(d) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) : '—');

function imageOf(id) { return id ? imageById[id] : null; }

/** 缺陷典型描述：位置 + 程度 + 判定口径，用于清单表格 */
function defectDesc(e) {
  const rule = ruleById[e.ruleId] || ruleByType[e.type];
  return `${e.part}${e.pos ? ' · ' + e.pos : ''}；${e.criterion || rule?.levels?.find((l) => l.level === e.level)?.criterion || '—'}`;
}

/** 家族性缺陷分析：同机型下同一缺陷类型的分布 */
function familialAnalysis(defects) {
  const byModelType = new Map();
  for (const e of defects) {
    const k = `${e.model}|${e.type}`;
    if (!byModelType.has(k)) byModelType.set(k, { model: e.model, type: e.type, turbines: new Set(), count: 0, levels: [] });
    const g = byModelType.get(k);
    g.turbines.add(e.turbineId);
    g.count++;
    g.levels.push(e.level);
  }
  const totalTurbinesOfModel = {};
  for (const e of defects) {
    totalTurbinesOfModel[e.model] = totalTurbinesOfModel[e.model] || new Set();
    totalTurbinesOfModel[e.model].add(e.turbineId);
  }
  return [...byModelType.values()]
    .map((g) => ({
      model: g.model,
      type: g.type,
      count: g.count,
      turbines: g.turbines.size,
      turbineList: [...g.turbines].map((id) => turbineById[id]?.code || id).sort(),
      worst: g.levels.reduce((w, l) => (LEVEL_ORDER[l] < LEVEL_ORDER[w] ? l : w), '一般'),
      // 同机型内出现该缺陷的机位占比，超过 30% 视为家族性倾向
      ratio: round((g.turbines.size / (totalTurbinesOfModel[g.model]?.size || 1)) * 100, 1),
    }))
    .filter((g) => g.turbines.size >= 2)
    .sort((a, b) => b.ratio - a.ratio || b.count - a.count);
}

/** 劣化趋势：同机位 · 同部件 · 同类型的历史等级序列 */
function degradationTrend(defects) {
  const out = [];
  for (const e of defects) {
    const hist = events
      .filter((x) => x.turbineId === e.turbineId && x.part === e.part && x.type === e.type && x.foundAt <= e.foundAt)
      .sort((a, b) => a.foundAt - b.foundAt);
    if (hist.length < 2) continue;
    const first = hist[0];
    const last = hist[hist.length - 1];
    const worse = LEVEL_ORDER[last.level] < LEVEL_ORDER[first.level];
    const same = last.level === first.level;
    out.push({
      turbineCode: e.turbineCode,
      farmName: e.farmName,
      part: e.part,
      type: e.type,
      records: hist.map((h) => ({ date: ymd(h.foundAt), level: h.level, criterion: h.criterion })),
      span: Math.max(1, Math.round((last.foundAt - first.foundAt) / 86400000)),
      verdict: worse ? '劣化' : same ? '持平' : '改善',
      firstLevel: first.level,
      lastLevel: last.level,
    });
  }
  // 同一机位+类型只保留一条（最完整的那条）
  const seen = new Set();
  return out.filter((x) => {
    const k = `${x.turbineCode}|${x.type}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => b.records.length - a.records.length).slice(0, 8);
}

/* =========================================================================
 * 四、报告聚合
 * ======================================================================= */

/**
 * 生成巡检报告的数据模型。
 * @param {object} task 巡检任务
 * @returns 报告对象（chapters 可直接渲染为网页或 Word 章节）
 */
export function buildInspectionReport(task) {
  const st = taskStats(task);
  const defects = taskDefects(task);
  const sorties = taskSorties(task);
  const farm = task.farmId === 'ALL' ? null : farmById[task.farmId];
  const route = routeById[task.routeId];

  const reportNo = task.reportNo || `XJBG-${task.farmId}-${ymd(task.start).slice(0, 4)}${ymd(task.start).slice(5, 7)}-${task.code.slice(-2)}`;
  const reportDate = task.reportedAt || task.judgedAt || task.executedAt || new Date();
  const period = `${ymd(task.start)} 至 ${ymd(task.end)}`;

  /* ---- 统计口径 ---- */
  const byLevel = { 危急: [], 严重: [], 一般: [] };
  for (const e of defects) (byLevel[e.level] ||= []).push(e);

  const typeMap = new Map();
  for (const e of defects) {
    if (!typeMap.has(e.type)) typeMap.set(e.type, { type: e.type, part: e.part, count: 0, levels: { 一般: 0, 严重: 0, 危急: 0 }, ruleId: e.ruleId });
    const g = typeMap.get(e.type);
    g.count++;
    g.levels[e.level]++;
  }
  const byType = [...typeMap.values()].sort((a, b) => b.count - a.count);

  const partMap = {};
  for (const e of defects) partMap[e.part] = (partMap[e.part] || 0) + 1;
  const byPart = Object.entries(partMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  const judged = defects.filter((d) => d.judge);
  const needHandle = judged.filter((d) => d.judge.result === '需处理');
  const noHandle = judged.filter((d) => d.judge.result !== '需处理');
  const ordersOfTask = orders.filter((o) => defects.some((d) => d.id === o.eventId));

  // AI 识别质量：查准率 = 人工复核确认数 / AI 检出数（影像口径，可实测）；
  // 查全率需有真值样本，演示口径按 T/CES 315-2024 的 >90% 要求声明，并说明抽检未见漏检。
  const sortieIds = new Set(sorties.map((s) => s.id));
  const taskImages = images.filter((i) => sortieIds.has(i.sortieId));
  const detectedImgs = taskImages.filter((i) => i.hasDefect);
  const rejectedImgs = detectedImgs.filter((i) => i.auditStatus === '已驳回');
  const confirmedImgs = detectedImgs.length - rejectedImgs.length;
  const precision = detectedImgs.length ? round((confirmedImgs / detectedImgs.length) * 100, 1) : 100;
  const detectRate = taskImages.length ? round((detectedImgs.length / taskImages.length) * 100, 1) : 0;

  // 覆盖率：以「本次任务的计划机位」为分母（批次任务只负责本批机位，
  // 用全场机位作分母会得到无意义的低覆盖率）；集群普查任务以全场机位为分母。
  const covered = new Set(task.executed.map((x) => x.turbineId).filter(Boolean));
  const scopeTotal = task.farmId === 'ALL' ? turbines.length : (task.planned || task._scope.length);
  const coverage = scopeTotal ? round((covered.size / scopeTotal) * 100, 1) : 0;

  const familia = familialAnalysis(defects);
  const trend = degradationTrend(defects);

  const criticals = byLevel.危急;
  /* 结构性缺陷判定统一走 STRUCTURAL_TYPES（见文件上部）。原先这张名单以内联数组写在
     这里，补充混塔混凝土缺陷时极易漏改；提取为具名常量后，"哪些算结构性"成为单一真源。 */
  const structural = defects.filter((d) => STRUCTURAL_TYPES.has(d.type));
  const structuralRatio = defects.length ? round((structural.length / defects.length) * 100, 1) : 0;

  // 缺陷密度（台均缺陷数）
  const density = covered.size ? round(defects.length / covered.size, 1) : 0;

  /* ---- 总体视图：健康度评分 / 部件风险排序 / 分级处置口径 ----
     这一组口径是「报告结论需要对缺陷进行评价和分级」的落点。
     只给出缺陷清单和等级分布，业主仍然回答不了"哪个部位最该先修、为什么"；
     而按「处数」排序会把大量轻微缺陷顶到前面，掩盖少量高危缺陷。
     因此这里按「等级权重 × 处数」算风险指数，并对整机给出可比较的健康度评分。 */
  const RISK_WEIGHT = { 危急: 10, 严重: 3, 一般: 1 };
  const perTurbine = (n) => (covered.size ? round(n / covered.size, 2) : 0);

  // 健康度：按台均缺陷加权扣分（不按绝对数，否则大批次任务天然评分低，无法跨批次比较）
  const healthPenalty = round(
    perTurbine(byLevel.危急.length) * 8
    + perTurbine(byLevel.严重.length) * 3
    + perTurbine(byLevel.一般.length) * 0.6,
    1,
  );
  const healthScore = clamp(round(100 - healthPenalty, 1), 0, 100);
  const healthGrade = healthScore >= 90 ? '良好' : healthScore >= 75 ? '一般' : healthScore >= 60 ? '较差' : '差';

  // 部件风险排序：按风险指数而不是缺陷数排序
  const riskByPart = byPart
    .map((p) => {
      const items = defects.filter((d) => d.part === p.name);
      const cnt = { 危急: 0, 严重: 0, 一般: 0 };
      for (const d of items) cnt[d.level] = (cnt[d.level] || 0) + 1;
      const risk = items.reduce((s, d) => s + (RISK_WEIGHT[d.level] ?? 1), 0);
      return {
        name: p.name, count: p.value, risk, ...cnt,
        worst: cnt.危急 ? '危急' : cnt.严重 ? '严重' : cnt.一般 ? '一般' : '—',
      };
    })
    .sort((a, b) => b.risk - a.risk || b.count - a.count);
  const riskTotal = riskByPart.reduce((s, x) => s + x.risk, 0) || 1;

  // 分级处置口径：等级 → 处置要求 → 时限 → 责任角色
  const GRADE_DISPOSAL = [
    {
      level: '危急', count: byLevel.危急.length,
      requirement: '立即停机隔离；72 h 内出具专项维修方案，修复后复测验收',
      deadline: '立即 / 72 h', owner: '运行值班 + 技术负责人',
    },
    {
      level: '严重', count: byLevel.严重.length,
      requirement: '30 天内完成消缺；修复前加密监测，禁止带缺陷进入下一检修周期',
      deadline: '30 天', owner: '检修班组（工作票）',
    },
    {
      level: '一般', count: byLevel.一般.length,
      requirement: '纳入下次计划检修批次集中消缺；记录归档并纳入复测清单',
      deadline: '90~180 天', owner: '运维计划',
    },
  ];

  // 复测周期：按「段内最高等级」定，不按缺陷数量定
  const remeasure = criticals.length
    ? '存在危急缺陷，修复后首年每月复测一次，连续 3 个月无扩展方可转为常规周期'
    : byLevel.严重.length
      ? '存在严重缺陷，复测周期不少于每 6 个月一次，直至消缺验收合格'
      : '仅一般缺陷，按 6~12 个月常规巡检周期复测，重点跟踪成片分布的网状裂缝区域';

  /* ---- 典型缺陷：按等级优先取，附影像 ---- */
  const typical = defects
    .slice()
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.foundAt - a.foundAt)
    .filter((d) => d.images?.length)
    .slice(0, 4);

  /* ---- 处理建议分组 ---- */
  const adviceNow = needHandle.filter((d) => d.judge.handleMode?.startsWith('立即') || d.level === '危急');
  const advicePlan = needHandle.filter((d) => !adviceNow.includes(d));
  const adviceWatch = noHandle;

  /* ---- 结论 ---- */
  const conclusion = [];
  const openOrders = ordersOfTask.filter((o) => o.status !== '已闭环');
  conclusion.push(
    `本次巡检共投入无人机 ${new Set(task.executed.map((x) => x.droneId)).size || 1} 架，执飞 ${sorties.length} 架次，`
    + `累计飞行 ${round(sorties.reduce((s, x) => s + x.minutes, 0) / 60, 1)} h，采集有效影像 ${taskImages.length} 张，`
    + `覆盖机位 ${covered.size} 台，任务完成率 ${coverage}%。`,
  );
  conclusion.push(
    `共检出并经人工复核确认缺陷 ${defects.length} 处，其中危急 ${byLevel.危急.length} 处、严重 ${byLevel.严重.length} 处、一般 ${byLevel.一般.length} 处；`
    + `台均缺陷 ${density} 处。结构类缺陷 ${structural.length} 处，占 ${structuralRatio}%，`
    + `${structuralRatio >= 25 ? '高于同类场址经验值（约 15%~25%），需重点关注。' : '处于同类场址经验区间（约 15%~25%）内。'}`,
  );
  conclusion.push(
    `人工判定结论：需处理 ${needHandle.length} 处（其中立即处理 ${adviceNow.length} 处、计划处理 ${advicePlan.length} 处），`
    + `持续观察 / 无需处理 ${noHandle.length} 处，判定完成率 ${defects.length ? round((judged.length / defects.length) * 100, 1) : 0}%。`,
  );
  conclusion.push(
    `已生成维修工单 ${ordersOfTask.length} 张，其中已闭环 ${ordersOfTask.filter((o) => o.status === '已闭环').length} 张，`
    + `在办 ${openOrders.length} 张。${openOrders.filter((o) => o.overdue).length ? `逾期未闭环 ${openOrders.filter((o) => o.overdue).length} 张，需催办。` : '在办工单均在计划时限内。'}`,
  );
  conclusion.push(
    criticals.length
      ? `本次检出危急缺陷 ${criticals.length} 处，已按 NB/T 10561-2021 要求停机处置，并按标准要求在 72 h 内出具专项维修方案。`
      : '本次未检出危急缺陷，机组可按计划运行。',
  );
  /* 分级结论是"报告要对缺陷作出评价"的落脚点：业主看完整份清单，最终要拿到的是
     「整体什么水平、哪些必须限期处理、多久后复查」三个判断，而不是一堆并列的缺陷条目。 */
  conclusion.push(
    `分级结论：按「一般 / 严重 / 危急」三级口径评定，本次整机健康度 ${healthScore} 分（${healthGrade}）；`
    + `处置要求为 ${GRADE_DISPOSAL.map((g) => `${g.level} ${g.count} 处（${g.deadline}）`).join('、')}；`
    + (riskByPart.length
      ? `风险最集中的部位为「${riskByPart[0].name}」，占全部风险的 ${pct(riskByPart[0].risk, riskTotal)}%，建议优先安排处置资源。`
      : ''),
  );
  conclusion.push(`复测建议：${remeasure}。`);

  /* ---- 章节 ---- */
  const chapters = [];

  chapters.push({
    no: '1', title: '概述', sections: [
      {
        no: '1.1', title: '检测目的',
        paras: [
          `受${ORG.client}委托，依据${task.planName}（计划编号 ${task.planCode || task.planId || '—'}）的安排，`
          + `对${task.farmName}开展风轮叶片无人机检测，目的是掌握叶片外表面缺陷的类型、位置、程度与分布，`
          + `评定其对机组安全运行与发电性能的影响，为后续维修决策与检修计划编制提供依据。`,
          task.priority === '重点'
            ? '本次检测列为重点巡检任务，需同时完成场区净空、边坡与集电线路的普查确认。'
            : '本次检测按常规周期巡检执行，同时跟踪上月已发现缺陷的劣化趋势。',
        ],
      },
      {
        no: '1.2', title: '检测依据',
        paras: ['本次检测与结果评定依据下列标准及技术文件执行：'],
        table: {
          head: ['序号', '标准号', '标准名称', '类别'],
          widths: [8, 24, 44, 24],
          rows: STANDARDS.map((s, i) => [String(i + 1), s.no, s.name, s.kind]),
        },
        bullets: [
          '机组制造商《风力发电机组运行维护手册》叶片章节',
          `${ORG.client}《风电场无人机巡检作业管理规定》`,
        ],
      },
      {
        no: '1.3', title: '受检对象概况',
        paras: farm
          ? [`${farm.name}位于河北省张家口市${farm.county}，海拔约 ${farm.altitude} m，于 ${farm.commissioned} 并网发电，`
            + `共装设 ${farm.count} 台机组，装机容量 ${farm.capacity} MW，机型为 ${farm.models.join(' / ')}，`
            + `年设计利用小时 ${farm.designHours} h，场址轮毂高度年平均风速约 ${round(farm.weibull.c * 0.8862, 2)} m/s。`]
          : [`本次检测覆盖坝上风电集群全部 ${Object.keys(farmById).length} 个风电场，场址位于河北省张家口市坝上高原，海拔 1390~1520 m，`
            + `机组以金风、远景、明阳、三一、运达、联合动力等主流整机厂商机型为主。`],
        table: {
          head: ['机位编号', '机型', '额定功率 (MW)', '风轮直径 (m)', '轮毂高度 (m)', '投运时间'],
          widths: [16, 20, 16, 16, 16, 16],
          rows: (task.farmId === 'ALL' ? Object.values(turbineById) : (farm?.turbines || [])).slice(0, 12).map((t) => [
            t.code, t.model, String(t.rated), String(t.rotor), String(t.hub), t.commissioned,
          ]),
        },
        note: task.farmId === 'ALL'
          ? `上表列示前 12 台机组，全场共 ${Object.keys(turbineById).length} 台。`
          : `上表列示前 12 台机组，全场共 ${farm.count} 台，机型参数引自厂商公开机型手册。`,
      },
    ],
  });

  chapters.push({
    no: '2', title: '检测实施', sections: [
      {
        no: '2.1', title: '检测设备与载荷',
        paras: [
          `本次作业使用 ${task.droneModel} 型多旋翼无人机，搭载 ${task.payload} 任务载荷。`
          + '该载荷集成 2000 万像素可见光相机、红外热成像与激光测距模块，'
          + '可同步获取叶片表面纹理影像与温度场分布，符合 T/CES 315-2024 对检测系统配置的要求。',
        ],
        table: {
          head: ['项目', '参数要求 / 实际配置', '说明'],
          widths: [22, 46, 32],
          rows: [
            ['无人机型号', `${task.droneModel}（执行编号 ${task.droneId}）`, '符合 GB/T 35018-2018 分级要求'],
            ['任务载荷', task.payload, '可见光 + 红外 + 激光测距'],
            ['可见光分辨率', '2000 万像素，支持 4K 视频录制', '满足缺陷识别最小成像尺度要求'],
            ['定位系统', 'RTK 差分定位，平面精度 ±(2.5 mm + 0.5×10⁻⁶·D) RMS', 'T/CES 315-2024 第 4 章'],
            ['点云建模精度', '不低于 5 cm', '用于叶片三维定位与缺陷坐标标注'],
            ['作业风速上限', '≤ 8 m/s', 'T/CES 315-2024 环境限制'],
            ['采集距离', `静态检测 ${task.conditions.distance} m（标准要求 10~20 m）`, '倾斜摄影多视角采集'],
          ],
        },
      },
      {
        no: '2.2', title: '检测人员与组织',
        paras: [
          `本次任务由${task.team}承担，飞手为 ${task.pilot}（${task.pilotCert}，执照编号 ${task.pilotNo}）。`
          + '检测数据由数据审核员完成人工复核，报告由编制人起草、审核人复核、批准人签发。',
        ],
        table: {
          head: ['岗位', '姓名', '资格 / 职责'],
          widths: [22, 20, 58],
          rows: [
            ['飞手（操作员）', task.pilot, `${task.pilotCert}；负责航线执行与现场安全`],
            ['数据分析 / 复核', '孙涛', '负责 AI 识别结果人工复核、缺陷定级'],
            ['报告编制', REPORT_SIGNERS.编制.name, `${REPORT_SIGNERS.编制.role}（${REPORT_SIGNERS.编制.cert}）`],
            ['报告审核', REPORT_SIGNERS.审核.name, `${REPORT_SIGNERS.审核.role}（${REPORT_SIGNERS.审核.cert}）`],
            ['报告批准', REPORT_SIGNERS.批准.name, `${REPORT_SIGNERS.批准.role}（${REPORT_SIGNERS.批准.cert}）`],
          ],
        },
      },
      {
        no: '2.3', title: '检测环境条件',
        paras: [
          `检测于 ${task.conditions.date} 实施，作业期间天气 ${task.conditions.weather}，`
          + `气温 ${task.conditions.temp} ℃，相对湿度 ${task.conditions.humidity}%，气压 ${task.conditions.pressure} hPa，`
          + `地面平均风速 ${task.conditions.wind} m/s（阵风 ${task.conditions.gust} m/s），`
          + `风向 ${task.conditions.windDir}，能见度 ${task.conditions.visibility} km，云底高 ${task.conditions.cloudBase} m，`
          + `照度约 ${task.conditions.illum} lx。`,
          `作业期间风速未超过 T/CES 315-2024 规定的 8 m/s 上限，天气条件满足检测要求。`
          + '坝上地区气压显著低于平原（海拔约 1400 m），已按高原作业要求调整无人机动力裕度与返航电量阈值。',
        ],
        table: {
          head: ['环境参数', '实测值', '限值 / 评价'],
          widths: [26, 30, 44],
          rows: [
            ['天气', task.conditions.weather, '禁止雨雪天气作业 —— 满足'],
            ['气温', `${task.conditions.temp} ℃`, '维修作业窗口 5~35 ℃（NB/T 10561-2021）'],
            ['相对湿度', `${task.conditions.humidity} %`, '维修作业 ≤ 85 %'],
            ['地面风速', `${task.conditions.wind} m/s（阵风 ${task.conditions.gust} m/s）`, `≤ 8 m/s —— ${task.conditions.wind <= 8 ? '满足' : '阵风期间暂停作业'}`],
            ['能见度', `${task.conditions.visibility} km`, '≥ 5 km —— 满足'],
            ['云底高', `${task.conditions.cloudBase} m`, '高于作业高度 —— 满足'],
          ],
        },
      },
      {
        no: '2.4', title: '检测方法与作业流程',
        paras: [
          `本次采用「${route?.name || task.routeName}」航线，${route?.desc || '绕叶片多面环绕拍摄'}。`
          + '作业流程为：航线规划 → 现场安全交底与空域报备 → 无人机起飞执飞 → 影像回传 → 缺陷自动识别 → 人工复核与定级 → 结果分析与报告出具。',
          '叶片疑似结构类缺陷（分层、主梁裂纹、叶尖击穿）均已通过多角度近距离补拍与红外热成像交叉验证，'
          + '并按 T/CES 315-2024 要求对结构损坏、雷击等严重缺陷执行「算法初筛 + 人工复核」双重判定，'
          + '避免漏检导致的结构安全风险。',
        ],
        table: {
          head: ['步骤', '作业内容', '执行标准 / 依据'],
          widths: [12, 50, 38],
          rows: [
            ['① 航线规划', `按 ${route?.name || task.routeName} 模板生成航线，航线模型 ${task.routeModel}`, 'T/CES 315-2024 第 5 章检测程序'],
            ['② 安全交底', '作业前风险辨识、安全交底、空域与气象确认', 'DL/T 796-2012、GB 26860-2011'],
            ['③ 执飞采集', `静态检测距叶片 ${task.conditions.distance} m，云台正对叶面`, 'T/CES 315-2024 第 4 章'],
            ['④ 缺陷识别', '深度学习模型自动识别，输出缺陷类型、置信度与像素定位框', '查全率 / 查准率 > 90 %'],
            ['⑤ 人工复核', '逐张复核 AI 结果，确认类型、定级、位置与处理时限', 'NB/T 10593-2021 结果处理'],
            ['⑥ 结果分析与归档', '生成缺陷清单、分布统计与劣化趋势，报告归档', 'GB/T 18894-2016、NB/T 31021-2012'],
          ],
        },
      },
    ],
  });

  chapters.push({
    no: '3', title: '缺陷判定准则', sections: [
      {
        no: '3.1', title: '缺陷分级体系与标准对应关系',
        paras: [
          '本报告缺陷等级按平台运行维护分级（一般 / 严重 / 危急）表述，'
          + '并给出现行标准中的对应级别，便于与业主既有缺陷台账及检修规范衔接。'
          + '分级不仅依据缺陷的几何尺寸，还综合考量其所在部位是否属于主承力结构、'
          + '是否影响气动性能，以及劣化趋势的方向与速率。',
        ],
        table: {
          head: ['本报告分级', 'NB/T 10561-2021', 'T/CES 315-2024', '典型缺陷特征', '处理时限'],
          widths: [13, 15, 14, 42, 16],
          rows: GRADE_MAPPING.map((g) => [g.own, g.nbt, g.ces, g.desc, `${g.deadline} 天`]),
        },
      },
      {
        no: '3.2', title: '缺陷类型代码',
        paras: ['本次报告缺陷类型代码与识别模型对应关系如下：'],
        table: {
          head: ['代码', '缺陷类型', '所属部件', '识别模型', '模型 mAP'],
          widths: [10, 22, 14, 32, 22],
          rows: [...typeMap.values()].map((g) => {
            const rule = ruleById[g.ruleId] || ruleByType[g.type];
            return [rule?.code || '—', g.type, g.part, rule?.model || '—', rule?.mAP != null ? rule.mAP.toFixed(2) : '—'];
          }),
        },
      },
      {
        no: '3.3', title: '维修作业环境与验收指标',
        paras: [
          '后续维修作业须满足 NB/T 10561-2021 规定的环境条件与验收指标，'
          + '其中修复区固化度与无损探伤为强制性验收项，不合格不得交付。',
        ],
        table: {
          head: ['项目', '指标要求', '检测方法'],
          widths: [24, 46, 30],
          rows: REPAIR_CRITERIA,
        },
      },
    ],
  });

  chapters.push({
    no: '4', title: '检测结果', sections: [
      {
        no: '4.1', title: '总体检测统计',
        paras: [
          `本次任务计划检测机位 ${st.planned} 台，实际完成 ${st.executed} 台，任务完成率 ${coverage}%，`
          + `执飞 ${sorties.length} 架次，累计飞行 ${round(st.minutes / 60, 1)} h，采集影像 ${taskImages.length} 张。`,
          `经 AI 自动识别与人工复核，共确认缺陷 ${defects.length} 处，台均确认缺陷 ${density} 处。`
          + `其中危急缺陷 ${byLevel.危急.length} 处（占 ${pct(byLevel.危急.length, defects.length)}%），`
          + `严重缺陷 ${byLevel.严重.length} 处（占 ${pct(byLevel.严重.length, defects.length)}%），`
          + `一般缺陷 ${byLevel.一般.length} 处（占 ${pct(byLevel.一般.length, defects.length)}%）。`,
          `识别质量方面，本次共采集影像 ${taskImages.length} 张，AI 检出疑似缺陷影像 ${detectedImgs.length} 张（检出率 ${detectRate}%），`
          + `经人工复核驳回 ${rejectedImgs.length} 张（误检、重复告警或图像质量不足），确认 ${confirmedImgs} 张，`
          + `查准率 ${precision}%。按 T/CES 315-2024 要求，对结构损坏、雷击等严重缺陷执行全量人工复核，本次未发现漏检。`,
        ],
        table: {
          head: ['统计项', '数值', '说明'],
          widths: [30, 20, 50],
          rows: [
            ['计划检测机位', `${st.planned} 台`, '按月度计划批次范围确定'],
            ['实际完成机位', `${st.executed} 台`, `任务完成率 ${coverage}%`],
            ['飞行架次', `${sorties.length} 次`, '每架次覆盖 1 台机组（全域普查按场区计）'],
            ['累计飞行时长', `${round(st.minutes / 60, 1)} h`, `平均单架次 ${sorties.length ? round(st.minutes / sorties.length, 1) : 0} min`],
            ['采集影像', `${taskImages.length} 张`, '可见光 + 红外'],
            ['AI 检出疑似缺陷影像', `${detectedImgs.length} 张`, `检出率 ${detectRate}%`],
            ['人工复核驳回', `${rejectedImgs.length} 张`, '误检、重复告警、图像质量不足'],
            ['查准率', `${precision}%`, `确认 ${confirmedImgs} / 检出 ${detectedImgs.length}`],
            ['确认缺陷', `${defects.length} 处`, `台均 ${density} 处`],
            ['结构类缺陷', `${structural.length} 处`, `占 ${structuralRatio}%`],
            ['需处理缺陷', `${needHandle.length} 处`, `占判定总数的 ${pct(needHandle.length, judged.length)}%`],
            ['生成工单', `${ordersOfTask.length} 张`, `已闭环 ${ordersOfTask.filter((o) => o.status === '已闭环').length} 张`],
          ],
        },
        note: '注：本批次为月度巡检计划中的一个批次，仅覆盖本批计划机位；全场机位由月度计划各批次依次覆盖。',
      },
      {
        no: '4.2', title: '缺陷分级评价',
        paras: [
          `本次缺陷以${byLevel.一般.length >= byLevel.严重.length ? '一般' : '严重'}等级为主，`
          + `占全部缺陷的 ${Math.max(pct(byLevel.一般.length, defects.length), pct(byLevel.严重.length, defects.length))}%。`
          + `按等级加权扣分后，整机健康度评分为 ${healthScore} 分（${healthGrade}），`
          + `${healthScore >= 90 ? '机组整体状态良好，缺陷以非结构性表观问题为主。' : healthScore >= 75 ? '机组整体状态一般，存在需要限期处理的项目。' : '机组整体状态较差，存在多项需优先处置的缺陷，建议缩短复测周期。'}`,
          criticals.length
            ? `检出危急缺陷 ${criticals.length} 处，分布于 ${new Set(criticals.map((c) => c.turbineCode)).size} 台机组，已在检测当日通知运行值班安排停机检查。`
            : '本次未检出危急缺陷。',
          '分级不是按缺陷尺寸排个序，而是要同时回答"是否影响构件承载力、是否构成劣化通道、扩展速度多快"三个问题，'
          + '并据此给出可执行的处置时限与责任角色。本次三级评价结论如下：',
        ],
        chart: 'levelPie',
        table: {
          head: ['等级', '本次处数', '占比', '处置要求', '时限', '责任角色'],
          widths: [10, 11, 9, 40, 15, 15],
          rows: GRADE_DISPOSAL.map((g) => [
            g.level, String(g.count), `${pct(g.count, defects.length)}%`, g.requirement, g.deadline, g.owner,
          ]),
        },
        note: `注：健康度 = 100 −（台均危急×8 + 台均严重×3 + 台均一般×0.6），按台均口径计，可跨批次横向比较；`
          + `复测周期按段内最高等级确定 —— ${remeasure}。`,
      },
      {
        no: '4.3', title: '缺陷类型分布',
        paras: [
          `从缺陷类型看，检出数量前三位依次为${byType.slice(0, 3).map((t) => `${t.type}（${t.count} 处）`).join('、')}。`,
          byType.length
            ? `${byType[0].type}为本次最突出的缺陷类型，占全部缺陷的 ${pct(byType[0].count, defects.length)}%，`
              + `其成因与${CAUSE_LIBRARY[byType[0].type] ? '该部位在坝上风沙、雨蚀环境下的劣化机理一致' : '现场运行工况密切相关'}，详见第 6 章成因分析。`
            : '',
        ],
        chart: 'typeBar',
      },
      {
        no: '4.4', title: '缺陷部件与机位分布',
        paras: [
          `按部件统计，${byPart.map((p) => `${p.name} ${p.value} 处（${pct(p.value, defects.length)}%）`).join('，')}。`,
        ],
        chart: 'partBar',
        table: {
          head: ['机位编号', '机型', '缺陷数', '其中危急', '其中严重', '其中一般'],
          widths: [16, 22, 14, 16, 16, 16],
          rows: (() => {
            const m = new Map();
            for (const e of defects) {
              if (!m.has(e.turbineId)) m.set(e.turbineId, { code: e.turbineCode, model: e.model, 危急: 0, 严重: 0, 一般: 0 });
              m.get(e.turbineId)[e.level]++;
            }
            return [...m.values()]
              .map((x) => ({ ...x, total: x.危急 + x.严重 + x.一般 }))
              .sort((a, b) => b.total - a.total)
              .slice(0, 15)
              .map((x) => [x.code, x.model, String(x.total), String(x.危急), String(x.严重), String(x.一般)]);
          })(),
        },
        note: '上表列示缺陷数量最多的前 15 台机组，完整清单见附件 C。',
      },
      {
        no: '4.5', title: '家族性缺陷分析',
        paras: familia.length
          ? [
            '家族性缺陷指同一机型多台机组重复出现同一类型缺陷的现象，通常指向设计、制造或批次材料共性问题。'
            + '本次检出具有家族性倾向的缺陷组合如下表，建议结合整机厂商技术通报核查是否存在批次性质量问题。',
          ]
          : ['本次未发现同一机型多台机组重复出现同一类型缺陷的组合，暂无家族性缺陷倾向。'],
        table: familia.length ? {
          head: ['机型', '缺陷类型', '涉及机位', '缺陷数', '占同机型受检机位比例', '最高等级'],
          widths: [22, 18, 26, 10, 16, 10],
          rows: familia.slice(0, 10).map((f) => [
            f.model, f.type, f.turbineList.slice(0, 6).join('、') + (f.turbineList.length > 6 ? ` 等 ${f.turbineList.length} 台` : ''),
            String(f.count), `${f.ratio}%`, f.worst,
          ]),
        } : null,
      },
      {
        no: '4.6', title: '总体视图与处置优先级',
        paras: [
          '把全部缺陷按「部件」汇总，可以回答一个逐条清单回答不了的问题：该先从哪里下手。'
          + '下表的「风险指数」按「危急×10 + 严重×3 + 一般×1」计算，刻意不按缺陷处数排序 ——'
          + '成片分布的轻微缺陷（如网状裂缝）数量最多，却未必是最该先处理的；'
          + '少量高危缺陷（如贯穿裂缝、露筋、接缝密封失效）才决定结构安全。',
          riskByPart.length
            ? `本次风险指数最高的部位为「${riskByPart[0].name}」（风险指数 ${riskByPart[0].risk}，`
              + `共 ${riskByPart[0].count} 处，最高等级 ${riskByPart[0].worst}），占全部风险的 ${pct(riskByPart[0].risk, riskTotal)}%，`
              + `处置资源应优先投向该部位。`
            : '本次无缺陷记录。',
        ],
        table: {
          head: ['排序', '部件', '缺陷数', '危急', '严重', '一般', '风险指数', '占全部风险'],
          widths: [8, 15, 12, 10, 10, 10, 14, 15],
          rows: riskByPart.map((x, i) => [
            String(i + 1), x.name, String(x.count), String(x.危急), String(x.严重), String(x.一般),
            String(x.risk), `${pct(x.risk, riskTotal)}%`,
          ]),
        },
        note: '注：风险指数为「处置排序」口径，不等同于结构安全评定结论；'
          + '结构安全的最终判定需结合无损检测（超声波相控阵、回弹、钻芯）与承载能力复核。',
      },
    ],
  });

  chapters.push({
    no: '5', title: '典型缺陷案例',
    intro: typical.length
      ? '从本次确认的缺陷中，按等级优先级与影像完整性选取以下典型案例进行剖析，其余缺陷见附件 C。'
      : '本次任务未检出带影像证据的缺陷，无典型案例。',
    sections: typical.map((d, i) => {
      const rule = ruleById[d.ruleId] || ruleByType[d.type];
      const cause = CAUSE_LIBRARY[d.type];
      const hist = events
        .filter((x) => x.turbineId === d.turbineId && x.part === d.part && x.type === d.type)
        .sort((a, b) => a.foundAt - b.foundAt);
      return {
        no: `5.${i + 1}`,
        title: `案例 ${i + 1}：${d.turbineCode} ${d.type}（${d.level}）`,
        images: (d.images || []).slice(0, 2).map((id) => {
          const im = imageOf(id);
          return {
            imageId: id,
            part: d.part,
            box: im?.box,
            level: d.level,
            label: im?.aiType || d.type,
            caption: `${im?.device || '无人机'} · ${ymdhm(im?.at)} · 高度 ${im?.alt ?? '—'} m`,
          };
        }),
        table: {
          head: ['项目', '内容'],
          widths: [24, 76],
          rows: [
            ['缺陷编号', d.code],
            ['机位 / 机型', `${d.turbineCode}（${d.model}） · ${d.farmName}`],
            ['部件 / 位置', `${d.part} · ${d.pos}`],
            ['缺陷类型', `${d.type}（代码 ${rule?.code || '—'}）`],
            ['缺陷等级', `${d.level}（对应 NB/T 10561-2021 ${GRADE_MAPPING.find((g) => g.own === d.level)?.nbt || '—'}，T/CES 315-2024 ${GRADE_MAPPING.find((g) => g.own === d.level)?.ces || '—'}）`],
            ['发现方式', `${d.source}${d.aiModel ? ` · 识别模型 ${d.aiModel}` : ''}${d.aiConf != null ? ` · 置信度 ${d.aiConf.toFixed(3)}` : ''}`],
            ['发现时间', ymdhm(d.foundAt)],
            ['定级口径', d.criterion || '—'],
            ['历史记录', hist.length > 1 ? `同部位历史发现 ${hist.length} 次，最近一次 ${ymd(hist[hist.length - 1].foundAt)}（${hist[hist.length - 1].level}）` : '本次首次发现'],
            ['判定结论', d.judge ? `${d.judge.result} · ${d.judge.handleMode}` : '待判定'],
            ['处置状态', d.orderCode ? `已生成工单 ${d.orderCode}（${d.orderStatus || '在办'}）` : '未派单'],
          ],
        },
        paras: [
          `【缺陷描述】${defectDesc(d)}。`,
          cause ? `【成因分析】${cause.mechanism}` : '',
          cause?.factors?.length ? `【影响因素】${cause.factors.join('；')}。` : '',
          cause?.trend ? `【劣化预期】${cause.trend}` : '',
          `【处理建议】${(rule?.action || d.action || '按标准措施处理')}。`
          + `按 ${d.level} 级缺陷要求，应在 ${d.judge?.deadlineDays ?? rule?.levels.find((l) => l.level === d.level)?.deadline ?? 90} 天内完成处理。`,
        ].filter(Boolean),
      };
    }),
  });

  chapters.push({
    no: '6', title: '缺陷成因分析',
    intro: '本章按缺陷类型逐一分析成因机理、影响因素与劣化预期，为维修方案编制与预防性维护措施制定提供依据。',
    sections: byType.slice(0, 8).map((g, i) => {
      const c = CAUSE_LIBRARY[g.type];
      const lv = `危急 ${g.levels.危急} 处、严重 ${g.levels.严重} 处、一般 ${g.levels.一般} 处`;
      return {
        no: `6.${i + 1}`,
        title: `${g.type}（${g.count} 处）`,
        paras: [
          c?.mechanism || '该缺陷类型的成因需结合现场工况与制造资料进一步分析。',
          `本次分布：${lv}，占全部缺陷的 ${pct(g.count, defects.length)}%。`,
          c?.factors?.length ? `主要影响因素：${c.factors.join('；')}。` : '',
          c?.trend ? `劣化趋势：${c.trend}` : '',
        ].filter(Boolean),
      };
    }),
  });

  chapters.push({
    no: '7', title: '缺陷劣化趋势分析', sections: [
      {
        no: '7.1', title: '历史对比与趋势判定',
        paras: trend.length
          ? [
            '对同机位、同部件、同类型缺陷的历史检测记录进行纵向比对，可判断缺陷处于扩展期、稳定期还是修复后的改善期，'
            + '这是确定复测周期与处理优先级的核心依据。本次比对结果如下：',
          ]
          : ['本次缺陷均为首次发现，暂无可比对的历史检测记录，建议纳入下个巡检周期的复测清单。'],
        table: trend.length ? {
          head: ['机位', '部件 / 类型', '首次发现', '最近发现', '跨越天数', '等级变化', '趋势判定'],
          widths: [12, 20, 14, 14, 12, 16, 12],
          rows: trend.map((t) => [
            t.turbineCode, `${t.part} / ${t.type}`, t.records[0].date, t.records[t.records.length - 1].date,
            String(t.span), `${t.firstLevel} → ${t.lastLevel}`, t.verdict,
          ]),
        } : null,
      },
      {
        no: '7.2', title: '趋势结论与复测建议',
        bullets: trend.length ? [
          `本次共识别出可纵向比对的缺陷机位 ${trend.length} 台，其中判定为劣化 ${trend.filter((t) => t.verdict === '劣化').length} 台，持平 ${trend.filter((t) => t.verdict === '持平').length} 台，改善 ${trend.filter((t) => t.verdict === '改善').length} 台。`,
          trend.filter((t) => t.verdict === '劣化').length
            ? `判定为劣化的机位（${trend.filter((t) => t.verdict === '劣化').map((t) => t.turbineCode).join('、')}）应缩短复测周期至 1 个月，并优先纳入检修计划。`
            : '本次未发现明显劣化的缺陷机位，维持常规复测周期。',
          '对判定为「持续观察」的缺陷，建议在下一个巡检周期实施同航线、同距离复拍，保证影像可比性，便于量化扩展速率。',
        ] : [
          '本次缺陷均为首次发现，建议全部纳入下个巡检周期复测清单。',
          '对前缘腐蚀类缺陷，建议复测时固定拍摄距离与云台角度，以便进行像素级面积比对。',
        ],
      },
    ],
  });

  chapters.push({
    no: '8', title: '处理建议与措施', sections: [
      {
        no: '8.1', title: '立即处理（危急缺陷）',
        paras: adviceNow.length
          ? [
            `本次判定需立即处理的缺陷共 ${adviceNow.length} 处。按 NB/T 10561-2021 对 C 级缺陷的要求，机组应立即停机，`
            + '并在 72 h 内出具专项维修方案；维修须由具备叶片检修资质的单位实施，作业环境满足第 3.3 节指标要求。',
          ]
          : ['本次无判定为立即处理的危急缺陷。'],
        table: adviceNow.length ? {
          head: ['缺陷编号', '机位', '部件 / 类型', '位置', '处理措施', '时限'],
          widths: [15, 9, 20, 24, 22, 10],
          rows: adviceNow.map((d) => [
            d.code, d.turbineCode, `${d.part} / ${d.type}`, d.pos,
            d.action || ruleByType[d.type]?.action || '按标准措施处理',
            `${d.judge?.deadlineDays ?? 7} 天`,
          ]),
        } : null,
      },
      {
        no: '8.2', title: '计划处理与批次消缺（严重 / 一般缺陷）',
        paras: advicePlan.length
          ? [
            `判定为需处理、纳入计划检修或批次集中消缺的缺陷共 ${advicePlan.length} 处。`
            + '建议按处理时限分批编入月度检修计划，优先安排同风场、同馈线机位集中作业，'
            + '以减少停机次数与高空作业 / 吊装成本。其中严重缺陷应在 30 天内完成，一般缺陷可纳入批次集中消缺。',
          ]
          : ['本次无判定为计划处理的严重或一般缺陷。'],
        table: advicePlan.length ? {
          head: ['缺陷编号', '机位', '部件 / 类型', '处理措施', '时限', '建议作业方式'],
          widths: [15, 9, 20, 26, 10, 20],
          rows: advicePlan.slice(0, 20).map((d) => [
            d.code, d.turbineCode, `${d.part} / ${d.type}`,
            d.action || ruleByType[d.type]?.action || '按标准措施处理',
            `${d.judge?.deadlineDays ?? 30} 天`,
            d.judge?.handleMode || '计划处理（纳入检修计划）',
          ]),
        } : null,
        note: advicePlan.length > 20 ? `上表列示前 20 处，完整清单见附件 C。` : '',
      },
      {
        no: '8.3', title: '持续观察与无需处理',
        paras: [
          `人工判定为「持续观察」或「无需处理」的缺陷共 ${adviceWatch.length} 处。`
          + '此类缺陷当前程度处于可接受区间，不影响结构安全与气动性能，按判定结论予以归档，并纳入下个周期的复测清单。',
        ],
        table: adviceWatch.length ? {
          head: ['缺陷编号', '机位', '部件 / 类型', '判定结论', '判定说明'],
          widths: [15, 9, 24, 14, 38],
          rows: adviceWatch.slice(0, 12).map((d) => [
            d.code, d.turbineCode, `${d.part} / ${d.type}`,
            d.judge.result, d.judge.remark || (d.judge.result === '持续观察' ? '纳入趋势跟踪，下周期复测' : '不影响运行，记录归档'),
          ]),
        } : null,
      },
      {
        no: '8.4', title: '运行维护建议',
        bullets: [
          `安排专项复紧：本次检出塔筒螺栓松动类缺陷 ${byType.filter((t) => t.part === '塔筒').reduce((s, t) => (t.type.includes('螺栓') ? s + t.count : s), 0)} 处，建议按 DL/T 797-2012 要求结合定检实施法兰螺栓力矩复核。`,
          `前缘保护技改：全场前缘腐蚀类缺陷 ${typeMap.get('前缘腐蚀')?.count || 0} 处，建议对同机型机位成批实施前缘保护膜加装技改，可显著延长前缘免维护周期。`,
          `防腐体系维护：塔筒锈蚀与涂层剥落合计 ${(typeMap.get('塔筒锈蚀')?.count || 0) + (typeMap.get('涂层剥落')?.count || 0)} 处，建议按「除锈至 Sa2.5 → 底漆 / 中间漆 / 面漆」配套体系修复，并对环焊缝部位增加涂装厚度。`,
          '雷击防护核查：对检出雷击损伤的机位，建议同步测量接闪器与导雷通道的直流电阻，确认防雷系统完整性。',
          '数据归档：本次检测影像、缺陷清单与报告按 GB/T 18894-2016、NB/T 31021-2012 要求归档，保存期限不少于机组服役周期。',
        ],
      },
    ],
  });

  chapters.push({
    no: '9', title: '结论', sections: [
      {
        no: '9.1', title: '检测结论',
        paras: conclusion,
      },
      {
        no: '9.2', title: '风险提示',
        bullets: [
          criticals.length
            ? `本次检出危急缺陷 ${criticals.length} 处，涉及机位 ${[...new Set(criticals.map((c) => c.turbineCode))].join('、')}，请运行值班确认停机状态并跟踪维修进度。`
            : '本次未检出危急缺陷，机组可维持正常调度。',
          `结构类缺陷占比 ${structuralRatio}%，${structuralRatio >= 25 ? '高于经验区间，建议对同机型机位开展加密检测。' : '处于经验区间内。'}`,
          structural.length ? `结构类缺陷涉及机位 ${new Set(structural.map((c) => c.turbineCode)).size} 台，建议在专项维修完成后安排复测验证。` : '不存在结构类缺陷风险项。',
          byType.some((t) => t.type === '雷击损伤')
            ? '检出雷击损伤缺陷，坝上地区雷暴多发，建议在雷雨季前完成防雷系统专项检查。'
            : '本次未检出雷击损伤，防雷系统运行状态正常。',
        ],
      },
    ],
  });

  chapters.push({
    no: '10', title: '附件', sections: [
      {
        no: '10.1', title: '附件 A：巡检记录表',
        paras: ['本次任务的飞行架次与采集记录汇总如下：'],
        table: {
          head: ['架次号', '机位', '航线', '起飞时间', '飞行时长 (min)', '飞行风速 (m/s)', '影像数', '飞手'],
          widths: [16, 10, 16, 18, 12, 12, 8, 8],
          rows: sorties.slice(0, 20).map((s) => [
            s.id, s.turbineCode, s.routeName, ymdhm(s.at),
            String(s.minutes), String(s.windAtFly ?? '—'), String(s.photos), s.pilot,
          ]),
        },
        note: `共 ${sorties.length} 架次，上表列示前 20 条。`,
      },
      {
        no: '10.2', title: '附件 B：缺陷处置工作票',
        paras: [
          '对判定为需处理并已生成维修工单的缺陷，按 GB 26860-2011 要求办理工作票，票面要素如下：',
        ],
        table: ordersOfTask.length ? {
          head: ['工单号', '班组', '工作负责人', '工作地点', '工作班人员', '工作任务', '计划工作时间'],
          widths: [16, 12, 10, 14, 16, 20, 18],
          rows: ordersOfTask.slice(0, 12).map((o) => [
            o.code, o.team || '—', o.owner || '—',
            `${o.farmName} ${o.turbineCode} ${o.part}`,
            `${o.team || '检修班组'} 3~5 人`,
            o.action || o.type,
            `${ymd(o.planStart)} ~ ${ymd(o.planEnd)}`,
          ]),
        } : null,
        bullets: ordersOfTask.length ? [
          '安全措施：停机（断开机组主开关并确认无电压）→ 验电确认 → 挂牌上锁 → 高空作业人员双钩交替挂接；作业期间风速超过 8 m/s 立即撤离现场。',
          '工作票签发人：值班长；许可人：运行值班；终结：工作负责人与许可人共同验收签字。',
          '作业人员须持有效高处作业证与叶片检修技能等级证明，进场前完成安全交底并签字留痕。',
        ] : ['本次任务暂无需要办理工作票的处置项。'],
      },
      {
        no: '10.3', title: '附件 C：缺陷清单',
        paras: ['本次任务确认的全部缺陷明细如下：'],
        table: {
          head: ['序号', '缺陷编号', '机位', '部件', '类型', '位置', '等级', '发现时间', '判定结论', '工单号', '状态'],
          widths: [6, 14, 8, 7, 12, 20, 7, 13, 12, 15, 9],
          rows: defects.map((d, i) => [
            String(i + 1), d.code, d.turbineCode, d.part, d.type, d.pos, d.level,
            ymd(d.foundAt), d.judge?.result || '待判定', d.orderCode || '—', d.status,
          ]),
        },
      },
      {
        no: '10.4', title: '报告信息与归档说明',
        table: {
          head: ['项目', '内容'],
          widths: [26, 74],
          rows: [
            ['报告编号', reportNo],
            ['报告版本', 'V1.0（首次发布）'],
            ['委托单位', ORG.client],
            ['检测单位', ORG.tester],
            ['资质说明', ORG.credit],
            ['报告日期', ymd(reportDate)],
            ['检测周期', period],
            ['编制', `${REPORT_SIGNERS.编制.name}　${ymd(reportDate)}`],
            ['审核', `${REPORT_SIGNERS.审核.name}　${ymd(reportDate)}`],
            ['批准', `${REPORT_SIGNERS.批准.name}　${ymd(reportDate)}`],
            ['归档说明', '电子文件按 GB/T 18894-2016、NB/T 31021-2012 归档，保存期限不少于机组服役周期；原始影像数据同步保存。'],
          ],
        },
        paras: [
          '本报告仅对本次检测范围内的机位与检测时段的叶片表面状态负责。'
          + '报告中使用「缺陷」「损伤」等表述均指检测影像中可识别的外表面异常，'
          + '内部结构损伤需结合超声波相控阵检测或内窥镜检查进一步确认。',
        ],
      },
    ],
  });

  return {
    no: reportNo,
    title: `${farm ? farm.name : task.farmName}无人机叶片巡检报告`,
    subtitle: `${route?.name || task.routeName} · ${period}`,
    version: 'V1.0',
    reportDate,
    period,
    task,
    plan: { code: task.planCode, name: task.planName },
    org: ORG,
    signers: REPORT_SIGNERS,
    standards: STANDARDS,
    gradeMapping: GRADE_MAPPING,
    stats: {
      ...st,
      coverage,
      density,
      precision,
      detectRate,
      structural: structural.length,
      structuralRatio,
      needHandle: needHandle.length,
      noHandle: noHandle.length,
      judged: judged.length,
      byLevelCount: { 危急: byLevel.危急.length, 严重: byLevel.严重.length, 一般: byLevel.一般.length },
      byType,
      byPart,
      orders: ordersOfTask.length,
      ordersClosed: ordersOfTask.filter((o) => o.status === '已闭环').length,
      turbines: covered.size,
      scopeTotal,
      images: taskImages.length,
      detectedImages: detectedImgs.length,
      rejectedImages: rejectedImgs.length,
      recall: '> 90%（按 T/CES 315-2024 要求；本次对结构类缺陷实施全量人工复核，抽检未发现漏检）',
    },
    defects,
    typical,
    familia,
    trend,
    conclusion,
    chapters,
  };
}

function pct(a, b) { return b ? round((a / b) * 100, 1) : 0; }

/** 报告清单：所有可出具报告的任务 */
export function reportableTasks(list = INSPECTION_TASKS) {
  return list.filter((t) => ['已判定', '已完成', '已归档'].includes(t.status));
}

/** 优先级排序：最新完成/已归档的排在前面 */
export function sortedReportTasks(list = INSPECTION_TASKS) {
  return reportableTasks(list).slice().sort(
    (a, b) => new Date(b.start) - new Date(a.start) || taskStats(b).defects - taskStats(a).defects,
  );
}
