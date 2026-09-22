// 巡检报告 Word（.docx）生成
//
// 设计要点：
//   · 与网页版共用 report.chapters 数据模型（见 src/mock/report.js），两份报告内容完全一致；
//   · 页面设置为 A4 纵向 + 2.54 cm 页边距，正文宋体小四、1.5 倍行距、首行缩进 2 字符；
//   · 封面 / 签署页独立成节（无页眉页脚），目录与正文带页眉与"第 X 页 共 Y 页"页码；
//   · 附件 C 缺陷清单列数多，单独放入 A4 横向节，避免表格挤压；
//   · 图表与缺陷影像由 reportCharts / defectArt 在浏览器端渲染为 PNG 后嵌入，
//     buildReportDocument 本身是纯函数（可在 Node 中做结构校验）。

import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, BorderStyle, ShadingType, Header, Footer, PageNumber, TableOfContents, ImageRun,
  PageBreak, TabStopType, TabStopPosition, VerticalAlign, TableLayoutType, PageOrientation, LevelFormat,
} from 'docx';

import { buildInspectionReport } from '../mock/report.js';
import { chartOptionOf, chartToPngBase64 } from './reportCharts.js';
import { defectImageSvg, svgToPngBase64, coverEmblemSvg } from './defectArt.js';

/* ---------------- 版式常量 ---------------- */
const PAGE = { width: 11906, height: 16838 };          // A4 纵向（twips）
const PAGE_LAND = { width: 16838, height: 11906 };     // A4 横向
const MARGIN = { top: 1440, right: 1440, bottom: 1440, left: 1440 };
const CONTENT_W = PAGE.width - MARGIN.left - MARGIN.right;             // 9026
const CONTENT_W_LAND = PAGE_LAND.width - MARGIN.left - MARGIN.right;   // 13958

const FONT_SONG = { ascii: 'Times New Roman', hAnsi: 'Times New Roman', eastAsia: '宋体' };
const FONT_HEI = { ascii: 'Arial', hAnsi: 'Arial', eastAsia: '黑体' };
const HEAD_FILL = '1F3A5F';
const STRIPE_FILL = 'F6F9FC';
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: 'C9D6E4' };
const TABLE_BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER, insideHorizontal: BORDER, insideVertical: BORDER };

/* ---------------- 段落与文本 ---------------- */
function run(text, opts = {}) {
  return new TextRun({ text: String(text ?? ''), font: opts.font || FONT_SONG, size: opts.size || 24, bold: opts.bold, italics: opts.italics, color: opts.color, break: opts.break });
}

/** 正文段落：首行缩进 2 字符、1.5 倍行距、两端对齐 */
function body(text, opts = {}) {
  return new Paragraph({
    children: [run(text, { size: opts.size || 24, bold: opts.bold, color: opts.color })],
    spacing: { line: 360, before: 0, after: opts.after ?? 60 },
    indent: opts.indent === false ? undefined : { firstLineChars: 200 },
    alignment: opts.align || AlignmentType.JUSTIFIED,
  });
}

/** 要点条目 */
function bullet(text) {
  return new Paragraph({
    children: [run(text, { size: 22 })],
    numbering: { reference: 'rp-bullet', level: 0 },
    spacing: { line: 340, before: 0, after: 40 },
    alignment: AlignmentType.JUSTIFIED,
  });
}

function para(children, opts = {}) {
  return new Paragraph({
    children,
    spacing: { line: opts.line || 340, before: opts.before ?? 0, after: opts.after ?? 40 },
    alignment: opts.align,
    indent: opts.indent,
  });
}

/* ---------------- 标题 ---------------- */
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [run(text, { font: FONT_HEI, size: 32, bold: true, color: '1F3A5F' })],
    spacing: { before: 360, after: 180, line: 360 },
    pageBreakBefore: true,
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [run(text, { font: FONT_HEI, size: 26, bold: true, color: '1F3A5F' })],
    spacing: { before: 240, after: 120, line: 340 },
  });
}

