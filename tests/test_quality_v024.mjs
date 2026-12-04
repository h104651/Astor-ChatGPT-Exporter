import assert from 'node:assert/strict';
import {cleanAssistantMarkdown,compactProjectedWhitespace,prepareExport} from '../extension/clean.js';
import {formatConversation} from '../extension/formats.js';
const staticCard='<card>\n\n  <title>Title</title>\n\n\n  <text>Result</text>\n\n\n</card>';
const clean=cleanAssistantMarkdown(staticCard);
assert(!clean.fallback);assert(clean.markdown.includes('Title'));assert(clean.markdown.includes('Result'));assert(clean.stats.compacted_blank_lines>0);assert(!/\n[ \t]*\n[ \t]*\n/.test(clean.markdown));
const code='```js\n  one();\n\n\n  two();\n```';
const mixed='<card><text>before</text>\n'+code+'\n<text>after</text></card>';
assert(cleanAssistantMarkdown(mixed).markdown.includes(code));
assert.equal(cleanAssistantMarkdown('plain\n\n\ntext').markdown,'plain\n\n\ntext');
const indented='text\n\n    a\n\n\n    b\n\nend';assert.equal(compactProjectedWhitespace(indented).markdown,indented);
const dyn='<card><text>before</text>{#each values as v}<text>{v}</text>{/each}<text>after</text></card>';
const d=cleanAssistantMarkdown(dyn);assert(!d.fallback);assert.equal(d.stats.unresolved_dynamic,1);assert(d.markdown.includes('before'));assert(d.markdown.includes('after'));assert(d.markdown.includes('{#each values as v}<text>{v}</text>{/each}'));
const table='| A | B |\n| --- | --- |\n| <text color="success">PASS</text> | <Cite ref="sourceA"/> |';
const sources=[{id:'sourceA',url:'https://example.com/source'}];
const t=cleanAssistantMarkdown(table,sources);assert.equal(t.markdown.split('\n').length,3);assert(t.markdown.includes('| PASS | [來源](https://example.com/source) |')||t.markdown.includes('| PASS |  [來源](https://example.com/source) |'));assert.equal(t.stats.resolved_references,1);
const link=cleanAssistantMarkdown('<Link url={sourceA.url.uri}>Read</Link>',sources);assert(link.markdown.includes('[Read](https://example.com/source)'));assert.equal(link.stats.resolved_references,1);
const ambiguous=cleanAssistantMarkdown('<Cite ref="sourceA"/>',[...sources,{id:'sourceA',url:'https://example.org/other'}]);assert.equal(ambiguous.stats.resolved_references,0);assert.equal(ambiguous.stats.unresolved_references,1);
const c={title:'Synthetic',exported_at:'2026-12-03T00:00:00Z',warnings:[],source:'same_origin_session_api',capture_stats:{non_text_parts:1,unsupported_records:2,empty_text_records:0},messages:[{role:'user',text:'[Non-text part omitted]',markdown:'[Non-text part omitted]'},{role:'assistant',text:'Mention [Non-text part omitted]',markdown:'Mention [Non-text part omitted]'}]};
const q=prepareExport(c);assert.equal(q.quality.non_text_placeholders,2);assert.equal(q.quality.non_text_parts,1);assert.equal(q.quality.unsupported_records,2);assert(formatConversation(q,'md').includes('Non-text parts observed: 1'));assert(formatConversation(q,'md').includes('Non-text placeholder mentions: 2'));
console.log('PASS: whitespace/code protection, balanced block isolation, table text, exact source mapping/conflict, capture counts distinct from prose mentions');

const multi=cleanAssistantMarkdown('<Cite refs={["sourceA","sourceB","missing"]}/>',[...sources,{id:'sourceB',url:'https://example.com/b'}]);
assert.equal(multi.stats.resolved_references,2);assert.equal(multi.stats.unresolved_references,1);
assert(multi.markdown.includes('https://example.com/source')&&multi.markdown.includes('https://example.com/b')&&multi.markdown.includes('missing'));
const malformed='<card><Cite ref="sourceA"/><box>unbalanced</card>';
const fallback=cleanAssistantMarkdown(malformed,sources);
assert(fallback.fallback);assert.equal(fallback.markdown,malformed);assert.equal(fallback.stats.resolved_references,0);assert(fallback.stats.unresolved_references>=1);
const inline='text `code\n\n\ncontinued` end';assert.equal(compactProjectedWhitespace(inline).markdown,inline);
const tablePipe=cleanAssistantMarkdown('<Cite ref="sourceA"/>',[{id:'sourceA',url:'https://example.com/a|b'}]);assert.equal(tablePipe.stats.resolved_references,0);
console.log('PASS: multiple source IDs, partial reference recovery, fallback accounting, multiline inline-code whitespace, table delimiter safety');

const ev={title:'Synthetic',exported_at:'2026-12-03T00:00:00Z',warnings:[],source:'same_origin_session_api',messages:[
 {id:'u',role:'user',markdown:'question',text:'question'},
 {id:'a',role:'assistant',markdown:'<card>{#each values as v}<text>{v}</text>{/each}<Cite ref="unknown"/></card>',text:'original assistant body'},
 {id:'b',role:'assistant',markdown:'ordinary answer',text:'ordinary answer'}
],ui_evidence:{status:'observed',ambiguous:1,limited:0,messages:[
 {id:'a',text:'Actual rendered text',links:[{label:'Actual link',url:'https://example.com/actual'}]},
 {id:'b',text:'ordinary answer',links:[{label:'Other link',url:'https://example.com/other'}]},
 {id:'other',text:'PRIVATE_UNMATCHED',links:[]}
]}};
const e=prepareExport(ev);assert.equal(e.quality.mounted_assistant_matches,2);assert.equal(e.quality.rendered_supplements,1);assert.equal(e.quality.observed_link_supplements,1);assert.equal(e.quality.mounted_ambiguous,1);assert.equal(e.quality.ui_parity,'unverified');assert(!('ui_evidence' in e));assert(!JSON.stringify(e).includes('PRIVATE_UNMATCHED'));
const md=formatConversation(e,'md'),original=formatConversation(e,'md-raw');assert(md.includes('Actual rendered text')&&md.includes('https://example.com/actual'));assert(!md.includes('https://example.com/other'));assert(!original.includes('Actual rendered text'));assert(original.includes('original assistant body'));assert.equal(e.messages[1].original_markdown,'original assistant body');
console.log('PASS: matched mounted evidence supplements only unresolved content, original export unchanged, unmatched records excluded');
