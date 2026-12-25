/* Amr's short-lived phone remote. Nothing is written to the shared result
   space. Supabase broadcast relays sealed packets only. A new QR, ephemeral
   key pair and two explicit confirmations are required for each session. */
(() => {
    'use strict';
    const text = new TextEncoder();
    const version = 'amr-live-1/';
    const invitationTTL = 180000, life = 25*60000;
    const roles = ['ceo','cfo','cto','cro','chro','customer'];
    const controls = new Set(['open','previous','next','play','close',
        ...roles.flatMap(role=>['vote-'+role+'-yes','vote-'+role+'-no'])]);
    const commands = new Set(['hello','offer','approved','ready','bye','ping','pong','status','control','visit','draft','receipt','bundle','seat-vote','seat-brief','seat-challenge']);
    const b64 = bytes => btoa(Array.from(bytes,n=>String.fromCharCode(n)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    const unpack = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
    const random = size => b64(crypto.getRandomValues(new Uint8Array(size)));
    const valid = (value,n) => typeof value==='string' && value.length===n && /^[A-Za-z0-9_-]+$/.test(value);
    const digest = async s => new Uint8Array(await crypto.subtle.digest('SHA-256',text.encode(version+s)));
    const cryptoKey = async bytes => crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
    async function invite(secret,role) {
        if(!valid(secret,43)) throw Error('Invalid invite');
        // A seat invite cannot be replayed as a personal handoff, or as a different role.
        if(role) {
            if(!roles.includes(role)) throw Error('Unknown role');
            secret=secret+'/board/'+role;
        }
        const key = await cryptoKey(await digest('invite/'+secret));
        const room = 'amr-live-'+b64(await digest('room/'+secret));
        const pair = await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
        const share = b64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)));
        async function accept(theirKey) {
            if(!valid(theirKey,87) || theirKey===share) throw Error('Invalid peer');
            const peer = await crypto.subtle.importKey('raw',unpack(theirKey),{name:'ECDH',namedCurve:'P-256'},false,[]);
            const bits = await crypto.subtle.deriveBits({name:'ECDH',public:peer},pair.privateKey,256);
            const base = await crypto.subtle.importKey('raw',bits,'HKDF',false,['deriveBits']);
            const derived = new Uint8Array(await crypto.subtle.deriveBits({
                name:'HKDF',salt:role?await digest('salt/'+secret):unpack(secret),hash:'SHA-256',info:text.encode(version+'session')
            },base,288));
            const pin = String(new DataView(derived.buffer).getUint32(32)%1000000).padStart(6,'0');
            return {key:await cryptoKey(derived.slice(0,32)),pin};
        }
        return {room,key,share,accept};
    }
    async function seal(key,msg) {
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const payload = text.encode(JSON.stringify(msg));
        if(payload.length>32000) throw Error('Draft is too large');
        const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,payload);
        return {iv:b64(iv),box:b64(new Uint8Array(encrypted))};
    }
    async function read(key,packet) {
        if(!key || !valid(packet?.iv,16) || typeof packet.box!=='string' || packet.box.length>43000) return;
        try {
            const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(packet.iv)},key,unpack(packet.box));
            const msg=JSON.parse(new TextDecoder().decode(clear));
            if(valid(msg?.from,16) && Number.isSafeInteger(msg.seq) && msg.seq>0 && commands.has(msg.kind)) return msg;
        } catch { /* Unauthenticated packets are never displayed. */ }
    }
    // One approved peer. Sequence numbers are private and strictly increasing
    // per direction. Replayed commands and old QR sessions cannot move a slide.
    function admit(session,msg,joined) {
        if(!msg || session.expires<=Date.now() || msg.from===session.id || (session.peer && session.peer!==msg.from)) return false;
        if(joined) {
            if(!session.keys || msg.to!==session.id || msg.seq<=session.last) return false;
            if(msg.kind==='approved') return !session.host && ['compare','online'].includes(session.phase);
            if(msg.kind==='ready') return session.host && ['approved','online'].includes(session.phase);
            if(msg.kind==='bye') return true;
            if(session.seat) {
                if(session.phase!=='online') return false;
                return msg.kind==='ping' || msg.kind==='pong' ||
                    (session.host ? ['seat-vote','seat-challenge'].includes(msg.kind) : msg.kind==='seat-brief');
            }
            if(msg.kind==='control') return session.host && session.phase==='online' && controls.has(msg.data);
            return session.phase==='online' && ['ping','pong','status','visit','draft','receipt','bundle'].includes(msg.kind);
        }
        if(session.phase!=='waiting' && session.phase!=='compare') return false;
        if(!valid(msg.data,87) || msg.seq<=session.last) return false;
        return session.host ? msg.kind==='hello' && !msg.to : msg.kind==='offer' && msg.to===session.id;
    }

    // A draft can only contain existing, editable x-model controls with
    // matching types. The remote never chooses a selector, expression or action.
    const blocked = /secret|pass(word|code)?|token|private|auth|card[ ._-]?(number|no)|e[ ._-]?mail|phone|account[ ._-]?(number|no)|api[ ._-]?key|team[ ._-]?code|licen[cs]e[ ._-]?key|invite|payment|otp|pairing|(access|security)[ ._-]?code|cvv|\bpin\b/i;
    const scalar = val => typeof val==='boolean' || typeof val==='number' && Number.isFinite(val) && Math.abs(val)<=Number.MAX_SAFE_INTEGER ||
        typeof val==='string' && val.length<=430 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(val);
    function controlsFor(panel) {
        if(!panel) return [];
        const seen=new Map(), rows=[], radios=new Map();
        for(const el of panel.querySelectorAll('input,textarea,select')) {
            const binding=el.getAttributeNames().find(a=>a==='x-model' || a.startsWith('x-model.'));
            const model=binding && el.getAttribute(binding);
            const kind=el.type;
            if(!model || model.length>120 || !['range','number','checkbox','radio','text','textarea','select-one'].includes(kind)) continue;
            const sig=kind+'|'+model;
            const pos=seen.get(sig)||0;
            seen.set(sig,pos+1);
            if(!el._x_model?.set || !el._x_model?.get || el.disabled || el.readOnly || !el.getClientRects().length ||
                el.closest('[hidden],dialog,nav,[inert],.run-review,[aria-hidden=true],.forge-field-guide') ||
                blocked.test([model,el.id,el.name,el.autocomplete,el.placeholder].join(' '))) continue;
            const raw=el._x_model.get();
            if(raw!=null && !scalar(raw) || kind==='checkbox' && typeof raw!=='boolean') continue;
            const caption=(el.getAttribute('aria-label')||el.labels?.[0]?.innerText||el.placeholder||el.name||
                model.split('.').at(-1).replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ')||'Field '+(rows.length+1))
                .trim().replace(/\s+/g,' ').slice(0,75);
            if(blocked.test(caption)) continue;
            if(kind==='radio'){
                if(!el.name || !scalar(el.value))continue;
                const id=sig+'|'+el.name;
                if(id.length>145)continue;
                if(!radios.has(id)){
                    const group={key:id,label:el.name,value:'',el,raw,numeric:binding.includes('.number'),options:new Map()};
                    radios.set(id,group);rows.push(group);
                }
                const group=radios.get(id);
                group.options.set(el.value,caption);
                if(el.checked)group.value=el.value;
                continue;
            }
            const value=kind==='checkbox'?el.checked:el.value;
            if(!scalar(value)) continue;
            rows.push({key:sig+'|'+pos, label:caption, value, el, raw, numeric:binding.includes('.number')});
        }
        return rows.slice(0,80);
    }
    function validated(row,v) {
        const el=row.el;
        if(el.type==='checkbox') return typeof v==='boolean' ? v : undefined;
        if(typeof v!=='string' || !scalar(v)) return;
        if(el.type==='radio') {
            if(!row.options.has(v))return;
        } else if(el.type==='select-one') {
            if(!Array.from(el.options).some(o=>o.value===v && !o.disabled)) return;
        } else {
            if(el.maxLength>0 && v.length>el.maxLength) return;
            const test=el.cloneNode(false);
            test.value=v;
            if(test.value!==v || !test.validity.valid) return;
        }
        if((row.numeric || typeof row.raw==='number') && v!=='') return Number.isFinite(Number(v)) ? Number(v) : undefined;
        return v;
    }
    const exercise=typeof document==='undefined'?require('./amr-exercise.js'):window.AmrExercise;
    function validDraft(draft) {
        if(!valid(draft?.id,16) || typeof draft.tool!=='string' || !/^[a-z0-9_-]{1,48}$/.test(draft.tool))return false;
        if(draft.checkpoint)return !draft.fields && !!exercise?.valid(draft.tool,draft.checkpoint);
        return Array.isArray(draft.fields) && draft.fields.length>0 && draft.fields.length<=80 &&
            draft.fields.every(f=>typeof f?.key==='string' && f.key.length<=145 && typeof f.label==='string' &&
                f.label.length<=75 && !blocked.test(f.key) && scalar(f.value)) &&
            new Set(draft.fields.map(f=>f.key)).size===draft.fields.length;
    }
    function matches(panel,fields) {
        const rows=new Map(controlsFor(panel).map(row=>[row.key,row]));
        return fields.flatMap(f=>{
            const row=rows.get(f.key);
            if(!row) return [];
            const next=validated(row,f.value);
            return next===undefined?[]:[{...row,next}];
        });
    }
    // Replacing a journal leaves only identical entries intact. Match a
    // decision by creation stamp and practice by chapter, including edits to
    // a reason or a follow-up even when the total count is unchanged.
    function journalImpact(local,incoming) {
        function count(previous,next) {
            let retained=0;
            for(const [key,value] of previous)if(JSON.stringify(value)===JSON.stringify(next.get(key)))retained++;
            return {incoming:next.size,retained,overwritten:previous.size-retained};
        }
        const decisions=j=>new Map(j.decisions.map(row=>[row.created,row]));
        const practice=j=>new Map(Object.entries(j.practice));
        return {decisions:count(decisions(local),decisions(incoming)),practice:count(practice(local),practice(incoming))};
    }
    if (typeof document==='undefined') {
        module.exports={invite,seal,read,random,admit,validDraft,controlsFor,matches,commands,journalImpact};
        return;
    }

    const seats=window.createAmrSeats?.({invite,seal,read,random,admit,roles,life,invitationTTL});
    const handoff=window.AmrHandoff;
    const app=()=>window.Alpine?.$data(document.querySelector('.app-shell'));
    const tools=()=>Object.values(app()?.tools||{}).flat();
    const catalog=id=>tools().find(t=>t.id===id);
    const activeTool=()=>!app()?.showLanding && app()?.viewMode==='tools' && !app()?.vipTerminal?.active && catalog(app()?.currentTab);
    const panelFor=id=>catalog(id) && document.querySelector('[x-show="currentTab === \''+CSS.escape(id)+'\'"]');
    const isLocked=id=>!app().isVipMode && (catalog(id)?.vip || app().tools.sims?.some(t=>t.id===id));
    const make=(parent,tag,cls,copy)=>{
        const el=document.createElement(tag);
        if(cls) el.className=cls;
        if(copy!==undefined) el.textContent=copy;
        parent.append(el);
        return el;
    };
    function button(parent,label,handler,cls='',icon='') {
        const b=make(parent,'button',cls);
        b.type='button';
        if(icon) make(b,'i','fa-solid fa-'+icon).setAttribute('aria-hidden','true');
        make(b,'span','',label);
        b.addEventListener('click',()=>handler(b));
        return b;
    }
    const info=(copy,parent=body)=>make(parent,'p','bridge-note',copy);
    const title=copy=>make(body,'h3','',copy);
    const row=(parent=body)=>make(parent,'div','bridge-row');
    const primary=(label,fn,icon)=>button(body,label,fn,'bridge-main',icon);
    let dialog,heading,nav,body,foot,status,returnTo,disconnect,deckHint,remoteState='',session,view='remote';
    let invitation,scanCleanup,preview,received,draftNotice,travelTimer,travelActor,scanExpiry,player,playTimer;
    let priorState='';
    function say(copy) { if(status) { status.textContent=copy;foot.hidden=!session && !copy; } }
    function connected() { return session?.phase==='online'; }
    function dispose() {
        journalAtReview=null;
        pauseSlides();player=null;
        scanCleanup?.();
        scanCleanup=null;
        if(preview) window.AmrLinkQR.clear(preview);
        preview=null;deckHint=null;
        body?.replaceChildren();
    }
    function drop(s,reason) {
        if(session!==s || !s) return;
        clearInterval(s.heartbeat);clearTimeout(s.timeout);
        session=null;received=null;
        if(s.channel) s.db.removeChannel(s.channel);
        remoteState='';
        if(dialog.open && view!=='scan') render();
        syncFooter();
        if(reason) say(reason);
    }
    function end(reason='Session ended.') {
        const s=session;
        if(!s || s.phase==='ending') return;
        if(!s.keys) return drop(s,reason);
        // Close locally immediately, relay the authenticated goodbye when possible.
        s.phase='ending';s.queue=Promise.resolve();
        send(s,'bye').catch(()=>{}).finally(()=>drop(s,reason));
        setTimeout(()=>drop(s,reason),900);
        syncFooter();
    }
    function send(s,kind,data) {
        const run=async()=>{
            if(!s || session!==s || s.expires<Date.now() || (s.phase==='ending' && kind!=='bye')) throw Error('Expired');
            const handshake=kind==='hello'||kind==='offer';
            const payload=await seal(handshake?s.invite.key:s.keys.key,{
                from:s.id,to:s.peer,kind,seq:++s.seq,data
            });
            if(session!==s) throw Error('Expired');
            // Keep disconnections local. Do not fall back to an HTTP write.
            if(!s.live) throw Error('No relay');
            const response=await s.channel.send({type:'broadcast',event:'frame',payload});
            if(response!=='ok') throw Error('Delivery failed');
        };
        s.queue=s.queue.catch(()=>{}).then(run);
        return s.queue;
    }
    async function transmit(kind,data) {
        const s=session;
        if(!connected()) return false;
        try { await send(s,kind,data);return true; }
        catch {
            if(session===s) say('Could not send. Keep both screens awake and try again.');
            return false;
        }
    }
    function updateExpiry(s,until) {
        clearTimeout(s.timeout);
        s.expires=until;
        s.timeout=setTimeout(()=>drop(s,'The session timed out. Create a fresh invitation.'),Math.max(0,until-Date.now()));
    }
    function online(s) {
        if(s.phase==='online') return;
        s.phase='online';s.lastSeen=Date.now();
        updateExpiry(s,s.lastSeen+life);
        // Discard QR credentials, ephemeral DH private key and PIN.
        s.invite=null;s.keys={key:s.keys.key};
        render();say('Connected for up to 25 minutes. Keep both pages open.');
        if(s.host && view==='remote' && document.querySelector('#amr-bank[open]')) dialog.close();
        travel(!s.host);
    }
    function heartbeat(s) {
        if(s!==session || s.phase==='ending') return;
        if(Date.now()>=s.expires) return drop(s,'Session expired. Start a new one.');
        if(s.phase==='online') {
            if(Date.now()-s.lastSeen>66000) return drop(s,'Connection lost. Reconnect both screens to continue.');
            if(Date.now()-s.lastSeen>30000) say('Waiting for the other screen. Keep both pages awake.');
        }
        if(!s.live) return;
        if(s.phase==='online') send(s,'ping').catch(()=>{});
        else if(s.phase==='waiting' && !s.host) send(s,'hello',s.invite.share).catch(()=>{});
        else if(s.phase==='compare' && s.host) send(s,'offer',s.invite.share).catch(()=>{});
        else if(s.phase==='approved') send(s,'approved').catch(()=>{});
    }
    async function receive(s,packet) {
        if(s!==session || s.phase==='ending') return;
        const secure=await read(s.keys?.key,packet);
        const msg=secure || await read(s.invite?.key,packet);
        if(s!==session || !admit(s,msg,!!secure)) return;
        if(!secure) {
            if(!s.keys) {
                const keys=await s.invite.accept(msg.data);
                if(s!==session) return;
                s.keys=keys; s.peer=msg.from; s.phase='compare';
                render();
                if(s.host) send(s,'offer',s.invite.share).catch(()=>{});
            }
            s.last=msg.seq;return;
        }
        s.last=msg.seq;
        if(s.phase==='online' && Date.now()-s.lastSeen>30000) say('Connected again.');
        s.lastSeen=Date.now();
        if(msg.kind==='approved') {
            if(!s.host) { online(s);send(s,'ready').catch(()=>{}); }
        } else if(msg.kind==='ready') {
            if(s.host) online(s);
        } else if(msg.kind==='bye') drop(s,'The other screen ended the session.');
        else if(msg.kind==='ping') send(s,'pong').catch(()=>{});
        else if(msg.kind==='visit' && dialog.open && view==='remote') {
            say('Hello from the other screen.');
            travel(true);
        }
        else if(msg.kind==='control') {
            const available=dialog.open ? view==='remote' : document.querySelector('#amr-bank[open]');
            if(!available || document.hidden || !window.AmrBank?.present)
                return transmit('status','Ask your presenter to open the remote or boardroom.');
            if(msg.data.startsWith('vote-') && !document.querySelector('#amr-bank[open]'))
                return transmit('status','Open the boardroom to cast an advisory vote.');
            if(performance.now()<(s.nextAction||0)) return;
            s.nextAction=performance.now()+180;
            const result=await present(msg.data);
            if(session===s) transmit('status',typeof result==='string'?result.slice(0,180):'Slide updated.');
        } else if(msg.kind==='status' && !s.host && typeof msg.data==='string') {
            remoteState=msg.data.slice(0,180);
            const position=/^(\d+)\s*\/\s*(\d+)/.exec(remoteState);
            if(!position || position[1]===position[2]) pauseSlides();
            if(deckHint) deckHint.textContent=remoteState;
        } else if(msg.kind==='bundle' && handoff) {
            s.collect ||= handoff.collector();
            const data=s.collect(msg.data);
            if(!data)return;
            if(received)return transmit('receipt','busy');
            if(data.key==='exercise'){
                if(!data.value?.checkpoint||!validDraft(data.value)||!catalog(data.value.tool))return transmit('receipt','invalid');
                return receiveDraft(data.value);
            }
            if(!handoff.accept(data))return transmit('receipt','invalid');
            received={bundle:data};syncFooter();
            if(dialog.open && view==='continuity')render();
            say('A transfer arrived. Review it before saving.');
            if(!dialog.open && canAnnounce()) window.AmrLife?.offer('planning',{priority:4,caption:'Open Transfer to review your saved work.'});
            transmit('receipt','held');
        } else if(msg.kind==='draft' && validDraft(msg.data) && catalog(msg.data.tool)) {
            if(received) return transmit('receipt','busy');
            receiveDraft(msg.data);
        } else if(msg.kind==='receipt') {
            const states=new Map([
                ['busy','The other device already has a pending transfer.'],
                ['invalid','The other device cannot use this data. Update both pages and retry.'],
                ['held','Received. Waiting for review on the other device.'],
                ['used','The receiving device accepted the transfer.'],
                ['declined','The other device dismissed this transfer.']
            ]);
            if(states.has(msg.data)) say(states.get(msg.data));
        }
    }
    function receiveDraft(draft) {
        received=draft;
        if(dialog.open&&view==='draft')render();
        syncFooter();
        say('A draft arrived. Review it to choose what to keep.');
        if(!dialog.open && canAnnounce()) window.AmrLife?.offer('planning',{priority:4,caption:'Open Drafts to review your handoff.'});
        transmit('receipt','held');
    }
    async function connect(scanned) {
        if(session) return;
        const db=window.Alpine?.store('app')?.supabase;
        if(!db?.channel || !window.crypto?.subtle || !window.AmrLinkQR) {
            say('A secure online connection is required. Reopen the app over HTTPS and try again.');return;
        }
        const secret=scanned?.token || random(32);
        const s={db,id:random(12),host:!scanned,peer:'',queue:Promise.resolve(),inbox:Promise.resolve(),
            phase:'opening',seq:0,last:0,live:false};
        session=s;invitation=null;clearTimeout(scanExpiry);
        render();say('Connecting securely…');
        try {
            s.invite=await invite(secret);
            if(s!==session) return;
            s.channel=db.channel(s.invite.room,{config:{broadcast:{ack:true,self:false}}});
            updateExpiry(s,scanned?.until || Date.now()+invitationTTL);
            s.channel.on('broadcast',{event:'frame'},event=>{
                if(s!==session) return;
                s.inbox=s.inbox.then(()=>receive(s,event.payload)).catch(()=>{});
            }).subscribe(state=>{
                if(s!==session) return;
                s.live=state==='SUBSCRIBED';
                if(!s.live) {
                    if(s.phase==='opening') return drop(s,'The connection could not start. Check your network and retry.');
                    if(s.phase!=='ending') say('Connection interrupted. Trying to reconnect…');
                    return;
                }
                if(s.phase==='opening') {
                    s.phase='waiting';
                    s.heartbeat=setInterval(()=>heartbeat(s),6000);
                    render();
                    if(s.host) {
                        const url=new URL(location.pathname,location.origin);
                        url.searchParams.set('amr','1');
                        url.hash='companion='+secret;
                        window.AmrLinkQR.draw(preview,url.href).catch(()=>{
                            if(s===session && s.phase==='waiting') drop(s,'The QR code could not load. Check your connection and retry.');
                        });
                    }
                }
                heartbeat(s);
            });
        } catch {drop(s,'Unable to connect. Check the network and try again.');}
    }

    // A walk off one edge is paired with a walk onto the other screen.
    function canAnnounce() {
        return window.AmrLife?.mode==='playful' && !document.hidden &&
            !window.AmrPose?.current?.pose?.startsWith('tool-') && !window.AmrToolActivity?.lastOutcome?.();
    }
    function stopTravel() {
        clearTimeout(travelTimer);
        if(travelActor) {
            window.AmrArt?.cancel(travelActor);
            travelActor.parentElement?.remove();
            travelActor=null;
        }
    }
    function travel(arrival) {
        stopTravel();
        if(document.hidden || !window.AmrArt || !Element.prototype.animate ||
            window.AmrLife?.mode!=='playful' || window.safeStorage?.get('amr-page-visible')==='false' ||
            matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (!dialog.open || view!=='remote') return;
        const stage=dialog;
        const lane=make(stage,'span','bridge-lane');
        lane.setAttribute('aria-hidden','true');
        const actor=travelActor=make(lane,'span','bridge-walker');
        const distance=Math.max(120,stage.clientWidth*.52);
        const steps=arrival ? [-86,distance-40] : [distance-40,stage.clientWidth+8];
        window.AmrArt.paint(actor,window.AmrArt.has('walk-across')?'walk-across':'walk-right',()=>{
            if(actor!==travelActor) return;
            actor.animate(steps.map(x=>({transform:'translateX('+x+'px)'})),{duration:1100,delay:arrival?760:0,fill:'forwards'})
                .onfinish=()=>{
                    if(actor!==travelActor) return;
                    if(!arrival) return stopTravel();
                    window.AmrArt.paint(actor,window.AmrArt.has('arrive-work')?'arrive-work':'wave');
                    travelTimer=setTimeout(stopTravel,1300);
                };
        });
        travelTimer=setTimeout(stopTravel,5000);
    }
    function present(action) {
        if(!window.AmrBank?.present) return say('Bank review is unavailable. Reload the page to try again.');
        const status=window.AmrBank.present(action);
        if(dialog.open && document.querySelector('#amr-bank[open]')) dialog.close();
        return status;
    }
    function pauseSlides() {
        clearInterval(playTimer);playTimer=null;
        if(!player) return;
        player.querySelector('span').textContent='Play';
        player.querySelector('i').className='fa-solid fa-play';
    }
    function stepSlides() {
        if(!connected() || !dialog.open || document.hidden) return pauseSlides();
        transmit('control','play').then(ok=>{if(!ok) pauseSlides();});
    }
    function showRemote() {
        if(session.host) {
            title('Present from this screen');
            info('Use the linked device to step through the bank review. Only the presenter can approve a decision.');
            primary('Open bank review',()=>present('open'),'display');
            info('The remote works while this panel or your boardroom is open. Close both to pause controls.');
        } else {
            title('Boardroom remote');
            deckHint=info(remoteState||'Open the review on the presenter’s screen.');
            deckHint.setAttribute('role','status');
            const control=(parent,label,action,icon,cls='')=>button(parent,label,async b=>{
                pauseSlides();
                b.disabled=true;
                await transmit('control',typeof action==='function'?action():action);
                b.disabled=false;
            },cls,icon);
            const start=row();
            control(start,'Open review','open','display','bridge-main');
            control(start,'Close review','close','xmark');
            const steps=row();
            control(steps,'Back','previous','chevron-left');
            player=button(steps,'Play',()=>{
                if(playTimer) return pauseSlides();
                player.querySelector('span').textContent='Pause';
                player.querySelector('i').className='fa-solid fa-pause';
                playTimer=setInterval(stepSlides,8000);
                stepSlides();
            },'','play');
            control(steps,'Next','next','chevron-right');
            make(body,'h4','','Give an advisory vote');
            const label=make(body,'label','bridge-field','Your board role');
            const select=make(label,'select');
            for(const role of roles) make(select,'option','',role==='customer'?'Customer':role.toUpperCase()).value=role;
            const votes=row();
            control(votes,'Vote yes',()=>'vote-'+select.value+'-yes','check');
            control(votes,'Vote no',()=>'vote-'+select.value+'-no','xmark');
        }
        button(body,'Send Amr across',async()=>{
            if(await transmit('visit') && dialog.open && view==='remote' && connected()) {
                say('Greeting sent to the other screen.');
                travel(false);
            }
        },'','person-walking');
    }

    const showValue=v=>typeof v==='boolean'?(v?'Yes':'No'):String(v)||'Empty';
    function reviewRows(fields,incoming=false) {
        const list=make(body,'fieldset','bridge-fields');
        make(list,'legend','',incoming?'Choose changes':'Choose fields to send');
        const items=fields.map(field=>{
            const label=make(list,'label');
            const box=make(label,'input');
            box.type='checkbox';
            box.checked=field.el.type!=='text' && field.el.type!=='textarea';
            const copy=make(label,'span','');
            make(copy,'strong','',field.label);
            const show=v=>field.options?.get(String(v))||showValue(v);
            make(copy,'span','',show(field.value)+(incoming?' → '+show(field.next):''));
            return {box,field};
        });
        return ()=>items.filter(i=>i.box.checked).map(i=>i.field);
    }
    function finishDraft(applied) {
        received=null;
        transmit('receipt',applied?'used':'declined');
        syncFooter();
        if(!applied) { render(); say('Draft dismissed.'); return; }
        dialog.close();
        document.querySelectorAll('#amr-office[open],#amr-bank[open],#amr-chat[open]').forEach(d=>d.close());
    }
    function applyDraft(draft,chosen) {
        if(!chosen.length) return say('Select at least one change.');
        if(!connected() || received!==draft || activeTool()?.id!==draft.tool || isLocked(draft.tool)) return;
        const panel=panelFor(draft.tool);
        const fresh=matches(panel,draft.fields);
        if(chosen.some(f=>!fresh.some(r=>r.key===f.key && r.el===f.el && r.raw===f.raw && r.next===f.next))) {
            render();say('The form changed. Review it again before applying.');return;
        }
        const changed=[];
        try {
            for(const row of chosen) {
                changed.push(row);
                row.el._x_model.set(row.next);
            }
            if(draft.tool==='mysteryshop') Alpine.$data(chosen[0].el).clearComparison?.();
        } catch {
            for(const row of changed.reverse()) row.el._x_model.set(row.raw);
            return say('This form could not accept the draft.');
        }
        finishDraft(true);
    }
    async function revealTool(button,draft) {
        if(!connected() || received!==draft || isLocked(draft.tool)) return;
        button.disabled=true;
        document.querySelectorAll('#amr-office[open],#amr-bank[open],#amr-chat[open]').forEach(d=>d.close());
        app().resumeById(draft.tool);
        for(let i=0;i<40;i++) {
            await new Promise(resolve=>setTimeout(resolve,100));
            if(!connected() || received!==draft || !button.isConnected) return;
            const panel=panelFor(draft.tool);
            if(activeTool()?.id===draft.tool && panel?.getClientRects().length && (draft.checkpoint?currentExercise(draft.tool):panel.querySelector('[x-model],[x-model\\.number]'))) break;
        }
        render();
        if(activeTool()?.id!==draft.tool) say('Open the tool on this device, then return here.');
    }
    function reviewDraft(draft) {
        const tool=catalog(draft.tool);
        title('Resume '+tool.label);
        if(isLocked(draft.tool)) info('Unlock this tool on this device to resume the exercise.');
        else if(activeTool()?.id!==tool.id) {
            info('This will switch tools. Save changes to your current exercise first. Review the new values before applying them.');
            primary(draft.checkpoint?'Open and review progress':'Open and review '+draft.fields.length+' fields',b=>revealTool(b,draft),'arrow-right');
        } else if(draft.checkpoint) {
            reviewProgress(draft);
        } else {
            const fields=matches(panelFor(tool.id),draft.fields);
            info(fields.length+' of '+draft.fields.length+' fields match this step. Only selected changes will replace your inputs. You’ll still run the result yourself.');
            if(fields.length) {
                const choose=reviewRows(fields,true);
                primary('Apply selected changes',()=>applyDraft(draft,choose()),'check');
            } else {
                info('Open the matching step on this device, then come back here.');
                button(body,'Check again',render);
            }
        }
        button(body,'Dismiss draft',()=>finishDraft(false),'bridge-dismiss');
    }
    function currentExercise(id){
        return exercise?.context(id,panelFor(id));
    }
    function captureProgress(id){
        const panel=panelFor(id);
        return exercise?.snapshot(id,exercise.context(id,panel),panel);
    }
    function describeProgress(copy){
        make(body,'h4','',copy.summary);
        const details=make(body,'details','transfer-card');
        make(details,'summary','','Review all answers');
        const answers=info(copy.details.join('\n'),details);
        answers.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:28dvh;overflow:auto';
        answers.tabIndex=0;
    }
    function reviewProgress(draft){
        const state=currentExercise(draft.tool);
        const copy=exercise.preview(draft.tool,state,draft.checkpoint,panelFor(draft.tool));
        if(!copy){
            info('This exercise cannot accept the saved step. Check both versions and finish or reset any open result first.');
            button(body,'Check again',render);
            return;
        }
        describeProgress(copy);
        const previous=captureProgress(draft.tool)?.data;
        if(draft.tool==='feed')info('This replaces today’s attempt on this device. Your points and streak stay the same.');
        else if(draft.tool==='library')info('This replaces the books and tools you marked on this device.');
        else if(draft.tool==='shadow')info('This replaces the inventory saved on this device, including the current entry.');
        else if(app().tools.sims?.some(t=>t.id===draft.tool))info('This replaces your open simulation. Amr rebuilds progress from the choices without awarding points.');
        else info('This replaces the current work in this tool. Run any calculation again to get your result.');
        primary('Replace and resume',b=>{
            if(!connected() || received!==draft || activeTool()?.id!==draft.tool || isLocked(draft.tool))return;
            const latest=currentExercise(draft.tool);
            const panel=panelFor(draft.tool);
            const fresh=exercise.preview(draft.tool,latest,draft.checkpoint,panel);
            if(!fresh || !exercise.same(draft.tool,previous,captureProgress(draft.tool)?.data)){
                render();return say('The exercise changed. Review again.');
            }
            if(!b.dataset.reviewed){
                body.querySelector('details').open=true;
                b.dataset.reviewed='yes';b.querySelector('span').textContent='Confirm replacement';return;
            }
            exercise.apply(latest,fresh,panel);
            finishDraft(true);
        },'check');
    }
    function showDraft() {
        if(received?.bundle)return showTransfer();
        if(received) return reviewDraft(received);
        const tool=activeTool();
        title(tool?.label||'Resume on another screen');
        const editable=tool && !isLocked(tool.id);
        const fields=editable ? controlsFor(panelFor(tool.id)).filter(f=>!f.options||f.value!=='') : [];
        const copy=editable && captureProgress(tool.id);
        if(copy) {
            describeProgress(copy);
            info('Send the entire exercise so far, including earlier answers. Review it first and leave out private details.');
            primary('Send exercise progress',async b=>{
                const peer=session;
                if(!connected()||peer.sending)return;
                const latest=captureProgress(tool.id);
                if(activeTool()?.id!==tool.id||isLocked(tool.id)||!latest||!exercise.same(tool.id,copy.data,latest.data)){
                    render();return say('The exercise changed. Review again.');
                }
                if(!b.dataset.reviewed){
                    b.dataset.reviewed='yes';body.querySelector('details').open=true;
                    b.querySelector('span').textContent='Confirm send';return;
                }
                const draft={id:random(12),tool:tool.id,checkpoint:latest.data};
                peer.sending=true;b.disabled=true;
                try {
                    const parts=handoff.chunks('exercise',draft,draft.id);
                    say('Sending your progress for review…');
                    for(const part of parts)if(session!==peer || !await transmit('bundle',part))return;
                }catch{say('This draft is too large. Shorten long answers or send selected fields.');}
                finally{
                    peer.sending=false;b.disabled=false;delete b.dataset.reviewed;
                    b.querySelector('span').textContent='Send exercise progress';
                }
            },'paper-plane');
            if(!fields.length)return;
            make(body,'h4','','Or send selected fields from this step');
        }
        if(!fields.length) {
            info('Open an editable tool step on either screen, then return here to send selected fields. The other device can review and apply them.');
            info('Start the exercise or wait for it to finish loading. Completed results sync separately. Files stay on this screen.');
            button(body,'Keep session open',()=>dialog.close());
            return;
        }
        info('Only checked fields go to your linked device. Leave out private details. Results and files stay here.');
        const choose=reviewRows(fields);
        primary('Send selected fields',async b=>{
            const data={id:random(12),tool:tool.id,fields:choose().map(({key,label,value})=>({key,label,value}))};
            if(!data.fields.length) return say('Select at least one field.');
            if(!validDraft(data) || text.encode(JSON.stringify(data)).length>30000)
                return say('Choose fewer fields or shorten long answers.');
            b.disabled=true;
            say('Sending your draft for review…');
            await transmit('draft',data);
            b.disabled=false;
        },'paper-plane');
    }

    // Private text is added only after explicitly expanding a review.
    // Use the same page size for a short phone screen and a large journal.
    let journalAtReview=null;
    function journalReview(parent,title,value) {
        const panel=make(parent,'details','bridge-journal');
        const summary=make(panel,'summary','',title);
        const pages=make(panel,'div','bridge-pages');
        const practice=Object.entries(value.practice);
        const count=value.decisions.length+practice.length;
        const size=8;
        const toolsById=new Map(tools().map(t=>[t.id,t.label]));
        const name=id=>toolsById.get(id)||id;
        const when=stamp=>new Date(stamp).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
        function draw(start,focus=false) {
            pages.replaceChildren();
            const end=Math.min(start+size,count);
            const lead=info(count?'Items '+(start+1)+'–'+end+' of '+count:'No decisions or practice here.',pages);
            lead.tabIndex=-1;
            for(let i=start;i<end;i++){
                const card=make(pages,'section','bridge-entry');
                const decision=value.decisions[i];
                if(decision){
                    info(name(decision.tool)+' · '+when(decision.created),card);
                    make(card,'strong','',decision.text);
                    make(card,'p','','Reason · '+decision.reason);
                    info('Due '+decision.due+(decision.closed?' · Reviewed '+when(decision.closed):' · Open'),card);
                    if(decision.followup)make(card,'p','','Review · '+decision.followup);
                    if(decision.taskKey)info('Linked to a task'+(decision.baseline?' · Baseline '+when(decision.baseline):'')+'. Tool results sync separately.',card);
                }else{
                    const [chapter,record]=practice[i-value.decisions.length];
                    make(card,'strong','','Chapter '+chapter+' · '+name(record.tool));
                    info('Level '+(record.level+1)+' · '+record.attempts+' attempts · '+record.misses+' recent misses',card);
                    const criteria=['Issue','Evidence','Action','Safeguard','Review'];
                    make(card,'p','',record.hits.map((n,j)=>criteria[j]+' '+n).join(' · '));
                    for(const [j,attempt] of (record.recent||[]).entries()){
                        const met=criteria.filter((_,index)=>attempt[index]==='1');
                        info('Recent attempt '+(j+1)+' · '+(met.join(', ')||'No criteria met'),card);
                    }
                }
            }
            if(count>size) {
                const controls=row(pages);
                button(controls,'Previous entries',()=>draw(start-size,true)).disabled=start===0;
                button(controls,'Next entries',()=>draw(start+size,true)).disabled=end===count;
            }
            if(focus){lead.focus({preventScroll:true});summary.scrollIntoView({block:'nearest'});}
        }
        panel.addEventListener('toggle',()=>{
            if(panel.isConnected&&panel.open)draw(0);
            else pages.replaceChildren();
        });
    }
    function showTransfer() {
        const pack=received?.bundle;
        if(pack) {
            const section=handoff.sections[pack.key];
            const local=JSON.stringify(section.read()??null);
            title('Review '+section.label.toLowerCase());
            make(body,'h4','','This device');
            const compatible=handoff.describe(pack.key,JSON.parse(local));
            info(compatible||'Your current progress could not be read safely. Replacement is disabled.');
            if(pack.key==='journal'&&compatible) {
                journalAtReview=local;
                journalReview(body,'Review current entries',JSON.parse(local));
            }
            make(body,'h4','','Incoming');
            info(handoff.describe(pack.key,pack.value));
            if(pack.key==='journal') {
                journalReview(body,'Review incoming entries',pack.value);
                if(compatible) {
                    const impact=journalImpact(JSON.parse(local),pack.value);
                    make(body,'h4','','What will change');
                    for(const [name,diff] of [['Decisions',impact.decisions],['Practice chapters',impact.practice]])
                        info(name+' · '+diff.incoming+' incoming · '+diff.retained+' unchanged · '+diff.overwritten+' replaced or removed');
                    info('The incoming copy becomes your full journal here. Any local entry missing from it will be removed.');
                }
            }
            if(pack.key==='profile') info('Interaction style stays on this device.');
            if(compatible)info((pack.key==='journal'?'':'Replacing this category overwrites its current contents here. ')+'The sending device keeps its copy.');
            if(compatible)primary('Replace on this device',b=>{
                if(!connected()||received?.bundle!==pack)return;
                if(local!==JSON.stringify(section.read()??null)){render();say('Your work changed. Review the updated summary.');return;}
                if(!b.dataset.confirm){
                    b.dataset.confirm='yes';b.textContent='Confirm replacement';return;
                }
                if(!handoff.accept(pack)||!section.write(pack.value))return say('Could not save this transfer. Check available storage and retry.');
                received=null;transmit('receipt','used');render();
                say(section.label+' transferred.');
            },'check');
            button(body,'Keep current work',()=>{
                received=null;transmit('receipt','declined');render();say('Transfer dismissed.');
            },'bridge-dismiss');
            return;
        }
        title('Transfer saved work');
        info('Send a copy to your other screen. Review each category first. Guest board members cannot access these transfers.');
        for(const [key,section] of Object.entries(handoff.sections)) {
            const value=section.read(),summary=handoff.describe(key,value);
            const box=make(body,'div','transfer-card');
            make(box,'h4','',section.label);info(summary || 'No compatible data available.',box);
            if(key==='profile')info('Interaction style stays on this device.',box);
            if(key==='journal'&&summary) {
                journalAtReview=JSON.stringify(value);
                info('Includes all reasons, review notes, task references and practice history. Your copy stays here.',box);
                journalReview(box,'Review everything you will send',value);
            }
            const scope=transferScope;
            const send=button(box,'Send copy',async b=>{
                if(!b.dataset.confirm){
                    b.dataset.confirm='yes';b.textContent='Confirm send';
                    if(key==='journal')button(box,'Cancel send',cancel=>{
                        delete b.dataset.confirm;b.textContent='Send copy';cancel.remove();b.focus();
                    },'bridge-cancel-send');
                    return;
                }
                const peer=session;
                if(!connected()||peer.sending)return;
                if(scope!==transferScope||JSON.stringify(section.read())!==JSON.stringify(value)){
                    render();say('Your work changed. Review the updated copy before sending.');return;
                }
                box.querySelector('.bridge-cancel-send')?.remove();
                peer.sending=true;b.disabled=true;
                try {
                    const parts=handoff.chunks(key,value,random(12));
                    say('Sending '+section.label.toLowerCase()+'…');
                    for(const part of parts)if(session!==peer || scope!==transferScope || !await transmit('bundle',part))return;
                }catch{say('Too much history for a single transfer.');}
                finally{peer.sending=false;b.disabled=false;delete b.dataset.confirm;b.textContent='Send copy';}
            });
            send.disabled=!summary;
        }
        info('Use Drafts for unfinished tool inputs. Linked tool results still sync separately in Settings.');
    }
    // The photo, strokes and text live only in this view. Never send an
    // image to the remote, chat, memory service or an OCR endpoint.
    function showScanner() {
        title('Work from a handwritten note');
        info('Use dark writing on light paper. Keep the lines straight. Your photo stays on this device and clears when you leave Notes.');
        let current=0,source,strokes=[],active,turn=0,zoom=false,drawing=0;
        let reader,timeout;
        function stopReader(){
            clearTimeout(timeout);
            reader?.terminate();reader=null;
            read.disabled=false;stop.hidden=true;
        }
        const load=row();
        const stage=make(body,'div','bridge-photo');
        stage.hidden=true;
        const canvas=make(stage,'canvas');
        canvas.setAttribute('aria-label','Photo of your note. Enable highlight to mark key lines.');
        const pen=canvas.getContext('2d');
        function redraw() {
            if(!source) return;
            const h=source.height,w=source.width;
            canvas.width=turn%2?h:w;
            canvas.height=turn%2?w:h;
            pen.save();
            pen.translate(canvas.width/2,canvas.height/2);
            pen.rotate(turn*Math.PI/2);
            pen.translate(-w/2,-h/2);
            pen.drawImage(source,0,0);
            pen.globalAlpha=.44;pen.strokeStyle='#f4b400';
            pen.lineCap=pen.lineJoin='round';
            pen.lineWidth=Math.max(w,h)*.024;
            for(const stroke of strokes) {
                pen.beginPath();
                for(const p of stroke) pen.lineTo(...p);
                pen.stroke();
            }
            pen.restore();
        }
        function point(e) {
            const box=canvas.getBoundingClientRect();
            const x=(e.clientX-box.left)*canvas.width/box.width;
            const y=(e.clientY-box.top)*canvas.height/box.height;
            return [[x,y],[y,source.height-x],[source.width-x,source.height-y],[source.width-y,x]][turn];
        }
        canvas.addEventListener('pointerdown',e=>{
            if(!source || !canvas.classList.contains('bridge-mark') || !e.isPrimary) return;
            canvas.setPointerCapture(e.pointerId);
            active=[point(e)];
            if(strokes.length>=60) strokes.shift();
            strokes.push(active);
        });
        canvas.addEventListener('pointermove',e=>{
            if(!active || !canvas.hasPointerCapture(e.pointerId) || active.length>=400) return;
            active.push(point(e));
            if(!drawing) drawing=requestAnimationFrame(()=>{drawing=0;redraw();});
        });
        canvas.addEventListener('lostpointercapture',()=>{active=null;});
        const options=row();
        options.hidden=true;
        button(options,'Rotate',()=>{stopReader();current++;turn=(turn+1)%4;redraw();},'','rotate-right');
        button(options,'Zoom',b=>{
            zoom=!zoom;
            stage.classList.toggle('bridge-zoom',zoom);
            b.setAttribute('aria-pressed',String(zoom));
        }).setAttribute('aria-pressed','false');
        button(options,'Highlight',b=>b.setAttribute('aria-pressed',String(canvas.classList.toggle('bridge-mark'))))
            .setAttribute('aria-pressed','false');
        button(options,'Undo',()=>{strokes.pop();redraw();});
        function clearImage() {
            stopReader();
            cancelAnimationFrame(drawing);drawing=0;
            source=null;strokes=[];active=null;turn=0;
            canvas.width=canvas.height=0;
            stage.hidden=options.hidden=readerBox.hidden=true;
        }
        async function showFile(file) {
            if(!file) return;
            if(!/^image\/(jpe?g|png|webp|avif|heic|heif)$/i.test(file.type) || file.size>20*1024*1024)
                return say('Choose a photo under 20 MB, such as a JPEG or PNG.');
            const seq=++current;
            const url=URL.createObjectURL(file);
            try {
                const image=new Image();
                image.src=url;
                await image.decode();
                if(seq!==current) return;
                if(!image.naturalWidth || !image.naturalHeight || image.naturalWidth*image.naturalHeight>65000000)
                    throw Error('Image size');
                const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
                clearImage();
                source=document.createElement('canvas');
                source.width=Math.max(1,Math.round(image.naturalWidth*scale));
                source.height=Math.max(1,Math.round(image.naturalHeight*scale));
                source.getContext('2d').drawImage(image,0,0,source.width,source.height);
                stage.hidden=options.hidden=readerBox.hidden=false;
                redraw();say('Photo ready. Zoom to read, or highlight a line.');
            } catch { if(seq===current) say('This photo could not be opened. Try a smaller JPEG or PNG.'); }
            finally { URL.revokeObjectURL(url); }
        }
        function picker(camera) {
            const input=make(load,'input');
            input.type='file';input.hidden=true;
            input.accept='image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif';
            if(camera) input.setAttribute('capture','environment');
            input.addEventListener('change',()=>{showFile(input.files[0]);input.value='';});
            button(load,camera?'Take photo':'Choose photo',()=>input.click(),camera?'bridge-main':'',camera?'camera':'image');
        }
        picker(true);picker(false);
        const readerBox=make(body,'div','bridge-field');
        readerBox.hidden=true;
        const group=row(readerBox);
        const language=make(group,'select','bridge-language');
        language.setAttribute('aria-label','Writing language');
        for(const [name,value] of [['English','en'],['العربية','arabic']]){
            make(language,'option','',name).value=value;
        }
        if(navigator.language?.startsWith('ar'))language.value='arabic';
        const read=button(group,'Read text',readNote,'bridge-main','book-open');
        const stop=button(group,'Cancel reading',()=>{current++;stopReader();say('Reading cancelled.');});
        stop.hidden=true;
        info('First use downloads about 19 MB. Recognition runs here. Check names and numbers before using the text.',readerBox);
        const field=make(body,'label','bridge-field','Your transcription');
        const note=make(field,'textarea');
        note.dir='auto';
        note.rows=4;note.maxLength=500;note.placeholder='What does your note say?';
        note.spellcheck=false;note.autocomplete='off';
        note.setAttribute('autocorrect','off');
        function readNote(){
            if(!source||reader)return;
            if(note.value.trim())return say('Copy or clear your existing draft before reading another note.');
            const seq=++current;
            read.disabled=true;stop.hidden=false;
            function finish(lines,error){
                if(current!==seq)return;
                stopReader();
                if(note.value.trim())return say('Your typed draft was kept.');
                const copy=lines.map(l=>l.text).join('\n').trim();
                if(!copy)return say(error||'No clear writing found. Try a closer photo in brighter light.');
                note.value=copy.slice(0,note.maxLength);
                note.scrollIntoView({block:'nearest'});
                say(copy.length>note.maxLength?'Only the first 500 characters fit. Review or shorten the note.':
                    lines.some(l=>l.quality<.75)?'Some words were unclear. Compare the draft with the photo.':'Check the draft against your photo.');
            }
            async function fallback(reason){
                if(current!==seq)return;
                reader?.terminate();reader=null;
                if(typeof window.TextDetector==='function'){
                    try{
                        const rows=await new window.TextDetector().detect(canvas);
                        return finish(rows.map(l=>({text:l.rawValue,quality:.5})),reason);
                    }catch{/* Leave manual entry available. */}
                }
                finish([],reason);
            }
            try{
                say('Preparing the private reader…');
                reader=new Worker('js/mascot/amr-note-reader.js?v=finish-1');
                reader.onerror=()=>fallback('The reader could not load. Try again or type the note.');
                reader.onmessage=({data})=>{
                    if(current!==seq)return;
                    if(data.error)return fallback(data.error);
                    if(data.done)return finish(data.lines);
                    say('Reading line '+data.line+' of '+data.total+'…');
                };
                timeout=setTimeout(()=>fallback('Reading took too long. Try a smaller section.'),90000);
                const {width,height}=canvas;
                const pixels=pen.getImageData(0,0,width,height).data;
                reader.postMessage({pixels,width,height,lang:language.value},[pixels.buffer]);
            }catch{fallback('Reading is unavailable. Type the note to continue.');}
        }
        const actions=row();
        button(actions,'Draft in chat',async b=>{
            if(!note.value.trim()) { note.focus();return; }
            const alreadyOpen=!!document.querySelector('#amr-chat[open]');
            b.disabled=true;
            await window.openAmr?.(returnTo);
            b.disabled=false;
            if(!note.isConnected || !dialog.open) return;
            if(!document.querySelector('#amr-chat[open]')) return say('Chat is unavailable. Copy your text before closing.');
            if(!window.dispatchEvent(new CustomEvent('amr-note-ready',{cancelable:true,detail:{text:note.value.trim()}}))) {
                if(!alreadyOpen) document.querySelector('#amr-chat[open]')?.close();
                return say('The chat draft is full. Copy your note or shorten it first.');
            }
            dialog.close();
        },'bridge-main','comment');
        button(actions,'Copy text',async()=>{
            if(!note.value.trim()) { note.focus();return; }
            try { await navigator.clipboard.writeText(note.value.trim()); if(note.isConnected) say('Text copied to your clipboard.'); }
            catch { if(note.isConnected) { note.select();say('Use your device’s Copy command.'); } }
        });
        info('Your text opens as a draft in Challenge me. Only your transcription moves to chat.');
        scanCleanup=()=>{current++;clearImage();note.value='';};
    }

    function showPair() {
        const s=session;
        if(invitation) {
            if(!invitation.token || invitation.until<=Date.now()) {
                title('Invalid or expired invitation');
                info('Open a new QR code on the presenter’s screen and scan again.');
                button(body,'Close',()=>dialog.close());
                return;
            }
            title('Join the other screen?');
            info('Link only your own devices. This session allows board controls and reviewed transfers of drafts, bank progress and coaching history. Result sync is separate.');
            primary('Join session',()=>connect(invitation),'link');
            button(body,'Decline',()=>dialog.close());
        } else if(!s) {
            const draft=view==='draft';
            title(view==='continuity'?'Transfer saved work':draft?'Continue on another device':'Use your phone as a remote');
            info(view==='continuity'?'Link your own screens to transfer bank progress, decisions, practice, goals and preferences. You control what to copy.':draft?'Send unfinished exercises or selected fields in either direction. The other screen reviews each change.':'Link your own phone to change slides, vote and transfer work. For guests, choose Board → Invite board members instead.');
            const guide=make(body,'ol','bridge-guide');
            for(const line of ['Show the QR on this screen.','Scan with your other device’s camera.','Check the same six digits appear on both screens.']) make(guide,'li','',line);
            primary('Create private QR',()=>connect(),'qrcode');
            info('Encrypted session for 25 minutes. Keep both pages open. No account or shared memory link required.');
        } else if(s.phase==='opening') {
            title('Connecting your screens');
            info('Keep both pages open.');
        } else if(s.phase==='waiting' && s.host) {
            title('Scan with your other device');
            info('Open its camera and follow the link. Keep your QR private. It expires in three minutes.');
            preview=make(body,'canvas','bridge-qr');
            preview.setAttribute('aria-label','Temporary QR code for your private session');
        } else if(s.phase==='waiting') {
            title('Waiting for your presenter');
            info('Keep both devices online. Cancel and scan again if the original code has expired.');
        } else if(s.phase==='compare') {
            title('Compare these six digits');
            make(body,'p','bridge-pin',s.keys.pin.slice(0,3)+' '+s.keys.pin.slice(3));
            info(s.host?'Check the digits on your other screen. Linking permits remote control and reviewed transfers. Use board seat invitations for guests.':'Check the digits on the presenter’s screen and approve there. Cancel if they differ.');
            if(s.host) primary('Digits match · connect',()=>{
                if(s!==session || s.phase!=='compare') return;
                s.phase='approved';render();heartbeat(s);
            },'check');
        } else {
            title(s.phase==='ending'?'Ending session':'Waiting for your other screen');
        }
    }
    function syncFooter() {
        disconnect.hidden=!session;
        disconnect.disabled=session?.phase==='ending';
        disconnect.textContent=connected()?'End session':'Cancel';
        draftNotice.hidden=!received || !!body.querySelector('.bridge-dismiss') || view==='scan';
        draftNotice.textContent=received?.bundle?'Review transfer':'Review draft';
        nav.hidden=!!invitation || !!session && !connected();
        foot.hidden=!session && !status.textContent;
        heading.textContent=connected()?(session.host?'Presenter linked':'Remote linked'):
            view==='scan'?'Amr’s notebook':'Amr on two screens';
        const state=[connected(),!!received].join('-');
        if(priorState!==state) {
            priorState=state;
            window.dispatchEvent(new Event('amr-bridge-change'));
        }
    }
    function render() {
        stopTravel();
        dispose();
        say('');
        for(const tab of nav.children) tab.setAttribute('aria-pressed',String(tab.dataset.view===view));
        if(view==='scan') showScanner();
        else if(!connected()) showPair();
        else if(view==='draft') showDraft();
        else if(view==='continuity') showTransfer();
        else showRemote();
        body.scrollTop=0;
        syncFooter();
    }
    function chooseView(next) {
        if(view===next) return;
        view=next;
        render();
    }
    function sizeForKeyboard() {
        const viewport=window.visualViewport;
        if(!viewport || !dialog?.open) return;
        const offset=Math.max(0,innerHeight-viewport.height-viewport.offsetTop);
        dialog.style.setProperty('--bridge-height',viewport.height+'px');
        dialog.style.setProperty('--bridge-bottom',offset+'px');
        dialog.classList.toggle('bridge-compact',viewport.height<450);
    }
    function build() {
        dialog=make(document.body,'dialog','amr-bridge');
        dialog.id='amr-bridge';
        dialog.setAttribute('aria-labelledby','amr-bridge-title');
        const top=make(dialog,'header');
        heading=make(top,'h2');
        heading.id='amr-bridge-title';
        button(top,'Close',()=>dialog.close(),'bridge-close','xmark').autofocus=true;
        nav=make(dialog,'div','bridge-tabs');
        for(const [id,label,icon] of [['remote','Remote','mobile-screen'],['draft','Drafts','paper-plane'],['continuity','Transfer','arrow-right-arrow-left'],['scan','Notes','camera']]) {
            button(nav,label,()=>chooseView(id),'',icon).dataset.view=id;
        }
        body=make(dialog,'div','bridge-body');
        body.tabIndex=-1;
        foot=make(dialog,'footer');
        status=make(foot,'p','bridge-note');
        status.setAttribute('role','status');
        draftNotice=button(foot,'Review draft',()=>{view=received?.bundle?'continuity':'draft';render();},'bridge-main');
        disconnect=button(foot,'End session',()=>end());
        window.visualViewport?.addEventListener('resize',sizeForKeyboard);
        window.visualViewport?.addEventListener('scroll',sizeForKeyboard);
        dialog.addEventListener('keydown',e=>e.stopPropagation());
        dialog.addEventListener('close',()=>{
            if(dialog.open) return;
            if(travelActor && dialog.contains(travelActor)) stopTravel();
            dispose();
            clearTimeout(scanExpiry);invitation=null;
            if(!connected()) end();
            if(!document.querySelector('dialog[open]') && returnTo?.isConnected) returnTo.focus?.({preventScroll:true});
            returnTo=null;
        });
    }
    function open(trigger,mode='remote') {
        if(mode==='seats' && seats) return seats.open(trigger);
        if(!dialog) build();
        if(dialog.open) {
            if(!invitation && (!session || connected())) chooseView(mode);
            return;
        }
        returnTo=trigger;
        view=['scan','draft','continuity'].includes(mode)?mode:'remote';
        render();
        dialog.showModal();
        sizeForKeyboard();
        if(received && view!=='draft') say(received.bundle?'A transfer is waiting for review.':'A draft is waiting in Drafts.');
    }
    function takeInvite() {
        const captured=window.takeAmrBridgeInvite?.();
        if(captured?.seat) return seats?.join(captured);
        if(!captured || session || dialog?.open) return;
        invitation=captured;
        open(null);
        scanExpiry=setTimeout(()=>{
            if(invitation!==captured) return;
            invitation.token='';
            render();
        },Math.max(0,captured.until-Date.now()));
    }
    window.AmrBridge=Object.freeze({open,get connected(){return connected();},get pending(){return !!received;},
        get toolOpen(){return !!activeTool();},get transferPending(){return !!received?.bundle;}});
    let transferScope=0;
    function refreshJournal() {
        if(journalAtReview===null || !dialog?.open || view!=='continuity')return;
        if(journalAtReview===JSON.stringify(handoff.sections.journal.read()))return;
        render();
        say('Your journal changed. Review it again before confirming.');
    }
    window.addEventListener('amr-guide-change',refreshJournal);
    window.addEventListener('storage',event=>{
        if(event.key===null||event.key==='amr-practice-v1'||event.key?.startsWith('amr-decisions-v1/'))refreshJournal();
    });
    window.addEventListener('amr-sync-scope-change',()=>{
        transferScope++;
        if(!session)return;
        session.collect=null;
        if(received?.bundle?.key==='journal'){
            received=null;transmit('receipt','declined');syncFooter();
        }
        if(dialog.open && view==='continuity'){
            render();say('Your result link changed. Check the active journal before transferring.');
        }
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden) {pauseSlides();stopTravel();}});
    window.addEventListener('amr-mode-change',stopTravel);
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',stopTravel);
    window.addEventListener('amr-bridge-scan',takeInvite);
    if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',takeInvite,{once:true});
    else takeInvite();
    window.addEventListener('pagehide',()=>{
        if(dialog?.open) {dialog.close();dispose();}
        clearTimeout(scanExpiry);invitation=null;
        if(session) drop(session);
    });
})();
