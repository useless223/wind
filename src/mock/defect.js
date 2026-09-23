// 缺陷管理：缺陷规则字典 / 巡检影像 / 缺陷事件 / 合并收敛
//
// 口径：AI 检出率按机型航线的实际经验值设定（叶片环绕 18%、塔筒竖扫 14%、机舱 10%、全域普查 4%），
//       人工复核通过率 85%（驳回主要为误检与重复告警），等级判定按各机型缺陷规则字典的分级阈值。

import { createRng, round, clamp, fmtMD, fmtMDHM, fmtYMD, daysAgo, TODAY } from './rng.js';
import { farms, turbines, turbineById, farmById } from './farm.js';
import { sorties, routeById, DRONES, TEAMS } from './patrol.js';

const rng = createRng(20260921);

export const PARTS = ['叶片', '塔筒', '机舱', '基础'];

/* ---------------- 缺陷规则字典（部件 × 类型 × 分级阈值） ---------------- */
// deadline 为建议处理时限（天）；criterion 为分级判定口径；model 为对应 AI 识别模型
export const DEFECT_RULES = [
  {
    id: 'RULE-BL-01', part: '叶片', type: '前缘腐蚀', code: 'LEP', weight: 30,
    model: 'Blade-LEP v2.3', mAP: 0.91, source: '无人机可见光',
    action: '打磨修形 → 补涂前缘保护漆/贴膜',
    levels: [
      { level: '一般', criterion: '腐蚀宽度 < 5% 弦长，未见玻纤', deadline: 90 },
      { level: '严重', criterion: '腐蚀宽度 5%~15% 弦长，或局部露玻纤', deadline: 30 },
      { level: '危急', criterion: '腐蚀宽度 > 15% 弦长，或延伸至主梁帽区域', deadline: 7 },
    ],
    levelWeights: [82, 16, 2],
  },
  {
    id: 'RULE-BL-02', part: '叶片', type: '叶片裂纹', code: 'CRA', weight: 15,
    model: 'Blade-Crack v3.1', mAP: 0.87, source: '无人机可见光',
    action: '标记裂纹长度与走向 → 严重者停机制定修复方案',
    levels: [
      { level: '一般', criterion: '裂纹长度 < 300mm，位于叶尖后缘', deadline: 90 },
      { level: '严重', criterion: '裂纹长度 300~1000mm，或位于叶中段', deadline: 30 },
      { level: '危急', criterion: '裂纹 > 1000mm、贯穿性、或位于主梁/叶根区域', deadline: 7 },
    ],
    levelWeights: [68, 26, 6],
  },
  {
    id: 'RULE-BL-03', part: '叶片', type: '雷击损伤', code: 'LIG', weight: 6,
    model: 'Blade-Lightning v1.4', mAP: 0.83, source: '无人机可见光',
    action: '评估叶尖接闪器与导雷通道完整性 → 结构修复',
    levels: [
      { level: '一般', criterion: '叶尖漆面烧蚀，接闪器完好', deadline: 90 },
      { level: '严重', criterion: '接闪器灼伤、导雷通道局部损伤', deadline: 30 },
      { level: '危急', criterion: '叶尖击穿分层、导雷通道断裂', deadline: 7 },
    ],
    levelWeights: [70, 25, 5],
  },
  {
    id: 'RULE-BL-04', part: '叶片', type: '叶片污渍', code: 'STA', weight: 5,
    model: 'Blade-Surface v1.1', mAP: 0.94, source: '无人机可见光',
    action: '记录并按季度集中清洗',
    levels: [
      { level: '一般', criterion: '表面积污 < 10%，不影响气动', deadline: 180 },
      { level: '严重', criterion: '表面积污 10%~30%', deadline: 90 },
      { level: '危急', criterion: '油污渗入结构层或大面积结垢', deadline: 30 },
    ],
    levelWeights: [90, 9, 1],
  },
  {
    id: 'RULE-BL-05', part: '叶片', type: '叶片结冰', code: 'ICE', weight: 2,
    model: 'Blade-ICE v1.0', mAP: 0.89, source: '无人机可见光+环境温度',
    action: '触发结冰保护策略，评估停机除冰',
    levels: [
      { level: '一般', criterion: '前缘薄冰，机组降载运行', deadline: 3 },
      { level: '严重', criterion: '冰层导致功率曲线明显偏离', deadline: 2 },
      { level: '危急', criterion: '冰层不均匀，存在不平衡与抛冰风险', deadline: 1 },
    ],
    levelWeights: [58, 32, 10],
  },
  {
    id: 'RULE-TW-01', part: '塔筒', type: '塔筒螺栓松动', code: 'BLT', weight: 11,
    model: 'Tower-Bolt v1.6', mAP: 0.86, source: '无人机可见光 + 人工抽检力矩',
    action: '按力矩标准复紧，超差螺栓更换并做标记线',
    levels: [
      { level: '一般', criterion: '法兰面标记线错位，力矩偏差 < 10%', deadline: 90 },
      { level: '严重', criterion: '力矩偏差 10%~20%，多颗相邻螺栓松动', deadline: 30 },
      { level: '危急', criterion: '力矩偏差 > 20%，或螺栓缺失/断裂', deadline: 7 },
    ],
    levelWeights: [76, 21, 3],
  },
  {
    id: 'RULE-TW-02', part: '塔筒', type: '塔筒锈蚀', code: 'RST', weight: 8,
    model: 'Tower-Corrosion v1.8', mAP: 0.92, source: '无人机可见光 + 红外',
    action: '除锈至 Sa2.5 → 配套防腐涂层修复',
    levels: [
      { level: '一般', criterion: '锈蚀面积 < 2% 单节表面积，未减薄', deadline: 90 },
      { level: '严重', criterion: '锈蚀面积 2%~5%，或出现在环焊缝附近', deadline: 30 },
      { level: '危急', criterion: '锈蚀面积 > 5%，或测厚减薄超设计余量', deadline: 7 },
    ],
    levelWeights: [80, 17, 3],
  },
  {
    id: 'RULE-TW-03', part: '塔筒', type: '涂层剥落', code: 'COT', weight: 5,
    model: 'Tower-Corrosion v1.8', mAP: 0.9, source: '无人机可见光',
    action: '清除失效涂层 → 局部补涂',
    levels: [
      { level: '一般', criterion: '剥落面积 < 3%，基材未锈', deadline: 120 },
      { level: '严重', criterion: '剥落面积 3%~10%，已见锈点', deadline: 45 },
      { level: '危急', criterion: '剥落面积 > 10%，大面积基材外露', deadline: 15 },
    ],
    levelWeights: [82, 16, 2],
  },
  {
    id: 'RULE-NC-01', part: '机舱', type: '油污渗漏', code: 'OIL', weight: 6,
    model: 'Nacelle-Oil v1.3', mAP: 0.88, source: '无人机可见光 + 机舱巡视',
    action: '定位渗漏点 → 更换密封件/油管，清理机舱',
    levels: [
      { level: '一般', criterion: '渗油痕迹，未见油滴', deadline: 60 },
      { level: '严重', criterion: '成滴滴油，油位下降', deadline: 15 },
      { level: '危急', criterion: '油流成线/喷油，存在火灾风险', deadline: 3 },
    ],
    levelWeights: [78, 19, 3],
  },
  {
    id: 'RULE-NC-02', part: '机舱', type: '齿轮箱过热', code: 'GBT', weight: 4,
    model: 'CMS-Thermal v2.0', mAP: 0.93, source: 'SCADA 温度 + 红外',
    action: '核查润滑与散热 → 必要时降载并检查齿面',
    levels: [
      { level: '一般', criterion: '齿轮箱油温 65~75℃，高于同群均值', deadline: 30 },
      { level: '严重', criterion: '油温 75~85℃，或温升速率异常', deadline: 7 },
      { level: '危急', criterion: '油温 > 85℃ 或触发温度保护停机', deadline: 2 },
    ],
    levelWeights: [70, 25, 5],
  },
  {
    id: 'RULE-NC-03', part: '机舱', type: '发电机轴承磨损', code: 'BRG', weight: 4,
    model: 'CMS-Vibration v2.2', mAP: 0.9, source: 'CMS 振动监测',
    action: '振动趋势跟踪 → 安排轴承加脂或更换',
    levels: [
      { level: '一般', criterion: '振动 2.8~4.5 mm/s，趋势平稳', deadline: 60 },
      { level: '严重', criterion: '振动 > 4.5 mm/s，或包络谱出现轴承特征频率', deadline: 15 },
      { level: '危急', criterion: '振动持续上升并伴随温升，触发报警', deadline: 3 },
    ],
    levelWeights: [68, 27, 5],
  },
  {
    id: 'RULE-NC-04', part: '机舱', type: '机舱罩开裂', code: 'NAC', weight: 2,
    model: 'Nacelle-Surface v1.2', mAP: 0.85, source: '无人机可见光',
    action: '密封修补，防止雨水侵入',
    levels: [
      { level: '一般', criterion: '表面细裂纹，长度 < 200mm', deadline: 90 },
      { level: '严重', criterion: '裂纹 > 200mm 或已开口', deadline: 30 },
      { level: '危急', criterion: '罩体破损导致机舱进雨', deadline: 7 },
    ],
    levelWeights: [80, 17, 3],
  },
  {
    id: 'RULE-NC-05', part: '机舱', type: '偏航系统异响', code: 'YAW', weight: 1,
    model: 'CMS-Acoustic v1.0', mAP: 0.81, source: 'CMS 声学 + 机舱巡视',
    action: '检查偏航减速器油位与齿面磨损',
    levels: [
      { level: '一般', criterion: '偏航动作偶发异响', deadline: 60 },
      { level: '严重', criterion: '异响频繁，偏航时间明显变长', deadline: 15 },
      { level: '危急', criterion: '偏航卡滞或对风失效', deadline: 3 },
    ],
    levelWeights: [76, 21, 3],
  },
  {
    id: 'RULE-FD-01', part: '基础', type: '基础环腐蚀', code: 'FND', weight: 1,
    model: 'Foundation v1.0', mAP: 0.84, source: '无人机可见光 + 人工检查',
    action: '除锈防腐，必要时做防水封堵',
    levels: [
      { level: '一般', criterion: '局部锈点，面积 < 1%', deadline: 120 },
      { level: '严重', criterion: '锈蚀面积 1%~3%，密封失效', deadline: 45 },
      { level: '危急', criterion: '锈蚀面积 > 3%，或基础环出现裂纹', deadline: 15 },
    ],
    levelWeights: [82, 15, 3],
  },
  /* ---------------- 混凝土塔筒（混塔）外壁病害 ----------------
     混塔（混凝土-钢混合塔筒）的外壁巡检主要看混凝土表观病害，与钢塔段的
     「锈蚀 / 涂层剥落 / 螺栓松动」是两套完全不同的判据。早期字典只有钢塔口径，
     导致混塔报告只能套用结构检测的通用「病害标度 1~5」——那套标度只有"严重程度"一个轴，
     没有处置时限与责任动作，判完级也推不动事。
     这里按 T/CI 1198-2025《风电机组混凝土塔筒全寿命周期监督技术规范》的 Ⅰ~Ⅳ 级阈值
     折算为平台的三级口径，裂缝以「0.2 / 0.5 mm」为主轴 —— 它同时是预制塔筒出厂验收
     （裂缝宽度 >0.2 mm 且深度 >5 cm 即判严重缺陷）与混凝土规范体系"是否需封闭处理"的分界。
     来源：T/CI 1198-2025《风电机组混凝土塔筒全寿命周期监督技术规范》Ⅰ~Ⅳ 级阈值
     （团体标准，以正式文本为准）、预制高强混凝土风电塔筒生产技术规程出厂外观质量标准。 */
  {
    id: 'RULE-TW-11', part: '塔筒', type: '混凝土裂缝', code: 'CRC', weight: 18,
    model: 'Tower-Crack v1.2', mAP: 0.89, source: '无人机可见光（混凝土段）',
    action: '标记走向与宽度 → 表面封闭或压力注浆，贯穿者停机评估',
    levels: [
      { level: '一般', criterion: '宽度 ≤0.2mm 且长度 ≤200mm，多呈网状/干缩裂缝，非贯穿', deadline: 180 },
      { level: '严重', criterion: '宽度 0.2~0.5mm，或长度 >200mm，或沿主筋方向延伸', deadline: 30 },
      { level: '危急', criterion: '宽度 >0.5mm、贯穿性，或位于预埋件/接缝等应力集中部位', deadline: 7 },
    ],
    levelWeights: [74, 22, 4],
  },
  {
    id: 'RULE-TW-12', part: '塔筒', type: '混凝土剥落', code: 'CSL', weight: 8,
    model: 'Tower-Spall v1.0', mAP: 0.87, source: '无人机可见光（混凝土段）',
    action: '清除松动层 → 修补砂浆/细石混凝土恢复保护层，落实高空坠物防护',
    levels: [
      { level: '一般', criterion: '剥落面积 ≤0.1㎡，未露筋，无松动块体', deadline: 120 },
      { level: '严重', criterion: '面积 0.1~0.5㎡，或局部露筋、边缘已有松动块体', deadline: 30 },
      { level: '危急', criterion: '面积 >0.5㎡，或大面积露筋、存在坠落风险', deadline: 7 },
    ],
    levelWeights: [70, 24, 6],
  },
  {
    id: 'RULE-TW-13', part: '塔筒', type: '蜂窝麻面', code: 'HPN', weight: 12,
    model: 'Tower-Surface v1.1', mAP: 0.9, source: '无人机可见光（混凝土段）',
    action: '表面凿毛清理 → 聚合物砂浆修补；受冻融区域评估抗冻等级',
    levels: [
      { level: '一般', criterion: '单个面积 ≤0.02㎡，表面缺少砂浆但石子未外露成片', deadline: 180 },
      { level: '严重', criterion: '单个 0.02~0.2㎡，或单位面积内密集成片分布', deadline: 60 },
      { level: '危急', criterion: '面积 >0.2㎡ 且伴疏松、深度达保护层，影响耐久性', deadline: 15 },
    ],
    levelWeights: [78, 19, 3],
  },
  {
    id: 'RULE-TW-14', part: '塔筒', type: '露筋', code: 'EXR', weight: 4,
    model: 'Tower-ExposedRebar v1.0', mAP: 0.86, source: '无人机可见光（混凝土段）',
    action: '钢筋除锈 + 阻锈处理 → 恢复保护层厚度，同步排查锈胀开裂',
    levels: [
      { level: '一般', criterion: '外露长度 ≤100mm，钢筋表面无锈胀迹象', deadline: 90 },
      { level: '严重', criterion: '外露长度 100~400mm，或钢筋已见锈蚀', deadline: 30 },
      { level: '危急', criterion: '外露 >400mm，或伴随锈胀开裂、构件承载力受影响', deadline: 7 },
    ],
    levelWeights: [62, 29, 9],
  },
  {
    id: 'RULE-TW-15', part: '塔筒', type: '渗水泛碱', code: 'SEP', weight: 6,
    model: 'Tower-Seepage v1.1', mAP: 0.88, source: '无人机可见光 + 红外',
    action: '定位渗漏源 → 裂缝/接缝封堵 + 排水疏导，清除析出物',
    levels: [
      { level: '一般', criterion: '局部湿痕或泛碱，面积 ≤0.5㎡，无水压渗出', deadline: 120 },
      { level: '严重', criterion: '面积 0.5~2.0㎡，或伴析出物结晶、反复干湿交替', deadline: 30 },
      { level: '危急', criterion: '面积 >2.0㎡，或与裂缝/接缝贯通形成渗流通道', deadline: 7 },
    ],
    levelWeights: [72, 23, 5],
  },
  {
    id: 'RULE-TW-16', part: '塔筒', type: '接缝密封失效', code: 'JST', weight: 3,
    model: 'Tower-Joint v1.0', mAP: 0.85, source: '无人机可见光（水平/垂直拼接缝）',
    action: '清除失效密封胶 → 重新灌注，复核水平接缝结构胶密实度',
    levels: [
      { level: '一般', criterion: '密封胶局部开裂，缝隙宽度 ≤2mm，未形成渗水', deadline: 120 },
      { level: '严重', criterion: '缝隙宽度 >2mm，或密封胶整段脱落、明显渗水', deadline: 30 },
      { level: '危急', criterion: '接缝张开并伴随错台，或雨水直灌筒内、疑似结构胶失效', deadline: 7 },
    ],
    levelWeights: [66, 27, 7],
  },
  {
    id: 'RULE-TW-17', part: '塔筒', type: '混凝土碳化', code: 'CRB', weight: 2,
    model: 'Tower-Carbonation v1.0', mAP: 0.82, source: '无人机可见光（色差）+ 现场酚酞试剂复核',
    action: '表面防护涂层封闭，阻断 CO₂ 侵入；伴锈蚀者同步阻锈处理',
    levels: [
      { level: '一般', criterion: '碳化深度 ≤1/3 保护层厚度，无钢筋锈蚀迹象', deadline: 180 },
      { level: '严重', criterion: '碳化深度 >1/3 保护层厚度，或已见钢筋锈蚀迹象', deadline: 60 },
      { level: '危急', criterion: '碳化前锋已达钢筋层且伴随锈胀开裂', deadline: 15 },
    ],
    levelWeights: [76, 20, 4],
  },
];

