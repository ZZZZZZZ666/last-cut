(() => {
  'use strict';
  // Texture artwork is painted at source pixel size, then sampled with nearest-neighbor filtering.
  const textures = {};
  let seed = 437;
  const rand = n => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 * n) | 0;
  function texture(name,w,h,draw) {
    const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h;
    const c=canvas.getContext('2d');
    const r=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b);};
    const p=(points,color)=>{c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();};
    const dot=(x,y,a,b,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,2*Math.PI);c.fill();};
    c.imageSmoothingEnabled=false; draw(r,p,dot,c);textures[name]=canvas;
  }
  const floorColors=['#d7a675','#d2a071','#d5a474','#dcaf7f','#ddb180','#cfa172','#d9ac7c'];
  function artwork() {
    texture('white',2,2,r=>r(0,0,2,2,'#fff'));
    texture('wood',128,64,(r,p)=>{
      for(let y=0;y<64;y+=8){
        for(let x=-64+((y/8)%2)*32;x<128;x+=64){
          r(x,y,64,8,floorColors[rand(floorColors.length)]);r(x,y+7,64,1,'#b58a63');r(x,y,1,7,'#bc8d64');r(x+1,y,63,1,'#e8bf8a');
          for(let i=0;i<12;i++){const xx=x+2+rand(52),yy=y+1+rand(6);r(xx,yy,3+rand(10),1,rand(2)?'#d8aa7b':'#c8986f');}
          if(rand(3)===0){const u=x+14+rand(30);p([[u,y+3],[u+4,y+2],[u+13,y+3],[u+4,y+4]],'#c09169');r(u+4,y+3,4,1,'#dca97b');}
        }
      }
    });
    texture('plaster',128,64,r=>{r(0,0,128,64,'#f1dcb3');for(let i=0;i<340;i++)r(rand(128),rand(64),rand(4)+1,1,rand(2)?'#efd8ac':'#f4dfb7');});
    texture('sidewall',64,64,r=>{r(0,0,64,64,'#d5c9a9');for(let i=0;i<150;i++)r(rand(64),rand(64),1+rand(3),1,'#d2c4a5');});
    texture('ceiling',64,64,r=>{r(0,0,64,64,'#f3dfbf');for(let i=0;i<65;i++)r(rand(64),rand(64),3,1,'#ecd9b7');});
    texture('upholstery',64,32,r=>{r(0,0,64,32,'#98aa86');for(let i=0;i<330;i++)r(rand(64),rand(32),1+rand(3),1,rand(2)?'#9bad89':'#92a681');r(1,1,62,1,'#bdc6a1');r(1,2,1,28,'#acba93');r(2,29,60,1,'#839875');r(2,31,61,1,'#738b6e');});
    texture('rug',128,64,(r,p)=>{r(0,0,128,64,'#dfc7a4');for(let i=0;i<990;i++)r(rand(128),rand(64),1,1,rand(2)?'#d7bc99':'#ead5b4');
      for(const [m,col] of [[1,'#a18476'],[3,'#b67e68'],[5,'#aab099'],[7,'#ceb899']]){r(m,m,128-2*m,1,col);r(m,63-m,128-2*m,1,col);r(m,m,1,64-2*m,col);r(127-m,m,1,64-2*m,col);}
      for(let y=13;y<62;y+=10)for(let x=13+((y-13)%20?7:0);x<120;x+=14){p([[x-3,y],[x,y-2],[x+3,y],[x,y+2]],'#bbac8c');r(x,y,1,1,'#e6d5b7');}
    });
    texture('window',256,128,(r,p,dot)=>{
      for(let y=0;y<128;y++)r(0,y,256,1,'rgb('+[132+y*.47,191+y*.22,212+y*.04].map(Math.round).join(',')+')');
      for(const [x,y,w] of [[14,16,35],[60,35,28],[96,14,61],[168,41,38],[199,13,44]]){r(x,y,w,3,'#f2efdb');r(x+5,y-4,w-12,4,'#f2efdb');r(x+12,y-7,w-24,4,'#f4f1dd');}
      for(let layer=0;layer<2;layer++){let x=-5;while(x<256){const w=13+rand(25),y=60+rand(21)+layer*16;r(x,y,w,128-y,layer?'#97b3ad':'#acc5be');r(x-1,y,w+2,2,layer?'#8aa5a3':'#a1b9b7');for(let yy=y+5;yy<125;yy+=8)for(let xx=x+3;xx<x+w-3;xx+=6)r(xx,yy,3,4,layer?'#c3cec1':'#cad8c8');x+=w+2;}}
      for(let x=2;x<256;x+=8){const y=102+rand(11);dot(x,y,12,8,'#9bb597');dot(x-1,y-2,7,5,'#acc59c');}
      for(const m of [0,128,252]){r(m,0,4,128,'#b88e69');r(m+1,0,2,128,'#f9dfb0');}
      r(0,66,256,4,'#d1b38c');r(0,66,256,2,'#f4dfb6');
      for(let i=0;i<2;i++){const x=i?256:0,sg=i?-1:1;
        const shape=(v,color)=>p(v.map(([u,z])=>[x+u*sg,z]),color);
        shape([[0,0],[47,0],[41,21],[21,65],[18,75],[28,125],[0,128]],'#bb8374');
        shape([[4,0],[26,0],[24,23],[13,69],[12,79],[18,125],[6,126]],'#dfa58d');
        shape([[33,0],[40,0],[29,32],[17,65],[15,70],[16,55]],'#d09780');
        shape([[1,68],[19,68],[19,72],[2,74]],'#eacb91');
        shape([[0,0],[10,0],[7,39],[4,61],[0,64]],'#efb79a');
      }
      r(0,0,256,3,'#9f7b5c');r(0,123,256,5,'#c19b71');
    });
    texture('shelf',128,128,r=>{
      r(0,0,128,128,'#a67a55');r(4,4,120,119,'#866444');
      const colors=['#a45e54','#778e87','#b49963','#b77965','#647d83','#b6a37f','#968297','#ad715c'];
      for(let row=0;row<4;row++){
        let y=31+row*31,x=8;
        if(row===1||row===3){r(x,y-17,24,17,'#b19b74');r(x,y-17,24,3,'#d2b78d');r(x+7,y-12,10,4,'#876d51');r(x+9,y-11,6,1,'#ddcc9d');x+=28;}
        while(x<119){const w=3+rand(5),h=13+rand(12);if(x+w>119)break;r(x,y-h,w,h,colors[rand(colors.length)]);r(x,y-h,1,h,'#766755');r(x+1,y-4,w-2,1,'#d9bc8d');if(h>18)r(x+1,y-h+3,w-2,1,'#cbb189');x+=w+rand(2);}
        r(3,y,122,4,'#bb9066');r(3,y,122,1,'#e2ba85');r(3,y+3,122,1,'#815f46');
      }
      r(0,0,4,128,'#be9167');r(1,1,1,127,'#deb486');r(124,0,4,128,'#956d50');r(0,0,128,4,'#caa079');
    });
    texture('print',64,64,(r,p,dot)=>{r(0,0,64,64,'#775f4d');r(2,2,60,60,'#bc9972');r(4,4,56,56,'#f6e8c6');r(9,9,46,46,'#a7c5bc');dot(42,19,5,5,'#f4d49b');p([[9,44],[22,24],[32,38],[41,28],[55,43],[55,55],[9,55]],'#7f9d87');p([[9,49],[28,39],[43,46],[55,39],[55,55],[9,55]],'#557f75');p([[16,55],[31,42],[38,42],[28,55]],'#d4cba0');});
    texture('flowerprint',32,64,(r,p,dot)=>{r(0,0,32,64,'#997655');r(2,2,28,60,'#f4dfb1');r(5,6,22,52,'#e5c999');r(15,24,1,25,'#809478');p([[16,35],[20,29],[23,28],[21,34]],'#89a080');p([[16,40],[10,35],[9,32],[13,34]],'#829978');for(const [x,y] of [[13,22],[17,21],[19,24],[16,27],[12,26]])dot(x,y,3,3,'#c88777');dot(16,24,2,2,'#d9ae78');});
    texture('plaid',32,32,r=>{r(0,0,32,32,'#d0957e');for(let x=1;x<32;x+=7){r(x,0,2,32,'#e2ac91');r(x+3,0,1,32,'#b47d70');}for(let y=3;y<32;y+=9)r(0,y,32,1,'#e9b697');});
    texture('cushion',32,32,r=>{r(0,0,32,32,'#e4c28e');for(let x=3;x<32;x+=8){r(x,0,2,32,'#c99e74');r(x+3,0,1,32,'#f4d7a1');}});
    function door(name,color,id){
      texture(name,64,128,(r,p,dot)=>{r(0,0,64,128,'#866950');r(2,2,60,126,'#d3b087');r(5,5,54,123,'#94765c');r(7,7,50,121,color);
        for(const [x,y,w,h] of [[11,12,42,67],[11,85,42,35]]){r(x,y,w,h,'#a58a69');r(x+1,y+1,w-2,h-2,'#d5b689');r(x+2,y+2,w-4,h-4,color);}
        r(48,70,3,12,'#8f7458');r(43,72,9,3,'#ebcc92');r(43,74,8,1,'#9e845e');dot(31,55,2,2,'#907756');dot(31,55,1,1,'#dbbe83');
        if(id){r(20,30,23,12,'#746b56');r(21,31,21,10,'#bda77d');digits(r,id,24,32,1,'#665c4b');}
      });
    }
    door('door','#bc9977','');door('n1','#b78872','101');door('n2','#899d88','102');door('n3','#a09298','103');door('entry','#859e9d','100');
    texture('paving',64,64,r=>{r(0,0,64,64,'#cdc5af');for(let y=0;y<64;y+=8){for(let x=-16+(y%16?8:0);x<64;x+=16){r(x,y,16,8,['#d3cab5','#d5ccb6','#cfc6b0'][rand(3)]);r(x,y+7,16,1,'#bdb6a3');r(x,y,1,8,'#c2b9a4');r(x+1,y,15,1,'#dfd6bb');}}});
    texture('roof',64,32,r=>{r(0,0,64,32,'#698983');for(let y=0;y<32;y+=8)for(let x=-8+(y%16?4:0);x<64;x+=8){r(x,y+7,8,1,'#506e6f');r(x,y,1,7,'#577676');r(x+1,y,1,7,'#86a19a');}});
    texture('streetwin',64,64,(r,p)=>{r(0,0,64,64,'#a08468');r(2,2,60,60,'#e8cda2');r(5,5,54,53,'#94b2b0');r(7,7,50,45,'#a1c5c3');p([[7,40],[36,7],[45,7],[8,50]],'#bad3cb');r(31,4,3,54,'#e3c7a0');r(5,31,54,2,'#d8c6a3');r(0,59,64,3,'#b29879');});
    texture('leaves',64,64,(r,p)=>{for(const [x,y,dx,dy] of [[29,60,-18,-24],[31,57,21,-26],[30,56,-10,-39],[31,52,9,-45],[29,49,-23,-22],[31,60,23,-11],[29,62,-22,-8],[31,50,-6,-41],[30,52,20,-36],[32,62,-12,-20]]){
      p([[x,y],[x+dx*.55,y+dy*.66],[x+dx,y+dy],[x+dx*.97,y+dy*.65],[x+dx*.58,y+dy*.35]],'#537a58');
      p([[x+dx*.38,y+dy*.51],[x+dx,y+dy],[x+dx*.75,y+dy*.62],[x+dx*.53,y+dy*.47]],'#8da777');
    }});
  }
  const digitMap=['111101101101111','010110010010111','111001111100111','111001011001111'];
  function digits(r,id,x,y,s,color){for(const ch of id){const b=digitMap[Number(ch)];for(let j=0;j<15;j++)if(b[j]==='1')r(x+(j%3)*s,y+Math.floor(j/3)*s,s,s,color);x+=4*s;}}
  function people(){
    // Silhouettes are enlarged from hand-pixeled native sprites.
    for(const [id,coat,hair,shirt] of [['neighbor1','#b46f69','#766b65','#e3b29a'],['neighbor2','#7c9da1','#4f4b48','#d7d1b6'],['neighbor3','#899679','#8d8c7d','#d1b48a']]){
      texture(id,32,48,(r,p,dot)=>{
        const ink='#514944',face='#e5ad86',light='#f3c19a';
        if(id==='neighbor1'){r(8,4,7,7,ink);r(8,5,5,4,'#95857b');}
        p([[9,7],[12,4],[21,4],[24,7],[25,15],[22,19],[12,20],[8,16]],ink);
        p([[10,8],[13,5],[20,5],[23,8],[23,13],[10,12]],hair);
        r(10,11,13,6,face);r(12,16,9,4,face);r(12,11,9,6,light);r(11,11,4,1,hair);r(19,11,3,1,hair);
        r(13,13,1,2,ink);r(20,13,1,2,ink);r(16,16,3,1,'#c28f75');
        if(id==='neighbor2'){r(11,12,5,1,ink);r(18,12,5,1,ink);r(11,13,1,2,ink);r(15,13,1,2,ink);r(18,13,1,2,ink);r(22,13,1,2,ink);r(16,13,2,1,ink);}
        if(id==='neighbor3'){r(12,17,8,1,'#92857a');r(14,18,5,1,'#b8a99a');}
        r(14,19,5,4,face);p([[9,20],[14,20],[16,22],[19,20],[22,20],[25,25],[26,34],[23,35],[22,40],[10,40],[9,34],[6,33],[7,25]],ink);
        p([[10,21],[14,21],[16,23],[19,21],[21,21],[24,25],[24,31],[21,32],[21,37],[11,37],[11,32],[8,31],[8,26]],coat);
        p([[13,21],[16,24],[19,21],[17,27],[16,32]],shirt);r(13,25,1,9,'#ae9d84');r(20,27,2,1,shirt);
        if(id==='neighbor1'){p([[13,27],[19,27],[21,37],[11,37]],'#d8bfa0');r(15,29,3,1,'#e7d3b5');}
        r(7,31,3,4,face);r(23,31,3,4,face);r(11,38,5,7,'#626a67');r(17,38,5,7,'#64716c');r(11,38,1,7,ink);r(17,38,1,7,ink);r(10,45,6,2,ink);r(17,45,6,2,ink);
      });
    }
  }
  const paletteCache=new Map();
  function rgb(hex){
    if(!paletteCache.has(hex)){const v=parseInt(hex.slice(1),16);paletteCache.set(hex,[(v>>16)/255,((v>>8)&255)/255,(v&255)/255]);}
    return paletteCache.get(hex);
  }
  const models={},blockers={home:[],street:[]};let parts;
  function face(a,b,c,d,mat='#ffffff',light=1,uv=[1,1]){
    const colored=mat[0]==='#',color=colored?rgb(mat):[1,1,1],name=colored?'white':mat;
    if(!parts[name])parts[name]=[];
    const arr=parts[name],verts=[a,b,c,d],tex=[[0,0],[uv[0],0],[uv[0],uv[1]],[0,uv[1]]];
    for(const i of [0,1,2,0,2,3])arr.push(...verts[i],...tex[i],color[0]*light,color[1]*light,color[2]*light);
  }
  function front(x,y,z,w,h,mat,light=1,uv){face([x,y+h,z],[x+w,y+h,z],[x+w,y,z],[x,y,z],mat,light,uv);}
  function side(x,y,z,len,h,mat,light=1,uv){face([x,y+h,z],[x,y+h,z+len],[x,y,z+len],[x,y,z],mat,light,uv);}
  function ground(x,z,w,len,y,mat,light=1,uv){face([x,y,z+len],[x+w,y,z+len],[x+w,y,z],[x,y,z],mat,light,uv);}
  function box(x,y,z,w,h,len,mat,top=mat,spec=1){
    front(x,y,z,w,h,mat,.91*spec);front(x,y,z+len,w,h,mat,.84*spec);side(x,y,z,len,h,mat,.79*spec);side(x+w,y,z,len,h,mat,.87*spec);ground(x,z,w,len,y+h,top,spec);
    ground(x,z,w,len,y,mat,.68*spec);
  }
  function plant(x,y,z,s=1){
    box(x-.15*s,y,z-.13*s,.30*s,.29*s,.26*s,'#b4795f','#9d7657');
    box(x-.18*s,y+.24*s,z-.15*s,.36*s,.07*s,.30*s,'#d8a180','#b49369');
    front(x-.55*s,y+.24*s,z,.99*s,1.10*s,'leaves');side(x+.03*s,y+.24*s,z-.53*s,1.02*s,1.07*s,'leaves',.95);
    front(x-.43*s,y+.20*s,z-.08*s,.81*s,.79*s,'leaves',1.04);
  }
  function shadow(x,z,w,len){ground(x,z,w,len,.007,'#ba9574');}
  function makeHome(){
    parts=models.home={};
    const left=-4.7,right=4.7,far=6.55,near=-2.55;
    ground(left,near,9.4,9.1,0,'wood',1,[3,4]);
    ground(left,near,9.4,9.1,3.53,'ceiling',1,[3,3]);
    front(left,0,far,9.4,3.53,'plaster',1,[4,2]);front(left,0,near,9.4,3.53,'plaster',.92,[4,2]);
    side(left,0,near,9.1,3.53,'sidewall',1,[4,2]);side(right,0,near,9.1,3.53,'plaster',.96,[4,2]);
    for(const z of [near+.015,far-.035]){box(left,0,z,9.4,.14,.035,'#ab8665','#ceaa7f');box(left,3.39,z,9.4,.09,.04,'#c5a57f','#dfbf98');}
    for(const x of [left+.01,right-.05]){box(x,0,near,.05,.14,9.1,'#aa886c');box(x,3.4,near,.05,.09,9.1,'#c3ab8a');}
    const wz=far-.02;
    front(-4.17,1.50,wz-.005,3.24,1.57,'window');box(-4.24,1.43,far-.18,3.38,.09,.21,'#bd936d','#f3ce9e');box(-4.26,3.08,far-.10,3.41,.065,.12,'#9e7658','#bb9872');
    front(-.58,1.98,far-.04,.70,.76,'print');front(.23,2.00,far-.04,.37,.59,'flowerprint');
    // Soft sunlight on the boards from the window. Thin bars leave the sash shadow visible.
    for(let i=0;i<3;i++){const a=-4.2+i*.66;face([a,.010,4.73],[a+.56,.010,4.73],[a+1.32,.010,2.1],[a+.74,.010,2.1],'#e9c492');}
    ground(-3.66,1.92,4.25,3.4,.023,'rug');
    for(let k=0;k<36;k++){box(-3.62+k*.119,.014,1.83,.029,.011,.10,'#e6d2ac');}
    // Four-seat-inspired two-cushion sofa, varnished coffee table, book and teacup.
    shadow(-3.87,5.07,3.83,1.20);
    for(const x of [-3.63,-.47])for(const z of [5.16,5.94])box(x,.02,z,.12,.26,.12,'#80674e');
    box(-3.78,.22,5.04,3.64,.35,1.13,'#879c7b');
    box(-3.68,.48,5.91,3.41,.63,.30,'upholstery');
    for(const x of [-3.59,-1.99]){box(x,.51,5.11,1.55,.19,.80,'upholstery');box(x,.70,5.82,1.55,.43,.17,'upholstery');}
    box(-3.90,.43,5.01,.29,.49,1.23,'upholstery');box(-.43,.43,5.01,.29,.49,1.23,'upholstery');
    box(-3.39,.69,5.53,.61,.40,.18,'cushion');box(-.98,.69,5.55,.48,.34,.18,'plaid');
    box(-.88,.715,5.14,.42,.025,.63,'plaid');front(-.88,.48,5.129,.42,.25,'plaid');
    shadow(-2.80,2.78,2.34,.91);
    for(const x of [-2.72,-.73])for(const z of [2.89,3.50])box(x,.03,z,.09,.47,.10,'#a47b57');
    box(-2.83,.48,2.76,2.35,.115,.98,'#bd9065','#dcb183');
    box(-2.48,.596,3.02,.37,.045,.27,'#83948a','#abc1ab');box(-2.46,.643,3.03,.34,.025,.23,'#c09975','#e5c79c');
    box(-1.09,.598,3.00,.24,.026,.22,'#ece0c5');box(-1.05,.623,3.02,.13,.16,.13,'#eae1c5','#8e7254');box(-.918,.67,3.05,.045,.07,.04,'#e5d4b4');
    // Pocket planter and bookshelf situated between living area and entry.
    box(.79,0,5.94,1.33,2.17,.51,'#b48d68');front(.80,.04,5.932,1.31,2.12,'shelf');plant(1.42,2.17,6.13,.43);
    front(2.74,0,far-.035,1.26,2.48,'door');box(2.68,0,6.34,1.38,.06,.21,'#b89670','#deba88');
    ground(2.65,5.77,1.45,.55,.016,'rug');
    box(2.23,1.32,6.48,.16,.22,.035,'#e9ddc3');front(2.277,1.37,6.477,.056,.11,'#f7ecd0');
    plant(2.40,0,6.01,.69);
    // Floor lamp with a faceted shade and reading light.
    box(.26,0,5.46,.46,.07,.39,'#ad9274');box(.465,.07,5.62,.047,1.40,.046,'#a38a68');
    const cx=.48,cz=5.62;for(let i=0;i<8;i++){const a=i*Math.PI/4,b=(i+1)*Math.PI/4;face([cx+Math.cos(a)*.17,1.96,cz+Math.sin(a)*.17],[cx+Math.cos(b)*.17,1.96,cz+Math.sin(b)*.17],[cx+Math.cos(b)*.36,1.43,cz+Math.sin(b)*.36],[cx+Math.cos(a)*.36,1.43,cz+Math.sin(a)*.36],i%2?'#e6c89b':'#f1d9ab');}
    // Furnished side walls and a record player give turning around a distinct view.
    box(-4.60,.04,2.43,.54,.83,1.89,'#b78f6d','#dab18a');side(-4.051,.16,2.53,1.68,.49,'wood',.88);
    box(-4.50,.87,2.83,.32,.11,.61,'#a48569','#dac29b');box(-4.46,.985,2.91,.23,.026,.29,'#555752');
    plant(-4.35,.87,3.94,.48);side(-4.68,1.65,2.73,.77,.99,'print');
    plant(-4.12,0,.56,1.04);
    front(-1.45,.78,near+.02,2.66,1.57,'window');box(-.77,0,near+.12,1.55,.78,.54,'#a18368');
    side(right-.02,1.47,2.25,1.20,1.03,'print');box(4.13,0,2.05,.48,.71,1.63,'#b79670');plant(4.4,.71,2.87,.49);
    blockers.home=[[-3.99,4.90,-.04,6.29],[-2.92,2.65,-.38,3.86],[.69,5.82,2.21,6.48],[-4.67,2.32,-3.94,4.45],[-4.55,.19,-3.77,.92],[4.02,1.94,4.66,3.79],[-.85,-2.47,.86,-1.82],[.17,5.37,.82,5.87],[2.16,5.76,2.62,6.23]];
  }
  const residents=[['neighbor1',-4.60,'n1','#edc9a5'],['neighbor2',.40,'n2','#e8d5ae'],['neighbor3',5.4,'n3','#dbcfaf']];
  function makeStreet(){
    parts=models.street={};
    ground(-11,-4.0,22,8.8,0,'paving',1,[9,5]);ground(-11,-10,22,6.1,-.07,'#8a9694');
    box(-11,-.065,-4.08,22,.07,.13,'#d5cdb5');
    for(let i=-10;i<11;i+=2.8)ground(i,-6,1.4,.12,-.055,'#d9d1b2');
    box(-10,0,4.6,19.9,5.8,.55,'#d4c6a6');
    for(const [id,cx,mat,wall] of residents){
      const x=cx-2.36,z=4.56;
      front(x,0,z,4.73,5.28,wall);
      for(let i=0;i<2;i++){front(x+.30+i*2.03,3.12,z-.02,1.35,1.27,'streetwin');box(x+.26+i*2.03,3.03,z-.24,1.44,.08,.26,'#b49c7d','#d3bc97');}
      box(x-.025,2.60,z-.15,4.82,.10,.19,'#c1a380','#e2c79e');
      box(x,0,z-.02,.11,5.27,.06,'#c3ab8d');front(cx-.56,.015,z-.035,1.08,2.36,mat);
      box(cx-.63,.005,z-.28,1.23,.064,.27,'#afaa99','#d5c9ae');
      for(const off of [-1.72,1.03]){
        front(cx+off,.84,z-.03,.75,.97,'streetwin');box(cx+off-.04,.80,z-.14,.83,.06,.18,'#ae957a','#d4b89a');
      }
      for(let j=0;j<6;j++){const cc=j%2===0?(id==='neighbor1'?'#c38775':id==='neighbor2'?'#8ba690':'#aba0ac'):'#ebd3a5',a=cx-.77+j*.26;
        face([a,2.54,z-.06],[a+.26,2.54,z-.06],[a+.26,2.41,z-.49],[a,2.41,z-.49],cc);front(a,2.32,z-.49,.26,.09,cc,.96);
      }
      box(x-.06,5.15,z-.20,4.86,.18,.26,'#758a7c');ground(x-.12,z-.48,4.99,1.1,5.31,'roof',1,[3,1]);
      box(cx-.82,1.51,z-.14,.15,.23,.11,'#837e69','#b0a387');front(cx-.80,1.55,z-.15,.11,.10,'#f0dca8');
      plant(cx+1.38,0,z-.49,.55);plant(cx-1.25,0,z-.38,.39);
      box(cx+1.94,0,z-.15,.062,5.2,.07,'#a5a99a');
      const nx=cx+.59;ground(nx-.27,3.26,.52,.30,.012,'#bab3a1');
      front(nx-.50,0,3.40,.99,1.72,id);
    }
    front(-9.8,0,4.54,2.65,4.2,'#c0c8b7');front(-8.9,.01,4.50,1.14,2.4,'entry');
    box(-9.08,2.39,4.17,1.45,.12,.45,'#95a89c');box(-9.02,.005,4.28,1.41,.055,.24,'#bcbaa6');
    plant(-9.45,0,4.05,.83);
    // Long street backdrop: a row of skyline blocks, shutters, planters and tiled facades.
    for(let i=0;i<16;i++){
      const bx=-28+i*3.6,h=3.4+rand(33)*.12,zz=-9.7-rand(4)*.45;
      box(bx,0,zz,3.05,h,1.2,['#a8babc','#b8bbb1','#acbab2'][i%3]);
      for(let y=.8;y<h-.4;y+=.86)for(let u=.25;u<2.8;u+=.75)front(bx+u,y,zz+1.205,.40,.46,'streetwin',.88);
    }
    for(const x of [-9.35,8.9]){
      box(x,0,-2.4,.20,1.9,.20,'#9a866a');
      for(let q=0;q<5;q++){const dx=Math.sin(q*2.5)*.52,dz=Math.cos(q*2.5)*.45;box(x-.40+dx,1.45+Math.sin(q*.8)*.37,-2.78+dz,.96,.66,.83,['#8ba17c','#93ab83','#809b75'][q%3]);}
    }
    for(const xpos of [-3.3,3.58]){
      for(const xx of [0,.93])box(xpos+xx,.01,-2.81,.088,.52,.35,'#758478');
      for(let n=0;n<3;n++)box(xpos-.1,.47,-2.84+n*.13,1.24,.07,.11,'#c69f77');
      for(let n=0;n<2;n++)box(xpos-.1,.62+n*.15,-2.83,1.24,.12,.08,'#b18e6c');
    }
    blockers.street=residents.flatMap(([,cx])=>[[cx+.29,3.20,cx+.89,3.62],[cx+1.13,3.82,cx+1.63,4.48],[cx-1.46,3.96,cx-1.04,4.45]]).concat([[-3.48,-2.93,-2.06,-2.41],[3.4,-2.93,4.91,-2.41],[-9.74,-2.9,-8.94,-2.0],[8.45,-2.87,9.36,-1.95]]);
  }
  const vertexShader='attribute vec3 position;attribute vec2 uv;attribute vec3 tint;uniform vec3 eye;uniform vec2 dir;uniform vec2 zoom;uniform vec2 tilt;varying vec2 st;varying vec3 col;void main(){vec3 k=position-eye;float z=k.x*dir.x+k.z*dir.y;float x=k.x*dir.y-k.z*dir.x;float depth=z*tilt.y-k.y*tilt.x;float vertical=k.y*tilt.y+z*tilt.x;gl_Position=vec4(x*zoom.x,vertical*zoom.y,depth*1.003-0.12,depth);st=uv;col=tint;}';
  const fragShader='precision mediump float;uniform sampler2D atlas;varying vec2 st;varying vec3 col;void main(){vec4 b=texture2D(atlas,st);if(b.a<0.5)discard;gl_FragColor=vec4(b.rgb*col,1.0);}';
  let canvas,renderer,place='home',phone=true,px=-.50,pz=.16,yaw=-.06,pitch=.056,lookMode='off',lockAttempt=0,hoverLast=null,suppressClickUntil=0,wantsLook=false,travel=[],autoGoal=null,nextGoal=null,walk=false,lastState='',events={},raf=0,lastFrame=0,clock=0,step=0,changedView=true,lastRender=0,activePointer=null;
  const held=new Set(),handlers=[],pi=Math.PI,clamp=(v,min,max)=>Math.max(min,Math.min(max,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const goals={
    home:{exit:{x:3.37,z:5.91,look:[3.37,6.48],hit:[2.7,0,6.45,1.35,2.55]},phone:{x:-1.57,z:2.32,look:[-1.50,2.95],hit:[-2.85,.12,2.87,2.39,.68]}},
    street:{home:{x:-8.34,z:3.65,look:[-8.34,4.52],hit:[-9.03,0,4.5,1.41,2.54]}}
  };
  for(const [id,cx] of residents)goals.street[id]={x:cx,z:2.79,look:[cx+.42,3.93],hit:[cx-.62,0,3.37,1.85,2.52]};
  const bob=()=>walk?Math.sin(step)*.022:0;
  const cameraHeight=()=>1.45+bob();
  const zoom=()=>Math.min(canvas.height*1.24,canvas.width*.92);
  // An inexpensive GPU pipeline renders the complete textured scene with true depth testing.
  function createGL(gl){
    function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
    const pr=gl.createProgram();gl.attachShader(pr,shader(gl.VERTEX_SHADER,vertexShader));gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,fragShader));gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
    const loc=Object.fromEntries(['eye','dir','zoom','tilt'].map(k=>[k,gl.getUniformLocation(pr,k)])),attrs=['position','uv','tint'].map(n=>gl.getAttribLocation(pr,n));
    attrs.forEach(v=>gl.enableVertexAttribArray(v));
    const materials={};
    for(const [k,src] of Object.entries(textures)){
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      if((src.width&(src.width-1))||(src.height&(src.height-1))){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);}
      materials[k]=t;
    }
    const buffers={};
    for(const [room,mesh] of Object.entries(models)){buffers[room]=[];for(const [k,verts] of Object.entries(mesh)){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);buffers[room].push([b,materials[k],verts.length/8]);}}
    return ()=>{
      gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.62,.79,.85,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(loc.eye,px,cameraHeight(),pz);gl.uniform2f(loc.dir,Math.sin(yaw),Math.cos(yaw));gl.uniform2f(loc.zoom,zoom()*2/canvas.width,zoom()*2/canvas.height);gl.uniform2f(loc.tilt,Math.sin(pitch),Math.cos(pitch));
      for(const [b,t,n] of buffers[place]){gl.bindTexture(gl.TEXTURE_2D,t);gl.bindBuffer(gl.ARRAY_BUFFER,b);for(let i=0;i<3;i++)gl.vertexAttribPointer(attrs[i],[3,2,3][i],gl.FLOAT,false,32,[0,12,20][i]);gl.drawArrays(gl.TRIANGLES,0,n);}
    };
  }
  // Canvas-only fallback uses the same triangle meshes, z buffer and perspective-correct UVs.
  function createCPU(ctx){
    const maps={};
    for(const [name,t] of Object.entries(textures)){maps[name]={w:t.width,h:t.height,rgba:t.getContext('2d').getImageData(0,0,t.width,t.height).data};}
    let buf=null,depth=null;
    return ()=>{
      const w=canvas.width,h=canvas.height,f=zoom(),cy=h*.5,co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),height=cameraHeight();
      if(!buf||buf.width!==w||buf.height!==h){buf=ctx.createImageData(w,h);depth=new Float32Array(w*h);}
      const target=buf.data;depth.fill(0);
      for(let i=0;i<target.length;i+=4){target[i]=158;target[i+1]=201;target[i+2]=217;target[i+3]=255;}
      function raster(a,b,c,tex,tint){
        const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<.001)return;
        const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
        const ax=(b[1]-c[1])/den,bx=(c[1]-a[1])/den,ay=(c[0]-b[0])/den,by=(a[0]-c[0])/den;
        let l0=ax*(x0+.5-c[0])+ay*(y0+.5-c[1]),l1=bx*(x0+.5-c[0])+by*(y0+.5-c[1]);
        for(let yy=y0;yy<=y1;yy++,l0+=ay,l1+=by){let i=yy*w+x0,t0=l0,t1=l1;
          for(let xx=x0;xx<=x1;xx++,i++,t0+=ax,t1+=bx){const t2=1-t0-t1;if(t0<-.00002||t1<-.00002||t2<-.00002)continue;
            const iz=t0*a[2]+t1*b[2]+t2*c[2];if(iz<depth[i])continue;
            const u=(t0*a[3]+t1*b[3]+t2*c[3])/iz,v=(t0*a[4]+t1*b[4]+t2*c[4])/iz;
            const tu=Math.min(tex.w-1,Math.floor((u-Math.floor(u))*tex.w)),tv=Math.min(tex.h-1,Math.floor((v-Math.floor(v))*tex.h)),j=(tv*tex.w+tu)*4;
            if(tex.rgba[j+3]<128)continue;depth[i]=iz;const o=i*4;target[o]=tex.rgba[j]*tint[0];target[o+1]=tex.rgba[j+1]*tint[1];target[o+2]=tex.rgba[j+2]*tint[2];
          }
        }
      }
      for(const [mat,verts] of Object.entries(models[place])){
        const tex=maps[mat];
        for(let i=0;i<verts.length;i+=24){
          const tri=[];
          for(let j=i;j<i+24;j+=8){const dx=verts[j]-px,dz=verts[j+2]-pz;const groundZ=dx*si+dz*co,up=verts[j+1]-height;tri.push([dx*co-dz*si,up*cp+groundZ*sp,groundZ*cp-up*sp,verts[j+3],verts[j+4]]);}
          const visible=[];
          for(let m=0;m<3;m++){const a=tri[m],b=tri[(m+1)%3];if(a[2]>=.065)visible.push(a);if((a[2]>=.065)!==(b[2]>=.065)){const t=(.065-a[2])/(b[2]-a[2]);visible.push(a.map((v,i)=>v+t*(b[i]-v)));}}
          if(visible.length<3)continue;
          const screen=visible.map(([x,y,z,u,v])=>[w/2+x*f/z,cy-y*f/z,1/z,u/z,v/z]);
          const tint=verts.slice(i+5,i+8);
          for(let n=1;n<screen.length-1;n++)raster(screen[0],screen[n],screen[n+1],tex,tint);
        }
      }
      ctx.putImageData(buf,0,0);
    };
  }
  const limits={home:[-4.44,-2.29,4.44,6.28],street:[-9.62,-3.71,9.61,4.20]};
  function free(x,z){const [l,n,r,f]=limits[place];return x>=l&&x<=r&&z>=n&&z<=f&&!blockers[place].some(([a,b,c,d])=>x>a-.10&&x<c+.10&&z>b-.10&&z<d+.10);}
  // Invert the same yaw/pitch projection used by both renderers.
  function cameraRay(sx,sy){
    const u=(sx-canvas.width*.5)/zoom(),v=(canvas.height*.5-sy)/zoom();
    const co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const forward=cp+v*sp;
    return {x:si*forward+co*u,y:v*cp-sp,z:co*forward-si*u};
  }
  function pick(ray){
    if(Math.abs(ray.z)<.00001)return null;
    let closest=Infinity,choice=null;
    for(const [id,g] of Object.entries(goals[place])){
      const [x,y,z,w,h]=g.hit,t=(z-pz)/ray.z,wx=px+ray.x*t,wy=cameraHeight()+ray.y*t;
      if(t>.06&&t<closest&&wx>=x&&wx<=x+w&&wy>=y&&wy<=y+h){closest=t;choice=id;}
    }
    return choice;
  }
  function near(){
    if(!canvas)return null;
    const id=pick(cameraRay(canvas.width*.5,canvas.height*.5)),g=goals[place][id];
    return g&&Math.hypot(px-g.x,pz-g.z)<1.05?id:null;
  }
  function getState(){return {place,phone,nearby:near(),moving:walk,lookMode};}
  function changed(){const s=getState(),k=JSON.stringify(s);if(k!==lastState){lastState=k;events.onChange?.(s);}}
  function stop(){travel=[];autoGoal=null;nextGoal=null;held.clear();walk=false;}
  function turn(rad){if(!Number.isFinite(rad)||modal())return false;yaw=wrap(yaw+rad);changedView=true;changed();return true;}
  function setPhone(v){if(v&&place!=='home')return false;stopMouseLook();stop();phone=!!v;changedView=true;changed();return true;}
  function enter(id){const next=nextGoal;stopMouseLook();stop();pitch=.056;
    if(id==='exit'){place='street';px=-7.47;pz=.02;yaw=.69;}
    else {place='home';px=3.27;pz=5.59;yaw=-2.31;}
    changedView=true;changed();
    if(next)moveTo(next);
  }
  function perform(id){if(phone||modal())return false;stopMouseLook();if(id==='home'||id==='exit')enter(id);else{stop();if(id==='phone')events.onPhone?.();else events.onDoor?.(id);changed();}return true;}
  function interact(){const id=near();return id?perform(id):false;}
  // A small walkability grid keeps tap-to-walk routes clear of table corners and residents.
  function routeTo(x,z){
    const [l,n,r,f]=limits[place],cell=.18,w=Math.ceil((r-l)/cell)+1,h=Math.ceil((f-n)/cell)+1;
    const gx=i=>l+(i%w)*cell,gz=i=>n+Math.floor(i/w)*cell;
    const start=clamp(Math.round((px-l)/cell),0,w-1)+w*clamp(Math.round((pz-n)/cell),0,h-1);
    const queue=[start],parents=new Int32Array(w*h);parents.fill(-1);parents[start]=start;
    let end=start,score=Infinity;
    for(let k=0;k<queue.length;k++){
      const at=queue[k],ax=gx(at),az=gz(at),dist=(ax-x)**2+(az-z)**2;
      if(dist<score){score=dist;end=at;if(dist<cell*cell*.45)break;}
      for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
        const xx=(at%w)+dx,zz=Math.floor(at/w)+dz,index=xx+w*zz;
        if(xx<0||zz<0||xx>=w||zz>=h||parents[index]!==-1)continue;
        if(!free(gx(index),gz(index))||(dx&&dz&&(!free(gx(index),az)||!free(ax,gz(index)))))continue;
        parents[index]=at;queue.push(index);
      }
    }
    if(score>cell*cell*3)return [];
    const path=[];for(let at=end;at!==start;at=parents[at])path.push([gx(at),gz(at)]);path.reverse();
    if(free(x,z))path.push([x,z]);return path;
  }
  function moveTo(id){
    if(phone||modal())return false;
    stopMouseLook();stop();
    const original=id;
    if(!goals[place][id]){
      if(place==='street'&&id==='phone')id='home';else if(place==='home'&&goals.street[id]&&id!=='home')id='exit';else return false;
      nextGoal=original;
    }
    const g=goals[place][id];travel=routeTo(g.x,g.z);
    if(!travel.length){nextGoal=null;return false;}
    autoGoal=id;changedView=true;return true;
  }
  function modal(){return !!document.querySelector('dialog[open]');}
  const actionKeys=new Set(['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown',' ','e']);
  function ignoreFocused(el,key){return !!el?.closest?.('input,textarea,select,[contenteditable=true]') || ((key===' '||key==='enter') && !!el?.closest?.('button,a,summary'));}
  function add(el,type,fn,opts){el.addEventListener(type,fn,opts);handlers.push(()=>el.removeEventListener(type,fn,opts));}
  function syncMode(mode){
    if(lookMode===mode)return;
    lookMode=mode;hoverLast=null;changed();
  }
  function hoverFallback(attempt){
    if(attempt!==lockAttempt||!wantsLook||phone||modal()||document.pointerLockElement===canvas)return;
    syncMode('hover');
  }
  function stopMouseLook(){
    const wasActive=wantsLook||lookMode!=='off'||(canvas&&document.pointerLockElement===canvas);
    wantsLook=false;++lockAttempt;activePointer=null;hoverLast=null;
    if(wasActive){suppressClickUntil=performance.now()+180;held.clear();}
    if(canvas&&document.pointerLockElement===canvas){try{document.exitPointerLock();}catch{}}
    syncMode('off');
  }
  function startMouseLook(){
    if(!canvas||phone||modal())return false;
    if(lookMode==='locked')return true;
    stop();activePointer=null;wantsLook=true;
    const attempt=++lockAttempt;
    canvas.focus({preventScroll:true});
    if(!canvas.requestPointerLock){hoverFallback(attempt);return true;}
    // A sandboxed iframe or unsupported browser can decline the request.
    try{
      const pending=canvas.requestPointerLock();
      if(pending?.catch)pending.catch(()=>hoverFallback(attempt));
      setTimeout(()=>{if(document.pointerLockElement!==canvas)hoverFallback(attempt);},220);
    }catch{hoverFallback(attempt);}
    return true;
  }
  function look(dx,dy){
    if(!Number.isFinite(dx)||!Number.isFinite(dy)||(!dx&&!dy))return;
    const nextPitch=clamp(pitch+dy,-pi/2,pi/2);
    if(!dx&&nextPitch===pitch)return;
    yaw=wrap(yaw+dx);pitch=nextPitch;changedView=true;changed();
  }
  // With no pointer lock the OS cursor has a finite range. Turn from the
  // animation clock near either edge, even after pointer events stop arriving.
  function edgeSpeed(position,start,end){
    if(end<=start)return 0;
    const margin=Math.min(76,(end-start)*.14);
    const left=clamp((start+margin-position)/margin,0,1);
    const right=clamp((position-end+margin)/margin,0,1);
    return right*right-left*left;
  }
  function advanceEdgeLook(dt){
    if(lookMode!=='hover'||!hoverLast||dt<=0)return;
    const rect=canvas.getBoundingClientRect();
    const dx=edgeSpeed(hoverLast[0],Math.max(0,rect.left),Math.min(innerWidth,rect.right));
    const dy=edgeSpeed(hoverLast[1],Math.max(0,rect.top),Math.min(innerHeight,rect.bottom));
    look(dx*2.7*dt,dy*1.65*dt);
  }
  function floorMove(ray){
    if(ray.y>=-.025)return;
    const t=-cameraHeight()/ray.y,wx=px+ray.x*t,wz=pz+ray.z*t;
    if(free(wx,wz)){stopMouseLook();stop();travel=routeTo(wx,wz);}
  }
  function input(){
    add(document,'pointerlockchange',()=>{
      if(document.pointerLockElement===canvas){
        if(wantsLook&&!phone&&!modal())syncMode('locked');else stopMouseLook();
      }else if(lookMode==='locked')stopMouseLook();
    });
    add(document,'pointerlockerror',()=>hoverFallback(lockAttempt));
    add(document,'mousemove',e=>{
      if(lookMode==='locked'&&document.pointerLockElement===canvas&&!phone&&!modal())look(e.movementX*.0026,e.movementY*.0026);
    });
    add(window,'keydown',e=>{const k=e.key.toLowerCase();
      if(k==='escape'&&(lookMode!=='off'||wantsLook)){stopMouseLook();return;}
      if(e.altKey||e.metaKey||e.ctrlKey||!actionKeys.has(k)||modal()||ignoreFocused(e.target,k))return;
      if(phone&&!(e.target===canvas&&['arrowleft','arrowright'].includes(k)))return;
      if(k===' '||k==='e'){if(!e.repeat){e.preventDefault();interact();}return;}
      e.preventDefault();autoGoal=null;nextGoal=null;travel=[];held.add(k);
    });
    add(window,'keyup',e=>held.delete(e.key.toLowerCase()));
    add(window,'blur',()=>{stopMouseLook();stop();changed();});add(document,'visibilitychange',()=>{if(document.hidden){stopMouseLook();stop();lastFrame=0;changed();}});
    add(document,'pointermove',e=>{
      if(lookMode!=='hover'||e.pointerType!=='mouse'||phone||modal())return;
      const previous=hoverLast;
      hoverLast=[e.clientX,e.clientY];
      if(previous)look((e.clientX-previous[0])*.0042,(e.clientY-previous[1])*.0042);
    },true);
    add(document,'pointerout',e=>{
      // A fast exit can cross the whole edge band between two move events.
      if(lookMode==='hover'&&e.pointerType==='mouse'&&e.relatedTarget===null){
        hoverLast=[e.clientX,e.clientY];
      }
    },true);
    add(canvas,'pointerdown',e=>{
      if(modal()||e.button!==0||performance.now()<suppressClickUntil)return;
      if(lookMode==='locked'){
        if(e.shiftKey){const ray=cameraRay(canvas.width*.5,canvas.height*.5);stopMouseLook();floorMove(ray);}
        else {const id=pick(cameraRay(canvas.width*.5,canvas.height*.5));if(id)moveTo(id);}
        return;
      }
      canvas.focus({preventScroll:true});if(e.pointerType!=='mouse')canvas.setPointerCapture?.(e.pointerId);
      activePointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,drag:false};
    });
    add(canvas,'pointermove',e=>{
      if(modal()||lookMode==='locked')return;
      if(lookMode==='hover'&&e.pointerType==='mouse')return;
      if(!activePointer||activePointer.id!==e.pointerId)return;
      const q=activePointer;
      if(Math.hypot(e.clientX-q.x,e.clientY-q.y)>5)q.drag=true;
      if(q.drag){travel=[];autoGoal=null;nextGoal=null;const scale=3.15/Math.max(220,canvas.clientWidth);look((q.lastX-e.clientX)*scale,(q.lastY-e.clientY)*scale);}
      q.lastX=e.clientX;q.lastY=e.clientY;
    });
    add(canvas,'pointercancel',()=>{activePointer=null;});
    add(canvas,'pointerup',e=>{const q=activePointer;activePointer=null;
      if(!q||q.id!==e.pointerId||q.drag||phone||modal()||performance.now()<suppressClickUntil)return;
      const b=canvas.getBoundingClientRect();
      const ray=lookMode==='hover'&&!e.shiftKey?cameraRay(canvas.width*.5,canvas.height*.5):cameraRay((e.clientX-b.left)/b.width*canvas.width,(e.clientY-b.top)/b.height*canvas.height);
      if(e.shiftKey){floorMove(ray);return;}
      const id=pick(ray);if(id){moveTo(id);return;}
      if(e.pointerType==='mouse'){if(lookMode!=='hover')startMouseLook();}
      else floorMove(ray);
    });
  }
  function approachAngle(target,dt){const a=wrap(target-yaw),rate=dt*4.7;yaw=wrap(yaw+clamp(a,-rate,rate));return Math.abs(a)<.05;}
  function advance(dt){
    if(modal()){if(wantsLook||lookMode!=='off')stopMouseLook();if(held.size||walk){held.clear();walk=false;changed();}return;}
    advanceEdgeLook(dt);
    const prev=walk;walk=false;
    const rot=Number(held.has('arrowright'))-Number(held.has('arrowleft'));
    if(rot){yaw=wrap(yaw+rot*dt*1.9);changedView=true;}
    if(!phone){
      let f=Number(held.has('w')||held.has('arrowup'))-Number(held.has('s')||held.has('arrowdown')),a=Number(held.has('d'))-Number(held.has('a'));
      if(f||a){const m=Math.hypot(f,a),speed=2.5*dt/m,dx=(Math.sin(yaw)*f+Math.cos(yaw)*a)*speed,dz=(Math.cos(yaw)*f-Math.sin(yaw)*a)*speed;
        const ox=px,oz=pz;if(free(px+dx,pz))px+=dx;if(free(px,pz+dz))pz+=dz;walk=ox!==px||oz!==pz;
      }else if(travel.length){
        let budget=3.4*dt;pitch+=clamp(.075-pitch,-dt*1.8,dt*1.8);const aim=travel[Math.min(travel.length-1,4)];approachAngle(Math.atan2(aim[0]-px,aim[1]-pz),dt);
        while(travel.length&&budget>0){const [x,z]=travel[0],dx=x-px,dz=z-pz,dist=Math.hypot(dx,dz);if(dist<=budget){px=x;pz=z;budget-=dist;travel.shift();}else{px+=dx*budget/dist;pz+=dz*budget/dist;budget=0;}}walk=true;
      }else if(autoGoal){const g=goals[place][autoGoal],aimY=autoGoal==='phone'?.55:1.38;const wanted=Math.atan2(cameraHeight()-aimY,Math.hypot(g.look[0]-px,g.look[1]-pz));pitch+=clamp(wanted-pitch,-dt*3.8,dt*3.8);changedView=true;if(approachAngle(Math.atan2(g.look[0]-px,g.look[1]-pz),dt)&&Math.abs(wanted-pitch)<.05){const action=autoGoal;autoGoal=null;perform(action);}}
    }
    if(walk)step+=dt*9;
    changedView=changedView||walk||prev!==walk;if(changedView)changed();
  }
  let gpu=false;
  function resize(){
    const cw=Math.max(1,canvas.clientWidth||640),ch=Math.max(1,canvas.clientHeight||360),w=Math.min(gpu?720:480,Math.max(300,Math.round(cw*.75))),h=Math.max(120,Math.round(w*ch/cw));
    if(canvas.width===w&&canvas.height===h)return;canvas.width=w;canvas.height=h;changedView=true;
  }
  function loop(ms){raf=requestAnimationFrame(loop);if(document.hidden){lastFrame=0;return;}const dt=lastFrame?Math.min((ms-lastFrame)/1000,.09):0;lastFrame=ms;clock+=dt;resize();advance(dt);if(changedView&&(gpu||ms-lastRender>33)){renderer();lastRender=ms;changedView=false;}}
  function init(callbacks={}){
    cancelAnimationFrame(raf);for(const fn of handlers.splice(0))fn();events=callbacks;canvas=document.getElementById('world');
    if(!canvas)return false;canvas.tabIndex=0;canvas.style.touchAction='none';canvas.style.imageRendering='pixelated';
    if(!textures.white){artwork();people();makeHome();makeStreet();}
    let gl;try{gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:true,stencil:false,powerPreference:'low-power'});}catch{}
    if(gl){gpu=true;renderer=createGL(gl);}else{gpu=false;renderer=createCPU(canvas.getContext('2d',{alpha:false}));}
    stop();place='home';phone=true;px=-.50;pz=.16;yaw=-.06;pitch=.056;lookMode='off';wantsLook=false;lastState='';lastFrame=0;changedView=true;
    resize();renderer();input();changed();raf=requestAnimationFrame(loop);return true;
  }
  window.World={init,getState,setPhone,interact,moveTo,turn,startMouseLook,stopMouseLook};
})();
