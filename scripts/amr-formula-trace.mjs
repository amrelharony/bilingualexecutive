import {parse} from 'acorn';

// Instrument reviewed What If factories at build time. Keep one copy of
// each equation. Preserve JS short-circuiting and evaluate each operand once.
// Only static variable/property names can become captions, never form text.
const binary=new Set(['+','-','*','/','%','**','<','>','<=','>=','===','!==']);
const math=new Set(['abs','round','floor','ceil','min','max','pow','sqrt','log','log2','log10','exp','trunc']);
const keyOf=node=>node?.type==='Identifier'?node.name:node?.type==='MemberExpression' && !node.computed?node.property.name:'';
const quoted=JSON.stringify;
const generic=/^(?:[a-z]{1,2}|run|analyze|calculate|compute|result|results|runAnalysis|runMath|analysis|stats|metrics|total|raw|score|map|reduce|forEach)$/i;
function caption(node,parent) {
    const name=node.type==='VariableDeclarator'?keyOf(node.id):
        node.type==='AssignmentExpression'?keyOf(node.left):
        node.type==='Property' && !node.computed?keyOf(node.key):
        node.type==='FunctionDeclaration'?keyOf(node.id):'';
    if (name && !generic.test(name)) return name;
    return parent || (name.length>2?name:'');
}
function hint(node,label) {
    if (label && !generic.test(label)) return label;
    const best=[node.left,node.right,...(node.arguments || [])].map(keyOf)
        .find(k=>k && k!=='length' && !generic.test(k));
    return best || label;
}
export function traceFactory(body) {
    const root=parse(body,{ecmaVersion:2022,sourceType:'script'});
    const original=node=>body.slice(node.start,node.end);
    function visit(node,parent='',owner) {
        const label=caption(node,parent);
        if (node.type==='Property' && node.method &&
            /^(?:validate|draw|format|render|export|load|save|init|reset|getGap|questionsForPart)/.test(keyOf(node.key))) return original(node);
        const children=[];
        for (const value of Object.values(node)) {
            if (value?.type) children.push(value);
            else if (Array.isArray(value)) for (const child of value) if (child?.type) children.push(child);
        }
        children.sort((a,b)=>a.start-b.start);
        const changed=new Map();
        let result='',cursor=node.start;
        for(const child of children) {
            if(child.start<cursor) continue; // Shorthand property.
            const text=visit(child,label,node);
            changed.set(child,text);
            result+=body.slice(cursor,child.start)+text;
            cursor=child.end;
        }
        result+=body.slice(cursor,node.end);
        const render=n=>changed.get(n) ?? original(n);
        const step=(op,terms)=>'$am('+quoted(hint(node,label))+','+quoted(op)+','+terms.map(t=>'('+t+')').join(',')+')';
        if (node.type==='MemberExpression' && keyOf(node)==='length' && !node.optional &&
            ((node.object.type==='CallExpression' && keyOf(node.object.callee)==='filter') ||
                owner?.type==='VariableDeclarator' || owner?.type==='Property')) {
            return step('count',[result]);
        }
        if(node.type==='BinaryExpression' && binary.has(node.operator) && owner?.type!=='ForStatement') {
            if ([node.left,node.right].some(v=>v.type==='TemplateLiteral' || typeof v.value==='string')) return result;
            return step(node.operator,[render(node.left),render(node.right)]);
        }
        if (node.type==='AssignmentExpression' && node.left.type==='Identifier' && binary.has(node.operator.slice(0,-1))) {
            const name=node.left.name;
            return '('+name+'='+step(node.operator.slice(0,-1),[name,render(node.right)])+')';
        }
        if (node.type==='CallExpression' && node.callee.type==='MemberExpression' && !node.optional &&
            !node.callee.optional && !node.callee.computed && !node.arguments.some(n=>n.type==='SpreadElement')) {
            const fn=node.callee.property.name;
            if (node.callee.object.name==='Math' && math.has(fn) && node.arguments.length) return step(fn,node.arguments.map(render));
            if (fn==='toFixed') return step('fixed',[visit(node.callee.object,label,node.callee),...node.arguments.map(render)]);
        }
        if (node.type==='CallExpression' && node.callee.type==='MemberExpression' &&
            (node.callee.property.name==='toFixed' || node.callee.object.name==='Math' && math.has(node.callee.property.name))) {
            // Keep the native call, receiver binding and any spreads intact.
            return step('reading',[result]);
        }
        return result;
    }
    return visit(root);
}