export const ruleByType = Object.fromEntries(DEFECT_RULES.map((r) => [r.type, r]));
export const ruleById = Object.fromEntries(DEFECT_RULES.map((r) => [r.id, r]));

/** 各部件下的缺陷类型（供筛选联动） */
export const typesByPart = (() => {
  const m = {};
  for (const r of DEFECT_RULES) (m[r.part] ||= []).push(r.type);
  return m;
})();

/* ---------------- 部位位置描述 ---------------- */
const BLADE_FACES = ['迎风面', '背风面', '前缘', '后缘'];
function locationText(part, type) {
  const r = rng;
  if (part === '叶片') {
    const blade = r.int(1, 3);
    const face = r.pick(BLADE_FACES);
    const fromRoot = r.int(3, 68);
    return `叶片${blade} ${face} 距叶根 ${fromRoot}m`;
  }
  if (part === '塔筒') {
    const seg = r.int(1, 5);
    const az = r.pick(['0°', '90°', '180°', '270°']);
    const h = r.int(6, 105);
    return `塔筒第${seg}节 H${h}m ${az}方位`;
  }
  if (part === '机舱') {
    if (type === '齿轮箱过热') return '齿轮箱 一级行星级 油温测点';
    if (type === '发电机轴承磨损') return '发电机 驱动端轴承 DE';
    if (type === '偏航系统异响') return '偏航减速器 2# 齿面';
    return `机舱罩 ${r.pick(['顶部', '左侧', '右侧', '尾部导流罩'])}`;
  }
  return `基础环 第${r.int(1, 4)}象限`;
}

