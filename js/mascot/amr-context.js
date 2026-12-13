/* Full-body context clips share the book's renderer, clock and reduced-motion
   stills. Each stage is 192×256. Anchors are measured on the registered body. */
(() => {
    'use strict';
    const catalog = Object.create(null), occasions = Object.create(null);
    const groups = {holiday:'Occasions', season:'Seasons', weather:'Weather', time:'Time of day', play:'Playtime'};
    const layers = new WeakMap();
    const motion = [220,225,280,245,280,320,575];
    const play = [140,130,140,130,140,160,380];
    function add(id,title,base,order,art,{still=5,food=false,timing=motion}={}) {
        catalog[id] = {title,group:groups[id.split('-')[0]],base,order,art,still,food,timing};
    }
    function holiday(key,action,caption,base,order,art) {
        occasions[key]={action,caption};
        add('holiday-'+key,caption.split(' · ')[0]+' · '+action,base,order,art);
    }
    function install(register,frames,clips) {
        for (const [id,entry] of Object.entries(catalog)) {
            const track = clips.get(entry.base);
            if (!track) continue;
            const sources = Array.from(entry.order,n=>track.cells[Number(n)]);
            if (sources.some(cell=>!cell)) continue;
            const cells = sources.map((source,i)=>{
                const cell = {...source,frame:id+'@'+i};
                frames.set(cell.frame,cell);
                return cell;
            });
            clips.set(id,{cells,context:id,still:entry.still,timing:entry.timing,loop:-1});
        }
    }
    const ink='#3c2b20', white='#fff9e7', gold='#ffbc35', honey='#ffdf83', teal='#06877e',
        coral='#ec5749', sky='#7ed9ed', blue='#2a80ac', green='#6fbc56', plum='#9556b6';
    function brushes(g,i) {
        const t=i/6, rise=Math.sin(t*Math.PI);
        function shape(d,fill,line=ink,width=2.3) {
            const p=new Path2D(d);
            if(fill){g.fillStyle=fill;g.fill(p);}
            if(line){g.strokeStyle=line;g.lineWidth=width;g.stroke(p);}
        }
        function oval(x,y,w,h,fill,line=ink,width=2.3) {
            g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);
            if(fill){g.fillStyle=fill;g.fill();}
            if(line){g.strokeStyle=line;g.lineWidth=width;g.stroke();}
        }
        function place(x,y,fn,angle=0,scale=1) {
            g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);fn();g.restore();
        }
        const pen=(d,line=ink,width=2.3)=>shape(d,null,line,width);
        const sparkle=(x,y,size=1,c=gold)=>place(x,y,()=>{
            shape('M0 -13 Q2 -2 11 0 Q2 2 0 13 Q-2 2 -11 0 Q-2 -2 0 -13Z',c,'#97580f',1.8);
        },0,size);
        function moon(x,y,full=false) {
            if(full) {
                oval(x,y,17,17,honey);
                oval(x-6,y-4,5,5,'#efbc55',null);
                oval(x+6,y+6,3,3,'#efbc55',null);
            } else place(x,y,()=>shape('M2 -17A17 17 0 1 0 17 6 Q-6 8 2 -17Z',honey));
            sparkle(x-17,y+23,.5+.3*rise);
        }
        function heart(x,y,c=coral) {
            place(x,y,()=>shape('M0 12 C-27 -5 -9 -18 0 -7 C10 -18 27 -5 0 12Z',c),-.18*rise,.62+.48*t);
        }
        function cloud(x,y,scale=1) {
            place(x,y,()=>shape('M-14 9 C-27 8 -26 -6 -15 -7 C-12 -18 4 -19 9 -8 C25 -12 28 9 14 9Z',white,blue),0,scale);
        }
        function sun(x,y) {
            place(x,y,()=>{
                oval(0,0,12,12,gold);
                for(let k=0;k<8;k++)place(0,0,()=>pen('M0 -17V-21','#cb6514',3),k*Math.PI/4);
            },.55*t);
        }
        function star(x,y,c=gold) {
            place(x,y,()=>shape('M0 -16 L5 -5 17 -4 8 4 11 15 0 10 -11 15 -8 4 -17 -4 -5 -5Z',c),t*.53,.55+.55*t);
        }
        function sprout(x,y,c=coral){
            place(x,y,()=>{
                pen('M0 3V20',teal,3);
                shape('M0 18Q-15 19 -16 8Q-3 5 0 18Z',green);
                if(i>1){
                    for(let k=0;k<5;k++)place(0,0,()=>oval(0,-9,6,8,c),k*2*Math.PI/5);
                    oval(0,0,6,6,honey);
                }
            },.2*rise,.68+.35*t);
        }
        function snow(x,y,size=1){
            place(x,y,()=>{for(let k=0;k<3;k++)place(0,0,()=>pen('M0 -14V14 M-5 -11L0 -6 5 -11 M-5 11L0 6 5 11',blue,2.7),k*Math.PI/3);},t,size);
        }
        function glow(x,y,c=gold) {
            for(let k=-1;k<=1;k++)place(x,y,()=>pen('M0 -14V-22',c,3.5),.52*k+.22*t,.65+.45*rise);
        }
        function ball(x,y,angle) {
            place(x,y,()=>{
                oval(0,0,16,16,'#f59b2d');
                pen('M-16 0H16 M0 -16V16 M-11 -11Q-2 0 -11 11 M11 -11Q2 0 11 11');
                oval(-6,-8,4,2,honey,null);
            },angle);
        }
        return {i,t,rise,shape,pen,place,oval,sparkle,moon,heart,cloud,sun,star,sprout,snow,glow,ball};
    }

    // A quiet, nonverbal greeting. Celebrations are distinct from tool results.
    holiday('arafah','Pause at the mountain','Day of Arafah · Amr takes a quiet moment.',
        'feel-focused-1','0011110',({shape,oval,t})=>{
            oval(31,200-14*t,12,12,honey);
            shape('M4 218L25 184 44 218Z','#c99355');
            shape('M19 218L39 194 52 218Z','#e2bd80');
        });
    holiday('ashura','Open a page of reflection','Ashura · Amr pauses over an open book.',
        'turn-page','0121331',({moon,t})=>moon(31,46-13*t));
    holiday('israMiraj','Follow the crescent','Isra and Mi’raj · Amr looks up to the night sky.',
        'look-up-right','0123332',({moon,t,sparkle})=>{moon(162,49-22*t);sparkle(135,19,.75*t);});
    holiday('midShaban','Watch the full moon','Mid-Sha’ban · Amr watches the moon rise.',
        'look-up-right','0112233',({moon,t})=>moon(162,68-45*t,true));
    holiday('suezCanal','Trace the ship’s passage','Suez Canal Day · Amr follows a small ship through the canal.',
        'look-down-left','0123332',({place,shape,pen,t,rise})=>{
            place(27+12*t,192-5*rise,()=>{
                shape('M-21 -4H21L12 9H-12Z',teal);
                shape('M-11 -4V-16H5V-4Z',white);shape('M-9 -16V-24H-1V-16Z',coral);
                pen('M-22 13Q-16 8 -10 13T2 13T16 13',blue,3);
            });
        });
    holiday('octoberSix','Raise the Egyptian flag','October 6 · Amr raises the flag.',
        'holiday-egyptNational','0012123',({sparkle,t})=>sparkle(18,109-38*t,.7+.36*t));
    holiday('nayrouz','Welcome a new year','Nayrouz · Amr welcomes the Coptic New Year with a palm frond.',
        'feel-encouraging-1','0122222',({place,shape,pen,i,t})=>{
            if(i<2)return;
            place(56,112,()=>{
                pen('M0 0Q-18 -32 -26 -54','#905c28',4);
                for(let n=0;n<4;n++)place(-8-n*5,-15-n*10,()=>{
                    shape('M0 0Q-8 4 -18 -9Q-1 -9 0 0Z',green);
                    shape('M0 0Q-4 -8 4 -18Q10 -4 0 0Z',teal);
                });
            },.11*t,.66+.35*t);
        });
    holiday('newYearEve','Check the countdown','New Year’s Eve · Amr checks his pocket watch.',
        'time-sunset','0101233',({star,sparkle,t})=>{star(160,57-21*t);sparkle(29,36,.5+.48*t);});
    holiday('christmas','Lift a Christmas star','Christmas · Amr shows the star beside the tree.',
        'holiday-copticChristmas','0123233',({shape,place,t,sparkle})=>{
            place(32,176,()=>{
                shape('M-5 27V38H5V27',ink);
                shape('M0 -30L-15 0H-9L-20 15H-13L-23 30H23L13 15H20L9 0H15Z',teal);
                sparkle(0,-28,1.1*t);sparkle(4,7,.6);
            });
        });
    holiday('valentine','Open a heart card','Valentine’s Day · A handmade card from Amr.',
        'holiday-mothersDayCard','0112323',({heart,t})=>heart(35,87-39*t));
    holiday('womensDay','Offer a bouquet','International Women’s Day · Amr offers a bouquet.',
        'holiday-mothersDay','0121133',({sprout,t})=>sprout(32,90-32*t,plum));
    holiday('piDay','Trace a circle','Pi Day · Amr checks a circle on his calculator.',
        'check-math','0121216',({place,oval,pen,t})=>{
            place(31,54,()=>{
                oval(0,0,23,23,white,teal,3);
                pen('M-12 -8H12 M-6 -7V2Q-6 11 -11 11 M6 -7V6Q6 11 11 9',ink,4);
                place(0,0,()=>oval(0,-23,4,4,gold),2*Math.PI*t);
            });
        });
    holiday('aprilFools','Spot a paper fish','April Fools’ Day · A paper fish swims into view.',
        'look-right','0123321',({place,oval,shape,t,rise})=>{
            place(165,101-38*rise,()=>{
                shape('M5 0L19 -12V12Z',gold);
                oval(-4,0,16,11,coral);oval(-11,-2,3,3,ink);
            },.35*Math.sin(2*Math.PI*t));
        });
    holiday('environment','Grow a greener world','World Environment Day · Amr shows a new seedling.',
        'holiday-earthDay','0112123',({place,oval,shape,t})=>{
            place(31,83-22*t,()=>{
                oval(0,0,20,20,blue);
                shape('M-17 -7L-3 -16 0 -6 -5 0 1 5 -6 17 -10 2Z',green);
                shape('M6 -14L16 -7 14 6 5 1Z',green);
            },t*.66);
        });
    holiday('peaceDay','Watch a dove rise','International Day of Peace · Amr watches a dove take flight.',
        'look-up-right','0122332',({place,shape,oval,pen,t,rise})=>{
            place(153+8*t,83-50*t,()=>{
                shape('M-22 2Q-5 4 5 -6Q11 -16 17 -7L24 -4L16 -1Q10 16 -9 8L-20 12Z',white);
                place(-5,3,()=>shape('M0 0L-13 -21Q5 -19 11 -3',white),.6*rise);
                oval(13,-6,1.5,1.5,ink);pen('M19 -1L21 10L15 5',teal,2.5);
            });
        });
    holiday('teachersDay','Mark an important line','World Teachers’ Day · Amr highlights a lesson.',
        'highlight','0121213',({star,t})=>star(30,48-19*t));
    add('holiday-festiveEvening','Watch the festive evening lights','look-up-right','0123322',
        ({place,pen,t,rise})=>{
            for(const [x,y,color] of [[161,37,'#b4610f'],[33,59,teal]]){
                place(x,y,()=>{
                    for(let k=0;k<7;k++)place(0,0,()=>pen('M0 -10V-20',color,3),k*Math.PI*2/7);
                },.36*t,.4+.66*rise);
            }
        },{still:3});
    add('holiday-eveningStar','Make a wish under a bright star','look-up-right','0112321',
        ({star,sparkle,t})=>{star(159,52-25*t);sparkle(178,62,.6);});
    add('holiday-flagWave','Wave the Egyptian flag','holiday-egyptNational','1121213',
        ({pen,t,place})=>place(157,28-13*t,()=>pen('M0 0Q-14 4 -30 0 M2 10Q-12 14 -23 10',teal,3)));
    add('holiday-giftBow','Add a golden ribbon','holiday-eidAdha','0123233',
        ({place,shape,t})=>place(34,68-35*t,()=>{
            shape('M0 0Q-24 -23 -19 -2Q-11 6 0 0Q24 -23 19 -2Q14 7 0 0Z',gold);
            shape('M-2 0L-12 18 -2 14 1 2 12 18 12 8 4 0Z',gold);
        },.34*t));
    add('holiday-heart','Send a heart','holiday-mothersDayCard','1223323',({heart,t})=>heart(158,85-38*t,plum));
    add('holiday-bloom','Watch the petals open','holiday-earthDay','0112233',
        ({sprout,t})=>sprout(31,86-34*t,gold));
    add('holiday-ghost','Spot a friendly ghost','holiday-halloween','0122323',
        ({place,shape,oval,t,rise})=>place(158,125-54*t,()=>{
            shape('M-17 18V-1A17 17 0 0 1 17 -1V18L8 10 1 18 -8 10Z',white);
            oval(-6,-3,2,3,ink);oval(6,-3,2,3,ink);
        },.33*rise));
    add('holiday-ramadanMoon','Hold the lantern under a crescent','holiday-ramadan','0123233',
        ({moon,t})=>moon(158,25+24*t));
    add('time-breakfast','Open a breakfast box','time-midday','0012123',
        ({sun,t})=>sun(31,75-40*t),{food:true});
    add('time-breakfastOffer','Share breakfast','holiday-mawlid','0112022',
        ({place,shape,oval,i,sun,t})=>{
            sun(31,43-7*t);
            place(...(i===3||i>4?[92,130]:[139,120]),()=>{
                shape('M-23 -3Q-18 -13 -5 -7Q9 -14 18 -6Q31 4 12 6H-18Q-26 6 -23 -3Z',white);
                oval(0,-4,8,6,gold);
            });
        },{food:true});
    add('weather-fanBreeze','Fan away a heatwave breeze','weather-hot','0121213',
        ({place,pen,i,t})=>place(15+(i%2)*8,77-27*t,()=>{
            pen('M0 -7Q10 -18 23 -18M0 4Q11 -7 26 -6M8 11L21 6',teal,3);
        }));
    add('weather-coolShade','Find a patch of shade','weather-clear','0122323',
        ({sun,cloud,t})=>{sun(28,38);cloud(27,79-29*t,.84);});
    add('weather-splash','Watch a raindrop splash','weather-rain','2232323',
        ({i,oval,pen,place})=>{
            const y=[95,148,196,219,208,205,217][i];
            place(22,y,()=>{
                if(i<=3)oval(0,0,4,7,sky,blue);
                else pen('M-13 -7L-8 -1 M-1 -12V-3 M12 -9L8 -3',blue,4);
            });
            oval(22,222,12+(i%3)*2,3,sky,blue);
        });
    add('weather-stormPeek','Peek at the passing storm','weather-storm','0123323',
        ({cloud,pen,t,place})=>place(151+12*t,40,()=>{
            cloud(0,0);pen('M-9 18L-14 26 M5 18L0 26 M18 18L13 26',blue,3);
        }));
    add('weather-warmCup','Warm up with a drink','coffee-break','0012122',
        ({snow,t})=>{snow(36,26+48*t,.91);snow(163,28+72*t,.72);},{food:true});
    // Three held positions of the glove. The snow sits above the mitten.
    const mitten=(n)=>n===1?[147,87]:n===2?[131,76]:[141,94];
    add('weather-snowball','Pack a tiny snowball','weather-snow','1122223',
        ({i,t,oval})=>{
            const [x,y]=mitten(i===6?3:i<2?1:2);
            oval(x,y,6+9*t,6+9*t,white,blue);
            oval(x-4,y-3,3,3,sky,null);
        },{still:6});
    add('weather-snowStar','Reveal a snow crystal','weather-snow','1123233',
        ({i,snow})=>snow(...mitten(Number('1123233'[i])),1.1));
    add('weather-dustGuard','Shield against the dust','weather-dust','0011223',
        ({place,pen,t,rise})=>place(163,88-23*rise,()=>{
            pen('M-14 -8L9 -11M-8 1L14 -3M-11 10H6','#ae6518',3);
        },-.32*t));
    add('weather-cloudShape','Spot a heart in the clouds','weather-cloud','0120233',
        ({cloud,heart,t})=>{cloud(157,57-24*t,1.1);if(t>.16)heart(157,55-24*t);});
    add('weather-cloudDream','Watch a cloud drift past the sun','look-up-right','0123232',
        ({cloud,sun,t})=>{sun(157,35);cloud(153+10*t,51+30*t);});
    add('weather-sunPeek','Look out past the sunglasses','weather-clear','0123323',
        ({sun,cloud,t})=>{sun(27,41);cloud(25,48+44*t,.83);});
    add('weather-shootingStar','Follow a shooting star','weather-clearNight','0122323',
        ({place,pen,t,sparkle})=>place(133+33*t,16+12*t,()=>{
            pen('M-4 -1L-26 -7',gold,3);sparkle(0,0,.95);
        }));
    add('weather-wish','Spot a constellation','look-up-right','0123322',
        ({sparkle,pen,t})=>{
            pen('M145 44L166 27L178 61L149 78',blue,2);
            for(const [x,y] of [[145,44],[166,27],[178,61],[149,78]])sparkle(x,y,.41+.39*t);
        });
    add('season-weekendRest','Save a place for later','turn-page','3121130',
        ({i,pen,shape,place})=>{
            // Follow the binding of the actual book, below the shirt collar.
            place(i===6?105:110,128+Math.min(16,i*4),()=>{
                shape('M-6 1V-21H6V1L0 -4Z',coral);
                pen('M0 -18V-11',honey,2);
            });
        });
    add('season-winterSnack','Warm up with a baked sweet potato','holiday-mawlid','0102232',
        ({place,i,oval,pen,snow,t})=>{
            snow(33,24+41*t);
            place(...([3,4,6].includes(i)?[92,130]:[139,120]),()=>{
                oval(0,-1,21,8,'#bc5822');
                pen('M-15 -2Q1 5 14 -5',honey,4);
            });
        },{food:true});
    add('season-winterMittens','Catch a flake on a mitten','weather-snow','0112123',
        ({snow,t})=>snow(156,26+48*t,1.06));
    for(const fruit of [true,false]){
        add(fruit?'season-watermelon':'season-iceCream',fruit?'Offer watermelon':'Share an ice cream',
            'feel-encouraging-1','0122222',({i,t,place,shape,pen,oval,glow})=>{
                if(i<2){glow(38,105);return;}
                place(49,fruit?99:107,()=>{
                    if(fruit){
                        shape('M-22 -7H22Q0 28 -22 -7Z',coral);
                        pen('M-23 -5Q0 31 23 -5',teal,5);
                        for(const x of [-9,0,9])oval(x,-1,1,2,ink);
                    }else{
                        shape('M-10 -24H10L0 5Z',gold);
                        oval(0,-27,13,12,'#ffd6d0');oval(3,-40,5,5,coral);
                    }
                },.16*Math.sin(2*Math.PI*t));
            },{food:true});
    }
    add('season-beachShade','Find some shade by the water','weather-clear','1223323',
        ({place,pen,t,sun})=>{
            sun(31,33);
            place(31,201+4*t,()=>pen('M-21 0Q-16 -7 -10 0T3 0T16 0M-18 12Q-11 5 -5 12T10 12',blue,4));
        });
    add('season-schoolNotes','Underline a note','highlight','0112123',
        ({i,pen,glow})=>{if(i>0&&i<6)pen('M101 122h'+(4*i),gold,4);else glow(63,86);});
    add('season-schoolIdea','Find an idea in the notebook','turn-page','0121313',
        ({place,shape,pen,glow,t})=>place(35,94-35*t,()=>{
            shape('M-5 10C-5 3 -15 5 -15 -7A15 15 0 0 1 15 -7C15 4 5 5 5 10Z',honey);
            pen('M-5 14H5M-4 19H4',teal,3);glow(0,-14);
        }));
    // Deliberate play stays inside Amr's box. No audio or ambient loops.
    add('play-ball','Bounce a basketball','look-down-right','0123321',
        ({ball,i,t})=>ball(155,[129,156,192,225,191,163,148][i],4*t),{timing:play,still:3});
    add('play-kick','Nudge the ball with a toe','walk-right','1123000',
        ({ball,i,t})=>ball([153,153,153,153,166,170,173][i],[231,231,231,231,210,188,170][i],5*t),
        {timing:play,still:4});
    add('play-spinBall','Spin a basketball on the palm','feel-encouraging-1','2222222',
        ({ball,t})=>ball(51,96,7*t),{timing:play});
    function note({place,pen,oval},x,y,a,color) {
        place(x,y,()=>{
            pen('M-9 5V-12L8 -16V2',color,4);
            oval(-13,6,6,4,color);oval(4,4,6,4,color);
        },a);
    }
    add('play-music','Keep time to a silent tune','feel-playful-1','0112120',kit=>{
        note(kit,154,98-48*kit.t,.14*kit.rise,teal);
        note(kit,34,48-18*kit.t,-.12,gold);
    });
    add('play-drum','Tap out a rhythm','holiday-ramadan','0110010',
        kit=>{
            const {i,place,shape,pen,oval}=kit;
            note(kit,154,83-41*kit.t,.21,teal);
            const up=i===1||i===2||i===5;
            place(up?76:94,up?117:144,()=>{
                shape('M-26 -14H26L23 17Q0 28 -23 17Z',teal);
                pen('M-22 11L-11 -10 0 13 11 -10 22 11',gold,3);
                oval(0,-14,26,8,white);
                pen('M-23 14Q0 23 23 14',honey,2);
                oval(17,18,6,3,'#f6bc8c','#844522',1.4);
            });
        },{timing:[170,190,130,185,200,180,370]});
    add('play-phone','Check a phone notification','selfie','0011100',
        ({i,t,sparkle,glow})=>{
            if(i>=2&&i<=4)glow(154,57,teal);
            else sparkle(151,84+10*t,.9);
        });
    add('play-scroll','Scroll through phone messages','selfie','0001100',
        ({i,place,shape,pen,t})=>{
            place(i===3||i===4?149:151,i===3||i===4?22:93-48*t,()=>{
                shape('M-16 -10H16V10H-2L-9 16V10H-16Z',teal);
                pen('M-9 -3H9M-9 4H3',white,3);
            });
        });
    function clear(sprite){
        layers.get(sprite)?.remove();
        layers.delete(sprite);
    }
    function draw(sprite,clip,index,id) {
        if (!clip?.context || !catalog[id]) return;
        let canvas = layers.get(sprite);
        if (!canvas) {
            canvas=document.createElement('canvas');
            canvas.width=384;
            canvas.height=512;
            canvas.className='amr-context amr-moment';
            canvas.setAttribute('aria-hidden','true');
            canvas.dataset.context=id;
            sprite.appendChild(canvas);
            layers.set(sprite,canvas);
        }
        const g = canvas.getContext('2d');
        if (!g) return;
        g.setTransform(2,0,0,2,0,0);
        g.clearRect(0,0,192,256);
        g.lineCap=g.lineJoin='round';
        catalog[id].art(brushes(g,index ?? catalog[id].still));
        if (id==='play-kick') {
            // Brief contact at the toe. Always keep the shoe in front.
            const body=sprite.querySelector?.('.amr-registration');
            if (body) {
                g.save();g.globalCompositeOperation='destination-out';
                g.drawImage(body,0,0,192,256);g.restore();
            }
        }
    }
    function thumbnail(sprite,id){
        if (!catalog[id]) return;
        sprite.style.position='relative';
        draw(sprite,{context:id},catalog[id].still,id);
    }
    window.AmrContext=Object.freeze({install,catalog,occasions,thumbnail,draw,clear});
})();
