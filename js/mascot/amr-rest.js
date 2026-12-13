/* Local quiet hours silence unsolicited reactions, leaving chat and explicit
   previews available. No wake lock, permission or periodic background polling. */
(() => {
    'use strict';
    const store=window.safeStorage, key='amr-pause-v1';
    const minutes=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(-2)):null;
    const at=id=>document.getElementById('amr-'+id);
    const check=at('scheduled'),start=at('start'),end=at('end'),focus=at('focus'),status=at('pause-info');
    const saved=store?.getJSON?.(key)||{};
    const prefs={schedule:saved.schedule===true,from:minutes(saved.from)!=null?saved.from:'22:00',
        to:minutes(saved.to)!=null?saved.to:'07:00',until:Number.isFinite(saved.until)?saved.until:0};
    const scheduled=(date=new Date())=>{
        if(!prefs.schedule)return false;
        const a=minutes(prefs.from),b=minutes(prefs.to),now=date.getHours()*60+date.getMinutes();
        return a<b?now>=a&&now<b:a>b&&(now>=a||now<b);
    };
    const active=()=>Date.now()<prefs.until||scheduled();
    let prior=active(),timer;
    function update() {
        clearTimeout(timer);
        const now=Date.now(),focusing=prefs.until>now,on=active();
        if(check){
            check.checked=prefs.schedule;
            start.value=prefs.from;end.value=prefs.to;
            at('times').hidden=!prefs.schedule;
            focus.textContent=focusing?'End Focus':'Focus for 30 minutes';
            focus.setAttribute('aria-pressed',String(focusing));
            const time=focusing?new Date(prefs.until).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';
            const line=prefs.schedule&&prefs.from===prefs.to?'Choose different start and end times to activate quiet hours.':
                scheduled()?'Quiet hours until '+prefs.to+' on this device.':'';
            status.textContent=[focusing?'Focus until '+time+'.':'',line,!line&&!focusing?'Pause extra reactions. You can still chat or play a scene.':''].filter(Boolean).join(' ');
        }
        document.documentElement.toggleAttribute('data-amr-rest',on);
        if(on!==prior){prior=on;window.dispatchEvent(new Event('amr-rest-change'))}
        if(document.hidden)return;
        const delays=[];
        if(focusing)delays.push(prefs.until-now);
        if(prefs.schedule)for(const value of [prefs.from,prefs.to]){
            const date=new Date(now);
            date.setHours(Math.floor(minutes(value)/60),minutes(value)%60,0,0);
            if(date.getTime()<=now)date.setDate(date.getDate()+1);
            delays.push(date.getTime()-now);
        }
        if(delays.length)timer=setTimeout(update,Math.max(100,Math.min(...delays)+30));
    }
    function save(){store?.setJSON?.(key,prefs);update()}
    check?.addEventListener('change',()=>{prefs.schedule=check.checked;save()});
    for(const [input,field] of [[start,'from'],[end,'to']])input?.addEventListener('change',()=>{
        if(minutes(input.value)!=null)prefs[field]=input.value;
        save();
    });
    focus?.addEventListener('click',()=>{prefs.until=prefs.until>Date.now()?0:Date.now()+1800000;save()});
    document.addEventListener('visibilitychange',update);
    window.addEventListener('pageshow',update);
    function setAura(color) {
        const reset=/^(none|off)$/i.test(color);
        if(!reset&&!/^#?[a-f\d]{6}$/i.test(color))return 'Try /mascot-aura #16867c or /mascot-aura off.';
        const root=document.documentElement;
        if(reset) {
            root.style.removeProperty('--amr-glow');
            root.removeAttribute('data-amr-glow');
            store?.remove?.('amr-glow');
            return 'Amr’s default colors are back.';
        }
        const value='#'+color.replace('#','').toLowerCase();
        root.style.setProperty('--amr-glow',value);
        root.setAttribute('data-amr-glow','');
        store?.set?.('amr-glow',value);
        return 'Amr’s glow is now '+value+'.';
    }
    const color=store?.get?.('amr-glow');
    if(color)setAura(color);
    window.AmrRest=Object.freeze({get active(){return active()},scheduled,setAura});
    update();
})();
