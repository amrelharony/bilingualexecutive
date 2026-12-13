const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const settle = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
    let resolve, reject;
    const promise = new Promise((ok, fail) => { resolve=ok; reject=fail; });
    return {promise, resolve, reject};
}

function fixture({issue, draw, cancel, active=true}={}) {
    const window=new EventTarget(), document=new EventTarget();
    const parts=new Map(), timers=new Map(), revoked=[];
    let serial=0, count=0;
    function el(key) {
        if (!parts.has(key)) parts.set(key,Object.assign(new EventTarget(),{
            textContent:'',querySelector:el,open:false,
            showModal(){this.open=true;},
            // Browser dispatches close after the dialog has already been hidden.
            close(){this.open=false;setImmediate(()=>this.dispatchEvent(new Event('close')));}
        }));
        return parts.get(key);
    }
    document.querySelector=document.getElementById=el;
    window.AmrQRScan={read:()=>null};
    window.AmrLinkQR={
        async draw(canvas,url){ await draw?.();canvas.textContent=url; },
        clear(canvas){canvas.textContent='';}
    };
    window.AmrMemorySync={
        state:()=>({linked:true}),
        async createQrInvite(){
            const token='invite-'+(++count);
            await issue?.();
            return {token,expiresAt:Date.now()+300000,url:'https://app.example/#'+token};
        },
        async cancelQrInvite(token){revoked.push(token);await cancel?.();},
        async qrActive(){return active;}
    };
    runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-qr-pairing.js'),'utf8'),{
        window,document,Event,
        setTimeout(fn,ms){timers.set(++serial,{fn,ms});return serial;},
        clearTimeout(key){timers.delete(key);}
    });
    const desktop=el('amr-qr-dialog'), close=el('[data-amr-qr-close]');
    return {window,document,desktop,close,revoked,canvas:el('canvas'),
        feedback:el('[data-amr-sync-feedback]'),status:el('[data-amr-qr-status]'),
        async open(){ el('[data-amr-sync-qr]').dispatchEvent(new Event('click')); await settle(); },
        click(){ close.dispatchEvent(new Event('click')); },
        async poll(){ await [...timers.values()].find(t=>t.ms===3000).fn(); }};
}

test('Cancel and Escape each retire only the visible ticket, even across an immediate reopen',async()=>{
    const f=fixture();
    await f.open();
    assert.equal(f.close.textContent,'Cancel QR code');
    assert.match(f.status.textContent,/5 minutes/);
    f.click();
    assert.deepEqual(f.revoked,['invite-1']);
    assert.equal(f.canvas.textContent,'');
    await f.open();
    assert.equal(f.desktop.open,true);
    assert.match(f.canvas.textContent,/invite-2/);
    const escape=new Event('cancel',{cancelable:true});
    f.desktop.dispatchEvent(escape);
    assert.ok(escape.defaultPrevented);
    assert.equal(f.desktop.open,false);
    assert.deepEqual(f.revoked,['invite-1','invite-2']);
    await f.open();
    f.desktop.close();
    await settle();
    assert.deepEqual(f.revoked,['invite-1','invite-2','invite-3']);
});

test('cancelling during issue or draw removes the ticket and leaves no stale image',async()=>{
    for (const stage of ['issue','draw']) {
        const pause=deferred();
        const f=fixture({[stage]:()=>pause.promise});
        await f.open();
        f.click();
        pause.resolve();
        await settle();
        assert.deepEqual(f.revoked,['invite-1']);
        assert.equal(f.canvas.textContent,'');
        await f.open();
        assert.match(f.canvas.textContent,/invite-2/);
    }
});

test('going to the background allows a scanned invite to finish, and a retired invite is only closed',async()=>{
    const f=fixture();
    await f.open();
    f.document.hidden=true;
    f.document.dispatchEvent(new Event('visibilitychange'));
    await f.poll();
    assert.equal(f.desktop.open,true);
    f.window.dispatchEvent(new Event('pagehide'));
    await settle();
    assert.deepEqual(f.revoked,[]);
    const linked=fixture({active:false});
    await linked.open();
    await linked.poll();
    assert.equal(linked.close.textContent,'Close');
    linked.click();
    assert.deepEqual(linked.revoked,[]);
});

test('offline cancellation explains expiry, but a delayed failure cannot overwrite a new pairing',async()=>{
    const f=fixture({cancel:async()=>{throw new Error('offline');}});
    await f.open();
    f.click();
    await settle();
    assert.match(f.feedback.textContent,/Could not confirm cancellation.*5 minutes/);
    await f.open();
    assert.equal(f.feedback.textContent,'');
    const pending=deferred();
    const other=fixture({cancel:()=>pending.promise});
    await other.open();
    other.click();
    await other.open();
    pending.reject(new Error('timeout'));
    await settle();
    assert.equal(other.feedback.textContent,'');
    assert.match(other.canvas.textContent,/invite-2/);
});
