/* The book's 124 illustrated miniatures. Reuse Amr's registered speaking,
   reading and teaching poses, then paint each moving prop on the same beat.
   The drawings are local vector sprites. No events, tracking or tool calls. */
(() => {
    'use strict';
    const titles = [
        'Slip a ribbon into the book|Inspect a clue with a lens|Rebuild four picture tiles|Flip the question card|Match a silhouette|Offer a book on its cradle|Open a plain-language glossary|Unfold the whole comic',
        'Raise a reading stand|Slide the mug away from the pages|Fold a little comic|Pack a story for the road|Protect the cover with a sleeve|Follow an idea across the panels|Count stories on an abacus|Sign the guestbook',
        'Post a feedback card|Peek at the next panel|Turn the story carousel|File a library loan|Open the conversation kit|Turn the comic right side up|Mend a folded page|Aim the reading lamp',
        'Move a peg on the radar|Open a proposal to comments|Adjust five review spokes|Trace a bottleneck|Spend one error token|Brace a weak bridge support|Rewind the incident strip|Align three openings',
        'Share a shift on the duty wheel|Test the last hinge|Inspect a port on the lockbox|Recheck the patched tile|Attach evidence to a control|Trace the next key|Climb the dependency ladder|Align two benchmarks',
        'Slide out a new version|Unfold the fallback handle|Give a claim a foundation|Check the token jar|Balance two options|Inspect the last latch|Try a model in one lane|Stop at a human checkpoint',
        'Test the repaired envelope|Review three output marks|Blind the comparison cards|Separate two incompatible combs|Fit a sleeve around the model|Trace the observation cycle|Adjust two confidence sliders|Stretch the bellows',
        'Trace a bead to its source|Turn over two similar records|Fill the empty field|Match two rows of entries|Shield a private record|Find the right key|File a record by its tab|Sample three different shapes',
        'Pass the talking piece|Reveal an idea together|Drop a private vote|Steady the speaker’s easel|Leave a request quietly|Make space for a chair|Select one request|Pass control of the decision',
        'Test a braced joint|Turn a case to fit|Reveal one prototype feature|Find the shape that fits|Move the lever within reach|Swap a block to make room|Engage the last gear|Test a patch on a swatch',
        'Turn a barrier into a ramp|Polish the trolley wheel|Roll a marble through the tube|Find the spare tile underneath|Support a model crossing|Unload a heavy stack|Trade a block for a wedge|Turn a stencil to fit',
        'Guide a marble into the bowl|Latch the chute|Feed a disk into the tray|Open a private hatch|Compare two pin lengths|Nest the spare stools|Fit an axle spacer|Open a drawer by its handle',
        'Reveal the centre of the ring|Tow a little trolley|Retire a temporary wedge|Pause the reel at the fold|Trace the snag in a cord|Check the carry case|Divert the odd block|Send a token off the loop',
        'Settle the metronome|Follow the focus ring|Return to the saved position|Choose a corner anchor|Quiet a tuning fork|Store a local preference|Open the stage wings|Filter shapes on the shelf',
        'Unhook a name badge|Coil a loose cable|Fold and fly a paper plane|Bring back the yo-yo|Spin a little wooden top|Gather three pencils|Retract the measuring tape|Fit the arch keystone',
        'Stop a clockwork beetle|Lift paper with a balloon|Slide a cloth under the block|Lift the suction tab'
    ];
    // Each digit selects the full-body drawing that grips the prop on that beat.
    const actions=new Map();
    function direct(action,sheet,order,numbers) {
        for(const n of numbers) actions.set(n,{action,sheet,order});
    }
    direct('mark','bookmark-','11122234',[1]);
    direct('inspect','reading~','11222331',[2]);
    direct('define','reading~','01123331',[7]);
    direct('mug','reading~','01223331',[10]);
    direct('write','motion-write-','23348657',[16]);
    direct('mend','reading~','11222331',[23]);
    direct('lamp','reading~','01122333',[24]);
    // Gestures with a center grip start at waist height. He turns his palm
    // towards the visitor, then either presents the model or brings it back.
    direct('offer','dialogue@','00555553',[3,12,20,29,43,49,63,74,80,87,110]);
    direct('offer','dialogue@','05555555',[5,17,26,41,52,61,67,78,102,112,118]);
    direct('offer','dialogue@','05555533',[36,64,72,77,90]);
    direct('cards','surprise~','44555667',[40,51,58]);
    direct('weigh','audit~','01022330',[45]);
    direct('tow','play~','22221111',[98]);
    direct('untangle','play~','11112222',[101]);
    direct('study','expression@','46666665',[14,32,60,84,94]);
    direct('study','expression@','56666664',[35,69,92,97,100]);
    direct('corner','dialogue@','00000333',[108]);
    direct('show','coach~','22333333',[4,11,18,27,37,44,50,59,66,75,83,89,103,111,117]);
    direct('show','coach~','23333332',[6,13,21,31,42,47,53,62,76,85,91,104,107,109]);
    direct('balance','play~','11233333',[8,22,56,65,73,82,88,93,120]);
    direct('hang','play~','11122221',[33,39,54,68,71,79,86,95,105]);
    direct('point','controls@','56666665',[15,25,38,55,81,99,106]);
    direct('stand','controls@','45555554',[9,19,30,46,70,96,119]);
    direct('stand','controls@','44555555',[28,34,48,57,121,123]);
    direct('badge','play~','11112222',[113]);
    direct('balloon','play~','11112222',[122]);
    direct('tab','play~','11122221',[124]);
    direct('coil','play~','11112221',[114]);
    direct('launch','play~','11122333',[115]);
    direct('throw','play~','11221122',[116]);
    const groups = ['Reading','Technology','AI','Data','Teamwork','Prototypes','Workshop','Navigation','Playtime'];
    const starts = [1,25,41,57,65,73,81,105,113];
    const list = Object.freeze(titles.join('|').split('|').map((title,i) => {
        const number=i+1, group=groups[starts.filter(start=>start<=number).length-1];
        // Face the near side of the prop. Avoid reversing directional keyboard
        // symbols, pen strokes and other gestures with a natural reading order.
        const mirror = [3,6,9,11,15,19,22,25,29,32,34,37,40,43,45,47,51,54,58,61,64,65,68,70,
            74,77,80,82,84,87,90,93,96,98,100,102,105,108,111,114,117,120,122].includes(number);
        return Object.freeze({id:'x'+String(number).padStart(3,'0'), number, title, group, role:actions.get(number).action,mirror});
    }));
    const lookup = new Map(list.map(scene=>[scene.id,scene]));
    const get = id => lookup.get(id);
    const allowed = id => lookup.has(id);
    function install(register,frames,clips) {
        for (const scene of list) {
            const {sheet,order}=actions.get(scene.number);
            const cells=Array.from(order,n=>frames.get(sheet+n));
            if (!cells.every(Boolean)) continue;
            const timing=scene.number>=113?[200,190,160,165,170,195,325,520]:
                sheet==='reading~'||scene.number===1||scene.number===16?[260,290,280,310,275,305,345,670]:
                [185,195,235,235,245,250,360,530];
            clips.set(scene.id,{cells,pack:scene.id,still:6,loop:-1,timing,mirror:scene.mirror});
        }
    }

    // Props sit in a 64 × 64 local frame. A warm outline, light rim and broad
    // surfaces keep the silhouettes legible at a 48 pixel character width.
    const ink='#302620', paper='#fff2ce', gold='#ffb735', teal='#128f84', blue='#4698db',
        red='#e65238', plum='#8f69c8', wood='#bd7436', dark='#155353', white='#fffef5';
    const pinchAt=slot=>slot===1?[63,84]:[58,66];
    function artwork(g,n,t,beat,slot) {
        g.lineJoin='round';
        g.lineCap='round';
        const x=Number((t*32).toFixed(2)), a=t*Math.PI*2, hop=Math.sin(t*Math.PI);
        const paint=(fill,stroke=ink,width=2.7)=>{
            if(fill){g.fillStyle=fill;g.fill();}
            if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke();}
        };
        const box=(x,y,w,h,c=paper,r=3)=>{g.beginPath();g.roundRect(x,y,w,h,r);paint(c);};
        const circle=(x,y,r,c=gold)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);paint(c);};
        const line=(c,w,...p)=>{g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);paint(null,c,w);};
        const wire=(...p)=>line(ink,3,...p);
        const tile=(c,...p)=>{g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();paint(c);};
        const turn=(x,y,r,draw)=>{g.save();g.translate(x,y);g.rotate(r);draw();g.restore();};
        const row=(m,draw)=>{for(let i=0;i<m;i++)draw(i);};
        const tick=(x,y)=>{line(dark,5,x-8,y,x-2,y+6,x+10,y-8);};
        const book=(x=10,y=15,w=42,h=40,c=teal)=>{
            box(x,y,w,h,c); box(x,y+h-8,w,8,paper,4); wire(x+7,y+3,x+7,y+h-8);
            line(paper,3,x+13,y+8,x+w-6,y+8);
        };
        const leaf=(x,y)=>{wire(x,y+4,x,y-8);circle(x-4,y-7,4,teal);circle(x+4,y-11,5,teal);};
        const strip=(x,y,w,c=blue)=>box(x,y,w,7,c,2);
        const panel=(x,y,c=teal)=>{box(x,y,22,22,c);circle(x+11,y+11,5,paper);};
        const dial=(x,y,r,c=teal)=>{circle(x,y,r,c);circle(x,y,r*.43,paper);};
        const cart=(x,y,c=teal)=>{box(x,y,29,12,c);circle(x+6,y+14,5,wood);circle(x+23,y+14,5,wood);};
        const drop=(x,y,d=22,c=gold)=>tile(c,x,y,x+d/2,y-d,x+d,y);
        const pocket=(x,y,w,c)=>{box(x,y,w,27,c);wire(x+2,y+3,x+w/2,y+15,x+w-2,y+3);};
        const tray=()=>{box(4,48,56,10,wood);line(gold,2,8,51,56,51);};
        const speech=(x,y)=>{box(x,y,25,16,white,7);wire(x+9,y+16,x+6,y+21,x+15,y+16);line(dark,3,x+6,y+8,x+19,y+8);};
        const wheel=(x,y,r,q,c=blue)=>{
            circle(x,y,r,c);
            turn(x,y,q,()=>row(4,i=>turn(0,0,i*Math.PI/2,()=>wire(0,0,r-2,0))));
            circle(x,y,4,paper);
        };
        switch(n) {
        // Book and story objects
        case 1:
            // Clip the loose end to the page edge the fingers are holding.
            // The strip remains visible once the cover is shut.
            {
                const [x,y,w]=[[92,107,21],[93,107,25],[94,107,29],[100,115,24],[102,115,27],
                    [104,115,30],[108,113,32],[115,102,35]][beat];
                const u=beat<3?12:beat<6?6:-2;
                tile(red,x,y,x+10,y,x+u+10,y+w,x+u+5,y+w-6,x+u,y+w);
                line(gold,2,x+3,y+3,x+7,y+3);
            }break;
        case 2:
            {
                const grip=beat<2?[83,127]:beat<5?[95,101]:[81,126];
                const cx=110+21*t,cy=113-6*hop;
                line(ink,9,...grip,cx,cy);line(wood,4,...grip,cx,cy);
                circle(cx,cy,17,teal);circle(cx,cy,13,'#d9f8f8');
                line(dark,4,cx-6,cy+4,cx+5,cy-3);line(white,3,cx-7,cy-4,cx-3,cy-7);
            }break;
        case 3:
            box(5,9,54,51,wood);panel(8,11,blue);panel(33,11,teal);panel(8,35,gold);panel(33,4+x,red);break;
        case 4:
            box(10,15,44,42,gold);circle(32,32,11,paper);strip(26,44,12,teal);
            box(10,15-10*t,44,41-34*t,blue);if(t<.6){wire(25,25,29,21,37,21,40,26,32,32);circle(32,38,2,white);}break;
        case 5:
            box(4,21,56,33,paper);circle(16,38,8,teal);box(41,30,14,17,blue);
            drop(23,24+.7*x,17,red);break;
        case 6:
            tile(wood,7,58,25,25,42,25,57,58);book(11,5+x*.28,42,35,red);strip(5,48,54,gold);break;
        case 7:
            turn(56,109-18*t,0,()=>{
                const s=.65+.35*t;g.scale(s,s);
                line(dark,3,0,8,12,26+18*t);
                box(-44,-19,45,36,white,7);
                line(teal,4,-34,-8,-11,-8);line(teal,4,-34,3,-19,3);
            });break;
        case 8:
            row(4,i=>{const k=7+i*(5+8*t);box(k,18+(i%2)*4,12,31,[teal,blue,red,gold][i]);});break;
        case 9:
            wire(9,57,27,44-28*t,53,57);
            turn(30,43-12*t,.6*(1-t),()=>book(-20,-19,40,28,blue));strip(6,50,52,wood);break;
        case 10:
            // The desk stays still while the mug slides clear of the pages.
            strip(7,170,80,wood);box(25,177,7,61,wood);strip(10,236,38,wood);
            turn(59-33*t,167,0,()=>{
                circle(-14,-13,8,paper);box(-13,-25,26,27,gold,5);
                strip(-14,-27,28,dark);line(white,3,-6,-17,-6,-8);
            });break;
        case 11:
            box(5+10*t,9,54-20*t,46,paper);row(2,i=>box(10+10*t+i*(22-11*t),15,19-10*t,34,i?blue:gold));wire(32,10,32,53);break;
        case 12:
            box(6,23,52,34,wood);book(14,4+14*t,36,31);box(6,31,52,28,gold);box(26,32,12,9,wood);break;
        case 13:
            book(4+14*t,13,36,38,red);box(33-10*t,10,25+10*t,46,paper);wire(40,18,50,18,50,40);break;
        case 14:
            row(3,i=>{box(4+19*i,20,18,28,i===Math.round(2*t)?gold:paper);});
            circle(13,33,5,blue);circle(30,31,5,teal);circle(35,36,3,teal);wire(47,31,50,28,53,31,51,37,48,39);break;
        case 15:
            box(4,10,56,43,wood);box(8,14,48,35,paper);
            wire(9,24,54,24);wire(9,39,54,39);
            row(2,i=>{circle(14+i*11,39,5,teal);circle(38+i*11,24,5,gold);});
            circle(14+13*t,24,5,teal);circle(34+16*t,39,5,red);break;
        case 16:
            // The writing hand and pencil are in the original full-body pose.
            // Let a short ink stroke follow that pencil across the open book.
            if(!beat){line(gold,3,105,123,112,123);break;}
            {
                const top=[0,130,130,133,133,133,133,133][beat];
                const points=[98,top+6,106,top-1,104,top+7,112,top+3,114,top+6,121,top+2];
                const path=points.slice(0,Math.min(12,2+beat*2));
                line(ink,5,...path);line(gold,2.8,...path);
            }break;
        case 17:
            box(6,29,52,29,blue);box(19,4+18*t,26,28,paper);strip(11,31,42,ink);box(6,37,52,20,teal);break;
        case 18:
            box(13,20-16*t,38,37,paper);leaf(32,39-17*t);pocket(5,31,54,gold);break;
        case 19:
            wire(32,25,32,54);strip(15,52,34,wood);
            row(3,i=>{const k=(a/3+i*Math.PI*2/3);panel(21+Math.cos(k)*16,15+Math.sin(k)*6,[blue,red,teal][i]);});break;
        case 20:
            book(4,10,29,42);box(34,4+x*.5,22,30,paper);wire(39,12+x*.5,51,12+x*.5);
            box(3,32,58,24,wood);wire(32,33,32,55);break;
        case 21:
            box(4,18,56,35,paper);book(8,20,23,31,red);speech(32,31-17*t);strip(6,44,52,teal);break;
        case 22:
            turn(32,32,Math.PI*(1-t),()=>{book(-18,-19,36,38,gold);drop(-6,4,16,teal);wire(2,4,2,9);});break;
        case 23:
            {
                // Unfold the dog-ear first. The patch then travels from
                // Amr's hand and presses down along the diagonal crease.
                const right=beat>=2&&beat<=4?159:151,top=beat>=2&&beat<=4?112:104;
                const d=23-17*Math.min(1,t*2);
                tile(paper,right-25,top+6,right,top,right-4,top+26,right-26,top+29);
                tile(gold,right-d,top+5,right,top,right-3,top+d);
                turn(right-52+39*t,top+4+11*t,.85,()=>box(-13,-5,26,10,teal));
            }break;
        case 24:
            {
                const px=154,py=126;
                line(ink,7,px,py,173,py-10,169,78,152-11*t,89);
                line(gold,3,px,py,173,py-10,169,78,152-11*t,89);
                turn(152-11*t,89,.13+.35*t,()=>{
                    tile('#ffc54780',-7,8,8,8,19,32,-18,32);
                    tile(gold,-13,8,-6,-6,6,-6,13,8);
                });circle(px,py,4,wood);
            }break;
        // Technology, AI and data
        case 25:
            dial(32,32,27,teal);circle(32,32,19,paper);wire(6,32,58,32);wire(32,6,32,58);circle(32,32,5,gold);
            circle(18+28*t,41-21*t,7,red);break;
        case 26:
            box(6,11,34,45);circle(22,29,10,blue);box(34,14,11+14*t,39,teal);speech(33,17-11*t);break;
        case 27:
            row(5,i=>turn(32,32,i*Math.PI*.4,()=>{wire(0,0,0,-23);circle(0,-[15,21,11+t*11,17,20][i],6,i===2?red:blue);}));
            circle(32,32,5,gold);break;
        case 28:
            line(ink,14,8,14,34,14,47,24,47,47,17,47,17,32,29,32);
            line(paper,8,8,14,34,14,47,24,47,47,17,47,17,32,29,32);
            circle(9+Math.min(38,68*t),14+Math.max(0,68*t-38),7,blue);break;
        case 29:
            box(12,4,40,56,paper);strip(13,29,17,gold);strip(46,29,6,gold);
            circle(23,16,7,teal);circle(23,47,7,teal);circle(38,16+x,7,teal);break;
        case 30:
            row(4,i=>box(7+13*i,28,9,i===2?13:26,wood));strip(4,22,56,teal);
            tile(gold,8+22*t,55,21+22*t,42,21+22*t,55);break;
        case 31:
            box(5,17,55,29,paper);circle(12,32,7,teal);box(25,26,12,12,blue);drop(41,38,14,red);
            strip(43-35*t,44,12,gold);break;
        case 32:
            row(3,i=>dial(15+17*i,32+(i-1)*(1-t)*16,11,paper));line(red,5,5,32,11+47*t,32);break;
        case 33:
            wheel(32,34,23,a/2,blue);circle(32+16*Math.cos(a/2),34+16*Math.sin(a/2),6,red);drop(25,15,14,gold);break;
        case 34:
            tile(paper,32,13,52,48,12,48);circle(32,13,9,blue);drop(4,54,17,teal);
            turn(46,43,.63*t,()=>box(-4,-6,15,15,red));break;
        case 35:
            dial(31,23,15,gold);box(5,22,54,34,blue);row(3,i=>box(10+16*i,32-(i===2?t*8:0),11,14,i===2?gold:paper));break;
        case 36:
            box(11,13,40,38,blue);wire(30,13,30,28,37,28,37,36,30,36,30,51);
            strip(6,9+40*t,51,gold);if(t>.7)tick(34,31);break;
        case 37:
            row(3,i=>turn(24,48,i*.41,()=>box(-9,-39,18,45,[teal,gold,paper][i])));
            dial(24,49,6,blue);line(red,4,24,49,8,42-x*.6);break;
        case 38:
            row(4,i=>box(5+i*14,22,12,20,i===Math.round(3*t)?gold:paper));
            turn(11+14*Math.round(3*t),20,0,()=>tile(teal,-7,-15,7,-15,0,3));break;
        case 39:
            wire(15,56,15,9,47,9,47,56);row(4,i=>strip(13,14+i*12,36,wood));circle(31,43-x,8,teal);break;
        case 40:
        case 51:
        case 58:
            {
                // Both comparison cards stay in their own hand as they turn.
                const [lx,ly,rx,ry]={
                    4:[58,104,140,110],5:[57,111,139,101],
                    6:[81,110,118,110],7:[65,108,125,108]
                }[slot];
                if(n===40) {
                    line(dark,3,lx,ly,rx,ry);
                    circle(lx,ly,6,teal);circle(rx,ry,6,gold);
                }else if(n===51) {
                    for(const [x,y] of [[lx,ly],[rx,ry]]) box(x-12,y-14+11*t,24,9+7*t,ink);
                }else{
                    circle(lx,ly,9,teal);
                    turn(rx,ry,t*Math.PI,()=>drop(-10,8,20,gold));
                }
            }break;
        case 41:
            box(19,25-20*t,26,32,paper);circle(32,38-20*t,7,red);box(12,25,40,29,blue);box(7,36,50,22,teal);break;
        case 42:
            box(9,23,46,33,blue);circle(32,40,9,paper);line(ink,9,19,24,19,23-15*t,45,23-15*t,45,24);line(gold,4,19,24,19,23-15*t,45,23-15*t,45,24);break;
        case 43:
            box(20,6,24,40);circle(32,20,7,blue);box(25-17*t,44,14+34*t,12,wood);break;
        case 44:
            box(11,14,42,44,paper,8);row(5,i=>circle(19+i%3*13,48-Math.floor(i/3)*13,6,teal));circle(45,10+25*t,6,blue);strip(8,19,48,gold);break;
        case 45:
            {
                // Use the scale and exchange gesture painted into Amr’s grip.
                const [lx,ly,rx,ry]=[[83,125,128,125],[78,125,126,125],[79,125,122,125],[41,125,84,122]][slot];
                circle(lx,ly-(slot===1?12:0),6,blue);
                box(rx-6,ry-6-(slot===2?11:0),12,12,plum);
            }break;
        case 46:
            box(4,17,56,34);wire(5,31,59,31);row(5,i=>box(7+11*i,26-(i===4?t*9:0),7,13,i===4?red:teal));break;
        case 47:
            box(5,32,54,22,paper);panel(8,20,blue);panel(34,5+15*t,plum);strip(5,42,54,wood);break;
        case 48:
            strip(4,42,55,wood);circle(12+23*t,34,8,blue);line(red,9,49,47,49,12);strip(40,9,18,red);break;
        case 49:
            pocket(6,20,52,blue);box(25,21,14,21,gold);circle(9+23*t,32,6,paper);break;
        case 50:
            box(5,18,54,30);row(3,i=>circle(16+i*16,33,6,i===2?gold:blue));circle(16+x,33,10,null);wire(22+x,42,28+x,53);break;
        case 52:
            box(6,30,52,28,blue);row(3,i=>box(13+i*14,19-12*t,9,21,plum));strip(5,32,54,teal);break;
        case 53:
            box(15,14,34,37,blue);circle(32,32,9,paper);row(2,i=>box(4+i*44,6+10*t,12,43,wood));strip(6,50,52,gold);break;
        case 54:
            dial(32,32,22,paper);row(4,i=>turn(32,32,i*Math.PI/2,()=>box(-7,-28,14,14,[gold,teal,red,blue][i])));
            turn(32,32,a,()=>tile(ink,-5,3,0,-14,5,3));break;
        case 55:
            box(8,8,48,48,paper);wire(10,36,54,36);wire(28,10,28,54);circle(16+x,36,7,teal);circle(28,16+7*t,6,red);break;
        case 56:
            row(4,i=>{const k=17-7*t+i*(7+3*t);line(ink,4,k,48,k+4,15,k+8,48);});
            box(11-7*t,13,9,38,blue);box(43+7*t,13,9,38,gold);break;
        case 57:
            line(ink,15,10,48,10,18,52,18,52,48);line(paper,9,10,48,10,18,52,18,52,48);
            circle(52-42*Math.min(1,Math.max(0,2*t-.5)),18+Math.max(0,Math.abs(t-.5)-.25)*120,7,blue);break;
        case 59:
            box(7,17,50,39,paper);box(19,25,26,23,dark);box(21,4+x*.72,22,19,teal);break;
        case 60:
            box(5,11,54,42,wood);row(5,i=>circle(16+i%3*16,i<3?23:41,7,paper));circle(48,9+x,7,gold);break;
        case 61:
            box(4,15,56,35,white);row(2,i=>circle(15+i*15,30,6,blue));drop(39,41,17,teal);
            box(6,14,5+27*t,38,dark);break;
        case 62:
            box(25,11,33,43,wood);circle(41,32,6,ink);wire(41,32,41,44);
            line(gold,6,11+10*t,32,30+11*t,32);dial(12+10*t,32,9,gold);break;
        case 63:
            box(5,23,54,33,wood);row(3,i=>box(9+i*16,16-(i===1?11*(1-t):0),14,28,[paper,gold,blue][i]));
            box(6,31,52,23,teal);strip(22,37,20,paper);break;
        case 64:
            box(4,32,56,24,paper);circle(15,44,7,blue);drop(23,52,17,gold);box(43,6+30*t,14,15,teal);break;
        // Team and prototype demonstrations
        case 65:
            row(2,i=>{wire(15+34*i,38,15+34*i,54);strip(5+34*i,36,20,wood);});
            circle(15+34*t,26-14*hop,10,gold);break;
        case 66:
            box(13,11,38,40);circle(32,27,10,gold);strip(26,38,12,blue);
            tile(teal,4,53,32,7+39*t,60,53);break;
        case 67:
            box(8,23,48,33,teal);strip(14,28,36,ink);circle(32,10+23*t,8,gold);box(8,35,48,21,blue);break;
        case 68:
            wire(8,57,32,7,55,57);box(9,13,46,30,paper);line(teal,4,16,34,23,25,30,30,44,19);
            wheel(46,43,10,a*.3,gold);break;
        case 69:
            box(7,7,49,48,dark);line(white,4,19,17,24,22,34,24,45,17);
            box(15,14+17*t,33,22,gold);box(9,38,46,19,wood);break;
        case 70:
            turn(21+21*t,40,0,()=>{wire(-10,15,-10,-27,5,-27);wire(9,1,9,15);strip(-13,-5,26,teal);});break;
        case 71:
            row(3,i=>box(6+i*18,18-(i===1?13*t:0),16,32,[blue,gold,teal][i]));strip(5,44,54,wood);break;
        case 72:
            box(9,19,46,37,paper);turn(32,36,Math.PI*t,()=>{circle(0,0,15,blue);line(white,5,0,-10,0,2);});
            line(wood,5,7,22-14*t,57,22-14*t);break;
        case 73:
            line(ink,12,13,10,13,49,55,49);line(teal,8,13,10,13,49,55,49);
            tile(gold,18,43,18,36-18*t,24+18*t,43);break;
        case 74:
            turn(32,28,(1-t)*1.57,()=>{box(-10,-21,20,10,wood);box(-20,-13,40,29,blue);strip(-6,-3,12,gold);});
            strip(7,48,50,wood);break;
        case 75:
            box(5,13,54,40,paper);wheel(31,33,14,a/2);box(7,14,48-36*t,38,teal);break;
        case 76:
            box(6,22,52,34,wood);drop(18,52,28,ink);drop(21,27+22*t,22,teal);break;
        case 77:
            box(7,29,50,23,paper);row(2,i=>circle(15+i*33,40,5,dark));wire(48-x,40,38-x*.8,16);
            circle(38-x*.8,16,8,red);break;
        case 78:
            box(6,31,52,24,wood);box(12,24-18*t,19,19,red);box(34,24,19,19,gold);
            box(11,43-18*t,20,12,teal);break;
        case 79:
            wheel(15,26,12,a);wheel(31,42,12,-a);wheel(49,15+11*t,11,a,red);break;
        case 80:
            box(8,8,47,49,dark);box(14,12+10*t,32,25,paper);tile(gold,34,12+10*t,46,12+10*t,46,24+10*t);break;

        // Freestanding mechanical toys and puzzles, on the display bench
        case 81:
            turn(41,53,-1.04*t,()=>box(-4,-40,8,40,gold));cart(4,35-6*t);strip(4,54,55,wood);break;
        case 82:
            cart(15,20,red);wheel(24,40,14,a*.36,wood);
            turn(24+18*t,31-9*hop,.6,()=>box(-11,-9,22,18,teal));break;
        case 83:
            box(4,22,54,21,paper,9);wire(13,43,13,55);wire(47,43,47,55);circle(15+x,32,8,teal);break;
        case 84:
            box(5,4,54,55,wood);row(3,i=>box(9+i%2*24,8+Math.floor(i/2)*24,21,21,[blue,gold,paper][i]));
            box(12+21*t,36-5*t,21,21,teal);break;
        case 85:
            box(4,35,13,22,wood);box(47,35,13,22,wood);drop(19,56,25,gold);
            strip(4,29,56,teal);cart(6+21*t,9);break;
        case 86:
            tray();box(6,31,17,17,gold);box(24,31,17,17,teal);box(16+26*t,14+17*t-8*hop,17,17,red);break;
        case 87:
            cart(5,35);box(8+32*t,19+19*t-15*hop,16,16,gold);drop(41-32*t,54-19*t,17,red);break;
        case 88:
            box(4,27,56,27,wood);box(10,33,15,15,teal);circle(45,40,9,paper);
            turn(32,20,.4*(1-t),()=>strip(-23,-4,46,blue));circle(14+31*t,11,7,gold);break;
        case 89:
            line(wood,8,32,7,32,29,11,47);line(wood,8,32,29,53,47);box(37,45,23,12,teal);
            circle(32+18*Math.max(0,2*t-1),10+33*t,7,gold);break;
        case 90:
            line(ink,10,7,12,30,45,55,45);line(wood,6,7,12,30,45,55,45);
            box(35,27,15,15,teal);box(50,36-17*t,8,22,red);break;
        case 91:
            wheel(24,26,19,a*.45,teal);tray();circle(35+15*t,21+21*t,7,gold);break;
        case 92:
            box(6,13,52,42,wood);circle(39,33,10,gold);box(8,14,48-32*t,40,teal);strip(11,27,11,blue);break;
        case 93:
            box(8,36,48,20,teal);box(14,7,13,45,wood);box(37,12+17*t,12,22,gold);break;
        case 94:
            row(3,i=>{const k=4+i*(19-16*t),q=25-i*5*t;wire(k+2,q,k+1,57-i*5*t);wire(k+14,q,k+15,57-i*5*t);strip(k,q,16,[wood,teal,gold][i]);});break;
        case 95:
            strip(5,46,54,wood);cart(18,20);dial(25,37,10,blue);circle(11+14*t,12+25*t,6,gold);break;
        case 96:
            box(5,13,50,40,wood);box(11+7*t,22+10*t,41,25,teal);strip(21+7*t,30+10*t,20,paper);break;
        case 97:
            dial(32,27,22,gold);circle(32,27,8,teal);tray();box(8+25*t,15+19*t,24,23,blue);break;
        case 98:
            {
                const [px,py]=pinchAt(slot);
                line(ink,6,px,py,35+13*t,228);
                line(red,3.2,px,py,35+13*t,228);
                cart(7+13*t,228);
            }break;
        case 99:
            strip(5,22,54,wood);box(6,29,9,26,wood);box(48,29,9,26,wood);
            drop(30-19*t,53,23,gold);if(t>.5)wire(41,34,44,34,44,41);break;
        case 100:
            wheel(20,32,16,Math.min(2*t,1)*2);line(teal,6,33,34,38+8*t,34,44+8*t,25,57,34);box(49,35,9,16,red);break;
        case 101:
            {
                const [px,py]=pinchAt(slot);
                const cx=26+12*t,cy=167-29*t;
                line(wood,5,27,228,cx,cy,cx-13,cy-21,cx+7,cy-24,cx,cy,px,py);
                circle(cx,cy,13,null);cart(11,228,blue);
            }break;
        case 102:
            box(18,9,28,18,gold);box(6,19,52,36,teal);wire(7,33,56,33);box(25,15+12*t,14,14,paper);break;
        case 103:
            wheel(20,22,16,a*.45,wood);circle(18,46,9,blue);
            box(33+8*t,13+25*t,16,16,red);strip(38,54,22,wood);break;
        case 104:
            dial(25,30,20,wood);line(wood,9,30,47,53,47);
            circle(25+24*t,14+32*t,7,gold);box(44,34,14,19,teal);break;
        // Reader controls and desk toys
        case 105:
            tile(wood,7,56,23,14,41,14,57,56);
            turn(32,46,Math.sin(a*1.5)*(1-t),()=>{wire(0,0,0,-39);box(-5,-31,10,13,gold);});break;
        case 106:
            row(3,i=>box(6+i*18,25,15,19,paper));box(5+36*t,24,17,21,blue);
            wire(10+36*t,30,17+36*t,34,10+36*t,39);break;
        case 107:
            box(7,34,50,20,wood);line(red,4,10,45,14,15,24,15,39,31);
            circle(39-21*t,21+19*t,7,gold);box(7,5+20*t,50,12,teal);break;
        case 108:
            box(7,8,50,48,paper);row(4,i=>circle(14+i%2*36,15+Math.floor(i/2)*34,7,wood));
            // The whole actor faces left after mirroring, including this map.
            circle(14+36*t,49-5*hop,9,teal);break;
        case 109:
            line(ink,8,19,8,19,33,45,33,45,8);line(ink,7,32,34,32,56);
            box(12,35-23*t,40,21,teal);break;
        case 110:
            box(8,24,48,33,wood);panel(20,5+18*t,teal);box(10,34,44,20,paper);strip(25,41,13,gold);break;
        case 111:
            box(4,12,56,42,teal);circle(32,33,12,gold);box(5,13,26-18*t,40,red);box(32+18*t,13,26-18*t,40,red);break;
        case 112:
            tray();circle(12,36,8,teal);box(42,29,15,15,blue);drop(22,45,20,gold);
            box(6+14*t,10+11*t,24,26,null);break;
        case 113:
            {
                // Pull the lanyard off the hook, then lift the card.
                const [px,py]=pinchAt(slot);
                wire(11,240,11,103,29,103,29,111);strip(4,237,29,wood);
                const k=31+24*t,q=138-20*t;
                line(ink,6,px,py,28+30*t,103-28*hop,k,q,px,py);
                line(teal,3,px,py,28+30*t,103-28*hop,k,q,px,py);
                box(k-17,q-2,34,26);circle(k,q+10,7,red);
            }break;
        case 114:
            {
                // Start with one loose end, then take up the slack into a coil.
                const points=[0,0];
                for(let k=0;k<=28;k++){
                    const u=k/28,theta=u*t*4*Math.PI-Math.PI/2,r=13+6*u;
                    points.push((1-t)*15*Math.sin(u*Math.PI*2)+r*Math.cos(theta)*t,
                        8+u*64*(1-t)+(20+r*Math.sin(theta))*t);
                }
                line(ink,7,...points);line(teal,3.7,...points);
                const [endX,endY]=points.slice(-2);
                box(endX-5,endY-3,11,13,gold);wire(endX,endY+10,endX,endY+15);
            }break;
        case 115:
            {
                // The nose turns out of the page, clears the fingers and
                // arcs back onto the palm in a single, short flight.
                const [cx,cy,r]=[[38,102,0],[38,101,-.15],[38,96,-.3],[39,68,-.45],[27,31,-.16],
                    [30,46,.35],[30,80,-.1],[30,81,0]][beat];
                turn(cx,cy,r,()=>{
                    if(!beat){box(-22,-21,44,42,paper);wire(-18,1,18,1);return;}
                    if(beat===1){tile(paper,-22,-21,20,-21,20,21,-22,21);tile(blue,-22,0,20,-21,20,21);return;}
                    tile(blue,20,-15,-21,0,17,15,11,1);tile(paper,20,-15,-21,0,11,1);wire(11,1,6,10,-1,3);
                });
            }break;
        case 116:
            {
                const drop=[24,35,61,90,78,55,32,23][beat];
                wire(0,0,0,drop);dial(0,drop,16,red);
                turn(0,drop,a,()=>line(white,3,8,0,11,0));
            }break;
        case 117:
            tray();turn(32,32,.4*(1-t)*Math.sin(a),()=>{
                tile(gold,-21,-9,21,-9,0,15);box(-5,-24,10,15,wood);strip(-23,-12,46,teal);
                line(red,4,13*Math.cos(a),-3,0,12);
            });break;
        case 118:
            row(3,i=>turn(32,39,(i-1)*(.92-.65*t),()=>box(-4,-34,8,36,[teal,red,gold][i])));
            box(14,31,36,25,blue);break;
        case 119:
            strip(17,33,38-x*.83,gold);dial(18,33,15,teal);box(51-x*.63,26,9,20,wood);break;
        case 120:
            row(2,i=>{const k=6+37*i;box(k,35,15,22,wood);box(k,19,15,16,wood);});
            tile(gold,19,4+15*t,45,4+15*t,41,22+15*t,23,22+15*t);break;
        case 121:
            tray();turn(19+18*t,35,.1*Math.sin(a),()=>{
                wire(0,-21,0,-9);strip(-8,-26,16,gold);circle(12,1,7,ink);circle(-2,0,13,teal);wire(-2,-12,-2,12);
            });break;
        case 122:
            {
                const [px,py]=pinchAt(slot);
                const y=57-30*t, q=169-53*t;
                wire(33,y+22,px,py,30,q);
                circle(33,y,22,red);tile(red,28,y+27,33,y+19,39,y+27);
                line(white,4,21,y-5,25,y-11);
                turn(30,q,.4-.53*t,()=>{box(-18,-4,36,27,paper);line(teal,3,-10,5,10,5,-10,13);});
            }break;
        case 123:
            tray();strip(6+14*t,40,38,teal);box(20,17,24,23,gold);break;
        case 124:
            {
                const [px,py]=pinchAt(slot);
                const h=162-30*t;
                box(21,174,7,65,wood);strip(9,236,30,wood);
                strip(12,167,55,wood);dial(39,151,14,teal);
                wire(px,py,39,h-30);
                turn(39,h,-.42*t,()=>{box(-5,-32,10,22,wood);tile(red,-22,4,-7,-10,7,-10,22,4);});
            }break;
        }
    }
    // Positions are measured on registered 192 × 256 cells. Artwork lives
    // on its own canvas, inside the same mirroring transform as the body.
    // The little plates account for the different bottoms of each model.
    const bottoms=[
        0,0,60,57,54,58,0,53,57,0,55,59,56,48,53,0,57,58,59,56,53,53,0,0,
        59,56,56,55,60,55,51,59,57,54,56,54,55,42,56,53,58,56,56,58,55,51,54,49,
        47,53,52,58,57,60,56,51,55,43,56,53,52,54,54,56,54,53,56,57,57,55,54,56,
        55,55,53,56,52,55,54,57,61,54,55,59,57,58,54,54,57,50,58,55,56,58,54,57,
        58,54,55,51,50,55,58,53,56,45,54,56,56,57,54,58,57,0,0,0,58,56,48,57,
        58,59,58,58
    ];
    function mount(g,scene,beat) {
        const {number:n,role}=scene;
        const slot=Number(actions.get(n).order[beat]);
        // A preview of the shelf filter holds at the selected shape once
        // the fifth beat is reached. No claim that an actual filter changed.
        const t=n===112?[0,.18,.5,.83,1,1,1,1][beat]:[0,.04,.17,.39,.64,.85,1,1][beat];
        g.lineCap='round';g.lineJoin='round';
        const stroke=(color,width,...points)=>{
            g.beginPath();
            for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
            g.strokeStyle=color;g.lineWidth=width;g.stroke();
        };
        const rail=(...points)=>{stroke(ink,6,...points);stroke(wood,3,...points);};
        const tray=(cx,y,w)=>{
            rail(cx-w/2,y,cx+w/2,y);
            stroke(gold,1.8,cx-w/2+3,y-1,cx+w/2-3,y-1);
        };
        const model=(x,y,s)=>{
            g.save();g.translate(x,y);g.scale(s,s);
            artwork(g,n,t,beat,slot);g.restore();
        };
        const setDown=(cx,y,s)=>{
            tray(cx,y,64*s);
            model(cx-32*s,y-1-bottoms[n-1]*s,s);
        };
        const pinch=pinchAt(slot);
        switch(role) {
        case 'show':
            // The raised forefinger turns over into a supporting palm.
            setDown(slot===2?28:30,slot===2?84:96,slot===2 ? .72 : .81);
            break;
        case 'study':
            setDown(96,140,.81);break;
        case 'corner':
            setDown(96,140,1);break;
        case 'offer':
            if(slot===5) setDown(36,117,.91);
            else setDown(96,139,.88);
            break;
        case 'balance':
            if(slot===3) {
                // A sling spreads across the two open hands.
                stroke(ink,3,24,99,62,146,130,146,166,99);
                setDown(96,145,1);
            } else {
                stroke(ink,3,...pinch,13,148,68,148,...pinch);
                setDown(41,147,.82);
            }
            break;
        case 'hang': {
            // The lift, return and the hanging object share the same pinch.
            const [x,y]=pinch;
            stroke(ink,3,x,y,x-42,y+72,x+9,y+72,x,y);
            setDown(x-17,y+72,.81);
            break;
        }
        case 'coil':
        case 'throw':
            g.translate(...pinch);artwork(g,n,t,beat,slot);break;
        case 'point':
        case 'stand': {
            // The stylus extends from the actual blue pen tip to the moving
            // target, including individual keys and the red abacus bead.
            const upright=role==='point';
            const x=upright?4:2,s=upright ? .94 : .86;
            const y=upright?37:219-bottoms[n-1]*s;
            if(upright) {
                rail(11,95,11,243);rail(6,243,36,243);
                g.fillStyle='#f9efdb';g.strokeStyle=ink;g.lineWidth=2.5;
                g.beginPath();g.roundRect(x,y,64*s,64*s,5);g.fill();g.stroke();
            } else {
                rail(28,220,28,243);rail(12,243,41,243);tray(29,220,48);
            }
            model(x,y,s);
            if(upright && slot===5) break;
            const tip={4:[69,191],5:[19,171],6:[4,106]}[slot];
            const target={
                9:[32,25-12*t],15:[34+16*t,39],19:[32+16*Math.cos(t*2.095),22],
                25:[18+28*t,41-21*t],28:[9+Math.min(38,68*t),14+Math.max(0,68*t-38)],
                30:[19+22*t,49],34:[45,43],38:[11+14*Math.round(3*t),22],
                46:[54,33-9*t],48:[12+23*t,34],55:[16+32*t,36],
                57:[52-42*Math.min(1,Math.max(0,2*t-.5)),18+Math.max(0,Math.abs(t-.5)-.25)*120],
                70:[11+21*t,14],81:[41-39*Math.sin(1.04*t),53-39*Math.cos(1.04*t)],
                96:[31+7*t,33+10*t],99:[41-19*t,31],106:[13+36*t,33],119:[55-20*t,36],121:[19+18*t,12],123:[10+14*t,43]
            }[n];
            const tx=x+target[0]*s,ty=y+target[1]*s;
            stroke(ink,4,...tip,tx,ty);stroke('#9dd0ee',2,...tip,tx,ty);
            break;
        }
        default:
            artwork(g,n,t,beat,slot);
        }
    }
    // Reduced motion and thumbnails share the same finished illustration.
    const layers=new WeakMap();
    function clear(sprite) {
        const layer=layers.get(sprite);
        if (!layer) return;
        layer.remove();
        layers.delete(sprite);
    }
    function draw(sprite,clip,index,pose,still) {
        const scene=get(pose);
        if (!scene || !still && scene.id!==clip?.pack) return clear(sprite);
        const beat=still?6:index || 0;
        let layer=layers.get(sprite);
        if (!layer) {
            layer=document.createElement('canvas');
            layer.width=192;layer.height=256;
            layer.setAttribute('aria-hidden','true');
            layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4';
            sprite.appendChild(layer);
            layers.set(sprite,layer);
        }
        const g=layer.getContext('2d');
        if (!g) return clear(sprite);
        layer.dataset.pack=pose;
        layer.dataset.beat=beat;
        g.clearRect(0,0,192,256);
        g.save();
        mount(g,scene,beat);
        g.restore();
    }
    function thumbnail(sprite,id) {
        if (!allowed(id)) return;
        sprite.style.position='relative';
        if (get(id).mirror) sprite.style.scale='-1 1';
        draw(sprite,null,6,id,true);
    }
    window.AmrPacks=Object.freeze({list,get,allowed,install,draw,clear,thumbnail});
})();