/** 检测框（归一化）：叶片细长、塔筒竖长、机舱近方形 */
function makeBox(part, type) {
  if (part === '叶片') {
    const w = rng.float(0.26, 0.52);
    const h = rng.float(0.05, 0.11);
    return [round(rng.float(0.12, 0.86 - w), 3), round(rng.float(0.2, 0.78 - h), 3), round(w, 3), round(h, 3)];
  }
  if (part === '塔筒') {
    const w = rng.float(0.1, 0.2);
    const h = rng.float(0.26, 0.5);
    return [round(rng.float(0.16, 0.84 - w), 3), round(rng.float(0.14, 0.7 - h), 3), round(w, 3), round(h, 3)];
  }
  const w = rng.float(0.14, 0.28);
  const h = rng.float(0.12, 0.24);
  return [round(rng.float(0.14, 0.84 - w), 3), round(rng.float(0.16, 0.74 - h), 3), round(w, 3), round(h, 3)];
}

/* ---------------- 由架次生成巡检影像 ---------------- */
const REJECT_REASONS = ['误检（反光/阴影/水渍）', '重复告警（同部位已确认）', '非结构类干扰（鸟粪/虫迹）', '图像质量不足，需重拍'];

// 各航线的检出率（经验值）
const DETECT_RATE = { 'RT-BLADE': 0.18, 'RT-TOWER': 0.14, 'RT-NACELLE': 0.1, 'RT-FULL': 0.04 };

