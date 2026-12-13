/* Seven exposures per story. Contacts are authored in half-size Book coordinates.
   The player's clock owns loading, interruption, mirroring and reduced motion. */
(() => {
    'use strict';
    const catalog = {};
    const layers = new WeakMap();
    const scenes = [
        ['reviewer','AI Reviewer','quiz-review','0012120'],
        ['dino','Dinosaur Priorities','catch-papers','0002223'],
        ['rabbit','Deadline Rabbit Rush','listen','0012233'],
        ['octopus','Octopus Overload','catch-papers','0000223'],
        ['ahwa','Ahwa Debrief','tea','0012233'],
        ['escape','Sticky Escape','catch-papers','0112223'],
        ['comic','Comic to Action','turn-page','0123300'],
        ['retry','Graceful Retry','catch-papers','0000023'],
        ['quiet','Quiet Companion','feel-relaxed-2','0022110']
    ];
    function install(register,frames,clips) {
        for (const [name,title,base,order] of scenes) {
            const id='story-'+name, source=clips.get(base);
            if (!source) continue;
            const cells=[...order].map((key,i)=>{
                const cell={...source.cells[key],frame:id+'@'+i};
                frames.set(cell.frame,cell);
                return cell;
            });
            catalog[id]={title,group:'Companion stories',still:3};
            clips.set(id,{cells,still:3,story:id,loop:-1,timing:[340,300,350,400,350,410,670]});
        }
    }

    const ink='#35291e',paper='#fff8de',teal='#00867e',blue='#67cae3',yellow='#ffc350',
        red='#e5653e',olive='#86bc58',purple='#ab77db',white='#fffdf5';
    function scene(g,id,i) {
        g.scale(2,2);
        g.lineJoin='round';g.lineCap='round';
        function paint(fill,stroke=ink,w=1.15,p) {
            if(fill){g.fillStyle=fill;p?g.fill(p):g.fill()}
            if(stroke){g.strokeStyle=stroke;g.lineWidth=w;p?g.stroke(p):g.stroke()}
        }
        const path=(d,c,l,w)=>paint(c,l,w,new Path2D(d));
        const line=(d,c=ink,w=1.15)=>path(d,null,c,w);
        const ellipse=(x,y,a,b,c,l,w)=>{g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);paint(c,l,w)};
        function box(x,y,w,h,r,c,l){g.beginPath();g.roundRect(x,y,w,h,r);paint(c,l)}
        function at(x,y,fn,r=0,scale=1){
            g.save();g.translate(x,y);g.rotate(r);g.scale(scale,scale);fn();g.restore();
        }
        function eyes(x,y,shut=false) {
            for (const n of [-3,3]) {
                if(shut)line('M'+(x+n-1.4)+' '+y+'q1.4 2 2.8 0');
                else {ellipse(x+n,y,1.35,1.7,ink,null);ellipse(x+n+.32,y-.51,.44,.55,white,null)}
            }
        }
        function note(x,y,c,r=0,s=1,kind='lines'){
            at(x,y,()=>{
                box(-7,-6,14,12,1.4,c);
                if(kind==='check')line('M-4 0l3 3 5-6',teal,2.2);
                else if(kind==='star')path('M0-4L1-1 4-1 2 1 3 4 0 2-3 4-2 1-4-1-1-1Z',red);
                else if(kind==='face'){eyes(0,-1);line('M-1 2q1.5 1.6 3 0');path('M7 2L3 6V2Z',paper)}
                else {line('M-4-2H4M-4 1H1',ink,1.2);path('M7 2L3 6V2Z',paper)}
            },r,s)
        }
        function spark(x,y) {
            at(x,y,()=>path('M0-5Q.8-.8 4 0Q.8.8 0 5Q-.8.8-4 0Q-.8-.8 0-5Z',yellow,'#a56219',.8))
        }
        function foot(x,y,w){ellipse(x,y,w,1.7,'#493d2c36',null)}
        switch(id) {
        case 'story-reviewer': {
            const y=[79,75,73,75,78,76,76][i];
            at(14,y,()=>{
                path('M-5 4V12Q0 18 5 12V4Z',blue);
                line('M0-6V-11');ellipse(0,-11,1.8,1.8,yellow);
                box(-10,-7,20,14,4,paper);box(-7.5,-4,15,8,3,'#134355');
                for(const x of [-3.5,3.5])ellipse(x,0,1.5,i===3?.65:2,blue,null);
                line('M-5 9l-4 3M5 9l6-4',ink,2.5);
            });
            const x=[24,30,37,52,53,49,47][i];
            note(x,[75,70,65,61,61,60,60][i],i>3?paper:yellow,-.08,.93,i>3?'check':'lines');
            if(i===5)spark(29,49);
            break;
        }
        case 'story-dino': {
            foot(17,111,13);
            at(17,95,()=>{
                path('M-4-10Q-11-16-11-9L-14-5-11-2-13 2-9 5-12 9-4 8Z',teal);
                path('M-2-11Q-8-9-8 1Q-8 9-13 10Q-10 13-6 11Q-4 17 4 13L8 14Q11 12 6 9Q10 2 5-6Z',olive);
                ellipse(1,6,4,5,'#f9dc89',null);
                path('M-8-8Q-10-20 0-20Q8-20 7-13Q14-14 13-8Q10-3-1-5L-4-4',olive);
                ellipse(2,-14,2.2,2.6,white);ellipse(3,-14,1,1.5,ink,null);
                line('M5-8q3 2 6 0M9-11h.2');path('M1 0Q10-5 9 0L4 3',olive);
            },i===3?-.08:.02);
            const x=[28,32,44,42,35,30,28][i],y=[91,83,70,73,81,88,91][i];
            note(x,y+2,blue,.09,.85);note(x,y-2,paper,-.08,.88);
            note([28,32,43,24,23,23,47][i],[86,79,62,49,48,48,61][i],yellow,-.15,1,'star');
            break;
        }
        case 'story-rabbit': {
            const x=[82,80,78,77,76,75,75][i],y=i<2?93:96;
            foot(x,111,11);
            at(x,y,()=>{
                for(const dx of [-1,1])at(4*dx,-10,()=>{
                    ellipse(0,-7,3,9,paper);ellipse(0,-8,1.35,5,'#f6ad89',null)
                },dx*(i<4?.13:.54));
                ellipse(0,6,7,8,paper);
                ellipse(-4,12,4,2.5,paper);ellipse(4,12,4,2.5,paper);
                ellipse(0,-5,9,8,paper);eyes(-1,-6,i===5);
                path('M-2-3H0L-1-2Z',red);
                if(i>3)line('M-3-1q2 2 4 0');
                if(i<4){
                    ellipse(-5,6,6,6,yellow);ellipse(-5,6,4.5,4.5,white);line('M-5 3V6L-3 7');
                }
            });
            if(i<2)line('M66 76l-3-4M70 72v-4',red,2);
            if(i>=4)note([0,0,0,0,67,41,16][i],[0,0,0,0,99,74,48][i],yellow,.08,1,'star');
            break;
        }
        case 'story-octopus': {
            const x=81,y=[89,90,92,94,93,95,96][i];
            foot(x,110,12);
            at(x,y,()=>{
                for(const d of [-1,1])for(let k=0;k<4;k++) {
                    const a=(4+k*2.6)*d,h=13-k*3-(i<2?3*k:0);
                    const arm='M'+d*2+' 2Q'+a+' '+(h+6)+' '+a+' '+h;
                    line(arm,ink,4.7);line(arm,purple,2.6);
                }
                ellipse(0,-3,10,10,purple);eyes(-1,-4,i===5);line(i<2?'M-3 1q2-2 4 0':'M-3 0q2 3 4 0')
            });
            for(let k=0;k<3;k++){
                const x0=[67,78,89][k],y0=[73,65,72][k];
                const t=[0,.06,.55,1,1,1,1][i];
                const xx=i>=4?(k<2?76+5*k:i===6?48:23):x0+(43+7*k-x0)*t;
                const yy=i>=4?(k<2?106-k*3:i===6?62:47):y0+(59-y0)*t;
                note(xx,yy,[blue,paper,yellow][k],(k-1)*.18,.78,k===2?'star':'lines');
            }
            break;
        }
        case 'story-ahwa': {
            // The second glass listens as Amr pours, then raises a toast.
            const h=[93,95,91,89,83,72,62][i];
            foot(82,107,10);
            at(82,h,()=>{
                ellipse(0,10,11,2.6,teal);path('M-8-10H8L6 9H-6Z','#ffebce');
                path('M-7-5H7L5 8H-5Z','#d7742f',null);line('M-5-8L-4-5',white);
                eyes(0,0,i===2||i===5);line('M-2 4q2 2 4 0');
                line('M-4-14q-3-3 0-6M2-13q4-4 0-8','#a76c45',1.4)
            },i===6?-.14:0);
            if(i===6)spark(71,43);
            break;
        }
        case 'story-escape': {
            const x=[53,14,16,24,23,26,18][i],y=[58,15,29,46,47,55,74][i];
            if(i>3){box(5,62,25,31,2,'#a96d3a');box(7,64,21,27,1,'#fbe2a8')}
            if(i===1||i===2)line('M7 38Q3 28 9 25',teal,1.6);
            note(x,y,yellow,[0,-.24,.19,-.18,-.1,0,0][i],1.17,'face');
            if(i===6){ellipse(18,67,2.3,2.3,red);spark(27,57)}
            break;
        }
        case 'story-comic': {
            const x=[50,52,52,53,53,51,51][i],y=i===0||i>=5?64:61;
            at(x,y,()=>{
                box(-12,-8,24,16,1,white);
                box(-11,-7,10,14,0,blue);box(1,-7,10,14,0,yellow);
                path('M-10 5L-5-2-2 5Z',teal);ellipse(5,-2,3,2,white);
                line('M3 3H9');
            });
            if(i>1&&i<5){ellipse(24,39,6,6,yellow);line('M22 46H26M24 29V26M14 36L11 35M32 34L35 32',ink,1.65)}
            if(i>3)note([0,0,0,0,50,46,48][i],[0,0,0,0,61,55,59][i],paper,-.12,i===6?1.55:1,'star');
            break;
        }
        case 'story-retry': {
            const size=[.51,.65,.78,.9,1,1,1][i],x=i===5?23:49,y=i===5?45:i===6?60:59;
            at(x,y,()=>{
                path('M-12-6L-6-9 0-7 8-9 12-4 10 7 2 9-6 7-11 8Z',paper);
                if(i<4)line('M-9-5L-5 1 1-5 6 3 9-1M-7 6L-5 1 2 7','#a48057',2-i*.34);
                else{line('M5 0A5 5 0 1 1 3-4',teal,2);path('M5-6L5-1 0-3Z',teal,teal)}
            },i<2?-.24:0,size*.87);
            if(i===6)spark(29,45);
            break;
        }
        case 'story-quiet': {
            const s=[1,1,1,.86,.55,.22,0][i];
            if(s)at(49,62+i*.55,()=>{
                ellipse(0,6,2.5,2.5,yellow);
                path('M-9 5Q-6 2-6-3Q-6-10 0-10Q6-10 6-3Q6 2 9 5Z',yellow);
                line('M-4-3Q-4-7-1-7',white,1.8);
                if(i>=2)line('M-9-9L9 8',teal,3);
            },0,s);
            break;
        }
        }
    }
    function clear(sprite) {
        layers.get(sprite)?.remove();layers.delete(sprite);
    }
    function draw(sprite,clip,index,id,still) {
        if(!Object.hasOwn(catalog,id)||clip?.story!==id)return clear(sprite);
        let layer=layers.get(sprite);
        if(!layer) {
            layer=document.createElement('canvas');layer.width=192;layer.height=256;
            layer.setAttribute('aria-hidden','true');
            layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4';
            layers.set(sprite,layer);sprite.append(layer);
        }
        const g=layer.getContext('2d');
        if(!g)return;
        g.clearRect(0,0,192,256);g.save();
        const i=still?catalog[id].still:index||0;
        layer.dataset.story=id;layer.dataset.beat=i;
        scene(g,id,i);
        g.restore();
    }
    function thumbnail(sprite,id) {
        if (!Object.hasOwn(catalog,id))return;
        sprite.style.position='relative';draw(sprite,{story:id},catalog[id].still,id);
    }
    window.AmrStories=Object.freeze({catalog,install,draw,clear,thumbnail});
})();
