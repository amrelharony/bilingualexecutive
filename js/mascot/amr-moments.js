/* Original transparent animation layers. Each exposure is driven by the
   full-body player's frame clock. No secondary timers, layout changes or sound. */
(() => {
    'use strict';
    const catalog = {};
    const layers = new WeakMap();
    function install(register,frames,clips) {
        function add(id,group,title,base,order,timing,still,mirror=false) {
            const cells = [...order].map((key,i)=>{
                const source = clips.get(base).cells[Number(key)];
                const cell = {...source,frame:id+'@'+i};
                frames.set(cell.frame,cell);
                return cell;
            });
            catalog[id] = {title,group,still,mirror};
            clips.set(id,{cells,timing,still,mirror,loop:-1,moment:id});
        }
        const play='Motion & touch';
        // The back and rear three-quarter views are drawn below, between
        // the two profiles. Feet stay on the same baseline through the turn.
        for(const id of ['spin','circle-spin']){
            const reverse=id==='circle-spin';
            const turns = ['00','01','02','02','02','02','12','11','10'];
            add(id,play,reverse?'Follow a circle':'Twist and turn','look-right','012222210',
                reverse?[105,140,120,105,150,105,125,175,220]:[120,125,100,115,180,115,130,190,180],2,reverse);
            const take=clips.get(id);
            turns.forEach(([side,key],i)=>{
                if(side==='1') Object.assign(take.cells[i],clips.get('look-left').cells[key],{frame:id+'@'+i});
            });
        }
        add('tickle-zigzag',play,'Tickle with a zigzag','poke','023464367',[80,105,110,145,145,130,130,115,150],3);
        for(const side of ['left','right']) add('skid-'+side,play,'Catch balance on the '+side,
            'balance-left','0121210',[75,105,210,150,195,185,170],2,side==='right');
        add('look-around',play,'Look around after a turn','look-left','01210120',[60,95,137,82,65,91,185,130],2);
        for(const i of [5,6]) Object.assign(clips.get('look-around').cells[i],clips.get('look-right').cells[i-4],{frame:'look-around@'+i});
        add('weather-scorch','Weather','Fan away a heatwave','weather-hot','0121213',[215,220,355,220,360,290,610],2);
        add('weather-downpour','Weather','Shelter from a downpour','weather-rain','0123232',[160,190,310,340,340,345,610],2);
        add('holiday-ramadanSuhoor','Occasions','Beat the suhoor drum','holiday-ramadan','0110010',[340,255,160,270,345,285,545],1);
        add('holiday-ramadanSweets','Occasions','Share a plate of qatayef','holiday-mawlid','012323',[310,325,490,380,415,580],2);
        add('season-weekend','Seasons','Unwind with a weekend read','turn-page','0121323',[260,290,310,290,320,300,555],2);
        add('season-winter','Seasons','Catch a frosty breath','weather-cold','012123',[260,315,400,270,465,545],2);
        add('season-summer','Seasons','Try on shades at the beach','weather-clear','012323',[220,285,405,460,380,510],3);
        add('season-school','Seasons','Pack for the first day back','highlight','012123',[310,330,355,380,400,540],2);
    }
    // A tiny vector palette keeps the silhouette clean at 48 CSS pixels
    // and at phone zoom. Each prop is pinned to an illustrated contact frame.
    const ink='#362519', teal='#04786e', gold='#f4a928', honey='#ffdc76', cream='#fffae0';
    function tools(g) {
        const shape=(d,fill,line=ink,width=2)=>{
            const p=new Path2D(d);
            if(fill){g.fillStyle=fill;g.fill(p);}
            if(line){g.strokeStyle=line;g.lineWidth=width;g.stroke(p);}
        };
        const mark=(d,c=ink,w=2)=>shape(d,null,c,w);
        const oval=(x,y,a,b,c,l=ink,w=2)=>{
            g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);
            if(c){g.fillStyle=c;g.fill();}
            if(l){g.strokeStyle=l;g.lineWidth=w;g.stroke();}
        };
        const at=(x,y,angle,fn,scale=1)=>{
            g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);fn();g.restore();
        };
        const gradient=(x,x2,...colors)=>{
            const fill=g.createLinearGradient(x,0,x2,0);
            colors.forEach((c,i)=>fill.addColorStop(i/(colors.length-1),c));return fill;
        };
        const spark=(x,y,size,color=gold)=>at(x,y,0,()=>shape('M0 -10 Q2 -2 8 0 Q2 2 0 10 Q-2 2 -8 0 Q-2 -2 0 -10Z',color,'#995107',1.2),size);
        return {g,mark,shape,at,oval,gradient,spark};
    }
    function turnBack({g,shape,mark,oval,gradient},i) {
        // Offset the collar, nearer elbow, lifted heel and ear as the weight
        // changes legs. The view at beat four is squarely from behind.
        const side=i!==4;
        g.save();
        if(i===5){g.translate(192,0);g.scale(-1,1);}
        const jacket=gradient(52,139,'#37301d','#645831','#847443','#504528','#322b17');
        const skin=gradient(64,108,'#ab5534','#f3ac76','#a34c31');
        function leg(left){
            g.save();
            if(!left){g.translate(192,0);g.scale(-1,1);}
            if(side)g.translate(left?10:2,left?-4:0);
            const pants=gradient(62,99,'#8e5d39','#edbe89','#f9d09b','#d5a06e','#865633');
            const shoe=gradient(60,94,'#261611','#754530','#965c38','#311913');
            shape('M66 223 L87 224 Q93 237 90 247 Q78 252 56 246 Q51 241 57 237 Q64 233 66 223Z',shoe);
            mark('M56 243 Q70 248 89 244','#2d1916',4);
            mark('M64 235 Q74 229 87 234','#bd8356',1.4);
            shape('M63 140 L96 142 96 172 Q91 204 89 216 L91 227 Q79 232 63 226 L65 219 Q62 195 67 185 L64 173Z',pants);
            mark('M65 184 L80 188 69 189 M88 205L81 217 M65 220L84 224','#926441',1.4);
            g.restore();
        }
        leg(false);leg(true);
        shape('M80 52 H112 L115 80 H76Z',skin);
        shape('M76 69 Q95 76 114 69 L123 83 H71Z','#fff9ed');
        shape('M77 76 Q54 77 48 98 L46 123 Q47 141 63 144 L70 131 66 115 61 151 Q77 156 94 152 L96 145 99 153 Q121 157 133 149 L127 111 134 136 Q153 131 143 95 Q139 82 114 76 Q92 81 77 76Z',jacket);
        mark('M76 77 Q95 81 114 77 M63 98 Q69 122 63 141 M126 95Q123 120 132 143 M66 148Q95 152 129 147','#30281b',1.5);
        mark(side?'M89 79 Q81 110 87 149':'M96 81V145','#362919',1.7);
        mark('M55 96Q49 112 54 123 M112 124L104 132 M128 85Q138 90 138 110','#968758',2);
        if(side){
            shape('M120 85 Q133 81 140 98 L149 119 Q147 130 128 137 L119 126 128 116 115 101',jacket);
            mark('M126 115L139 113 M122 127L129 136');
            oval(131,127,1.5,1.5,gold);
        }
        g.translate(side?-4:0,0);
        oval(96,43,30,32,skin);
        oval(66,49,5,8,'#d38b60');oval(126,49,5,8,'#dc9765');
        const hair=gradient(63,126,'#1b1512','#39312d','#26201d','#171311');
        shape('M64 46 Q58 10 94 10 Q128 10 128 43 L123 49 119 46 116 62 Q94 73 76 62 L70 46 67 49Z',hair,'#171211',2.4);
        for(let n=0;n<7;n++)mark('M'+(72+n*6)+' 26q3 -7 10 -9 M'+(72+n*6)+' 39q4 -8 8 -8','#514640',1.4);
        mark('M77 57 Q96 65 114 57','#171614',2);
        if(side){oval(116,49,5,9,'#efaa78');mark('M114 52Q116 42 119 48','#9c593a',1.6);}
        g.restore();
    }
    function movement(t,id,i){
        const {g,shape,mark,at,oval,spark}=t;
        if(id==='spin'||id==='circle-spin'){
            if(i>=3 && i<=5)turnBack(t,i);
            if(i>0&&i<8){
                const high=id==='circle-spin',x=high?105:182;
                // The free end orbits his planted foot, with a shorter trailing stroke.
                g.beginPath();g.ellipse(96,x,82,13,high?-.12:.05,i*.64,i*.64+1.8);
                g.strokeStyle=high?teal:'#b67113';g.lineWidth=4;g.stroke();
                g.beginPath();g.ellipse(96,x+7,74,13,high?-.12:.05,i*.64-.7,i*.64+.6);
                g.strokeStyle=honey;g.lineWidth=3;g.stroke();
                if(high)spark(96+Math.cos(i*.64+1.8)*80,x+Math.sin(i*.64+1.8)*14,.85);
            }
        } else if(id==='look-around'){
            if([1,2,5,6].includes(i))at(i<4?18:174,50,0,()=>{
                mark('M-7 -6L-4 1M4 -9L2 0',teal,4);
                oval(0,10,2,2,gold,null);
            },i%2===0?1:.7);
        } else if(id==='tickle-zigzag'){
            if(i<1||i>=8)return;
            const x=[0,23,40,21,38,19,41,23][i];
            at(x,135-i*4,-.5,()=>{
                shape('M0 18 Q-16 9 -10 -8 Q-8 -15 6 -25 Q15 -8 5 -4 L11 -5 Q10 9 0 18Z','#72d2be','#14534f');
                mark('M-3 24Q4 5 5 -18 M-1 10L-7 3 M1 4L8 -2',teal,2.6);
            });
            mark('M151 74L165 62L159 81L174 73',gold,5);
            if(i%2)spark(168,46,.82);
        } else if(i>0&&i<6){
            // Mirror with the body. A short skid is painted beneath the sole.
            at([0,45,40,35,39,47][i],241,0,()=>{
                mark('M-28 2H-2M-18 -5H1',teal,3.2);
                oval(-15,-12,4,3,honey,'#bd7028');
                oval(-28,-19,2,2,gold,null);
            });
            if(i===2||i===4)mark('M123 42L140 32 M129 55L148 51',gold,5);
        }
    }
    function sky(t,id,i){
        const {g,mark,at,oval,shape,spark}=t;
        const sun=(x,y)=>at(x,y,i*.19,()=>{
            for(let j=0;j<8;j++)at(0,0,j*Math.PI/4,()=>mark('M0 -16V-21',gold,3.5));
            oval(0,0,12,12,honey,'#b26315',2.3);
            mark('M-7 -1Q-7 -7 0 -7',cream,3);
        });
        if(id==='weather-scorch'){
            sun(163,35);
            for(let j=0;j<3;j++)at(11+j*15,65-((i+j)%3)*9,0,()=>{
                mark('M0 22Q-6 16 0 9 T0 -5','#dc701c',4);
            });
            if(i>0)at(163,98,-.18,()=>{
                shape('M-5 12V-16 A5 5 0 0 1 5 -16 V12A10 10 0 1 1 -5 12Z',cream);
                mark('M0 19V'+(4-Math.min(i,4)*4),'#bd4027',5);
                oval(0,20,6,6,'#bd4027',null);
            });
        } else if(id==='weather-downpour'){
            for(const x of [12,29,150,173,186]){
                for(let j=0;j<3;j++){
                    const y=(x<45?30:86)+(i*23+j*51+x*3)%144;
                    mark('M'+x+' '+y+'l-7 19','#23748c',4);
                }
            }
            for(const x of [29,159])at(x,241,0,()=>{
                oval(0,0,i*2+12,3,'#a0e5eb','#29859b');
                mark('M-11 -9L-16 -15M6 -9L10 -18M-3 -13V-22','#69cadd',3.2);
            });
        } else if(id==='season-summer'){
            sun(31,33);
            at(153,217,.06,()=>{
                shape('M-28 17 Q-8 0 30 15 L35 23H-32Z','#efc480','#b47736');
                mark('M-1 15 L13 -47','#704421',4);
                shape('M-23 -44 Q2 -78 37 -30 Q30 -32 22 -30 Q15 -39 5 -35 Q-6 -44 -11 -41 Q-16 -46 -23 -44Z','#e97346');
                shape('M-11 -41 Q-4 -57 11 -57 L5 -35 Q-3 -43 -11 -41Z',cream);
                shape('M11 -57 Q24 -48 22 -30 L37 -30 Q27 -53 11 -57Z',teal);
            });
            if(i>1)spark(32,96,.6);
        } else if(id==='season-winter'){
            for(const [x,y] of [[24,36],[159,14],[22,118],[165,128]]){
                at(x,y+9*i,i*.2,()=>{
                    for(let n=0;n<3;n++)at(0,0,n*Math.PI/3,()=>mark('M-12 0H12M-9 -4L-5 0 -9 4 M9 -4L5 0 9 4','#5ca3bf',2.5));
                });
            }
            if(i>0&&i<5){
                g.save();g.globalAlpha=.8-i*.1;
                for(let n=0;n<3;n++)oval(132+i*3+n*8,71-i*3,4+n*2,4+n*2,'#e7faff','#71a5bc',1.8);
                g.restore();
            }
        }
    }
    function occasion(t,id,i){
        const {g,shape,oval,at,mark,gradient,spark}=t;
        if(id==='season-weekend'){
            // Page corners, bookmark tail, and a lazy butterfly turning over the spine.
            const x=26+Math.sin(i*.7)*9;
            at(x,74-18*Math.sin(i*.58),.08*i,()=>{
                const wing=()=>shape('M0 0 Q-8 -27 -17 -12 Q-21 -5 -11 2 Q-16 17 -5 11 Q1 8 0 0Z',gold);
                wing();g.scale(-1,1);wing();mark('M0 6L0 -4M0 -3L-5 -12M0 -3L4 -12');
                oval(10,-7,i%2?2:4,4,teal,null);
            },i%2?.8:1);
            at(151,196,-.12,()=>{
                shape('M-13 -14H30V15H-13Z',cream);
                shape('M-13 -14H30V-5H-13Z',teal);
                mark('M-4 -18V-10M20 -18V-10',ink,3);
                mark('M-2 4L4 10 18 -1',teal,4);
            });
        } else if(id==='season-school'){
            at(154,202,0,()=>{
                mark('M-11 -19Q-9 -43 8 -23','#824524',5);
                at(16,-22,.18,()=>{
                    shape('M-4 11V-20L0 -29 4 -20V11Z',gold);
                    mark('M-4 -18H4');
                });
                shape('M-25 24L-25 -5 Q-23 -23 0 -23 Q24 -23 26 -5 L26 24Q25 34 15 34H-16Q-25 34 -25 24Z',gradient(-24,24,'#085955','#23a395','#096660'));
                shape('M-18 24V9Q-17 3 -11 3H14Q20 3 19 10V24Z','#e48b32');
                mark('M-18 10H18M8 10V16');
                oval(0,-9,6,5,cream);
            });
            if(i>0)spark(165,102-i*3,.9);
        } else {
            const drum=id==='holiday-ramadanSuhoor';
            at(24,35,-.32,()=>{
                shape('M4 -16A17 17 0 1 0 16 8Q-6 12 4 -16Z',gold,'#9c5317');
                spark(11,-7,.52);
            });
            if(drum){
                const up=i===1||i===2||i===5;
                at(up?83:92,up?137:156,0,()=>{
                    shape('M-26 -14L-23 18Q0 29 23 18L26 -14Z',gradient(-24,24,'#014d4b','#1ba093','#034f4d'));
                    mark('M-23 14L-15 -9 -4 20 6 -8 16 17 23 -10',honey,3.2);
                    oval(0,-14,26,8,'#ffdd98',ink,2.5);
                    mark('M-25 -9Q1 5 25 -9',gold,3);
                    mark('M-23 17Q0 26 23 17',gold,3);
                    at(-17,-17,up?-.98:.07,()=>{
                        mark('M0 0L30 -2','#482516',5);
                        mark('M0 0L29 -2','#efb04f',2.5);
                        oval(31,-2,5,5,'#ffebc0');
                    });
                });
                if(!up&&i)spark(132,126,.96);
            }else{
                const [x,y]=[[139,127],[139,127],[95,139],[139,127],[95,139],[139,127]][i];
                at(x,y,0,()=>{
                    oval(0,2,28,10,teal);
                    oval(0,0,26,7,cream,null);
                    for(const [u,v] of [[-10,-4],[10,-4],[0,-12]])at(u,v,0,()=>{
                        shape('M-12 5 Q-10 -13 6 -7 Q12 -4 13 5 Z','#f5b441','#804620');
                        mark('M-9 1 Q1 -12 9 1','#fff0ae',2.2);
                        oval(2,-1,2.5,2,'#6e802b',null);
                    });
                });
                if(i%2)spark(156,80,.92);
            }
        }
    }
    function clear(sprite) {
        layers.get(sprite)?.remove();
        layers.delete(sprite);
        if(sprite.dataset) delete sprite.dataset.turnBack;
    }
    function draw(sprite,clip,i,id) {
        if(!clip?.moment || !catalog[id])return;
        let canvas=layers.get(sprite);
        if(!canvas){
            canvas=document.createElement('canvas');
            canvas.width=384;canvas.height=512;
            canvas.className='amr-moment';
            canvas.setAttribute('aria-hidden','true');
            sprite.appendChild(canvas);
            layers.set(sprite,canvas);
        }
        const g=canvas.getContext('2d');
        if(!g)return;
        g.setTransform(2,0,0,2,0,0);
        g.clearRect(0,0,192,256);
        g.lineCap=g.lineJoin='round';
        if((id==='spin'||id==='circle-spin')&&i>=3&&i<=5)sprite.dataset.turnBack='true';
        else delete sprite.dataset.turnBack;
        const kit=tools(g);
        if(/^(season-(winter|summer)|weather-)/.test(id))sky(kit,id,i);
        else if(/^(holiday-|season-)/.test(id))occasion(kit,id,i);
        else movement(kit,id,i);
    }
    function thumbnail(sprite,id){
        if(!Object.hasOwn(catalog,id))return;
        const {still,mirror}=catalog[id];
        sprite.style.position='relative';
        if(mirror)sprite.style.scale='-1 1';
        draw(sprite,{moment:id},still,id);
    }
    window.AmrMoments=Object.freeze({install,draw,clear,catalog,thumbnail});
})();
