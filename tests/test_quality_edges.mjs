import assert from 'node:assert/strict';
import {cleanAssistantMarkdown,prepareExport} from '../extension/clean.js';
import {formatConversation,fromArchive} from '../extension/formats.js';
const cite='<Cite ref="synthetic-source"/>';
assert(cleanAssistantMarkdown('text '+cite).markdown.includes('synthetic-source'));
const table='| Source | Status |\n| --- | --- |\n| '+cite+' | yes |';
const projected=cleanAssistantMarkdown(table).markdown;assert.equal(projected.split('\n').length,3);assert(projected.includes('synthetic-source'));
const nested='<card>{#each items as i}{#if i}<text>one</text>{/if}{/each}</card>';
const bad='<card>{#if x}<text>keep</text></card>';
for(const value of [nested,bad]) {const r=cleanAssistantMarkdown(value);assert(r.fallback);assert.equal(r.markdown,value);assert.equal(r.stats.unresolved_dynamic,1);}
const nestedCode='    ```js\n    const x = "<card>literal</card>";\n    ```';
assert.equal(cleanAssistantMarkdown(nestedCode).markdown,nestedCode);
const raw='original source marker',converted='resolved text';
const c={title:'synthetic',exported_at:'2026-12-03T00:00:00Z',source:'same_origin_session_api',warnings:[],messages:[{role:'user',markdown:'question',text:'question'},{role:'assistant',markdown:converted,text:raw}]};
const p=prepareExport(c);assert.equal(p.messages[1].original_markdown,raw);assert.equal(p.messages[1].original_text,raw);assert(formatConversation(p,'md-raw').includes(raw));assert(formatConversation(p,'md').includes(converted));
const m=(role,parts,extra={})=>({author:{role},content:{content_type:'text',parts},...extra});
const a=fromArchive({current_node:'a',mapping:{r:{parent:null,message:null},u:{parent:'r',message:m('user',['question'])},h:{parent:'u',message:m('assistant',['PRIVATE_HIDDEN'],{metadata:{is_internal:true}})},t:{parent:'h',message:m('assistant',['PRIVATE_REASONING'],{channel:'analysis'})},a:{parent:'t',message:m('assistant',['answer',{text:'PRIVATE_OBJECT'}])}}});
assert.equal(a.messages.length,2);assert(!JSON.stringify(a).includes('PRIVATE_'));assert(a.messages[1].markdown.includes('[Non-text content omitted]'));
console.log('PASS: reference evidence, nested/unclosed dynamic fallback, nested code fence, original API body, archive exclusion');
