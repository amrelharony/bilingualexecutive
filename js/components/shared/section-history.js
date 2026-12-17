// Section entries carry only view state. Tool hashes and chapter entries have their own handlers.
(() => {
    const names={ebook:'Book',academy:'Academy',radar:'Radar',forge:'Forge',sims:'Simulations',learning:'Learning tools'};
    const current=a=>a.viewMode==='tools'?(a.currentGroup==='academy'?'learning':a.currentGroup):a.viewMode;
    const valid=s=>Object.hasOwn(names,s);
    const target=()=>new URL(location.href).searchParams.get('section');
    const layer=()=>history.state?.bookLayer;
    function saveFilters(a) {
        if (a.viewMode!=='tools'||a.currentTab!=='dashboard'||location.hash||a.vipTerminal.active) return;
        const state={...history.state,bookDirectory:{group:a.currentGroup,query:String(a.toolQuery).slice(0,120),filter:a.toolFilter}};
        history.replaceState(state,'');
    }
    function restore(a) {
        const d=history.state?.bookDirectory;
        a.toolQuery=d?.group===a.currentGroup&&typeof d.query==='string'?d.query:'';
        a.toolFilter=d?.group===a.currentGroup&&['all','free','recent','saved'].includes(d.filter)?d.filter:'all';
    }
    function title(a) {
        const tool=a.currentTab!=='dashboard'&&a.tools?.[a.currentGroup]?.find(t=>t.id===a.currentTab);
        document.title=(tool?.label||names[current(a)]||'Book')+' · The Bilingual Executive';
    }
    function move(a,section,opts={}) {
        if (opts.restoring || !valid(section) || location.hash) return;
        const url=new URL(location.href);
        if (section==='ebook') url.searchParams.delete('section');
        else url.searchParams.set('section',section);
        url.searchParams.delete('welcome');
        const replace=opts.replace||layer()||current(a)===section||history.state?.bookChapter;
        if(!replace) history.replaceState({...history.state,bookSection:current(a),bookScroll:document.getElementById('app-content')?.scrollTop||0},'');
        history[replace?'replaceState':'pushState']({bookSection:section},'',url);
    }
    function focus(a,scroll=0) {
        a.$nextTick(()=>requestAnimationFrame(()=>{
            if(a.currentTab!=='dashboard'||a.activeChapterId||a.vipTerminal.active||document.querySelector('dialog[open]')) return;
            const h=document.querySelector(a.viewMode==='tools'?'#directory-heading':a.viewMode==='academy'?'.academy-heading h1':'#book-title');
            document.getElementById('app-content')?.scrollTo(0,scroll);
            h?.focus({preventScroll:true});
            title(a);
        }));
    }
    function opened(name,extra={}) {
        if(location.hash||layer()===name||history.state?.bookOverlay)return;
        const state={...history.state,bookLayer:name,layerTarget:extra};
        history[layer()?'replaceState':'pushState'](state,'');
    }
    function close(name) {
        if(layer()===name) history.back();
    }
    function install(a) {
        if(layer()) {
            const {bookLayer,layerTarget,...clean}=history.state;
            history.replaceState(clean,'');
        }
        a.$watch('toolQuery',()=>saveFilters(a));
        a.$watch('toolFilter',()=>saveFilters(a));
        a.$watch('vipTerminal.active',v=>{
            if(v&&a.vipTerminal.phase==='prompt') opened('vip',{id:a.requestedVipTool,chapter:a.requestedVipChapter,preview:a.showSimsPreview});
            if(!v) close('vip');
        });
        a.$watch('$store.gamification.showProfile',v=>v?opened('profile'):close('profile'));
        window.addEventListener('popstate',e=>{
            if(location.hash||e.state?.bookOverlay||e.state?.bookPracticeReturn)return;
            const key=e.state?.bookLayer;
            const dialog=document.querySelector('.tool-finder');
            if(dialog?.open&&key!=='finder')dialog.close();
            if(a.vipTerminal.active&&key!=='vip')a.dismissVipPrompt();
            const profile=Alpine.store('gamification');
            if(profile.showProfile&&key!=='profile')profile.showProfile=false;
            if(key==='profile')profile.showProfile=true;
            if(key==='finder'&&!dialog.open)window.dispatchEvent(new CustomEvent('open-tool-finder'));
            if(key==='vip'&&!a.vipTerminal.active&&!a.isVipMode)a.openVipTerminal('',e.state.layerTarget?.id,e.state.layerTarget?.chapter,e.state.layerTarget?.preview);
            if(key||e.state?.bookChapter||a.toolRouteId||a.activeChapterId)return;
            const section=e.state?.bookSection||target();
            if(valid(section)&&section!==current(a)){
                if(section==='learning')a.openLearningDirectory({restoring:true});
                else a.navigateToSection(section,{restoring:true});
                restore(a);
                focus(a,e.state?.bookScroll||0);
            }
        });
    }
    window.BookRoutes={install,move,focus,opened,close,restore,title,valid,target};
})();
