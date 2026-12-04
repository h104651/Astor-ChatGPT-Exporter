import assert from 'node:assert/strict';
import {filename,formatConversation} from '../extension/formats.js';
const c={title:'Synthetic 工程會話',exported_at:'2026-12-03T09:05:19.550Z',messages:[],warnings:[]};
const previous=process.env.TZ;
try{
  process.env.TZ='Asia/Taipei';
  assert.equal(filename(c,'md'),'Synthetic 工程會話_2026-12-03_17-05-19.md');
  assert.equal(filename(c,'md-raw'),'Synthetic 工程會話_2026-12-03_17-05-19-raw.md');
  assert.equal(filename(c,'txt'),'Synthetic 工程會話_2026-12-03_17-05-19.txt');
  assert.equal(filename(c,'json'),'Synthetic 工程會話_2026-12-03_17-05-19.json');
  assert(formatConversation(c,'md').includes('Exported local: 2026-12-03T17:05:19+08:00'));
  assert(formatConversation(c,'md').includes('Exported: 2026-12-03T09:05:19.550Z'));
  assert.equal(filename({...c,exported_at:'2026-12-03T16:00:00Z'},'md'),'Synthetic 工程會話_2026-12-04_00-00-00.md');
  assert.equal(filename({...c,title:'測試: A/B?*'},'md'),'測試_ A_B___2026-12-03_17-05-19.md');
  assert.equal(filename({...c,title:' ... '},'md'),'ChatGPT_2026-12-03_17-05-19.md');
  assert.equal(filename({...c,title:'CON.txt'},'md'),'_CON.txt_2026-12-03_17-05-19.md');
  const long=filename({...c,title:'A'.repeat(99)+'😀'},'md');
  assert.equal(long,'A'.repeat(99)+'_2026-12-03_17-05-19.md');
  assert.notEqual(filename(c,'md'),filename({...c,exported_at:'2026-12-03T09:05:20Z'},'md'));
  process.env.TZ='UTC';
  assert.equal(filename(c,'md'),'Synthetic 工程會話_2026-12-03_09-05-19.md');
  process.env.TZ='America/Los_Angeles';
  assert.equal(filename(c,'md'),'Synthetic 工程會話_2026-12-03_01-05-19.md');
  assert(formatConversation(c,'txt').includes('2026-12-03T01:05:19-08:00'));
  assert.throws(()=>filename(c,'exe'),/Unsupported/);
  assert.throws(()=>filename({...c,exported_at:'invalid'},'md'),/Invalid export timestamp/);
}finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
console.log('PASS: conversation title, local second timestamp, UTC/local consistency, midnight rollover, all formats, Windows names and Unicode boundaries');
