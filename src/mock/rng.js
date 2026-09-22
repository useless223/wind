// 确定性伪随机数（演示数据可复现：同一 seed 每次刷新结果一致）

export function createRng(seed = 1) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    float: (a, b) => a + next() * (b - a),
    int: (a, b) => Math.floor(a + next() * (b - a + 1)),
    bool: (p = 0.5) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    /** entries: [{ w, ...}]，按权重抽样 */
    weighted(entries) {
      let total = 0;
      for (const e of entries) total += e.w;
      let r = next() * total;
      for (const e of entries) {
        r -= e.w;
        if (r <= 0) return e;
      }
      return entries[entries.length - 1];
    },
    /** 正态分布（Box-Muller） */
    gauss(mu = 0, sigma = 1) {
      let u = 0;
      let v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      return mu + sigma * Math.sqrt(-2 * Math.log(Math.min(u, 1 - 1e-12))) * Math.cos(2 * Math.PI * v);
    },
    /** Weibull 分布采样：风电风速建模的标准分布，k≈2 为瑞利特例，c 为尺度参数 */
    weibull(k, c) {
      const u = Math.min(next(), 1 - 1e-12);
      return c * Math.pow(-Math.log(1 - u), 1 / k);
    },
  };
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const round = (v, n = 1) => Number(v.toFixed(n));

/* ---------- 日期工具：所有演示数据以「今天」为基准滚动 ---------- */
export const TODAY = (() => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
})();

export const DAY = 86400000;

/** offset 天前的 Date（offset=0 为今天） */
export function daysAgo(offset) {
  return new Date(TODAY.getTime() - offset * DAY);
}

/** MM-DD */
export function fmtMD(d) {
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD */
export function fmtYMD(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD HH:mm */
export function fmtYMDHM(d) {
  return `${fmtYMD(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** MM-DD HH:mm */
export function fmtMDHM(d) {
  return `${fmtMD(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 近 n 天日期数组（含今天，升序） */
export function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(daysAgo(i));
  return out;
}
