// Section entries carry only view state. Tool hashes and chapter entries have their own handlers.
(() => {
    const landingTitle = document.title;
    const names={ebook:'Book',academy:'Academy',radar:'Radar',forge:'Forge',sims:'Simulations',learning:'Learning tools'};
    const current=a=>a.viewMode==='tools'?(a.currentGroup==='academy'?'learning':a.currentGroup):a.viewMode;
    const valid=s=>Object.hasOwn(names,s);
    const target=()=>new URL(location.href).searchParams.get('section');
    const layer=()=>history.state?.bookLayer;
    const panels=['guestbook','presence'];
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
        const section = tool?.label || names[current(a)];
        const series = a.showLanding ? landingTitle : 'The Bilingual Executive by Amr Elharony';
        document.title = a.showLanding || !section || section === 'Book' ? series : section + ' · ' + series;
    }
    function move(a,section,opts={}) {
        if (opts.restoring || !valid(section) || location.hash) return;
        const url=new URL(location.href);
        // A challenge link that names no section opens the audit, so Book is named beside one.
        if (section==='ebook' && !url.searchParams.has('challenger')) url.searchParams.delete('section');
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
    // Replace a modal's entry with the destination. Copying its layer flag
    // into a tool or chapter would let the close handler undo the navigation.
    function destination(state,url) {
        const {bookLayer,layerTarget,...view}=state;
        history[layer()?'replaceState':'pushState'](view,'',url);
    }
    function selectTool(a,group,tool) {
        // Tool chat already owns a hash entry. Reuse that single entry so
        // Back brings the reader to the original tool with its edits intact.
        if (a.toolRouteId && location.hash.startsWith('#tool/') &&
            (history.state?.amrChat===location.hash || layer()==='vip')) {
            if (tool.id===a.toolRouteId) return;
            if (!a.isVipMode && (tool.vip || group==='sims')) {
                history.replaceState({bookLayer:'vip',layerTarget:{id:tool.id}},'');
                a.openVipTerminal('',tool.id);
                return;
            }
            const url=new URL(location.href);
            url.hash='tool/'+tool.id;
            url.searchParams.set('section',group==='academy'?'learning':group);
            history.replaceState({bookToolFromDirectory:true},'',url);
            a.syncToolLocation();
            return;
        }
        if (!a.isVipMode && (group==='sims'||tool.vip)) {
            opened('vip',{id:tool.id});
            a.openVipTerminal('',tool.id);
            return;
        }
        if (a.currentTab==='dashboard' && a.viewMode==='tools' && a.currentGroup===group) {
            a.openDirectoryTool(tool);
            return;
        }
        move(a,group==='academy'?'learning':group);
        a.currentGroup=group;
        a.currentTab='dashboard';
        a.viewMode='tools';
        a.toolFilter='all';
        a.toolQuery='';
        a.$nextTick(()=>{
            document.getElementById('app-content')?.scrollTo(0,0);
            a.openDirectoryTool(tool);
        });
    }
    function opened(name,extra={}) {
        if((location.hash&&!panels.includes(name))||layer()===name||history.state?.bookOverlay)return;
        if (!layer()) {
            const a=window.Alpine?.$data(document.querySelector('.app-shell'));
            if(a && !a.activeChapterId) history.replaceState({...history.state,
                bookSection:current(a),bookScroll:document.getElementById('app-content')?.scrollTop||0},'');
        }
        const state={...history.state,bookLayer:name,layerTarget:extra};
        history[layer()?'replaceState':'pushState'](state,'');
    }
    function close(name) {
        if(layer()===name) history.back();
    }
    // The home page keeps its own entry. Behind it, Book 1 waits on its first page.
    function showHome(a) {
        a.navigateToSection('ebook',{restoring:true});
        window.isSeriesHome=a.showLanding=true;
        title(a);
        a.$nextTick(()=>requestAnimationFrame(()=>document.querySelector('.welcome-enter')?.focus({preventScroll:true})));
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
        for(const panel of panels) a.$watch('$store.'+panel+'.showPanel',v=>v?opened(panel):close(panel));
        window.addEventListener('popstate',e=>{
            // These panels open over any page, a tool included, so they come first.
            for(const panel of panels){
                const store=Alpine.store(panel),open=e.state?.bookLayer===panel;
                if(store&&store.showPanel!==open)store.showPanel=open;
            }
            // A cross-collection jump may change the query and hash together.
            // Browsers need not dispatch hashchange for that traversal.
            if ((a.toolRouteId || a.showLanding) && location.hash.startsWith('#tool/') &&
                location.hash!=='#tool/'+a.toolRouteId && !e.state?.bookOverlay) {
                a.syncToolLocation();
                return;
            }
            if(location.hash && a.toolRouteId && !e.state?.bookOverlay) {
                if (e.state?.bookLayer==='vip' && !a.vipTerminal.active && !a.isVipMode)
                    a.openVipTerminal('',e.state.layerTarget?.id);
                else if (a.vipTerminal.active && a.requestedVipTool && e.state?.bookLayer!=='vip')
                    a.dismissVipPrompt();
                return;
            }
            const fromHome=a.showLanding&&window.isSeriesHome&&!location.hash&&!e.state?.bookHome;
            if(fromHome)window.isSeriesHome=a.showLanding=false;
            if(location.hash||e.state?.bookOverlay)return;
            const key=e.state?.bookLayer;
            const dialog=document.querySelector('.tool-finder');
            if(dialog?.open&&key!=='finder')dialog.close();
            if(a.vipTerminal.active&&key!=='vip')a.dismissVipPrompt();
            const profile=Alpine.store('gamification');
            if(profile.showProfile&&key!=='profile')profile.showProfile=false;
            if(key==='profile')profile.showProfile=true;
            if(key==='finder'&&!dialog.open)window.dispatchEvent(new CustomEvent('open-tool-finder'));
            if(key==='vip'&&!a.vipTerminal.active&&!a.isVipMode)a.openVipTerminal('',e.state.layerTarget?.id,e.state.layerTarget?.chapter,e.state.layerTarget?.preview);
            // Leaving a tool changes the hash, and hashchange brings its chapter back.
            // Between two entries without a hash, nothing else does.
            const origin=e.state?.bookPracticeReturn;
            if(origin&&!a.toolRouteId&&(a.viewMode!=='academy'||a.activeChapterId!==origin.chapterId))a.syncToolLocation();
            if(e.state?.bookHome){
                if(!a.showLanding)showHome(a);
                return;
            }
            if(fromHome&&e.state?.bookChapter&&!a.activeChapterId)a.openChapter(e.state.bookChapter,{restoring:true});
            if((key&&!panels.includes(key))||e.state?.bookChapter||a.toolRouteId||a.activeChapterId)return;
            const section=e.state?.bookSection||target();
            if(valid(section)&&(fromHome||section!==current(a))){
                if(section==='learning')a.openLearningDirectory({restoring:true});
                else a.navigateToSection(section,{restoring:true});
                restore(a);
                focus(a,e.state?.bookScroll||0);
            }
        });
    }
    window.BookRoutes={install,move,focus,opened,close,restore,title,valid,target,current,destination,selectTool};
})();
