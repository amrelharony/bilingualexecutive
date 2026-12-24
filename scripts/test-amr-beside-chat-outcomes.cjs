const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const read=name=>readFileSync(join(__dirname,'..',name),'utf8');

// Amr stands next to the open chat of either book, never inside it.
test('the chat of Book 2 keeps its header for the title and the controls',()=>{
    const code=read('human-ai/mentor.js'), header=code.slice(code.indexOf('<header>'),code.indexOf('</header>'));
    assert.doesNotMatch(header,/stage|slot|avatar/);
    assert.match(code,/\$\('\.mn-stage'\)\.append\(avatar\)/);
    assert.match(code,/dock\.append\(avatar\)\s+figure\.converse\(\)/,'closing the chat brings him back to his place');
    const css=read('human-ai/mentor.css'), stage=[...css.matchAll(/\.mn-stage \{([^}]+)\}/g)].map(m=>m[1]);
    assert.match(stage[0],/bottom:calc\(100% - 4px\)/,'on a phone he stands on the upper edge');
    assert.ok(stage.some(rule=>/right:calc\(100% -/.test(rule)),'elsewhere he stands beside the window');
    assert.match(css,/\.mn-alone \.mn-stage \{ display:none/,'the keyboard of a phone takes his room');
});
test('the chat of Book 1 places him outside at every size',()=>{
    const css=read('assets/amr-agile-panel.css');
    const mark=[...css.matchAll(/\.amr-chat-mark(?::has\(\.amr-chat-avatar\))? \{([^}]+)\}/g)].map(m=>m[1]);
    assert.match(mark[0],/position: absolute; bottom: calc\(100% - 4px\)/);
    assert.ok(mark.some(rule=>/--amr-beside: right; bottom: 0; right: calc\(100% -/.test(rule)));
    assert.ok(mark.some(rule=>/--amr-beside: left; right: auto; left: calc\(100% -/.test(rule)));
    // Nothing gives him a small box in the bar again.
    assert.ok(!mark.some(rule=>/width: \d+px/.test(rule)));
});
test('only he can be pressed, and the page around him still closes the chat',()=>{
    for (const [file,avatar] of [['human-ai/mentor.css','.mn-avatar'],['assets/amr-agile-panel.css','.amr-chat-avatar']]) {
        const css=read(file), at=css.lastIndexOf(avatar+'::before {');
        assert.match(css.slice(at,at+200),/pointer-events:\s*auto/,file);
        assert.match(css,new RegExp('#[\\w-]+ \\'+avatar+' \\{[^}]*pointer-events:\\s*none'),file);
    }
});