export const images = [];
let imgSeq = 0;

/**
 * 由「单个架次」生成该架次采集的影像并做 AI 识别。
 * 演示数据初始化与「执行工作台」实时执行共用同一套生成逻辑，保证口径一致。
 * @param {object} s      架次记录
 * @param {boolean} auto   是否按经验通过率自动完成人工复核（初始化时为 true；
 *                         执行工作台新采集的影像置 false，进入待复核队列）
 */
/**
 * 影像主键索引。
 * ⚠️ 必须是「可增量写入的对象」而不是模块装载时的一次性快照：
 *   执飞（executeTurbine / autoExecute）会在运行期持续 genImagesForSortie，
 *   这些新影像若没被登记，DefectDetail 里 imageById[id] 就是 undefined，
 *   表现为抽屉显示「undefined · — · 高度 undefinedm」。
 *   故此处提前声明空索引，由 genImagesForSortie 边生成边登记。
 */
export const imageById = {};

export function genImagesForSortie(s, { auto = true } = {}) {
  const route = routeById[s.routeId];
  const object = route.object;
  const rate = DETECT_RATE[s.routeId];
  const out = [];
  for (let i = 0; i < s.photos; i++) {
    const at = new Date(s.at.getTime() + Math.round((i / s.photos) * s.minutes * 60000));
    const img = {
      id: `IMG-${String(++imgSeq).padStart(6, '0')}`,
      seq: imgSeq,
      sortieId: s.id,
      taskId: s.taskId || null,
      taskCode: s.taskCode || null,
      farmId: s.farmId,
      farmName: s.farmName,
      turbineId: s.turbineId,
      turbineCode: s.turbineCode,
      routeId: s.routeId,
      routeName: s.routeName,
      device: DRONES.find((d) => d.id === s.droneId)?.name || s.droneId,
      at,
      alt: s.routeId === 'RT-FULL' ? 120 : Math.round(rng.float(6, 130)),
      dist: s.routeId === 'RT-FULL' ? 120 : Math.round(rng.float(10, 20)),
      bg: (imgSeq % 4) + 1,
      // AI 识别结果
      hasDefect: false,
      aiType: null,
      aiPart: object === '场区' ? '场区' : object,
      aiConf: null,
      box: null,
      auditStatus: null, // 已确认 / 已驳回 / null(未检出)
      rejectReason: null,
      eventId: null,
      reviewedBy: null,
      reviewedAt: null,
    };
    if (object !== '场区' && rng.next() < rate) {
      // 命中：类型按字典权重的部件内再抽样
      const candidates = DEFECT_RULES.filter((r) => r.part === img.aiPart);
      const rule = rng.weighted(candidates.map((r) => ({ w: r.weight, v: r }))).v;
      const level = rng.weighted(rule.levelWeights.map((w, idx) => ({ w, v: rule.levels[idx] }))).v;
      img.hasDefect = true;
      img.aiType = rule.type;
      img.aiConf = round(clamp(rng.gauss(rule.mAP, 0.06), 0.5, 0.995), 3);
      img.box = makeBox(rule.part, rule.type);
      img.pos = locationText(rule.part, rule.type);
      img.ruleId = rule.id;
      img.level = level.level;
      img.criterion = level.criterion;
      img.deadline = level.deadline;
      img.model = rule.model;
      if (auto) {
        // 人工复核：通过率 85%
        const pass = rng.next() < 0.85;
        img.auditStatus = pass ? '已确认' : '已驳回';
        img.reviewedBy = rng.pick(['孙涛', '周敏', '李强', '刘洋']);
        img.reviewedAt = new Date(at.getTime() + rng.int(20, 900) * 60000);
        if (!pass) img.rejectReason = rng.pick(REJECT_REASONS);
      }
    }
    images.push(img);
    imageById[img.id] = img;
    out.push(img);
  }
  return out;
}

