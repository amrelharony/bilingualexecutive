/* The book's 124 illustrated miniatures. Reuse Amr's registered speaking,
   reading and teaching poses, then paint each moving prop on the same beat.
   The drawings are local vector sprites. No events, tracking or tool calls. */
(() => {
    'use strict';
    // Each line is one chapter of eight. Letters select the physical pose:
    // r reads, p presents on a palm, d demonstrates, b points at a bench.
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
    const gestures = [
        'rrdpdprp','brpdpdbr','dpbdpprr','pdpbdbpd','bbddpbbd','dpdpdbpb','dpddpdpp',
        'pdpddpdd','bpdbbbbd','dbppdbpd','bbbbbbbb','bbbbbbbb','bbbbbbbb','bdpdpdpd','pdpdpdbb','bdbd'
    ].join('');
    const roles = {
        r:['coach~','44555666'], p:['coach~','01233333'], d:['dialogue@','04555555'], b:['controls@','44555555']
    };
    const groups = ['Reading','Technology','AI','Data','Teamwork','Prototypes','Workshop','Navigation','Playtime'];
    const starts = [1,25,41,57,65,73,81,105,113];
    const list = Object.freeze(titles.join('|').split('|').map((title,i) => {
        const number=i+1, group=groups[starts.filter(start=>start<=number).length-1];
        // Face the near side of the prop. Avoid reversing directional keyboard
        // symbols, pen strokes and other gestures with a natural reading order.
        const mirror = [3,6,9,11,15,19,22,25,29,32,34,37,40,43,45,47,51,54,58,61,64,65,68,70,
            74,77,80,82,84,87,90,93,96,98,100,102,105,108,111,114,117,120,122].includes(number);
        return Object.freeze({id:'x'+String(number).padStart(3,'0'), number, title, group, role:gestures[i],mirror});
    }));
    const lookup = new Map(list.map(scene=>[scene.id,scene]));
    const get = id => lookup.get(id);
    const allowed = id => lookup.has(id);
    function install(register,frames,clips) {
        for (const scene of list) {
            const [sheet,order]=roles[scene.role];
            const cells=Array.from(order,n=>frames.get(sheet+n));
            if (!cells.every(Boolean)) continue;
            // Let the pen come to rest after the miniature settles. Toys use
            // shorter throws than the deliberate inspection of a page.
            if (scene.role==='b') cells[7]=cells[0];
            if (scene.number===116) cells[0]=cells[1]=cells[2];
            const timing=scene.number>=113?[205,190,150,135,140,170,320,560]:
                scene.role==='r'?[270,280,280,310,270,300,340,700]:[190,205,225,230,235,245,315,640];
            clips.set(scene.id,{cells,pack:scene.id,still:6,loop:-1,timing,mirror:scene.mirror});
        }
    }

    // Props sit in a 64 × 64 local frame. A warm outline, light rim and broad
    // surfaces keep the silhouettes legible at a 48 pixel character width.
    const ink='#302620', paper='#fff2ce', gold='#ffb735', teal='#128f84', blue='#4698db',
        red='#e65238', plum='#8f69c8', wood='#bd7436', dark='#155353', white='#fffef5';
    function artwork(g,n,t) {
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
            book();tile(red,31,4+12*t,43,4+12*t,43,29+x*.7,37,24+x*.7,31,29+x*.7);break;
        case 2:
            book(6,14,48,43,blue);wire(30+x*.4,30,42+x*.4,48);circle(20+x*.4,21,13,paper);
            line(teal,4,17+x*.4,22,23+x*.4,18);break;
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
            box(5,19,54,36,teal);box(8,14,24,36);box(32,14,24,36);wire(13,24,26,24,26,28);
            speech(33,24-16*t);break;
        case 8:
            row(4,i=>{const k=7+i*(5+8*t);box(k,18+(i%2)*4,12,31,[teal,blue,red,gold][i]);});break;
        case 9:
            wire(9,57,27,44-28*t,53,57);
            turn(30,43-12*t,.6*(1-t),()=>book(-20,-19,40,28,blue));strip(6,50,52,wood);break;
        case 10:
            book(4,23,30,34);circle(43+10*t,36,7,paper);box(23+14*t,21,17,25,gold);strip(22+14*t,19,19,ink);break;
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
            box(4,18,56,29,wood);box(8,22,48,21,paper);wire(9,32,54,32);
            row(5,i=>circle(13+i*8+(i===4?8*t:0),32,4,i===4?red:teal));break;
        case 16:
            box(5,20,54,35,white);wire(32,21,32,54);line(teal,3,10,30,22,30,14,38,21,39,26,35,34+x*.45,36);
            line(ink,6,30+x*.5,35,45+x*.42,10);break;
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
            book(8,13,45,43,blue);tile(paper,35,13,53,13,53,31);
            turn(42,15+9*t,.73,()=>box(-11,-4,22,9,gold));break;
        case 24:
            book(6,32,37,27);wire(53,55,53,16,29-8*t,12);
            turn(29-8*t,16,.5-t,()=>tile(gold,-11,7,-4,-5,4,-5,11,7));break;
        // Technology, AI and data
        case 25:
            dial(32,32,27,teal);circle(32,32,18,paper);wire(5,32,59,32);wire(32,5,32,59);circle(32,32,7,gold);circle(39+11*t,26-7*t,6,red);break;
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
            drop(4+40*t,20,14,teal);break;
        case 39:
            wire(15,56,15,9,47,9,47,56);row(4,i=>strip(13,14+i*12,36,wood));circle(31,43-x,8,teal);break;
        case 40:
            row(4,i=>{box(6+12*i,14,10,17,blue);box(13+12*i-7*t,30,10,19,plum);});
            strip(5,9,50,blue);strip(12-7*t,46,50,plum);break;
        case 41:
            box(19,25-20*t,26,32,paper);circle(32,38-20*t,7,red);box(12,25,40,29,blue);box(7,36,50,22,teal);break;
        case 42:
            box(9,23,46,33,blue);circle(32,40,9,paper);line(ink,9,19,24,19,23-15*t,45,23-15*t,45,24);line(gold,4,19,24,19,23-15*t,45,23-15*t,45,24);break;
        case 43:
            box(20,6,24,40);circle(32,20,7,blue);box(25-17*t,44,14+34*t,12,wood);break;
        case 44:
            box(11,14,42,44,paper,8);row(5,i=>circle(19+i%3*13,48-Math.floor(i/3)*13,6,teal));circle(45,10+25*t,6,blue);strip(8,19,48,gold);break;
        case 45:
            drop(21,55,22,wood);turn(32,31,.45-.5*t,()=>{strip(-25,-4,50,gold);box(-24,-17,19,13,blue);box(10,-22,12,18,plum);});break;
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
        case 51:
            box(4,13,56,39);box(8,18,21,30,blue);box(35,18,21,30,plum);wire(32,13,32,52);
            row(2,i=>circle(18+i*27,27,6,paper));box(7,6+14*t,50,14,ink);break;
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
        case 58:
            panel(5,21);panel(36,21);if(t>.35)turn(47,32,Math.PI*(1-t),()=>drop(-9,8,18,gold));break;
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
            cart(5,35);box(8,19,16,16,gold);drop(41-18*t,50-15*t-20*hop,17,red);break;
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
            row(3,i=>{const k=7+i*(16-14*t),q=18+i*7;wire(k+3,q,k+3,q+19,k+14,q+19,k+14,q);strip(k,q,18,[wood,teal,gold][i]);});break;
        case 95:
            strip(5,46,54,wood);cart(18,20);dial(25,37,10,blue);circle(11+14*t,12+25*t,6,gold);break;
        case 96:
            box(5,13,50,40,wood);box(11+7*t,22+10*t,41,25,teal);strip(21+7*t,30+10*t,20,paper);break;
        case 97:
            dial(32,27,22,gold);circle(32,27,8,teal);tray();box(8+25*t,15+19*t,24,23,blue);break;
        case 98:
            wire(10,15,10,54);wire(55,15,55,54);cart(7+18*t,29);
            line(red,4,4,24,17,20,10,27,17,30,7+18*t,35);break;
        case 99:
            strip(5,22,54,wood);box(6,29,9,26,wood);box(48,29,9,26,wood);
            drop(30-19*t,53,23,gold);if(t>.5)wire(41,34,44,34,44,41);break;
        case 100:
            wheel(20,32,16,Math.min(2*t,1)*2);line(teal,6,33,34,38+8*t,34,44+8*t,25,57,34);box(49,35,9,16,red);break;
        case 101:
            cart(30,31,blue);line(wood,5,5,15,13,39,19,32,14,22,27,24,32,38);
            circle(32-18*t,38-17*t,8,null);break;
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
            circle(30+19*t,30+18*t,9,teal);break;
        case 109:
            line(ink,8,19,8,19,33,45,33,45,8);line(ink,7,32,34,32,53);
            box(12,35-23*t,40,21,teal);break;
        case 110:
            box(8,24,48,33,wood);panel(20,5+18*t,teal);box(10,34,44,20,paper);strip(25,41,13,gold);break;
        case 111:
            box(4,12,56,42,teal);circle(32,33,12,gold);box(5,13,26-18*t,40,red);box(32+18*t,13,26-18*t,40,red);break;
        case 112:
            tray();circle(12,36,8,teal);box(42,29,15,15,blue);drop(22,45,20,gold);
            box(6+14*t,10+11*t,24,26,null);break;
        case 113:
            wire(9,55,9,12,22,12,22,21);
            turn(21+18*t,16+4*t-9*hop,.2*hop,()=>{line(teal,4,0,0,-7,6,0,22,7,6,0,0);box(-13,19,26,19);circle(0,27,5,red);});break;
        case 114:
            turn(31,31,a*.34,()=>{circle(0,0,20,null);circle(0,0,12,null);line(teal,4,19,0,24,13,14,16);});
            box(23,7+5*t,14,12,gold);break;
        case 115:
            turn(24+18*t,40-20*t-5*hop,-.5*t,()=>{
                tile(blue,-19,-11,18,0,-16,13,-11,1);tile(paper,-19,-11,18,0,-11,1);wire(-11,1,-8,9,2,3);
            });break;
        case 116:
            wire(32,5,32,20+23*hop);dial(32,22+23*hop,14,red);
            turn(32,22+23*hop,a,()=>line(white,3,7,0,10,0));break;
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
            circle(31,21-4*t,15,red);tile(red,25,42-4*t,31,36-4*t,37,42-4*t);
            turn(37+7*t,54-17*t,t,()=>box(-8,-5,16,10,paper));break;
        case 123:
            tray();strip(6+14*t,40,38,teal);box(20,17,24,23,gold);break;
        case 124:
            dial(31,45,13,teal);turn(31,34,-.42*t,()=>{box(-5,-23,10,22,wood);tile(red,-22,4,-7,-10,7,-10,22,4);});break;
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
        if (scene.role==='b') {
            // The presenter points down at a separate, grounded workbench.
            g.lineJoin='round';g.lineCap='round';
            for (const y of [225,245]) {
                // A narrower foot keeps a clear gap to both loafers as the
                // pen moves from its resting position to the display.
                g.beginPath();g.moveTo(y===245?12:6,y);g.lineTo(y===245?43:48,y);
                g.strokeStyle=ink;g.lineWidth=7;g.stroke();
                g.strokeStyle=wood;g.lineWidth=3;g.stroke();
            }
            g.fillStyle=wood;g.fillRect(23,227,8,16);
            g.translate(1,172);g.scale(.84,.84);
        } else if (scene.number===116) {
            g.translate(15,123);g.scale(.88,.88);
        } else if (scene.role==='d') {
            g.translate(5,63);g.scale(.91,.91);
        } else {
            g.translate(2,scene.role==='r'?32:39);g.scale(.9,.9);
        }
        artwork(g,scene.number,[0,.04,.13,.32,.59,.85,1,1][beat]);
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
