// 缺陷检测影像示意图（用于巡检报告 Word 版嵌入）
//
// 演示环境没有真实影像文件，此处按部件生成与平台影像墙一致的示意画面：
// 同样的取景构图 + AI 检测框 + 标签，使 Word 报告中的"缺陷照片"与网页版观感一致。
// 输出 SVG 字符串，再经 svgToPngBase64 转 PNG 供 Word 嵌入。

const LEVEL_COLOR = { 危急: '#ff4d5e', 严重: '#ffb020', 一般: '#35c6de' };

const VARIANT = { 叶片: 'blade', 塔筒: 'tower', 机舱: 'nacelle', 基础: 'foundation' };

/**
 * 生成一张检测影像示意图。
 * @param {object} o
 * @param {string} o.part    部件（叶片/塔筒/机舱/基础）
 * @param {number[]} [o.box] 归一化检测框 [x, y, w, h]
 * @param {string} [o.level] 缺陷等级，决定检测框配色
 * @param {string} [o.label] 检测框标签
 * @param {string} [o.caption] 底部信息条内容
 * @param {number} [o.w] 画布宽（默认 960）
 * @param {number} [o.h] 画布高（默认 540）
 */
export function defectImageSvg({ part = '叶片', box, level = '一般', label = '', caption = '', w = 960, h = 540 } = {}) {
  const v = VARIANT[part] || 'blade';
  const color = LEVEL_COLOR[level] || '#6fa9c4';
  const u = 'g';
  const S = `url(#${u}s)`;
  const G = `url(#${u}g)`;
  const B = `url(#${u}b)`;
  const T = `url(#${u}t)`;
  const N = `url(#${u}n)`;
  const V = `url(#${u}v)`;

  const defs = `
<defs>
  <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#8fb6d9"/><stop offset="55%" stop-color="#c3d6e6"/><stop offset="100%" stop-color="#e3ecf2"/>
  </linearGradient>
  <linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#8d9a6a"/><stop offset="100%" stop-color="#5d6b45"/>
  </linearGradient>
  <linearGradient id="${u}b" x1="0" y1="1" x2="1" y2="0">
    <stop offset="0%" stop-color="#eef3f8"/><stop offset="45%" stop-color="#dbe4ec"/><stop offset="100%" stop-color="#b7c4d2"/>
  </linearGradient>
  <linearGradient id="${u}t" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="#9aa8b6"/><stop offset="28%" stop-color="#e8eef4"/><stop offset="62%" stop-color="#cdd8e2"/><stop offset="100%" stop-color="#8b99a7"/>
  </linearGradient>
  <linearGradient id="${u}n" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#eef3f8"/><stop offset="100%" stop-color="#aebbc9"/>
  </linearGradient>
  <linearGradient id="${u}v" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="rgba(0,0,0,0)"/><stop offset="100%" stop-color="rgba(0,0,0,0.18)"/>
  </linearGradient>
</defs>`;

  // 三种部件构图按 16:9 缩放（原设计基于 320×200，此处等比放大到 w×h）
  const sx = w / 320;
  const sy = (h - 46) / 200;

  let scene = '';
  if (v === 'blade') {
    scene = `
<path d="M0 152 L58 140 L120 152 L196 138 L268 150 L320 142 L320 200 L0 200 Z" fill="${G}" opacity="0.92"/>
<path d="M0 152 L58 140 L120 152 L196 138 L268 150 L320 142" fill="none" stroke="#6e7a52" stroke-width="1" opacity="0.6"/>
<polygon points="31,134 277,15 283,25 49,166" fill="${B}"/>
<line x1="34" y1="132" x2="279" y2="13" stroke="#ffffff" stroke-width="1.6" opacity="0.85"/>
<polygon points="49,166 283,25 288,44 60,182" fill="#9fadbc" opacity="0.5"/>
<circle cx="30" cy="158" r="16" fill="#cfd8e2" stroke="#a7b4c2"/>
<circle cx="30" cy="158" r="6" fill="#8f9dad"/>
<polygon points="30,158 96,182 104,196 44,176" fill="#c8d3de" opacity="0.75"/>`;
  } else if (v === 'tower') {
    scene = `
<path d="M0 168 L52 158 L128 168 L214 156 L280 166 L320 160 L320 200 L0 200 Z" fill="${G}" opacity="0.85"/>
<polygon points="128,0 192,0 206,176 114,176" fill="${T}"/>
<line x1="146" y1="0" x2="132" y2="176" stroke="#ffffff" stroke-width="1.2" opacity="0.6"/>
<rect x="112" y="172" width="96" height="10" rx="2" fill="#93a1af"/>
<g stroke="#7f8d9b" stroke-width="0.9" opacity="0.5">
  <line x1="118" y1="42" x2="202" y2="42"/><line x1="120" y1="86" x2="200" y2="86"/><line x1="122" y1="130" x2="198" y2="130"/>
</g>
<rect x="132" y="-6" width="56" height="14" rx="3" fill="#dde5ed" stroke="#aab7c4"/>`;
  } else if (v === 'nacelle') {
    scene = `
<rect y="128" width="320" height="72" fill="${G}" opacity="0.8"/>
<rect x="34" y="58" width="252" height="72" rx="10" fill="${N}" stroke="#9dabb9"/>
<rect x="46" y="70" width="86" height="20" rx="4" fill="#c4d0db" stroke="#a3b0bd"/>
<rect x="150" y="68" width="122" height="10" rx="3" fill="#b9c6d2"/>
<rect x="150" y="86" width="122" height="10" rx="3" fill="#b9c6d2"/>
<rect x="150" y="104" width="122" height="10" rx="3" fill="#b9c6d2"/>
<circle cx="262" cy="52" r="7" fill="#e6edf4" stroke="#a3b0bd"/>
<line x1="262" y1="45" x2="262" y2="30" stroke="#a3b0bd" stroke-width="1.4"/>
<circle cx="262" cy="28" r="3.4" fill="#8fa0b1"/>
<polygon points="96,130 106,152 86,152" fill="#aab7c4"/>`;
  } else {
    scene = `
<rect y="120" width="320" height="80" fill="${G}"/>
<ellipse cx="160" cy="150" rx="96" ry="30" fill="#b6b0a4" stroke="#8f8a80"/>
<ellipse cx="160" cy="146" rx="70" ry="21" fill="#cdc7ba" stroke="#a8a296"/>
<ellipse cx="160" cy="144" rx="44" ry="13" fill="#8d8a84"/>
<g fill="#6f6c66">${Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return `<circle cx="${(160 + 82 * Math.cos(a)).toFixed(1)}" cy="${(146 + 25 * Math.sin(a)).toFixed(1)}" r="2.6"/>`;
  }).join('')}</g>
<rect x="118" y="40" width="84" height="104" fill="${T}" opacity="0.95"/>`;
  }

  // 检测框 + 标签
  let anno = '';
  if (box) {
    const [bx, by, bw, bh] = box;
    const X = bx * w;
    const Y = by * h;
    const W = bw * w;
    const HH = bh * h;
    const lw = Math.max(w * 0.14, label.length * 13 + 18);
    const right = X + W;
    const labelX = right + lw > w - 6 ? right - lw : X;
    anno = `
<g>
  <rect x="${X.toFixed(1)}" y="${Y.toFixed(1)}" width="${W.toFixed(1)}" height="${HH.toFixed(1)}" stroke="${color}" stroke-width="3" fill="none"/>
  <g stroke="${color}" stroke-width="3">
    <line x1="${(X - 12).toFixed(1)}" y1="${Y.toFixed(1)}" x2="${(X + 8).toFixed(1)}" y2="${Y.toFixed(1)}"/>
    <line x1="${X.toFixed(1)}" y1="${(Y - 12).toFixed(1)}" x2="${X.toFixed(1)}" y2="${(Y + 8).toFixed(1)}"/>
  </g>
  <rect x="${labelX.toFixed(1)}" y="${(Y - 27).toFixed(1)}" width="${lw.toFixed(1)}" height="24" fill="${color}"/>
  <text x="${(labelX + 9).toFixed(1)}" y="${(Y - 9).toFixed(1)}" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#ffffff">${esc(label)}</text>
</g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
${defs}
<rect width="${w}" height="${h}" fill="#ffffff"/>
<g transform="scale(${sx.toFixed(4)} ${sy.toFixed(4)})">${scene}</g>
<rect x="0" y="0" width="${w}" height="${(h - 46).toFixed(1)}" fill="${V}"/>
${anno}
<rect x="0" y="${(h - 46).toFixed(1)}" width="${w}" height="46" fill="#1f2d3d" opacity="0.86"/>
<text x="14" y="${(h - 17).toFixed(1)}" font-family="Helvetica, Arial, sans-serif" font-size="18" fill="#e9f3fb">${esc(caption)}</text>
</svg>`;
}

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

/** SVG 字符串 → PNG base64（不含 data URI 前缀），浏览器环境 */
export function svgToPngBase64(svg, { scale = 1.5 } = {}) {
  return new Promise((resolve) => {
    try {
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png').replace(/^data:image\/png;base64,/, ''));
        } catch (e) {
          console.warn('[report] 影像转码失败：', e);
          resolve(null);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    } catch (e) {
      console.warn('[report] 影像渲染失败：', e);
      resolve(null);
    }
  });
}

/** 封面徽标：平台标识（无外部依赖，纯矢量） */
export function coverEmblemSvg(size = 200) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
<defs>
  <linearGradient id="cg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#1668dc"/><stop offset="100%" stop-color="#35c6de"/>
  </linearGradient>
</defs>
<rect x="4" y="4" width="92" height="92" rx="20" fill="url(#cg)"/>
<g stroke="#ffffff" stroke-width="4" stroke-linecap="round" fill="none">
  <line x1="50" y1="76" x2="50" y2="34"/>
  <line x1="50" y1="34" x2="50" y2="20"/>
  <line x1="50" y1="36" x2="24" y2="22"/>
  <line x1="50" y1="36" x2="76" y2="22"/>
</g>
<circle cx="50" cy="34" r="5" fill="#ffffff"/>
</svg>`;
}