for (const s of sorties) genImagesForSortie(s, { auto: true });

/* ---------------- 待审核队列 ---------------- */
// 当日的 AI 检出尚未经人工复核（真实流程中复核在采集当日完成）
const todayStr = new Date().toDateString();
for (const i of images) {
  if (i.hasDefect && new Date(i.at).toDateString() === todayStr) {
    i.auditStatus = null;
    i.reviewedBy = null;
    i.reviewedAt = null;
    i.rejectReason = null;
  }
}

/** 待人工复核的影像（数据审核工作台的输入） */
export const pendingAudit = () => images.filter((i) => i.hasDefect && !i.auditStatus);

/* ---------------- 缺陷事件（由已确认的检出生成） ---------------- */

/**
 * 缺陷事件状态（按流转顺序）。
 *
 * 与工单状态同词，但多一个前置态「待判定」：
 *   待判定 → 人工判定为「需处理」 → 待派单 → 已派单 → 执行中 → 待验收 → 已闭环
 * 判定为「持续观察 / 无需处理」的缺陷不进入工单流程，直接置为「已闭环」。
 *
 * ⚠️ 「待判定」与「待派单」不可混用：
 *   待判定 = 还没有人工结论（不知道要不要修）
 *   待派单 = 已判定为需处理，但还没生成维修工单（知道要修，等派工）
 * 两者在列表筛选、统计口径（defectStats.pendingJudge / pendingOrder）与
 * 派单入口上完全不同，早期版本把新上报缺陷直接写成「待派单」，
 * 会出现「没判定就已在派单池」的矛盾，故此处显式区分。
 */
export const DEFECT_STATUSES = ['待判定', '待派单', '已派单', '执行中', '待验收', '已闭环'];

/** 尚未进入工单流程的缺陷状态（判定前 / 判定为需处理但未派工） */
export const PRE_ORDER_STATUSES = ['待判定', '待派单'];

// 与巡检计划 / 检修工单共用同一套班组口径，避免跨模块出现选不中的班组名
const ASSIGNEES = [...TEAMS, '外委·金风服务'];

/**
 * 缺陷事件状态：与「处理时限」挂钩，体现真实运维的优先级差异。
 *   · 危急缺陷 7 天内必须闭环，时限用尽时绝大多数已闭环
 *   · 严重缺陷 30 天时限，会被优先排入检修计划
 *   · 一般缺陷 90 天时限，纳入批次集中处理，因此在办存量最大（这正是 AI 缺陷库的价值所在）
 * 以「时限消耗度 = 已过天数 / 处理时限」分档给出闭环概率，未闭环的按剩余时限分配流转阶段。
 */
function pickStatus(level, foundAt, deadlineDays) {
  const ageDays = (Date.now() - foundAt.getTime()) / 86400000;
  const used = clamp(ageDays / Math.max(deadlineDays, 1), 0, 1.6);
  const tier = {
    危急: [0.96, 0.72, 0.30],
    严重: [0.92, 0.58, 0.22],
    一般: [0.66, 0.32, 0.08],
  }[level] || [0.6, 0.3, 0.1];
  const pClose = used >= 1 ? tier[0] : used >= 0.6 ? tier[1] : tier[2];
  if (rng.next() < pClose) return '已闭环';
  // 时限已耗尽仍未闭环 → 多数停在流转末段，形成超期
  if (used >= 1) {
    return rng.weighted([{ w: 1, v: '已派单' }, { w: 6, v: '执行中' }, { w: 5, v: '待验收' }]).v;
  }
  if (used >= 0.6) {
    return rng.weighted([{ w: 2, v: '待派单' }, { w: 5, v: '已派单' }, { w: 6, v: '执行中' }, { w: 4, v: '待验收' }]).v;
  }
  return rng.weighted([{ w: 6, v: '待派单' }, { w: 5, v: '已派单' }, { w: 3, v: '执行中' }, { w: 1, v: '待验收' }]).v;
}

export const events = [];
let evSeq = 0;

for (const img of images) {
  if (img.auditStatus !== '已确认' || !img.hasDefect) continue;
  const t = turbineById[img.turbineId];
  const rule = ruleById[img.ruleId];
  const status = pickStatus(img.level, img.at, img.deadline);
  const deadlineAt = new Date(img.at.getTime() + img.deadline * 86400000);
  const closed = status === '已闭环';
  const overdue = !closed && deadlineAt < new Date();

  const ev = {
    id: `EV-${String(++evSeq).padStart(5, '0')}`,
    code: `${t.farmId}-${img.aiType.slice(0, 2)}-${String(evSeq).padStart(5, '0')}`,
    turbineId: t.id,
    turbineCode: t.code,
    farmId: t.farmId,
    farmName: t.farmName,
    model: t.model,
    part: rule.part,
    type: img.aiType,
    level: img.level,
    criterion: img.criterion,
    ruleId: rule.id,
    pos: img.pos,
    foundAt: img.at,
    source: rule.source,
    // 巡检任务归属（由 inspection.js 依据架次回填）
    taskId: null,
    taskCode: null,
    planId: null,
    planCode: null,
    sortieId: img.sortieId,
    aiModel: img.model,
    aiConf: img.aiConf,
    imageId: img.id,
    images: [img.id],
    status,
    overdue,
    deadlineAt,
    daysLeft: Math.round((deadlineAt - TODAY) / 86400000),
    assignee: status === '待派单' ? null : rng.pick(ASSIGNEES),
    action: rule.action,
    orderId: null,
    mergedCount: 1,
    closedAt: closed ? new Date(img.at.getTime() + rng.int(1, img.deadline) * 86400000) : null,
    // 人工判定（step4）：判断「是否需要处理」
    judge: null,
  };
  img.eventId = ev.id;
  events.push(ev);
}

