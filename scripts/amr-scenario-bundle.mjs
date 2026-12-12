import models from '../js/mascot/amr-scenario-models.js';
import {traceFactory} from './amr-formula-trace.mjs';

// Reuse the exact Alpine factory twice. Normal panels get their usual globals
// at alpine:init. Scenario instances receive an inert environment. No eval,
// script fetching, changes to live bindings or temporary global overrides.
export function instrument(files, html) {
    const byComponent = new Map();
    for (const match of html.matchAll(/x-show="currentTab === '([^']+)'"[^>]*?\bx-data="(\w+)"/g)) {
        if (models.tools.includes(match[1]) && !models.shellTools.includes(match[1])) byComponent.set(match[2], match[1]);
    }
    const seen = new Set(models.shellTools);
    const result = files.map(file => {
        if (!file.path.startsWith('js/components/')) return file;
        const id = byComponent.get(file.code.match(/Alpine\.data\(['"](\w+)['"]/)?.[1]);
        if (!id) return file;
        const header = "document.addEventListener('alpine:init', () => {";
        if (!file.code.includes(header) || seen.has(id) || /\b(?:eval|Function|import|fetch|globalThis|sessionStorage|indexedDB|WebSocket|XMLHttpRequest|postMessage|sendBeacon)\s*[.(]/.test(file.code)) {
            throw new Error('Review What If factory and dependencies for ' + file.path);
        }
        seen.add(id);
        const bindings = 'window,document,Alpine,setTimeout,clearTimeout,setInterval,clearInterval,_toast,Chart,navigator,location,alert,confirm';
        const code = traceFactory(file.code).replace(/^([^\r\n]*\$am\([^\r\n]*?\S)[ \t]+$/gm,'$1')
            .replace(/\blocalStorage\.(getItem|setItem)/g,'window.localStorage.$1')
            .replace(header,'window.AmrScenarioModels.register(' + JSON.stringify(id) + ', ({' + bindings + '}, $am) => {');
        return {...file,code};
    });
    const missing = models.tools.filter(id => !seen.has(id));
    if (missing.length) throw new Error('Missing What If bindings for ' + missing.join(', '));
    return result;
}