/** 图表/表格题注 */
function caption(text) {
  return new Paragraph({
    children: [run(text, { size: 19, color: '6B7C93' })],
    alignment: AlignmentType.CENTER,
    spacing: { before: 60, after: 160, line: 300 },
  });
}

/* ---------------- 表格 ---------------- */
function cell(text, { head = false, widthPct, contentWidth = CONTENT_W, fontSize = 18, align = AlignmentType.LEFT, shade } = {}) {
  const kids = String(text ?? '').split('\n').map((line) => new Paragraph({
    children: [run(line, { font: head ? FONT_HEI : FONT_SONG, size: fontSize, bold: head, color: head ? 'FFFFFF' : '1F2D3D' })],
    spacing: { line: 260, before: 0, after: 0 },
    alignment: align,
  }));
  return new TableCell({
    children: kids.length ? kids : [new Paragraph({ children: [run('', { size: fontSize })] })],
    width: { size: Math.round((contentWidth * widthPct) / 100), type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    shading: head ? { type: ShadingType.CLEAR, fill: HEAD_FILL } : (shade ? { type: ShadingType.CLEAR, fill: shade } : undefined),
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
  });
}

/** 由 { head, rows, widths } 生成表格 */
function tableFrom(spec, { contentWidth = CONTENT_W, fontSize } = {}) {
  const { head, rows, widths } = spec;
  const n = head.length;
  const w = widths && widths.length === n
    ? widths.map((x) => (x / widths.reduce((a, b) => a + b, 0)) * 100)
    : head.map(() => 100 / n);
  const fs = fontSize || (n > 9 ? 13 : n > 7 ? 15 : n > 5 ? 16 : 18);
  return new Table({
    width: { size: contentWidth, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: w.map((x) => Math.round((contentWidth * x) / 100)),
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: head.map((h, i) => cell(h, { head: true, widthPct: w[i], contentWidth, fontSize: fs, align: AlignmentType.CENTER })),
      }),
      ...rows.map((r, ri) => new TableRow({
        children: r.map((c, i) => cell(c, {
          widthPct: w[i],
          contentWidth,
          fontSize: fs,
          shade: ri % 2 === 1 ? STRIPE_FILL : undefined,
          align: i === 0 && /^\d+$/.test(String(c)) ? AlignmentType.CENTER : AlignmentType.LEFT,
        })),
      })),
    ],
  });
}

/* ---------------- 图片 ---------------- */
function image(base64, { width, height, alt = '' } = {}) {
  return new Paragraph({
    children: [new ImageRun({
      type: 'png',
      data: base64,
      transformation: { width, height },
      altText: { name: alt || 'image', description: alt || '', title: alt || '' },
    })],
    alignment: AlignmentType.CENTER,
    spacing: { before: 100, after: 40 },
  });
}

/* =========================================================================
 * 封面
 * ======================================================================= */
function coverChildren(report, assets) {
  const out = [];
  out.push(para([], { after: 0 }));
  out.push(para([], { after: 0 }));

  if (assets.emblem) {
    out.push(image(assets.emblem, { width: 76, height: 76, alt: '平台标识' }));
  }
  out.push(new Paragraph({
    children: [run('风电智慧养护云平台', { font: FONT_HEI, size: 22, color: '6B7C93' })],
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 520 },
  }));

  out.push(new Paragraph({
    children: [run(report.title, { font: FONT_HEI, size: 56, bold: true, color: '1F2D3D' })],
    alignment: AlignmentType.CENTER,
    spacing: { before: 240, after: 200, line: 460 },
  }));
  out.push(new Paragraph({
    children: [run(report.subtitle, { font: FONT_HEI, size: 24, color: '45566B' })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 620 },
  }));

  // 封面信息表（无边框，两列对齐）
  const info = [
    ['报告编号', report.no],
    ['报告版本', report.version],
    ['检测周期', report.period],
    ['委托单位', report.org.client],
    ['检测单位', report.org.tester],
    ['报告日期', fmtCn(report.reportDate)],
  ];
  out.push(new Table({
    width: { size: 6200, type: WidthType.DXA },
    columnWidths: [1700, 4500],
    alignment: AlignmentType.CENTER,
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'D6E0EA' },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    },
    rows: info.map(([k, v]) => new TableRow({
      children: [
        new TableCell({
          children: [new Paragraph({
            children: [run(k, { font: FONT_HEI, size: 22, color: '6B7C93' })],
            spacing: { line: 340 },
            alignment: AlignmentType.RIGHT,
          })],
          margins: { top: 40, bottom: 40, left: 40, right: 140 },
        }),
        new TableCell({
          children: [new Paragraph({
            children: [run(v, { size: 22, color: '1F2D3D' })],
            spacing: { line: 340 },
          })],
          margins: { top: 40, bottom: 40, left: 60, right: 40 },
        }),
      ],
    })),
  }));

  out.push(para([], { after: 400 }));
  out.push(new Paragraph({
    children: [run(`${report.org.client}　编制`, { size: 20, color: '98A6B7' })],
    alignment: AlignmentType.CENTER,
    spacing: { before: 400 },
  }));
  return out;
}

