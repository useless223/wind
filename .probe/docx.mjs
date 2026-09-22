import { writeFileSync } from 'node:fs';
import { Packer } from 'docx';
import { buildReportDocument } from '../src/utils/docxReport.js';
import { buildInspectionReport } from '../src/mock/report.js';
import { defaultReportTask, demoTask } from '../src/mock/inspection.js';

for (const [label, task] of [['default', defaultReportTask], ['demo', demoTask]]) {
  const report = buildInspectionReport(task);
  const doc = buildReportDocument(report, {});
  const buf = await Packer.toBuffer(doc);
  const out = `/tmp/wind-report-${label}.docx`;
  writeFileSync(out, buf);
  console.log(label, 'ok ->', out, (buf.length / 1024).toFixed(1) + ' KB');
}
