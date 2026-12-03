import assert from 'node:assert/strict';
import {fromArchive,formatConversation,filename} from '../extension/formats.js';
const mapping={root:{parent:null,message:null},u:{parent:'root',message:{id:'u',author:{role:'user'},content:{parts:['問題']}}},a:{parent:'u',message:{id:'a',author:{role:'assistant'},content:{parts:['回答\n```js\nlet x = 1;\n```']}}},old:{parent:'u',message:{author:{role:'assistant'},content:{parts:['discarded branch']}}}};
const c=fromArchive({title:'測試:ABC',current_node:'a',mapping});
assert.equal(c.messages.length,2);assert.equal(c.completeness,'archive_active_chain_validated');assert(!formatConversation(c,'md').includes('discarded branch'));assert(formatConversation(c,'md').includes('```js'));assert(formatConversation(c,'txt').includes('問題'));assert.equal(JSON.parse(formatConversation(c,'json')).messages.length,2);assert(filename(c,'md').startsWith('測試_ABC'));
assert.throws(()=>fromArchive({current_node:'a',mapping:{a:{parent:'a'}}}),/cycle/);assert.throws(()=>fromArchive({current_node:'a',mapping:{a:{parent:'missing'}}}),/missing/);
console.log('PASS: archive active branch, cycle/missing-parent rejection, MD/TXT/JSON, filename');