/* =========================================================================
 * 签署页
 * ======================================================================= */
function signChildren(report) {
  const out = [];
  out.push(new Paragraph({
    children: [run('报告签署与声明', { font: FONT_HEI, size: 32, bold: true, color: '1F3A5F' })],
    alignment: AlignmentType.CENTER,
    spacing: { before: 200, after: 320 },
  }));

  const rows = [
    ['岗位', '姓名', '职务 / 资格', '签字', '日期'],
    ['编制', report.signers.编制.name, `${report.signers.编制.role}\n${report.signers.编制.cert}`, '', fmtCn(report.reportDate)],
    ['审核', report.signers.审核.name, `${report.signers.审核.role}\n${report.signers.审核.cert}`, '', fmtCn(report.reportDate)],
    ['批准', report.signers.批准.name, `${report.signers.批准.role}\n${report.signers.批准.cert}`, '', fmtCn(report.reportDate)],
  ];
  out.push(tableFrom({ head: rows[0], rows: rows.slice(1), widths: [10, 12, 44, 18, 16] }, { fontSize: 20 }));
  out.push(para([], { after: 300 }));

  out.push(new Paragraph({
    children: [run('声明', { font: FONT_HEI, size: 24, bold: true, color: '1F3A5F' })],
    spacing: { before: 200, after: 100 },
  }));
  const decl = [
    '1. 本报告依据 NB/T 10593-2021、NB/T 10561-2021、T/CES 315-2024 及相关国家标准、行业标准编写，检测与评定过程符合上述标准要求。',
    '2. 报告中所列缺陷位置、等级与处理建议，均基于本次采集的影像数据与人工复核结论，检测结果仅对本次检测范围与检测时段负责。',
    '3. 报告中使用「缺陷」「损伤」等表述，均指检测影像中可识别的外表面异常；内部结构损伤需结合超声波相控阵检测或内窥镜检查进一步确认。',
    '4. 未经检测单位书面同意，不得部分复制本报告。报告复印件未加盖检测专用章无效。',
    '5. 本报告共含正文 10 章及附件 A、B、C，与本报告配套的原始影像数据一并归档保存。',
  ];
  for (const d of decl) out.push(body(d, { size: 22 }));
  return out;
}

/* =========================================================================
 * 目录页
 * ======================================================================= */
function tocChildren() {
  return [
    new Paragraph({
      children: [run('目　录', { font: FONT_HEI, size: 32, bold: true, color: '1F3A5F' })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 300 },
    }),
    new TableOfContents('目录', { hyperlink: true, headingStyleRange: '1-2' }),
    new Paragraph({
      children: [run('（提示：目录为 Word 域，首次打开若显示空白，请按 Ctrl+A 全选后按 F9 更新域，或在目录上右键选择「更新域」。）', { size: 18, color: '98A6B7' })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 400 },
    }),
  ];
}

/* =========================================================================
 * 章节渲染
 * ======================================================================= */