// 为事件补充同架次的关联取证影像（多角度/近距离），并补齐无人机的留档影像
// 先按架次建索引，避免 事件数 × 影像数 的平方级遍历
const imagesBySortie = new Map();
for (const i of images) {
  if (!imagesBySortie.has(i.sortieId)) imagesBySortie.set(i.sortieId, []);
  imagesBySortie.get(i.sortieId).push(i);
}

for (const ev of events) {
  const main = imageById[ev.imageId];
  const pool = imagesBySortie.get(main.sortieId) || [];
  const extra = [];
  for (const i of pool) {
    if (extra.length >= 6) break;
    if (i.id === main.id || i.hasDefect || i.eventId) continue;
    extra.push(i);
  }
  const picked = extra.slice(0, rng.int(2, 6));
  for (const i of picked) i.eventId = ev.id;
  ev.images = [main.id, ...picked.map((i) => i.id)];
}

/* ---------------- 在线监测派生事件（非影像来源） ---------------- */
// 齿轮箱过热、轴承磨损、偏航异响、叶片结冰、基础环腐蚀等来自 CMS 振动/温度监测与人工巡视，
// 不进入影像流转漏斗，但同样形成缺陷事件并参与派工。
const MONITOR_SOURCES = [
  { type: '发电机轴承磨损', rule: 'RULE-NC-03', n: 70, source: 'CMS 振动监测' },
  { type: '齿轮箱过热', rule: 'RULE-NC-02', n: 65, source: 'SCADA 温度 + 红外' },
  { type: '基础环腐蚀', rule: 'RULE-FD-01', n: 28, source: '人工巡视' },
  { type: '偏航系统异响', rule: 'RULE-NC-05', n: 25, source: 'CMS 声学监测' },
  { type: '叶片结冰', rule: 'RULE-BL-05', n: 22, source: '环境温度 + SCADA' },
  { type: '塔筒螺栓松动', rule: 'RULE-TW-01', n: 20, source: '人工力矩抽检' },
];

let monitorSeq = 0;
for (const src of MONITOR_SOURCES) {
  const rule = ruleById[src.rule];
  for (let i = 0; i < src.n; i++) {
    const t = turbines[rng.int(0, turbines.length - 1)];
    // 事件编号必须全局唯一：早期按每类来源各自从 1 计数，导致 6 类来源之间编号撞车，
    // 同一 id 在缺陷库里出现多次、工单库里挂上多张工单。改为全局自增。
    const seqNo = ++monitorSeq;
    const level = rng.weighted(rule.levelWeights.map((w, idx) => ({ w, v: rule.levels[idx] }))).v;
    const foundAt = new Date(daysAgo(0).getTime() - rng.int(0, 30) * 86400000 + rng.int(6, 22) * 3600000);
    const status = pickStatus(level.level, foundAt, level.deadline);
    const deadlineAt = new Date(foundAt.getTime() + level.deadline * 86400000);
    const closed = status === '已闭环';
    const ev = {
      id: `EV-M${String(seqNo).padStart(4, '0')}`,
      code: `${t.farmId}-MON-${String(seqNo).padStart(4, '0')}`,
      turbineId: t.id,
      turbineCode: t.code,
      farmId: t.farmId,
      farmName: t.farmName,
      model: t.model,
      part: rule.part,
      type: src.type,
      level: level.level,
      criterion: level.criterion,
      ruleId: rule.id,
      pos: locationText(rule.part, src.type),
      foundAt,
      source: src.source,
      taskId: null,
      taskCode: null,
      planId: null,
      planCode: null,
      sortieId: null,
      aiModel: rule.model,
      aiConf: null,
      imageId: null,
      images: [],
      status,
      overdue: !closed && deadlineAt < new Date(),
      deadlineAt,
      daysLeft: Math.round((deadlineAt - TODAY) / 86400000),
      assignee: status === '待派单' ? null : rng.pick(ASSIGNEES),
      action: rule.action,
      orderId: null,
      mergedCount: 1,
      closedAt: closed ? new Date(foundAt.getTime() + rng.int(1, level.deadline) * 86400000) : null,
      fromMonitor: true,
      judge: null,
    };
    events.push(ev);
  }
}

// 监测类事件按机位·部件·类型收敛
for (const e of events) {
  if (!e.fromMonitor) continue;
  const dup = events.find(
    (x) => x !== e && x.turbineId === e.turbineId && x.part === e.part && x.type === e.type && x.foundAt < e.foundAt,
  );
  if (dup) {
    e.mergedInto = dup.id;
    dup.mergedCount = (dup.mergedCount || 1) + 1;
  }
}

/* ---------------- 同部位重复缺陷收敛（合并管理） ---------------- */
export const mergeGroups = (() => {
  const key = (e) => `${e.turbineId}|${e.part}|${e.type}`;
  const m = new Map();
  for (const e of events) {
    const k = key(e);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(e);
  }
  const evById = new Map(events.map((e) => [e.id, e]));
  const LEVEL_ORDER = { 一般: 0, 严重: 1, 危急: 2 };
  const out = [];
  for (const [k, list] of m) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.foundAt - b.foundAt);
    const first = list[0];
    const worst = list.reduce((w, x) => (LEVEL_ORDER[x.level] > LEVEL_ORDER[w] ? x.level : w), '一般');
    out.push({
      id: `MG-${out.length + 1}`,
      key: k,
      turbineId: first.turbineId,
      turbineCode: first.turbineCode,
      farmId: first.farmId,
      farmName: first.farmName,
      part: first.part,
      type: first.type,
      level: worst,
      mergeCount: list.length,
      firstFound: first.foundAt,
      lastFound: list[list.length - 1].foundAt,
      eventIds: list.map((x) => x.id),
      eventId: first.id,
      rule: '同机位 · 同部件 · 同类型，间隔 ≤ 30 天自动收敛',
      status: '已合并',
    });
    // 收敛后事件只保留最早一条，其余标记为已合并
    for (let i = 1; i < list.length; i++) {
      list[i].mergedInto = first.id;
      list[i].mergedCount = list.length;
    }
    first.mergedCount = list.length;
  }
  return out.sort((a, b) => b.mergeCount - a.mergeCount);
})();

