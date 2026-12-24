const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const {runInNewContext} = require('node:vm');

const source = readFileSync(join(__dirname, '../js/mascot/mascot-assistant.js'), 'utf8');
function section(start, end) {
    const a = source.indexOf(start);
    const b = source.indexOf(end, a);
    assert.ok(a > 0 && b > a);
    return source.slice(a,b);
}

function chat() {
    const classes = new Set();
    const document = {};
    const button = isVisible => ({
        getClientRects() {return isVisible() ? [{}] : [];},
        focus() {if (isVisible()) document.activeElement = this;},
        closest() {return this === compactOptions ? null : this;},
        setAttribute(k, v) {this[k] = v;}
    });
    const full = () => !classes.has('amr-low-height');
    const compactOptions = button(() => !full());
    const routeLabel = button(full);
    const modeButton = button(full);
    const panel = {
        open:true, style:{setProperty(){}},
        classList:{
            contains:key=>classes.has(key),
            toggle:(key,v)=>v?classes.add(key):classes.delete(key),
            remove:key=>classes.delete(key)
        }
    };
    const env = {document, panel, routeLabel, compactOptions, modeButton,
        window:{visualViewport:{height:613,offsetTop:0},innerHeight:613,innerWidth:390},
        roomy:{matches:false}, standBeside(){},
        log:{}, input:{}, form:{hidden:false}, modeList:{}, back:{}, close:button(()=>true),
        syncFinder(){}, updateSend(){}};
    runInNewContext(section('  function updateViewport()', '  function updateShortcuts()') +
        section('  function composerControl(', '  for (const [id, [name, glyph, description]]') +
        section('  function collapseOptions()', '  compactOptions.onclick='), env);
    return {...env, classes, resize(h){env.window.visualViewport.height=h;env.updateViewport();}};
}

test('Leaving Modes in a short chat returns focus to the visible compact menu', () => {
    const ui = chat();
    ui.resize(180);
    ui.showModes(false,true);
    assert.equal(ui.document.activeElement,ui.compactOptions);
    ui.resize(613);
    ui.showModes(false,true);
    assert.equal(ui.document.activeElement,ui.modeButton);
});

test('Changing height replaces hidden focus and clears the compact Escape handler state', () => {
    const ui = chat();
    ui.modeButton.focus();
    ui.resize(203);
    assert.equal(ui.document.activeElement,ui.compactOptions);
    ui.classes.add('amr-options-open');
    ui.compactOptions.setAttribute('aria-expanded','true');
    ui.resize(613);
    assert.equal(ui.document.activeElement,ui.routeLabel);
    assert.equal(ui.classes.has('amr-options-open'),false);
    assert.equal(ui.compactOptions['aria-expanded'],'false');
});