function chapterChildren(report, assets, chapters, { contentWidth = CONTENT_W, chartWidth = 470 } = {}) {
  const out = [];
  for (const ch of chapters) {
    out.push(h1(`第 ${ch.no} 章　${ch.title}`));
    if (ch.intro) out.push(body(ch.intro));
    let tableNo = 0;
    let figNo = 0;

    for (const sec of ch.sections || []) {
      out.push(h2(`${sec.no}　${sec.title}`));

      for (const t of (sec.paras || []).filter(Boolean)) out.push(body(t));

      if (sec.bullets?.length) {
        for (const b of sec.bullets) out.push(bullet(b));
        out.push(para([], { after: 60 }));
      }

      if (sec.table) {
        tableNo++;
        out.push(tableFrom(sec.table, { contentWidth }));
        out.push(caption(`表 ${ch.no}-${tableNo}　${sec.title}（共 ${sec.table.rows.length} 项）`));
      }
      if (sec.note) out.push(para([run(sec.note, { size: 18, color: '98A6B7' })], { align: AlignmentType.LEFT, indent: { left: 60 } }));

      if (sec.chart) {
        const b64 = assets.charts?.[sec.chart];
        if (b64) {
          figNo++;
          out.push(image(b64, { width: chartWidth, height: Math.round(chartWidth * 0.51), alt: sec.title }));
          out.push(caption(`图 ${ch.no}-${figNo}　${sec.title}`));
        }
      }

      // 缺陷影像
      for (const im of sec.images || []) {
        const b64 = assets.defects?.[im.imageId];
        if (!b64) continue;
        figNo++;
        out.push(image(b64, { width: 430, height: 242, alt: im.label }));
        out.push(caption(`图 ${ch.no}-${figNo}　${im.label}　${im.caption}`));
      }
    }
  }
  return out;
}

/* =========================================================================
 * 文档组装
 * ======================================================================= */

/**
 * 构造报告 Document（纯函数，不依赖浏览器 API）。
 * @param {object} report  buildInspectionReport() 的返回值
 * @param {object} assets  { charts: {levelPie,...}, defects: {imgId: base64}, emblem: base64 }
 */
export function buildReportDocument(report, assets = {}) {
  const header = new Header({
    children: [new Paragraph({
      children: [
        run(report.title, { size: 18, color: '98A6B7' }),
        run('　|　', { size: 18, color: 'D6E0EA' }),
        run(`报告编号：${report.no}`, { size: 18, color: '98A6B7' }),
      ],
      alignment: AlignmentType.RIGHT,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D6E0EA' } },
      spacing: { after: 60 },
    })],
  });

  const footer = new Footer({
    children: [new Paragraph({
      children: [
        run('第 ', { size: 18, color: '6B7C93' }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONT_SONG, size: 18, color: '6B7C93' }),
        run(' 页　共 ', { size: 18, color: '6B7C93' }),
        new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_SONG, size: 18, color: '6B7C93' }),
        run(' 页', { size: 18, color: '6B7C93' }),
      ],
      alignment: AlignmentType.CENTER,
      spacing: { before: 60 },
    })],
  });

  const MAIN = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const APPENDIX = ['10'];

  const sections = [
    // 第 1 节：封面 + 签署页（无页眉页脚）
    {
      properties: { page: { size: { width: PAGE.width, height: PAGE.height }, margin: MARGIN } },
      children: [...coverChildren(report, assets), new Paragraph({ children: [new PageBreak()] }), ...signChildren(report)],
    },
    // 第 2 节：目录 + 正文 1~9 章（页眉 + 页码）
    {
      properties: {
        page: { size: { width: PAGE.width, height: PAGE.height }, margin: MARGIN, pageNumbers: { start: 1 } },
      },
      headers: { default: header },
      footers: { default: footer },
      children: [
        ...tocChildren(),
        ...chapterChildren(report, assets, report.chapters.filter((c) => MAIN.includes(c.no))),
      ],
    },
    // 第 3 节：附件（横向页，便于放缺陷清单宽表）
    {
      properties: {
        page: {
          size: { width: PAGE_LAND.width, height: PAGE_LAND.height, orientation: PageOrientation.LANDSCAPE },
          margin: MARGIN,
        },
      },
      headers: { default: header },
      footers: { default: footer },
      children: chapterChildren(
        report,
        assets,
        report.chapters.filter((c) => APPENDIX.includes(c.no)),
        { contentWidth: CONTENT_W_LAND, chartWidth: 620 },
      ),
    },
  ];

  return new Document({
    title: report.title,
    subject: `${report.subtitle} 无人机叶片巡检报告`,
    creator: '风电智慧养护云平台',
    description: `报告编号 ${report.no}`,
    features: { updateFields: true },
    styles: {
      default: {
        document: {
          run: { font: FONT_SONG, size: 24, color: '1F2D3D' },
          paragraph: { spacing: { line: 360, before: 0, after: 0 } },
        },
        heading1: {
          run: { font: FONT_HEI, size: 32, bold: true, color: '1F3A5F' },
          paragraph: { spacing: { before: 360, after: 180, line: 360 }, outlineLevel: 0 },
        },
        heading2: {
          run: { font: FONT_HEI, size: 26, bold: true, color: '1F3A5F' },
          paragraph: { spacing: { before: 240, after: 120, line: 340 }, outlineLevel: 1 },
        },
      },
    },
    numbering: {
      config: [{
        reference: 'rp-bullet',
        levels: [{
          level: 0,
          format: LevelFormat.BULLET,
          text: '●',
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 460, hanging: 240 } }, run: { size: 18, color: '1668DC' } },
        }],
      }],
    },
    sections,
  });
}