/* ---------------- 聚合统计 ---------------- */
// 演示环境支持在线复核/上报/判定，统计量须随内存数据实时变化，
// 因此以 Proxy 暴露：读取任意字段时按当前 images / events 重新汇总。
function computeDefectStats() {
  const detected = images.filter((i) => i.hasDefect).length;
  const confirmed = events.length;
  const fromImage = events.filter((e) => !e.fromMonitor).length;
  const fromMonitor = events.filter((e) => e.fromMonitor).length;
  const rejected = images.filter((i) => i.auditStatus === '已驳回').length;
  const byLevel = { 一般: 0, 严重: 0, 危急: 0 };
  const byPart = {};
  for (const e of events) {
    byLevel[e.level] = (byLevel[e.level] || 0) + 1;
    byPart[e.part] = (byPart[e.part] || 0) + 1;
  }
  return {
    images: images.length,
    detected,
    confirmed,
    fromImage,
    fromMonitor,
    rejected,
    detectRate: images.length ? round((detected / images.length) * 100, 1) : 0,
    passRate: detected ? round((fromImage / detected) * 100, 1) : 0,
    byLevel,
    byPart,
    overdue: events.filter((e) => e.overdue).length,
    open: events.filter((e) => e.status !== '已闭环' && !e.mergedInto).length,
    pendingJudge: events.filter((e) => e.taskId && !e.judge && !e.mergedInto).length,
    judged: events.filter((e) => !!e.judge).length,
    needHandle: events.filter((e) => e.judge?.result === '需处理').length,
    /** 已判定为需处理、但尚未生成维修工单（= 待派单池，step6 的入口） */
    pendingOrder: events.filter((e) => e.judge?.result === '需处理' && !e.orderId && !e.mergedInto).length,
    noHandle: events.filter((e) => e.judge && e.judge.result !== '需处理').length,
  };
}

export const defectStats = new Proxy({}, {
  get: (_, k) => computeDefectStats()[k],
  has: (_, k) => k in computeDefectStats(),
  ownKeys: () => Reflect.ownKeys(computeDefectStats()),
  getOwnPropertyDescriptor: (_, k) => (
    k in computeDefectStats()
      ? { configurable: true, enumerable: true, value: computeDefectStats()[k] }
      : undefined
  ),
});

export const defectStatsSnapshot = computeDefectStats;

/** 单机在办缺陷数（驾驶舱 3D 与台账用） */
export const defectCountByTurbine = (() => {
  const m = {};
  for (const e of events) {
    if (e.status === '已闭环') continue;
    m[e.turbineId] = (m[e.turbineId] || 0) + 1;
  }
  return m;
})();

/** 单机缺陷明细 */
export function eventsOfTurbine(turbineId) {
  return events.filter((e) => e.turbineId === turbineId).sort((a, b) => b.foundAt - a.foundAt);
}

/** 单机最大缺陷等级 */
export function worstLevelOfTurbine(turbineId) {
  const list = eventsOfTurbine(turbineId).filter((e) => e.status !== '已闭环' && !e.mergedInto);
  if (list.some((e) => e.level === '危急')) return '危急';
  if (list.some((e) => e.level === '严重')) return '严重';
  return list.length ? '一般' : null;
}

/* ---------------- 人工复核（数据审核工作台的写操作） ---------------- */
let auditSeq = 0;

/**
 * 复核通过：按人工确认后的类型与等级生成缺陷事件。
 * 巡检执行工作台（按任务上报缺陷）与数据审核工作台（影像复核）共用本函数，
 * 前者额外传入 taskId / planId，使缺陷事件可回溯到「某次巡检任务」。
 */
export function confirmImage(img, { type, level, operator = 'admin', taskId = null, taskCode = null, planId = null, planCode = null } = {}) {
  const rule = ruleByType[type || img.aiType];
  const lv = level || img.level || '一般';
  const lvObj = rule?.levels.find((l) => l.level === lv) || { criterion: '人工判定', deadline: 90 };
  const t = turbineById[img.turbineId];

  img.auditStatus = '已确认';
  img.aiType = type || img.aiType;
  img.aiPart = rule?.part || img.aiPart;
  img.level = lv;
  img.criterion = lvObj.criterion;
  img.deadline = lvObj.deadline;
  img.ruleId = rule?.id;
  img.model = rule?.model;
  img.reviewedBy = operator;
  img.reviewedAt = new Date();
  img.rejectReason = null;

  const deadlineAt = new Date(Date.now() + lvObj.deadline * 86400000);
  const ev = {
    id: `EV-U${String(++auditSeq).padStart(4, '0')}`,
    code: `${t.farmId}-${(type || img.aiType).slice(0, 2)}-U${String(auditSeq).padStart(4, '0')}`,
    turbineId: t.id,
    turbineCode: t.code,
    farmId: t.farmId,
    farmName: t.farmName,
    model: t.model,
    part: rule?.part || img.aiPart,
    type: type || img.aiType,
    level: lv,
    criterion: lvObj.criterion,
    ruleId: rule?.id,
    pos: img.pos || `${rule?.part || img.aiPart} 人工复核确认`,
    foundAt: img.at,
    source: rule?.source || '无人机可见光',
    taskId: taskId || img.taskId || null,
    taskCode: taskCode || img.taskCode || null,
    planId,
    planCode,
    sortieId: img.sortieId,
    aiModel: rule?.model,
    aiConf: img.aiConf,
    imageId: img.id,
    images: [img.id],
    status: '待判定',
    overdue: false,
    deadlineAt,
    daysLeft: lvObj.deadline,
    assignee: null,
    action: rule?.action || '按标准措施处理',
    orderId: null,
    mergedCount: 1,
    closedAt: null,
    judge: null,
  };
  // 同架次的正常影像作为关联取证
  const pool = imagesBySortie.get(img.sortieId) || [];
  const extra = pool.filter((i) => i.id !== img.id && !i.hasDefect && !i.eventId).slice(0, 3);
  for (const i of extra) i.eventId = ev.id;
  ev.images = [img.id, ...extra.map((i) => i.id)];

  img.eventId = ev.id;
  events.push(ev);
  return ev;
}

