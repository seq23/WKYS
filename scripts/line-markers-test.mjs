// Pinned lines that cannot be imported where they print (frozen v7 design V25; counsel: word for word on every
// surface). A browser asset and the root HTML pages hold <!--@line:<id>--> markers; the build writes only the line's
// words from server/line-sets.mjs in their place. Run after `npm run build` (reads public/).
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {line,LINES,fillLineMarkers} from '../server/line-sets.mjs';

const read=p=>readFileSync(p,'utf8');
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(`${d}/${e.name}`):[`${d}/${e.name}`]);
const served=walk('public');
// 1. The intake's browser copy: the source holds the marker and never the words; the served asset holds the exact line
//    and nothing of line-sets.mjs beyond it (no module, no source notes, no other line's words).
{const id='champion_pre_intake_line',src=read('assets/intake-v2.js'),out=read('public/assets/intake-v2.js');
 assert.ok(src.includes(`'<!--@line:${id}-->'`)&&!src.includes(line(id)),'the source asset holds the marker, not the words');
 const I=await import('../public/assets/intake-v2.js');
 assert.equal(I.CHAMPION_VENDOR_LINE,line(id),'the served intake asset prints the champion vendor notice word for word');
 const rec=LINES.find(l=>l.id===id);
 for(const note of [rec.source,rec.applies])assert.ok(!out.includes(note),'served asset leaks a line-sets note: '+note);
 assert.equal(served.filter(f=>/line-sets/.test(f)).length,0,'line-sets.mjs is never served');
 assert.equal(served.filter(f=>/\.(js|mjs)$/.test(f)&&read(f).includes('UNKNOWN_LINE')).length,0,'no served script carries the line-sets module');}
// 2. No served script still holds a marker, and a marker that is not a whole string literal is never filled half-way.
for(const f of served.filter(f=>/\.(js|mjs)$/.test(f)))assert.ok(!read(f).includes('<!--@line:'),`${f}: an unfilled line marker is served`);
assert.equal(fillLineMarkers("x='<!--@line:parent_line-->'",'js'),`x=${JSON.stringify(line('parent_line'))}`);
assert.throws(()=>fillLineMarkers("x='<!--@line:no_such_line-->'",'js'),/UNKNOWN_LINE/,'an unknown id fails the build');
console.log('Line markers: the served intake asset holds the champion notice word for word and nothing else of line-sets.mjs; no marker left in a served script.');
