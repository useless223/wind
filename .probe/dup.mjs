import { INSPECTION_TASKS } from '../src/mock/inspection.js';
import { events } from '../src/mock/defect.js';

const seen = {};
for (const e of events) seen[e.id] = (seen[e.id] || 0) + 1;
const dup = Object.entries(seen).filter(([, n]) => n > 1);
console.log('总缺陷', events.length, '唯一 id', Object.keys(seen).length, '重复 id', dup.length);
console.log(dup.slice(0, 8).map(([k, n]) => `${k}×${n}`).join(' '));
const dupIds = new Set(dup.map(([k]) => k));
const samples = events.filter((e) => dupIds.has(e.id)).slice(0, 6);
for (const e of samples) console.log(e.id, e.code, e.turbineId, e.type, String(e.foundAt).slice(4, 21), e.fromMonitor ? '监测' : '影像', e.mergedInto || '');
