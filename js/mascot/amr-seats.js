/* Every board seat has its own invite, encryption keys and lifetime.
   Guests never join the presenter's personal data-transfer channel. */
'use strict';
window.createAmrSeats = ({invite,seal,read,random,admit,roles,life,invitationTTL}) => {
    const room=new Map(), bank=()=>window.AmrBank;
    const name=r=>r==='customer'?'Customer representative':r.toUpperCase();
    let dialog,body,foot,qr,pending,guest,incoming,source;
    function node(parent,tag,content,cls) {
        const el=document.createElement(tag);
        if(content) el.textContent=content;
        if(cls) el.className=cls;
        parent.append(el);return el;
    }
    function button(parent,label,action,main=false) {
        const b=node(parent,'button',label,main?'bridge-main':'');
        b.type='button';b.addEventListener('click',action);return b;
    }
    const note=text=>node(body,'p',text,'bridge-note');
    const tell=text=>{foot.textContent=text;};
    const active=s=>s && room.get(s.seat)===s;
    function clearQR() {
        if(qr) window.AmrLinkQR.clear(qr);
        qr=null;
    }
    function remove(s,message) {
        if(!active(s))return;
        room.delete(s.seat);
        if(pending===s) pending=null;
        if(guest===s) guest=null;
        clearInterval(s.timer);
        if(s.channel) s.db.removeChannel(s.channel);
        if(s.host && s.reserved) bank()?.release(s.seat);
        if(dialog.open && (!pending || pending===s)) {
            if(s.host) render();else dialog.close();
            if(message && dialog.open) tell(message);
        }
    }
    function send(s,kind,data) {
        const work=async()=>{
            if(!active(s)||!s.live || (s.ending && kind!=='bye'))return;
            const handshake=kind==='hello' || kind==='offer';
            const payload=await seal(handshake?s.invite.key:s.keys.key,{from:s.id,to:s.peer,kind,seq:++s.seq,data});
            if(!active(s))return;
            if(await s.channel.send({type:'broadcast',event:'frame',payload})!=='ok') throw Error('No delivery');
        };
        s.queue=s.queue.then(work).catch(()=>{if(active(s)&&dialog.open)tell('Waiting for a connection. Keep this screen open.');});
        return s.queue;
    }
    function end(s) {
        if(!active(s)||s.ending)return;
        s.ending=true;
        if(!s.keys)return remove(s);
        send(s,'bye').finally(()=>remove(s));
        setTimeout(()=>remove(s),800);
    }
    function brief(s,force=false) {
        if(!s.host||s.phase!=='online'||!active(s)||!s.live)return;
        const data=bank()?.brief(s.seat);
        if(!data)return;
        // Only relay the public proposal and that member's own advice.
        const pick=k=>String(data[k]??'').slice(0,320);
        const fields={round:data.round,open:!!data.open,title:pick('title'),proposal:pick('proposal'),
            vote:pick('vote'),advice:pick('advice'),debrief:pick('debrief')};
        const signature=JSON.stringify([fields.round,fields.open,fields.title,fields.proposal,fields.advice]);
        if(signature!==s.signature){s.signature=signature;s.token=random(12);}
        const copy=JSON.stringify(fields);
        if(!force && copy===s.previous)return;
        s.previous=copy;
        send(s,'seat-brief',{...fields,token:s.token});
    }
    function tick(s) {
        if(!active(s)||s.ending)return;
        if(s.expires<=Date.now() || s.lastSeen && Date.now()-s.lastSeen>66000)
            return remove(s,'This seat expired. Invite the player again.');
        if(s.phase==='waiting'&&!s.host)send(s,'hello',s.invite.share);
        if(s.phase==='compare'&&s.host)send(s,'offer',s.invite.share);
        if(s.phase==='approved')send(s,'approved');
        if(s.phase==='online'){send(s,'ping');brief(s,true);}
    }
    function online(s) {
        if(s.phase==='online')return;
        s.phase='online';s.expires=Date.now()+life;s.lastSeen=Date.now();
        s.invite=null;s.keys={key:s.keys.key};pending=null;
        if(s.host)brief(s,true);else guest=s;
        render();
        tell(name(s.seat)+' connected. Keep both pages open.');
    }
    async function receive(s,packet) {
        if(!active(s)||s.ending)return;
        const secure=await read(s.keys?.key,packet);
        const msg=secure||await read(s.invite?.key,packet);
        if(!active(s)||s.ending||!admit(s,msg,!!secure))return;
        if(!secure && !s.keys) {
            const keys=await s.invite.accept(msg.data);
            if(!active(s))return;
            s.keys=keys;s.peer=msg.from;s.phase='compare';render();
            if(s.host)send(s,'offer',s.invite.share);
        }
        s.last=msg.seq;
        if(!secure)return;
        if(s.phase==='online')s.lastSeen=Date.now();
        if(msg.kind==='approved'){online(s);send(s,'ready');}
        if(msg.kind==='ready')online(s);
        if(msg.kind==='bye')return remove(s,'The other player left.');
        if(msg.kind==='ping')send(s,'pong');
        if(msg.kind==='seat-brief' && msg.data && typeof msg.data.token==='string') {
            const next=JSON.stringify(msg.data);
            const waiting=s.voting;
            s.voting=null;
            if(next!==s.copy || waiting) {
                s.copy=next;s.brief=msg.data;
                if(dialog.open)render();
                if(waiting && msg.data.vote!==waiting)tell('Vote not recorded. Check the proposal and try again.');
            }
        }
        if(msg.kind==='seat-vote'){
            brief(s);
            const b=bank()?.brief(s.seat);
            if(b?.open && !document.hidden && msg.data?.token===s.token && ['yes','no'].includes(msg.data.vote)) {
                await bank().present('vote-'+s.seat+'-'+msg.data.vote,s.seat);
            }
            brief(s,true);
        }
    }
    async function connect(seat,scan) {
        const db=window.Alpine?.store('app')?.supabase;
        if(!db?.channel || !window.crypto?.subtle)return tell('Check your internet connection and try again.');
        if(room.has(seat)||pending||!roles.includes(seat))return;
        if(scan && scan.until<=Date.now())return tell('Expired invitation. Ask for a new code.');
        const token=scan?.token || random(32);
        const s={seat,db,host:!scan,id:random(12),peer:'',last:0,seq:0,phase:'opening',inbox:Promise.resolve(),
            expires:scan?.until || Date.now()+invitationTTL,queue:Promise.resolve()};
        incoming=null;pending=s;room.set(seat,s);render();
        try{
            s.invite=await invite(token,seat);
            if(!active(s))return;
            s.timer=setInterval(()=>tick(s),5000);
            s.channel=db.channel(s.invite.room,{config:{broadcast:{ack:true,self:false}}});
            s.channel.on('broadcast',{event:'frame'},event=>{
                s.inbox=s.inbox.then(()=>receive(s,event.payload)).catch(()=>{});
            }).subscribe(state=>{
                if(!active(s))return;
                s.live=state==='SUBSCRIBED';
                if(!s.live) {
                    if(s.phase==='opening')remove(s,'Unable to open a connection. Try again.');
                    return;
                }
                if(s.phase==='opening') {
                    s.phase='waiting';render();
                    if(s.host){
                        const url=new URL(location.pathname,location.origin);
                        url.searchParams.set('amr','1');
                        url.hash='companion='+token+'.'+seat;
                        window.AmrLinkQR.draw(qr,url.href).catch(()=>{if(s.phase==='waiting')remove(s,'QR unavailable. Please retry.');});
                    }
                }
                tick(s);
            });
        }catch{remove(s,'Unable to open the invitation. Try again.');}
    }
    function render() {
        if(!dialog.open)return;
        clearQR();body.replaceChildren();tell('');
        if(incoming) {
            const scan=incoming;
            node(body,'h3','Join as '+name(scan.seat)+'?');
            note('You can read the proposal and vote for this seat only. Your personal results and bank stay on this device.');
            button(body,'Join boardroom',()=>connect(scan.seat,scan),true);
        } else if(pending) {
            const s=pending;
            node(body,'h3',name(s.seat));
            if(s.phase==='waiting'&&s.host){
                note('Ask this player to scan the code. The invitation expires in three minutes.');
                qr=node(body,'canvas',null,'bridge-qr');qr.setAttribute('aria-label','Personal board seat invitation');
            }else if(s.phase==='compare'){
                note('Compare the six digits on both screens.');
                node(body,'p',s.keys.pin.slice(0,3)+' '+s.keys.pin.slice(3),'bridge-pin');
                if(s.host) button(body,'Digits match · admit player',()=>{
                    if(s!==pending||s.phase!=='compare')return;
                    if(!bank()?.reserve(s.seat))return remove(s,'This seat is unavailable.');
                    s.reserved=true;s.phase='approved';render();tick(s);
                },true);
                else note('Ask the presenter to confirm these digits.');
            }else note('Waiting for the other screen…');
            button(body,'Cancel invitation',()=>end(s));
        }else if(guest){
            const s=guest,b=s.brief;
            node(body,'h3',name(s.seat));
            if(b) {
                node(body,'h4',b.title);
                node(body,'p',b.proposal);
                if(b.advice){node(body,'h4','Amr’s advice for you');note(b.advice);}
                if(b.debrief){node(body,'h4','After the vote');note(b.debrief);}
                if(b.open){
                    const row=node(body,'div',null,'bridge-row');
                    for(const vote of ['yes','no']) {
                        const item=button(row,'Vote '+vote,()=>{
                            if(s.brief!==b||!s.live)return tell('Waiting for a fresh proposal.');
                            if(b.vote===vote)return tell('Your vote is already '+vote+'.');
                            s.voting=vote;tell('Sending your vote…');
                            send(s,'seat-vote',{vote,token:b.token});
                        });
                        item.setAttribute('aria-pressed',String(b.vote===vote));
                    }
                    tell(b.vote?'Your vote is '+b.vote+'.':'Your vote stays open until the presenter confirms.');
                }else note('Waiting for the presenter to open voting.');
            }else note('Waiting for the proposal…');
            button(body,'Leave boardroom',()=>end(s));
        }else{
            node(body,'h3','Invite board members');
            note('Give each player a separate QR code. Unclaimed seats keep their simulated votes. Invitations last three minutes and seats stay connected for up to 25 minutes.');
            const list=node(body,'div',null,'seat-list');
            for(const role of roles) {
                const row=node(list,'div',null,'seat-row'),s=room.get(role);
                node(row,'strong',name(role));
                const btn=button(row,s?'Disconnect':'Invite',()=>s?end(s):connect(role),!s);
                btn.setAttribute('aria-label',(s?'Disconnect ':'Invite ')+name(role));
            }
            if(room.size)button(body,'End all seats',()=>[...room.values()].forEach(end));
        }
        body.scrollTop=0;
    }
    function open(trigger) {
        if(!dialog) {
            dialog=node(document.body,'dialog',null,'amr-bridge');dialog.id='amr-seats';
            dialog.setAttribute('aria-label','Boardroom seats');
            const top=node(dialog,'header');
            node(top,'h2','Meridian Trust');
            button(top,'Close',()=>dialog.close());
            body=node(dialog,'div',null,'bridge-body');body.tabIndex=-1;
            foot=node(dialog,'footer',null,'bridge-note');foot.setAttribute('role','status');
            dialog.addEventListener('keydown',e=>e.stopPropagation());
            dialog.addEventListener('close',()=>{
                if(dialog.open)return;
                clearQR();incoming=null;
                if(pending)end(pending);
                if(guest)end(guest);
                body.replaceChildren();if(source?.isConnected)source.focus({preventScroll:true});
            });
        }
        if(dialog.open && pending)return;
        if(!dialog.open){source=trigger;dialog.showModal();}
        render();
    }
    window.addEventListener('amr-bank-board',()=>room.forEach(s=>brief(s)));
    window.addEventListener('pagehide',()=>{for(const s of [...room.values()])remove(s);dialog?.close();});
    return {open,join(scan){
        if(room.size || incoming)return;
        incoming=scan;open();
    }};
};