/* =========================================================================
 * 导出（浏览器）
 * ======================================================================= */

/**
 * 生成并下载巡检报告 Word 文件。
 * @param {object} task       巡检任务（或已有 report 对象）
 * @param {object} [opts]
 * @param {(msg:string)=>void} [opts.onProgress]
 * @param {string} [opts.filename]
 * @returns {Promise<{filename:string, blob:Blob, report:object}>}
 */
export async function exportReportDocx(task, { onProgress = () => {}, filename } = {}) {
  const report = task?.chapters ? task : buildInspectionReport(task);

  onProgress('正在渲染报告图表…');
  const charts = {};
  for (const kind of ['levelPie', 'typeBar', 'partBar']) {
    const opt = chartOptionOf(kind, report);
    if (!opt) continue;
    const b64 = await chartToPngBase64(opt, { width: 880, height: 450, pixelRatio: 2 });
    if (b64) charts[kind] = b64;
  }

  onProgress('正在生成缺陷影像…');
  const defects = {};
  const jobs = [];
  for (const d of (report.typical || [])) {
    for (const im of (d.images || [])) {
      if (defects[im.imageId] !== undefined) continue;
      defects[im.imageId] = null;
      jobs.push(
        svgToPngBase64(defectImageSvg({
          part: im.part, box: im.box, level: im.level, label: im.label, caption: im.caption,
        }), { scale: 1.3 }).then((b64) => { if (b64) defects[im.imageId] = b64; }),
      );
    }
  }
  const emblem = await svgToPngBase64(coverEmblemSvg(220), { scale: 2 });
  await Promise.all(jobs);

  onProgress('正在排版 Word 文档…');
  const doc = buildReportDocument(report, { charts, defects, emblem: emblem || undefined });
  const blob = await Packer.toBlob(doc);

  const name = filename || `${report.title}_${report.no}_${report.version}.docx`;
  downloadBlob(blob, name);
  onProgress('已下载');
  return { filename: name, blob, report };
}

/** report.chapters 之外的纯数据导出（用于联调/校验） */
export function reportFileName(report) {
  return `${report.title}_${report.no}_${report.version}.docx`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1200);
}

function fmtCn(d) {
  const x = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(x.getTime())) return '—';
  return `${x.getFullYear()} 年 ${x.getMonth() + 1} 月 ${x.getDate()} 日`;
}
