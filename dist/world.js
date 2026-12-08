(() => {
  'use strict';
  const W=384,H=216,STEP=3;
  const points={
    home:{exit:{x:337,y:113,hit:[315,20,358,119]},phone:{x:145,y:150,hit:[119,117,183,149]}},
    street:{home:{x:24,y:182,hit:[2,162,46,191]},neighbor1:{x:64,y:147,hit:[44,77,83,150]},neighbor2:{x:188,y:147,hit:[169,77,210,150]},neighbor3:{x:313,y:147,hit:[292,77,334,150]}}
  };
  const walls=[[98,87,199,110],[117,119,186,146],[0,176,41,201],[316,181,384,216]];
  const sprites={};let host=null;let ctx,canvas,events,place='home',x=128,y=114,phone=true,route=[],goal=null,chain=null,facing=1,walking=false,last=0,lastState='',anim=0;
  const keys=new Set(), movedKeys=new Set(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright']);
  const palette={'.':null,'#':'#493b37',h:'#543e33',H:'#755540',f:'#e6ac82',F:'#f5c29c',b:'#788a9b',B:'#a8bbc3',c:'#d5bda2',p:'#4d5869',P:'#647184',s:'#5c4b42',w:'#f1e1c5',o:'#d7784d',t:'#91b8bb'};
  const person=['....#####.....','...#HHHhh#....','..#HHHHhhh#...','..#hhhHHhh#...','..#hFFfFFh#...','...#F#FF#f....','...#FFFFF#....','....#fff#.....','...#BwwoB#....','..#BBbwobB#...','..#BbBbbbBb#..','..#fbBbbbBf#..','..#FbBbbbBF#..','...##pppP##...','....#P#pP#....','....#P#pP#....','....#P##P#....','...#ss##ss#...'];
  function inside(px,py,r){return px>=r[0]&&py>=r[1]&&px<=r[2]&&py<=r[3];}
  function free(px,py){
    if(px<6||px>377)return false;
    if(place==='street')return py>=144&&py<=190;
    return py>=106&&py<=207&&!walls.some(r=>inside(px,py,r));
  }
  function nearby(){if(phone)return 'phone';for(const [id,p] of Object.entries(points[place]))if(Math.hypot(x-p.x,y-p.y)<17)return id;return null;}
  function getState(){return {place,phone,nearby:nearby(),moving:walking};}
  function changed(){const s=getState(),v=JSON.stringify(s);if(v!==lastState){lastState=v;events.onChange?.(s);}}
  function stop(){route=[];goal=null;chain=null;keys.clear();walking=false;}
  function setPhone(value){if(value&&place!=='home')return false;stop();phone=Boolean(value);if(phone){x=128;y=114;facing=1;}changed();return true;}
  function perform(id){
    if(id==='exit'){host=null;stop();place='street';x=23;y=180;}
    else if(id==='home'){const next=chain;host=null;stop();place='home';x=336;y=114;if(next)moveTo(next);}
    else if(id==='phone'){stop();events.onPhone?.();}
    else if(points.street[id]&&place==='street'){stop();host=id;events.onDoor?.(id);}
    changed();
  }
  // Find a walkable grid route around the coffee table, sofa and bookcase.
  function pathTo(tx,ty){
    const cols=128,rows=72,src=Math.round(y/STEP)*cols+Math.round(x/STEP);
    let best=src,score=Infinity,front=0;const q=[src],parent=new Int16Array(cols*rows);parent.fill(-1);parent[src]=src;
    while(front<q.length){
      const at=q[front++],cx=at%cols,cy=Math.floor(at/cols),dist=(cx*STEP-tx)**2+(cy*STEP-ty)**2;
      if(dist<score){score=dist;best=at;if(score<3)break;}
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=cx+dx,ny=cy+dy,k=ny*cols+nx;
        if(nx<0||nx>=cols||ny<0||ny>=rows||parent[k]>=0||!free(nx*STEP,ny*STEP))continue;
        parent[k]=at;q.push(k);
      }
    }
    const out=[];for(let at=best;at!==src;at=parent[at])out.push([at%cols*STEP,Math.floor(at/cols)*STEP]);
    return out.reverse();
  }
  function moveTo(id){
    if(phone)return false;
    let target=id;chain=null;
    if(id==='phone'&&place==='street'){target='home';chain='phone';}
    const p=points[place][target];if(!p)return false;
    keys.clear();goal=target;route=pathTo(p.x,p.y);if(!route.length)perform(target);return true;
  }
  function interact(){if(phone)return;const id=nearby();if(id)perform(id);}
  function tick(dt){
    const blocked=document.querySelector('dialog[open]');if(blocked||phone){keys.clear();walking=false;return;}
    const dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
    const dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
    walking=Boolean(dx||dy||route.length);
    if(dx||dy){
      goal=null;route=[];chain=null;
      const step=dt*78/Math.hypot(dx,dy);if(dx)facing=dx;
      if(free(x+dx*step,y))x+=dx*step;if(free(x,y+dy*step))y+=dy*step;
    }else{
      let remaining=dt*97;
      while(route.length&&remaining>0){
        const [tx,ty]=route[0],ax=tx-x,ay=ty-y,d=Math.hypot(ax,ay);if(Math.abs(ax)>.25)facing=Math.sign(ax);
        if(d<=remaining){x=tx;y=ty;remaining-=d;route.shift();}
        else {x+=ax*remaining/d;y+=ay*remaining/d;remaining=0;}
      }
      if(!route.length&&goal){const id=goal;goal=null;perform(id);}
    }
    if(walking)anim+=dt;changed();
  }
  function box(a,b,w,h,col){ctx.fillStyle=col;ctx.fillRect(a,b,w,h);}
  function actor(time){
    const px=Math.round(x),py=Math.round(y),step=walking?Math.floor(anim*8)%2:0;
    box(px-10,py-2,20,3,'#776c564a');box(px-7,py+1,14,1,'#776c5628');
    ctx.save();ctx.translate(px,py+step);ctx.scale(facing,1);
    person.forEach((row,j)=>[...row].forEach((c,i)=>{if(palette[c])box((i-7)*2,-36+j*2+(walking&&j>14&&i<7?-2*step:0),2,2,palette[c]);}));
    if(phone){box(8,-19,7,10,'#353d48');box(9,-18,5,6,'#a6e0dd');box(8,-12,3,3,'#f0bd99');}
    ctx.restore();
    if(phone){const by=py-53+Math.floor(Math.sin(time/600));box(px+5,by,16,11,'#554d43');box(px+6,by+1,14,9,'#fff9e4');box(px+7,by+11,3,2,'#554d43');box(px+9,by+4,2,2,'#c66a4c');box(px+13,by+4,2,2,'#c66a4c');box(px+17,by+4,2,2,'#c66a4c');}
  }
  function frame(t){
    const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;tick(dt);
    const bg=sprites[place];if(bg.complete&&bg.naturalWidth)ctx.drawImage(bg,0,0,W,H);
    if(place==='home'&&!phone){box(144,123,8,5,'#3c413d');box(145,124,6,3,'#8bb4b1');}
    if(place==='street'){box(7,170,31,10,'#55685e');ctx.font='8px sans-serif';ctx.fillStyle='#fffbe4';ctx.fillText('回 家',11,178);}
    if(place==='street'&&host){
      const p=points.street[host],guest=sprites[{neighbor1:'aunt',neighbor2:'chen',neighbor3:'zhou'}[host]];
      if(Math.hypot(x-p.x,y-p.y)>27)host=null;
      else if(guest.complete&&guest.naturalWidth){box(p.x-9,93,18,40,'#665949');ctx.drawImage(guest,p.x-10,107,20,27);}
    }
    actor(t);
    const id=nearby();if(!phone&&id){ctx.fillStyle='#333c32';ctx.fillRect(Math.round(x)-5,Math.round(y)-49,11,10);ctx.font='bold 8px monospace';ctx.fillStyle='#fff7df';ctx.fillText('E',Math.round(x)-2,Math.round(y)-41);}
    requestAnimationFrame(frame);
  }
  function init(options){
    events=options;canvas=document.getElementById('world');ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    for(const id of ['home','street','aunt','chen','zhou']){sprites[id]=new Image();sprites[id].src='assets/'+id+'.png';}
    canvas.addEventListener('pointerdown',e=>{
      if(phone||document.querySelector('dialog[open]'))return;
      canvas.focus({preventScroll:true});const r=canvas.getBoundingClientRect(),px=(e.clientX-r.left)*W/r.width,py=(e.clientY-r.top)*H/r.height;
      for(const [id,p] of Object.entries(points[place]))if(inside(px,py,p.hit)){moveTo(id);return;}
      route=pathTo(px,py);goal=null;chain=null;
    });
    document.addEventListener('keydown',e=>{
      if(phone||document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
      const k=e.key.toLowerCase();if(movedKeys.has(k)){e.preventDefault();keys.add(k);}
      else if(!e.repeat&&(k==='e'||(k===' '&&!e.target.closest('button,a')))){e.preventDefault();interact();}
    });
    document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
    changed();requestAnimationFrame(frame);
  }
  window.World=Object.freeze({init,setPhone,moveTo,interact,getState});
})();
