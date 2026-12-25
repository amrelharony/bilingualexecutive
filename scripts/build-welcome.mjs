// The static mirror keeps the self-contained page. Split inert tool markup
// out of the Vercel entry document before shipping it to a first-time reader.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const html=readFileSync('index.html','utf8');
const layouts=[];
const starts=/<template x-if="visitedTools\.has\('([\w-]+)'\)">/g;
const tags=/<(\/?)template\b[^>]*>/gi;
let offset=0, shell='', restored='';
for (const opening of html.matchAll(starts)) {
    assert.ok(opening.index>=offset,'Overlapping tool templates');
    const begin=opening.index+opening[0].length;
    tags.lastIndex=begin;
    let depth=1, match;
    while (depth && (match=tags.exec(html))) depth+=match[1]?-1:1;
    assert.equal(depth,0,'Unclosed template for '+opening[1]);
    const contents=html.slice(begin,match.index);
    assert.ok(contents.trim() && !/<script\b/i.test(contents),'Expected inert HTML in '+opening[1]);
    shell+=html.slice(offset,begin-1)+' data-tool-layout="'+layouts.length+'">';
    layouts.push(contents);
    offset=match.index;
}
shell+=html.slice(offset);
assert.ok(layouts.length>=160 && shell.length<html.length/4,'Check tool template structure');
restored=shell.replace(/ data-tool-layout="(\d+)">/g,(_,i)=>'>'+layouts[i]);
assert.equal(restored===html,true,'The split must be lossless');

// Only the build's own literal markup is used. No dynamic HTML or user input.
// In the split version, Alpine waits for a layout only when rendering a tool.
const js='(() => {\n    const layouts = '+JSON.stringify(layouts)+';\n'+
    '    for (const node of document.querySelectorAll("template[data-tool-layout]")) {\n'+
    '        node.innerHTML = layouts[Number(node.dataset.toolLayout)];\n'+
    '        node.removeAttribute("data-tool-layout");\n    }\n})();\n';
const version=createHash('sha256').update(js).digest('hex').slice(0,16);
const file='dist/tool-layouts-'+version+'.js';
const before='<script defer src="dist/app.bundle.js';
assert.ok(shell.includes(before));
// Short-circuit the extra condition until the first tool is visited. Keep the
// full mirror available for recovery, including direct URL and history state.
shell=shell.replace(/(x-if="visitedTools\.has\('[\w-]+'\))(" data-tool-layout=)/g,
    '$1 &amp;&amp; $store.toolLayouts.available()$2');
assert.equal(shell.split('$store.toolLayouts.available()').length-1,layouts.length);
shell=shell.replace(before,`<script>
    document.addEventListener('alpine:init', () => {
        let loading = false;
        Alpine.store('toolLayouts', {
            ready: false,
            available() {
                if (!this.ready && !loading) {
                    loading = true;
                    const script = document.createElement('script');
                    script.src="${file}";
                    script.onload = () => { this.ready = true; };
                    script.onerror = () => location.replace('full.html' + location.search + location.hash);
                    document.head.append(script);
                }
                return this.ready;
            }
        });
    }, {once:true});
    </script>
    `+before);
console.log('Welcome document: '+Buffer.byteLength(shell)+' bytes, '+layouts.length+' layouts in '+file);
const deploy=process.argv.includes('--deploy') && process.env.VERCEL==='1';
const out=process.argv.find(arg=>arg.startsWith('--preview='))?.slice(10);
if (deploy || out) {
    const root=deploy?'.':out;
    mkdirSync(join(root,'dist'),{recursive:true});
    writeFileSync(join(root,file),js);
    writeFileSync(join(root,'full.html'),html);
    writeFileSync(join(root,'index.html'),shell);
}