/** 复核驳回 */
export function rejectImage(img, reason, operator = 'admin') {
  img.auditStatus = '已驳回';
  img.rejectReason = reason;
  img.reviewedBy = operator;
  img.reviewedAt = new Date();
  return img;
}

export const REJECT_REASON_OPTIONS = REJECT_REASONS;

/* ---------------- 人工判定（step4：判断是否需要进行处理） ---------------- */
// 判定结论：需处理（转工单） / 持续观察（不立即处理，纳入趋势跟踪） / 无需处理（不影响运行，归档）
export const JUDGE_RESULTS = [
  {
    key: '需处理', label: '需处理', color: '#ff4d5e',
    desc: '缺陷已影响结构安全或发电性能，须转入维修工单处置',
  },
  {
    key: '持续观察', label: '持续观察', color: '#f59e0b',
    desc: '当前程度可接受，暂不处置，纳入劣化趋势跟踪，下个巡检周期复测',
  },
  {
    key: '无需处理', label: '无需处理', color: '#0d9488',
    desc: '属表面瑕疵或误判，不影响运行，记录归档',
  },
];

/** 判定后的处置方式（需处理时才需要选择） */
export const HANDLE_MODES = ['立即处理（抢修）', '计划处理（纳入检修计划）', '批次处理（集中消缺）'];

/**
 * 按等级确定处置方式，与 NB/T 10561-2021 的分级处置要求一致：
 *   危急（C 级）→ 立即停机，72 h 内出具专项维修方案
 *   严重（B 级）→ 30 天内完成打磨、填补与涂层恢复
 *   一般（A 级）→ 记录并纳入批次集中消缺 / 下次检修计划
 */
export function handleModeOf(level) {
  if (level === '危急') return '立即处理（抢修）';
  if (level === '严重') return '计划处理（纳入检修计划）';
  return '批次处理（集中消缺）';
}

/** 判定模板（提高真实运维中的录入效率） */
export const JUDGE_TEMPLATES = {
  需处理: '经现场影像复核与历史劣化对比，该缺陷已超出可接受范围，判定为需处理。',
  持续观察: '缺陷程度处于可接受区间，暂不具备处置条件，纳入趋势跟踪，下个巡检周期复测。',
  无需处理: '结合多角度影像与位置核查，判定为表面瑕疵，不影响叶片气动与结构安全，予以归档。',
};

let judgeSeq = 0;

/**
 * 对缺陷事件写入人工判定结论。
 * 判定为「需处理」时同步把事件置为待派单（否则缺陷无工单可派），
 * 并把人工确认后的等级回写，处理时限随等级重算。
 */
export function applyJudgment(ev, { result, level, handleMode, remark, by = 'admin' } = {}) {
  const lv = level || ev.level;
  const rule = ruleById[ev.ruleId] || ruleByType[ev.type];
  const lvObj = rule?.levels.find((l) => l.level === lv) || { criterion: '人工判定', deadline: 90 };

  ev.level = lv;
  ev.criterion = lvObj.criterion;
  // 时限以「判定日」为起点重算，而非发现日——判定才是责任计时起点
  ev.deadlineAt = new Date(Date.now() + lvObj.deadline * 86400000);
  ev.daysLeft = lvObj.deadline;

  ev.judge = {
    id: `JD-${String(++judgeSeq).padStart(4, '0')}`,
    result,
    level: lv,
    handleMode: result === '需处理' ? (handleMode || handleModeOf(lv)) : '不处置',
    remark: remark || JUDGE_TEMPLATES[result] || '',
    by,
    at: new Date(),
    deadlineDays: lvObj.deadline,
  };

  if (result === '需处理') {
    // 待判定 / 待派单 → 进入派单池；已派单及之后的状态不倒退
    if (PRE_ORDER_STATUSES.includes(ev.status) || !ev.status) ev.status = '待派单';
    ev.overdue = false;
  } else {
    // 无需处理/持续观察：脱离工单流程，直接归档
    if (!ev.orderId) {
      ev.status = '已闭环';
      ev.closedAt = new Date();
      ev.overdue = false;
      ev.closedByJudge = true;
    }
  }
  return ev.judge;
}

/** 某次巡检任务发现的缺陷（含执行工作台实时上报） */
export function defectsOfTask(taskId) {
  return events.filter((e) => e.taskId === taskId).sort(
    (a, b) => ({ 危急: 0, 严重: 1, 一般: 2 }[a.level] - { 危急: 0, 严重: 1, 一般: 2 }[b.level]) || (a.foundAt - b.foundAt),
  );
}

/**
 * 某次巡检任务的「人工判定」完成度（step4 的收口口径）。
 * 任务要走到「已判定」并出具报告，前提是本任务名下缺陷全部有判定结论。
 * 已合并（mergedInto）的缺陷不占判定名额。
 */
export function judgeProgressOfTask(taskId) {
  const ds = defectsOfTask(taskId).filter((e) => !e.mergedInto);
  const pending = ds.filter((e) => !e.judge);
  return {
    total: ds.length,
    judged: ds.length - pending.length,
    pending: pending.length,
    pendingList: pending,
    allJudged: pending.length === 0,
  };
}

/** 待人工判定的缺陷（巡检已上报、尚未判定） */
export const pendingJudge = () => events.filter((e) => !e.judge && !e.mergedInto && !e.fromMonitor);

export { fmtMD, fmtMDHM, fmtYMD, daysAgo, TODAY, farms, turbines, farmById };
