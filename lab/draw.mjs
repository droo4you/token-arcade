import {falling,surfaceY,hazardX} from './physics.mjs';

export function renderer(canvas,reduce){
  const c=canvas.getContext('2d',{alpha:false});const art=new Image();art.src=new URL('./sprites/droober-atlas.png',import.meta.url).href;
  let w=0,h=0,r=0,camera=0,base=0,px=30,ok=false,lastId=-1,night=null;
  let scale=1;
  const rx=x=>(x-camera)*px+w*.27;
  const ry=y=>h*.69+(base-y)*px;
  const rnd=n=>((Math.sin(n*127.1+313.7)*43758.54)%1+1)%1;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function resize(){
    const a=canvas.clientWidth,b=canvas.clientHeight,n=Math.min(devicePixelRatio||1,2);
    if(w===a&&h===b&&r===n)return false;
    if(!a||!b)return false;
    w=a;h=b;r=n;canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);c.setTransform(r,0,0,r,0,0);
    px=clamp(Math.min(w/12.9,h/13.2),21,47);scale=clamp(px/33,.65,1.4);ok=false;return true;
  }
  function box(x,y,bw,bh,col,rad=4){
    if(bw<=0||bh<=0)return;
    c.fillStyle=col;
    if(rad&&c.roundRect){c.beginPath();c.roundRect(x,y,bw,bh,Math.min(rad,bw/2,bh/2));c.fill();}
    else c.fillRect(x,y,bw,bh);
  }
  function path(points,col){
    c.fillStyle=col;c.beginPath();c.moveTo(...points[0]);for(let j=1;j<points.length;j++)c.lineTo(...points[j]);c.closePath();c.fill();
  }
  function line(x1,y1,x2,y2,col,width=1){
    c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
  }
  function ball(x,y,rad,col){if(rad<0)return;c.fillStyle=col;c.beginPath();c.arc(x,y,rad,0,Math.PI*2);c.fill();}
  function text(t,x,y,n,col,align='left',weight='800',max){
    c.fillStyle=col;c.font=weight+' '+Math.max(n,8)+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';if(max)c.fillText(t,x,y,max);else c.fillText(t,x,y);
  }
  const titles={ticket:'GAME NIGHT',channel:'LETTERS',stage:'LIVE SHOW',chart:'TOKEN ARCADE',vault:'VAULT OPS',awning:'PLAYERS',lift:'LOAD-IN',spring:'BOUNCE',swarm:'EASY APPLY',crumble:'JOB LISTING',ghost:'$400K · 4 DAYS',shutter:'SECURITY'};
  const tint={ticket:'#f0b980',channel:'#a6caef',stage:'#df95b7',chart:'#90d9bb',vault:'#c4b58c',awning:'#f5ca9c',lift:'#b3acdf',spring:'#e9cc80',swarm:'#f5a096',crumble:'#d4acd8',ghost:'#d3c5f1',shutter:'#c4b58c'};
  function background(s){
    const [top,mid,accent]=s.level.palette;
    if(!ok||lastId!==s.index){night=c.createLinearGradient(0,0,0,h);night.addColorStop(0,top);night.addColorStop(.66,mid);night.addColorStop(1,top);ok=true;lastId=s.index;}
    c.fillStyle=night;c.fillRect(0,0,w,h);
    const lampX=w*.77-camera*.11*px;
    const lampY=h*.39;
    c.fillStyle=accent+'15';c.beginPath();c.arc(lampX,lampY,Math.min(w,h)*.28,0,7);c.fill();
    c.fillStyle=accent+'25';c.beginPath();c.arc(lampX,lampY,Math.min(w,h)*.18,0,7);c.fill();
    for(let layer=0;layer<2;layer++){
      const offset=camera*(layer?.28:.15)*px,step=(layer?65:93)*scale;
      const baseY=h*(layer?.76:.66),start=Math.floor(offset/step)-2;
      for(let i=start;i<start+Math.ceil(w/step)+5;i++){
        const x=i*step-offset,buildH=(32+rnd(i+445+layer)*112)*scale,buildW=step*(.5+rnd(i+12)*.38);
        const tone=layer?top+'9c':top+'60';
        box(x,baseY-buildH,buildW,buildH+40,tone,2);
        for(let vx=x+7*scale;vx<x+buildW-5;vx+=12*scale)for(let vy=baseY-buildH+12*scale;vy<baseY-7;vy+=14*scale)
          if(rnd(i+vx*0+Math.round((vx-x)*7)+Math.round((vy-baseY)*3))>.58)box(vx,vy,4.5*scale,2.5*scale,accent+(layer?'42':'2c'),1);
      }
    }
    const floor=ry(-6.8);
    for(let k=0;k<6;k++){const y=floor+k*k*2.8;line(0,y,w,y,accent+'2c');}
    const interval=74*scale;
    for(let i=-10;i<25;i++){const x=i*interval-(camera*px*.8)%interval;line(w*.5+(x-w*.5)*.4,floor,x,h,accent+'22');}
    text(s.level.place.toUpperCase(),12,h*.93,10,'#ebe8ff65','left','700');
  }
  function prop(s,p,j,x,end,y,impact){
    const bw=end-x,center=(x+end)/2,accent=s.level.palette[2];
    if(p.kind==='ticket'){
      for(let row=0;row<3;row++){
        const step=(row+1)*7.8*scale,seatW=9*scale;
        const sx=x+bw*.15-row*7*scale,sy=y-step-12*scale;
        box(sx,sy,bw*.74+row*8*scale,10*scale,impact?'#33456c':'#2b2e53',2);
        for(let col=0;col<(bw*.74/seatW);col++){
          const bx=sx+col*seatW+2;box(bx,sy+2,seatW*.7,3,impact?(rnd(col+row*7)>.48?'#ffe3ba':'#87e6d6'):'#778bb2',1);
          if(impact&&rnd(col*4+row*3)>.65)ball(bx+2,sy-1,2.1*scale,['#fa8e9f','#ffdda4','#bbdcf9'][col%3]);
        }
      }
      for(const pole of [x+bw*.12,end-bw*.12]){
        line(pole,y-14*scale,pole,y-66*scale,'#8793b7',2*scale);
        box(pole-10*scale,y-66*scale,21*scale,6*scale,impact?'#ffe7a3':'#7185ac',2);
        if(impact)path([[pole-11*scale,y-61*scale],[pole+11*scale,y-61*scale],[pole+44*scale,y-15*scale],[pole-44*scale,y-15*scale]],accent+'20');
      }
      if(impact){text('CLIPPERS   /   DODGERS   /   KINGS',center,y-83*scale,11*scale,'#fff3d9','center','900',bw*.96);}
    } else if(p.kind==='channel'){
      for(let i=0;i<Math.min(3,Math.floor(bw/(31*scale)));i++){
        const cx=x+10*scale+i*31*scale;
        box(cx,y-35*scale,27*scale,21*scale,impact?'#b3f4ef':'#8588c1',4);
        text(['#','#','●'][i],cx+13.5*scale,y-25*scale,14*scale,'#222c53','center');
        path([[cx+5*scale,y-16*scale],[cx+12*scale,y-16*scale],[cx+5*scale,y-10*scale]],impact?'#b3f4ef':'#8588c1');
      }
    } else if(p.kind==='stage'){
      line(x+4,y-12*scale,x+4,y-57*scale,'#202240',3*scale);
      line(end-4,y-12*scale,end-4,y-57*scale,'#202240',3*scale);
      line(x+4,y-56*scale,end-4,y-56*scale,'#202240',3*scale);
      for(let j=0;j<4;j++){const a=x+bw*(j+1)/5;ball(a,y-53*scale,3*scale,impact?'#ffedba':'#e8aac5');if(impact)path([[a-3,y-52*scale],[a+3,y-52*scale],[a+18,y-12*scale],[a-18,y-12*scale]],'#ffd3862a');}
    } else if(p.kind==='chart'){
      for(let i=0;i<6;i++){const at=x+(i+.55)*bw/6,H=(10+i*3+rnd(i+j)*18)*scale,cy=y-H/2-13*scale;line(at,cy-H*.63,at,cy+H*.63,'#cce8be',1.4);box(at-3*scale,cy-H/2,6*scale,H,i%3===1?'#feaaa4':'#b1efd3',1);}
    } else if(p.kind==='vault'){
      box(center-26*scale,y-62*scale,52*scale,44*scale,'#72798f',6);
      ball(center,y-39*scale,15*scale,'#2d3653');ball(center,y-39*scale,10*scale,'#b8bdcd');for(let i=0;i<4;i++)line(center,y-39*scale,center+Math.cos(i*1.57)*13*scale,y-39*scale+Math.sin(i*1.57)*13*scale,'#2c3553',2.5);
    } else if(p.kind==='awning'){
      const l=rx(p.a+1.72),rr=rx(p.b-1.46),yy=y-1.2*px;
      line(l,y+1,l,yy,'#d38c9b',2);line(rr,y+1,rr,yy,'#d38c9b',2);
      box(l,yy-16*scale,rr-l,16*scale,'#402845',2);
      for(let i=0;i<rr-l;i+=16*scale)box(l+i,yy-15*scale,Math.min(8*scale,rr-l-i),14*scale,'#e0a681',0);
    } else if(p.kind==='shutter'){
      const closed=Math.cos(s.t*4.7)>.17;
      const x=rx((p.a+p.b)/2);
      line(x,y-69*scale,x,y+4,'#353660',4);
      box(x-12*scale,y-60*scale,24*scale,closed?53*scale:21*scale,closed?'#f5888b':'#b6f4bd',3);
    } else if(p.kind==='spring'){
      path([[center-20*scale,y-3],[center-9*scale,y-19*scale],[center+9*scale,y-19*scale],[center+20*scale,y-3]],'#d59a42');
      line(center-15*scale,y-9*scale,center+15*scale,y-9*scale,'#fff1a9',2.3);
      text('⌃',center,y-25*scale,16*scale,'#ffe89d','center');
    } else if(p.kind==='swarm'){
      const a=rx(hazardX(p,s.t)),b=y-23*scale+Math.sin(s.t*7)*3*scale;
      box(a-15*scale,b-8*scale,30*scale,16*scale,'#88264f',5);
      box(a-7*scale,b-3*scale,14*scale,5*scale,'#fff0c2',2);
      line(a-23*scale,b-6*scale,a+23*scale,b-6*scale,'#ff9fbb',2);
    } else if(p.kind==='exit'){
      const start=x+px*.85,yy=y-57*scale;
      box(start,yy,55*scale,54*scale,'#10172a',8);
      box(start+4*scale,yy+5*scale,47*scale,41*scale,'#434b71',4);
      box(start+10*scale,yy+13*scale,35*scale,21*scale,'#0d1932',2);
      line(start+15*scale,yy+19*scale,start+40*scale,yy+19*scale,'#69f1cc',2.6);
      text('8MB',start+27*scale,yy+38*scale,8*scale,'#e5f9f4','center');
      text('SAVE',start+29*scale,yy-8*scale,12*scale,'#fff1bc','center');
    }
  }
  function platform(s,p,j){
    const x=rx(p.a),end=rx(p.b),bw=end-x;
    if(end< -55||x>w+55)return;
    let y=ry(surfaceY(p,s.t)),ghost=p.kind==='ghost',broken=falling(s,j);
    if(broken){const off=(s.t-s.tripped.get(j));if(off>.62)return;y+=off*off*160;}
    const depth=ghost?10*scale:p.kind==='wall'?px*4.5:17*scale;
    c.save();if(ghost||broken)c.globalAlpha=ghost?.42:.63;
    const accent=s.level.palette[2],front=tint[p.kind]||'#99a5d3';
    const impact=s.ground===j||s.checkpoint===j&&!!p.note;
    prop(s,p,j,x,end,y,impact);
    path([[x,y],[end,y],[end+10*scale,y-8*scale],[x+10*scale,y-8*scale]],impact?'#fff0c1':accent);
    box(x,y,bw,depth,p.kind==='ticket'?'#b36f54':'#2b2c52',3);
    box(x+2,y+2,bw-4,depth-4,p.kind==='wall'?'#4c5f86':front,2);
    if(p.kind==='wall')for(let k=0;k<depth-10;k+=13*scale)line(x+2,y+k+10,end-2,y+k+0,'#d4cba880',2);
    if(p.kind==='ticket'){for(const at of [x+12*scale,end-12*scale]){ball(at,y+depth/2,4*scale,'#3f3a58');}}
    if(p.kind==='belt')for(let k=x+10*scale;k<end-7;k+=14*scale)text('›',k+(s.t*12%5),y+depth/2,13*scale,'#282949','center');
    const label=titles[p.kind]||(p.a===0?'START':null);
    if(label&&bw>56*scale)text(label,(x+end)/2,y+depth/2,9.5*scale,'#171b32','center','900',bw-8*scale);
    if(p.amp){line(x+4,y+3,x+4,y+46*scale,'#a9a8dc70');line(end-4,y+3,end-4,y+46*scale,'#a9a8dc70');}
    if(p.hook){const hx=rx(p.hook),hy=ry(5.1);c.lineWidth=4*scale;c.strokeStyle='#ffdf87';c.beginPath();c.arc(hx,hy,9*scale,0,7);c.stroke();text('HOOK',hx,hy-17*scale,9*scale,'#ffecb3','center');}
    c.restore();
  }
  function runner(s){
    const x=rx(s.x),y=ry(s.y),anchor=s.level.platforms.find(p=>p.hook)?.hook;
    if(s.hook&&anchor!=null)line(rx(anchor),ry(5.1),x,y-px*1.1,'#ffe492',2.3*scale);
    if(s.ground!==null){c.fillStyle='#16142c64';c.beginPath();c.ellipse(x+2,y+1.3,px*.42,px*.11,0,0,7);c.fill()}
    if(!reduce&&s.pulse&&!['story','retry'].includes(s.fx)){
      const f=clamp(s.pulse/.6,0,1);
      for(let i=0;i<6;i++){const at=i*1.05,rad=18*scale+(1-f)*32*scale;ball(x+Math.cos(at)*rad,y-13*scale+Math.sin(at)*rad,Math.max(f*3*scale,1),'#ffe4ab');}
    }
    let frame=s.ground===null?11:Math.abs(s.vx)>1?4+Math.floor(s.t*14)%6:Math.floor(s.t*4)%4;
    if(reduce)frame=s.ground===null?11:0;
    const size=px*2.75;
    c.save();c.translate(x,y);c.scale(s.dir,s.slide?.66:1);
    if(art.complete&&art.naturalWidth===640)c.drawImage(art,frame%4*160,Math.floor(frame/4)*160,160,160,-size*.5,-size*.925,size,size);
    else {box(-size*.2,-size*.43,size*.4,size*.43,'#d3e671',5);ball(0,-size*.54,size*.23,'#a9e6f7');ball(size*.02,-size*.51,size*.163,'#ffc1e0');ball(size*.09,-size*.54,2,'#32264b');}
    c.restore();
  }
  return {
    reset(){camera=0;base=0;lastId=-1;ok=false;},
    frame(s,dt){
      if(resize()||!s.started){camera=s.x;base=0}
      if(!w||!h)return;
      const fx=s.x+clamp(s.vx*.13,-1.2,1.7),fy=clamp(s.y-1.7,-1.1,3.5);
      camera+=(fx-camera)*(1-Math.exp(-dt*11));
      base+=(fy-base)*(1-Math.exp(-dt*5.5));
      background(s);s.level.platforms.forEach((p,i)=>platform(s,p,i));runner(s);
      if(s.fx==='retry'&&s.pulse>.15){box(0,0,w,h,'#fdb7bf22',0);text('404 / TRY AGAIN',w*.5,h*.48,16,'#fff3ef','center');}
    },
  };
}
