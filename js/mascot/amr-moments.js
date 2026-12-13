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
        // The shoulder leads the hips, then the free foot plants and pivots.
        // Frames 3 and 7 keep the registered portrait over the side view.
        for(const id of ['spin','circle-spin']){
            const reverse=id==='circle-spin';
            add(id,play,reverse?'Follow a circle':'Twist and turn','look-right','012222210',
                reverse?[105,140,145,110,90,110,155,170,220]:[120,125,125,115,105,115,165,185,180],1,reverse);
            const take=clips.get(id);
            for(const i of [7,8]) Object.assign(take.cells[i],clips.get('look-left').cells[8-i],{frame:id+'@'+i});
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
        add('season-school','Seasons','Mark the first school lesson','highlight','012123',[310,330,355,380,400,540],2);
        add('device-low','Device','Check the battery','selfie','00110',[245,210,245,325,305],1);
        add('device-charging','Device','Connect the charger','selfie','00001',[225,225,270,295,350],3);
        for(const theme of ['light','dark']){
            add('device-'+theme,'Device',theme==='light'?'Catch the sunlight':'Catch the moonlight',
                'catch-pointer','01214',[165,240,325,260,430],4);
        }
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
    // A planted-foot turn, in stage coordinates. The rear views change ear,
    // shoulder and hip positions separately. The profile keeps the registered
    // Book portrait instead of approximating the reader's face with vectors.
    function turn(t,i,body) {
        const {g,shape,mark,oval,gradient,at}=t;
        const profile=i===2||i===6, angle=i!==4;
        const fabric=(x1,x2)=>gradient(x1,x2,'#41371f','#6b603b','#84754a','#70623d','#433919');
        const skin=gradient(76,118,'#9b5034','#f4b380','#e9a372','#99492b');
        g.save();
        if(i>4){g.translate(192,0);g.scale(-1,1);}
        // The leading knee bends over the heel. Use the same inseam and
        // shoe size across all three views but turn the toes with the hips.
        function leg(x,raised,turnRight,lean) {
            at(x,0,0,()=>{
                if(turnRight) g.scale(-1,1);
                const d=raised?-6:0;
                const shoe=gradient(-23,11,'#35211b','#684431','#4b2f25','#251711');
                const pants=gradient(-14,14,'#966742','#e6b682','#ffdaa6','#edbe8d','#a57752');
                at(lean,230+d,raised?-.2:0,()=>{
                    shape('M-11 -5 L9 -4 Q13 5 11 15 L9 18 L-19 19 Q-27 18 -23 12 Q-19 9 -11 -5Z',shoe,ink,1.6);
                    mark('M-23 14 Q-14 17 11 14','#1a110d',2.4);
                    mark('M-20 10 Q-13 4 -5 7 M-12 3 Q-7 0 2 3','#96694c',1.35);
                    mark('M-17 8 Q-12 4 -5 6','#c59677',1);
                    shape('M-10 -1L8 -2 9 5 Q0 5 -12 2Z','#48271b',ink,1);
                });
                g.save();
                g.transform(1,0,lean/80,1+d/80,-lean*1.875,-d*1.875);
                shape('M-15 150 Q-17 162 -11 182 L-12 194 L-10 200 Q-13 216 -11 224 L-12 232 Q-3 235 10 232 L9 228 Q13 221 9 200 L11 196 L9 189 Q11 164 16 151Z',pants,'#654329',1.5);
                shape('M-14 156L14 155 9 181Q6 168 -14 165Z','#965e323f',null);
                shape('M-11 192L7 196 -10 197 3 199 -10 200Z M-10 223L6 229 -9 227Z M9 212 L2 225 10 219Z','#9b694748',null);
                mark('M-13 168Q-8 187 -9 193L0 195 M-9 197L7 196 M-9 225L5 229 M9 231Q1 233 -9 230','#ae7b50',1.15);
                mark('M-7 171L-4 188 M-6 203Q-9 212 -6 222 M-9 229L2 231','#fff4d381',1.9);
                g.restore();
            });
        }
        if(profile){
            leg(106,false,true,-6); leg(88,true,true,11);
        }else if(angle){
            leg(84,true,false,-6); leg(105,false,true,1);
        }else{
            leg(80,false,false,3);leg(112,false,true,3);
        }
        shape('M83 59 H107 L109 96 H82Z',skin,'#64321b',1.2);
        shape('M83 80 Q97 93 107 85 L113 103 L82 95Z','#fff8ed',ink,1.4);
        if(profile){
            // Narrow silhouette, far shoulder recessed, hands still in pockets.
            shape('M109 91 Q119 89 124 103 L129 137 L122 160 L111 156Z',fabric(110,130));
            shape('M94 88 L116 100 Q122 118 119 154 L92 155Z','#fffbf1');
            shape('M93 153L119 150 119 156 90 160Z','#51342a');
            shape('M98 88 L110 101 113 129 111 150 119 162Q91 172 63 164 Q68 139 66 115 Q66 92 98 88Z',fabric(64,119));
            mark('M94 90L99 104 96 109 107 135 M98 142L111 142 M68 158Q81 163 100 160','#493d26',1.3);
            shape('M102 155Q107 151 112 156L116 161Q114 164 108 168L104 166Z',skin,'#874521',1.2);
            shape('M93 155Q101 147 109 150 L110 158 100 164Z','#fff7eb');
            shape('M85 93 Q71 94 70 129 Q68 141 94 163 Q97 154 108 152 L91 129Q97 102 85 93Z',fabric(68,101),'#352819',1.5);
            mark('M85 95 Q72 102 74 128 L80 135 M74 134 Q82 139 90 135','#b7a780',1.3);
            mark('M91 129L79 132 91 134 M98 146L92 151 M72 128L78 127','#46391f',1.5);
            oval(94,152,1.7,1.7,'#b09860');
        }else{
            // Centre vent, collar seam and shoulder folds remain visible as
            // the nearest shoulder comes forward and the other recedes.
            const split=angle?80:96;
            if(angle)g.translate(-3,0);
            shape('M72 88 Q57 89 50 117 L47 135 Q47 145 61 158 L71 148 L67 128Z',fabric(47,70),ink,1.5);
            mark('M53 131Q56 119 67 117 M50 133L62 131','#483b24',1);
            shape('M73 84 Q53 89 60 118 Q66 138 60 164 Q95 169 129 164 L126 135 Q129 120 133 104 Q131 85 109 83 Q92 88 73 84Z',fabric(56,132),ink,1.5);
            shape('M65 97 Q72 118 68 142 L63 157 L65 119Z M117 110 Q118 122 120 132 L102 147 L121 139 120 165 L130 163 L126 112Z','#46341873',null);
            shape('M73 85 Q90 79 112 82 L116 92Q99 87 73 93Z',fabric(76,114),ink,1);
            mark('M65 161 Q90 166 127 161 M68 91Q81 87 111 91 M72 143L80 148','#443a22',1);
            mark('M'+split+' 91q-3 29 0 56l-3 18 M'+split+' 147l3 18','#493a21',1.4);
            mark('M72 101Q85 95 98 97 M66 132L71 140 M111 128L98 141 M101 151L117 146','#aa9b7159',2.7);
            const x=angle?114:127;
            at(x,93,angle?-.14:0,()=>{
                const sleeve=fabric(-10,18);
                shape('M-2 -5 Q11 -4 14 15 L19 39 Q18 51 0 65 Q-4 59 -12 55 L-3 37 Q-7 23 -9 10 Q-9 -1 -2 -5Z',sleeve,ink,1.4);
                mark('M-3 36Q7 36 13 40 M-2 39L6 41 M-9 52L0 56 M-2 55L5 59','#40331a',1.2);
                mark('M-4 1 Q6 -3 10 16 M-2 34L10 37','#b7a278',1.7);
                for(let j=0;j<2;j++)oval(2+j*3,53-j*4,1.4,1.4,'#ac9053',ink,.9);
            });
            at(angle?94:96,0,0,()=>{
                const hair=gradient(-33,33,'#161416','#343332','#2a2625','#191819');
                shape('M-30 43Q-31 8 0 9Q31 8 32 41 L28 62 Q23 79 0 81 Q-26 77 -30 43Z',skin,ink,1.4);
                if(!angle)oval(-30,53,4,9,'#df956a','#82472d',1.5);
                shape(angle?'M-31 53 Q-38 7 -1 8 Q31 7 32 39 L27 44 29 55 Q22 57 24 68 L18 74 Q0 78 -23 70Z':'M-30 53 Q-39 8 0 8 Q36 8 31 52 L24 69 Q0 80 -24 69Z',hair,'#151314',1.6);
                // Irregular short curls follow the crown, fading at the nape.
                for(let row=0;row<13;row++)for(let col=-6;col<=6;col++){
                    const x=col*4+1.5*Math.sin(row*4+col*3),y=12+row*4+x*x*.012+Math.cos(row-col);
                    if(Math.abs(x)>21&&(row===0||row>10))continue;
                    const h=1+Math.sin(row+col*7)*2;
                    mark('M'+x+' '+y+'q-3 '+h+' -3 4',(row+col)%3?'#625e584b':'#0c0b0a9c',1.2);
                }
                mark('M-22 65Q-2 73 22 66','#14121284',2);
                const ear=angle?24:31;
                oval(ear,53,angle?6:4,9,'#eb9e72','#834329',1.4);
                mark('M'+(ear-1)+' 56 q-2 -9 3 -7','#af6040',1.65);
            });
        }
        if(profile){
            // Use the exact source head and collar, including hair contours.
            g.save();
            g.beginPath();g.rect(41,0,110,85);g.clip();
            g.drawImage(body,0,0,192,256);g.restore();
        }
        g.restore();
    }
    function movement(t,id,i){
        const {g,shape,mark,at,oval,spark}=t;
        if(id==='spin'||id==='circle-spin'){
            if(t.turning)turn(t,i,t.body);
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
            const x=[0,23,27,20,27,19,28,21][i];
            at(x,[0,130,98,116,86,102,87,71][i],-.5,()=>{
                shape('M0 18 Q-16 9 -10 -8 Q-8 -15 6 -25 Q15 -8 5 -4 L11 -5 Q10 9 0 18Z','#72d2be','#14534f');
                mark('M-3 24Q4 5 5 -18 M-1 10L-7 3 M1 4L8 -2',teal,2.6);
            });
            mark('M151 74L165 62L159 81L174 73',gold,5);
            if(i%2)spark(168,46,.82);
        } else if(i>0&&i<6){
            // Mirror with the body. A short skid is painted beneath the sole.
            at([0,42,40,35,39,41][i],241,0,()=>{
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
            for(const x of [19,168])at(x,241,0,()=>{
                oval(0,0,i*.8+7,3,'#a0e5eb','#29859b');
                mark('M-9 -9L-13 -15M6 -9L10 -18M-3 -13V-22','#69cadd',3.2);
            });
        } else if(id==='season-summer'){
            sun(31,33);
            at(156,217,.02,()=>{
                shape('M-18 17 Q-6 0 30 15 L35 23H-21Z','#efc480','#b47736');
                mark('M-1 15 L13 -47','#704421',4);
                shape('M-23 -44 Q2 -78 37 -30 Q30 -32 22 -30 Q15 -39 5 -35 Q-6 -44 -11 -41 Q-16 -46 -23 -44Z','#e97346');
                shape('M-11 -41 Q-4 -57 11 -57 L5 -35 Q-3 -43 -11 -41Z',cream);
                shape('M11 -57 Q24 -48 22 -30 L37 -30 Q27 -53 11 -57Z',teal);
            },.81);
            if(i>1)spark(32,96,.6);
        } else if(id==='season-winter'){
            for(const [x,y] of [[24,36],[171,15],[22,118],[165,128]]){
                at(x,y+(y===15?4:9)*i,i*.2,()=>{
                    for(let n=0;n<3;n++)at(0,0,n*Math.PI/3,()=>mark('M-12 0H12M-9 -4L-5 0 -9 4 M9 -4L5 0 9 4','#5ca3bf',2.5));
                });
            }
            if(i>0&&i<5){
                at(126+i*4,74-i*3,-.22,()=>{
                    g.globalAlpha=1-i*.09;
                    shape('M0 0Q3 -7 8 -6 C9 -15 22 -13 22 -7 Q33 -9 31 2 Q25 9 18 6 Q13 11 8 5Z','#b5edff','#36718b',2.1);
                    mark('M8 -1Q17 2 23 -2','#fff',2);
                },.56+i*.13);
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
            at(159,202,0,()=>{
                mark('M-11 -19Q-9 -43 8 -23','#824524',5);
                at(16,-22,.18,()=>{
                    shape('M-4 11V-20L0 -29 4 -20V11Z',gold);
                    mark('M-4 -18H4');
                });
                shape('M-25 24L-25 -5 Q-23 -23 0 -23 Q24 -23 26 -5 L26 24Q25 34 15 34H-16Q-25 34 -25 24Z',gradient(-24,24,'#085955','#23a395','#096660'));
                shape('M-18 24V9Q-17 3 -11 3H14Q20 3 19 10V24Z','#e48b32');
                mark('M-18 10H18M8 10V16');
                oval(0,-9,6,5,cream);
            },.9);
            if(i>0)spark(165,102-i*3,.9);
        } else {
            const drum=id==='holiday-ramadanSuhoor';
            at(24,35,-.32,()=>{
                shape('M4 -16A17 17 0 1 0 16 8Q-6 12 4 -16Z',gold,'#9c5317');
                spark(11,-7,.52);
            });
            if(drum){
                const up=i===1||i===2||i===5;
                at(up?76:94,up?117:144,0,()=>{
                    shape('M-26 -14L-23 18Q0 29 23 18L26 -14Z',gradient(-24,24,'#014d4b','#1ba093','#034f4d'));
                    mark('M-23 14L-15 -9 -4 20 6 -8 16 17 23 -10',honey,3.2);
                    oval(0,-14,26,8,'#ffdd98',ink,2.5);
                    mark('M-25 -9Q1 5 25 -9',gold,3);
                    mark('M-23 17Q0 26 23 17',gold,3);
                    at(up?-3:-6,up?-28:-24,up?.19:.66,()=>{
                        mark('M0 0L19 -2','#482516',5);
                        mark('M0 0L18 -2','#efb04f',2.5);
                        oval(20,-2,5,5,'#ffebc0');
                    });
                    // A narrow grip crosses the lower rim, continuing the
                    // supporting hand already painted into the source pose.
                    at(up?17:20,up?20:19,-.32,()=>{
                        shape('M-6 0 Q-11 -3 -7 -5 L1 -5 Q6 -5 6 0 Q0 3 -6 0Z',
                            gradient(-9,6,'#d99063','#f9be8e','#dc9765'),'#834d33',1.2);
                    });
                });
                if(!up&&i)spark(138,126,.96);
            }else{
                const both=i===2||i===4;
                const [x,y]=both?[92,130]:[139,120];
                at(x,y,0,()=>{
                    oval(0,2,both?24:26,9,teal);
                    oval(0,0,both?23:25,7,cream,null);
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
    function device({at,shape,mark,oval,spark},id,i){
        if(id==='device-low'||id==='device-charging'){
            const charging=id==='device-charging', raised=charging?i===4:(i===2||i===3);
            // The symbol rises along with the handset. Never imply a full
            // battery just because a charger has been connected.
            at(raised?153:157,raised?29:86,0,()=>{
                shape('M-18 -13H16Q19 -13 19 -9V-5H24V5H19V9Q19 13 16 13H-18Q-21 13 -21 9V-9Q-21 -13 -18 -13Z',cream,ink,3.6);
                shape('M-17 -9H-9V9H-17Z',charging?teal:'#c25236',null);
                if(charging)at(3,0,0,()=>{
                    shape('M-8 2L3 -17H9L4 -4H12L-1 16H-6L-1 2Z',gold,'#5e371c',2);
                },[.52,.78,1,.9,.9][i]);
                else mark('M-10 17L-16 23','#774334',3.5);
            },charging?1.08:[.94,1.1,1.1,1.06,1.02][i]);
            if(charging){
                const lift=[16,9,0,0][i];
                at(raised?148:116,raised?94:135+lift,0,()=>{
                    const lead=raised?'M0 3 C2 25 29 14 25 42 S3 60 17 80':'M0 3 Q1 24 25 20 T52 38';
                    mark(lead,ink,5);
                    mark(lead,'#e8d9bd',2.5);
                    shape('M-3 -4H3V1H6V9H-6V1H-3Z',teal,ink,1.5);
                    if(i===2)spark(26,4,.76);
                });
            }
            return;
        }
        const dark=id==='device-dark';
        // Catch the selected theme at the fingertips before opening the palm.
        const [x,y,size]=[[38,65,.54],[46,61,.75],[52,45,.91],[43,61,.95],[29,69,.98]][i];
        at(x,y,i*.1,()=>{
            if(dark){
                shape('M3 -15A16 16 0 1 0 15 5Q-5 9 3 -15Z','#f5d785','#4c413d',2.4);
                spark(12,-9,.63,'#e7b338');
            }else{
                for(let n=0;n<8;n++)at(0,0,n*Math.PI/4,()=>mark('M0 -14V-17','#c77a12',3.2));
                oval(0,0,10,10,honey,'#995818',2);
                mark('M-6 0Q-4 -5 0 -6',cream,2);
            }
        },size);
        if(i===4)spark(166,71,.78,dark?'#b5defe':gold);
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
        const body=sprite.querySelector?.('.amr-registration');
        const turning=(id==='spin'||id==='circle-spin')&&i>=2&&i<=6&&(body||i>2&&i<6);
        if(turning)sprite.dataset.turnBack='true';
        else delete sprite.dataset.turnBack;
        const kit={...tools(g),body,turning};
        if(/^(season-(winter|summer)|weather-)/.test(id))sky(kit,id,i);
        else if(/^(holiday-|season-)/.test(id))occasion(kit,id,i);
        else if(id.startsWith('device-'))device(kit,id,i);
        else movement(kit,id,i);
        // Foreground silhouettes occlude the ground and the feather's path.
        // Render on the same exposure as the hands, even on a paused clip.
        if(body&&/^(weather-downpour|season-summer|tickle-zigzag|skid-(left|right))$/.test(id)){
            g.save();g.globalCompositeOperation='destination-out';
            g.drawImage(body,0,0,192,256);g.restore();
        }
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
