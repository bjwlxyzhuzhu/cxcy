/* eslint-disable */
(function(g){
const D=typeof module!=='undefined'?require('./data.js'):g.GData, MAP=typeof module!=='undefined'?require('./map.json'):g.GMap;
const R=.34, hyp=Math.hypot;
const RECT=[]; // [x0,y0,x1,y1,low]
MAP.walls.forEach(([a,b,c,d])=>RECT.push([Math.min(a,c)-.21,Math.min(b,d)-.21,Math.max(a,c)+.21,Math.max(b,d)+.21,0]));
MAP.crates.forEach(([x,y,s])=>RECT.push([x-s/2,y-s/2,x+s/2,y+s/2,1])); MAP.desks.forEach(([x,y,w,d])=>RECT.push([x-w/2,y-d/2,x+w/2,y+d/2,1]));
RECT.push([-2.3,7.3,2.3,8.3,0]);
const CIRC=[...MAP.plants.map(p=>[p[0],p[1],.3]),...MAP.machines.map(p=>[p[0],p[1],.62])];
function push(p,r,ex){ for(let k=0;k<2;k++){
 for(const q of (ex?RECT.concat(ex):RECT)){ const nx=Math.max(q[0],Math.min(p.x,q[2])),ny=Math.max(q[1],Math.min(p.y,q[3])); let dx=p.x-nx,dy=p.y-ny,d=hyp(dx,dy);
  if(d<r){ if(d<1e-6){ const l=p.x-q[0],rr=q[2]-p.x,b=p.y-q[1],t=q[3]-p.y,m=Math.min(l,rr,b,t); if(m===l)p.x=q[0]-r; else if(m===rr)p.x=q[2]+r; else if(m===b)p.y=q[1]-r; else p.y=q[3]+r; } else {p.x=nx+dx/d*r;p.y=ny+dy/d*r;} } }
 for(const c of CIRC){ const dx=p.x-c[0],dy=p.y-c[1],d=hyp(dx,dy)||1e-6; if(d<c[2]+r){p.x=c[0]+dx/d*(c[2]+r);p.y=c[1]+dy/d*(c[2]+r);} } } }
function seg(q,ax,ay,bx,by){ let t0=0,t1=1; for(const [o,d,lo,hi] of [[ax,bx-ax,q[0],q[2]],[ay,by-ay,q[1],q[3]]]){ if(Math.abs(d)<1e-9){if(o<lo||o>hi)return false;} else {let a=(lo-o)/d,b=(hi-o)/d; if(a>b)[a,b]=[b,a]; t0=Math.max(t0,a);t1=Math.min(t1,b); if(t0>t1)return false;} } return true; }
function los(a,b){ for(const q of RECT) if(!q[4]&&seg(q,a.x,a.y,b.x,b.y))return false; return true; }
function clearLine(a,b,ex){ const r=.36; for(const q of (ex?RECT.concat(ex):RECT)) if(seg([q[0]-r,q[1]-r,q[2]+r,q[3]+r],a.x,a.y,b.x,b.y))return false;
 for(const c of CIRC){ const dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy||1e-9,t=Math.max(0,Math.min(1,((c[0]-a.x)*dx+(c[1]-a.y)*dy)/L)); if(hyp(a.x+dx*t-c[0],a.y+dy*t-c[1])<c[2]+r)return false;} return true; }
// 导航网格
const G=.4,NX=Math.round(28/G)+1,NY=Math.round(16/G)+1,FREE=new Uint8Array(NX*NY),gx=i=>-14+i*G,gy=j=>-8+j*G;
for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){ const x=gx(i),y=gy(j); let ok=1; for(const q of RECT){const dx=x-Math.max(q[0],Math.min(x,q[2])),dy=y-Math.max(q[1],Math.min(y,q[3])); if(hyp(dx,dy)<R+.03){ok=0;break;}} if(ok)for(const c of CIRC)if(hyp(x-c[0],y-c[1])<c[2]+R+.03){ok=0;break;} FREE[j*NX+i]=ok; }
{ // 只留连通区
 const seen=new Uint8Array(NX*NY),st=[]; const s=Math.round((8.0-1.6)/G)*NX+Math.round(14/G); st.push(s);seen[s]=1; while(st.length){const c=st.pop(),i=c%NX,j=(c/NX)|0; for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=i+a,y=j+b,n=y*NX+x; if(x>=0&&y>=0&&x<NX&&y<NY&&FREE[n]&&!seen[n]){seen[n]=1;st.push(n);}}} for(let i=0;i<FREE.length;i++)FREE[i]=FREE[i]&&seen[i]; }
function cell(p,bl){ const ci=Math.round((p.x+14)/G),cj=Math.round((p.y+8)/G); let b=-1,bd=1e9; for(let r=0;r<6;r++){ for(let j=cj-r;j<=cj+r;j++)for(let i=ci-r;i<=ci+r;i++){ if(i<0||j<0||i>=NX||j>=NY)continue; const n=j*NX+i; if(!FREE[n]||(bl&&bl[n]))continue; const d=hyp(gx(i)-p.x,gy(j)-p.y); if(d<bd){bd=d;b=n;} } if(b>=0)return b; } return b; }
const gs=new Float32Array(NX*NY),from=new Int32Array(NX*NY),mark=new Int32Array(NX*NY); let gen=0;
function path(a,b,ex){ let bl=null; if(ex&&ex.length){bl=new Uint8Array(NX*NY); for(const q of ex)for(let j=0;j<NY;j++)for(let i=0;i<NX;i++) if(gx(i)>q[0]-.4&&gx(i)<q[2]+.4&&gy(j)>q[1]-.4&&gy(j)<q[3]+.4)bl[j*NX+i]=1;}
 const s=cell(a,bl),t=cell(b,bl); if(s<0||t<0)return []; gen++; const tx=t%NX,ty=(t/NX)|0,H=[]; const pushH=(f,n)=>{H.push([f,n]);let i=H.length-1;while(i){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}},pop=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[i][0]<=H[c][0])break;[H[c],H[i]]=[H[i],H[c]];i=c;}}return r;};
 gs[s]=0;mark[s]=gen;from[s]=-1;pushH(0,s); const closed=new Set(); let found=false;
 while(H.length){ const c=pop()[1]; if(closed.has(c))continue; closed.add(c); if(c===t){found=true;break;} const i=c%NX,j=(c/NX)|0; for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){ if(!di&&!dj)continue; const x=i+di,y=j+dj; if(x<0||y<0||x>=NX||y>=NY)continue; const n=y*NX+x; if(!FREE[n]||(bl&&bl[n]))continue; if(di&&dj&&(!FREE[j*NX+x]||!FREE[y*NX+i]))continue; const w=gs[c]+(di&&dj?1.414:1); if(mark[n]!==gen||w<gs[n]){mark[n]=gen;gs[n]=w;from[n]=c;pushH(w+hyp(x-tx,y-ty),n);} } }
 if(!found)return []; const o=[]; for(let c=t;c>=0;c=from[c])o.push({x:gx(c%NX),y:gy((c/NX)|0)}); return o.reverse(); }
const SPOTS=[[0,0],[-4.4,1.8],[4.4,1.8],[-10,4],[10,3.8],[-9.4,1.4],[9.3,1.5],[-12.6,-1.7],[12.4,-1.2],[-9.8,-3.4],[9.6,-3.4],[-4.4,-3.4],[4.4,-3.4],[0,-3],[-4.6,-5.8],[4.8,-5.2],[2,4.2],[-2,4.2],[-9,7],[9.6,7],[-8,-6.8],[9.6,-7.2],[2.2,-6.8],[-1.9,-6.9]].map(p=>({x:p[0],y:p[1]}));
function create(o){
 let seed=(o.seed||Date.now())>>>0; const rnd=()=>{seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};
 const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=rnd()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
 const diff=o.diff==null?1:o.diff, cs=D.CASES.find(x=>x.id===o.caseId)||D.CASES[rnd()*D.CASES.length|0];
 const S={t:0,left:o.time||[480,450,410,370,330][Math.min(4,diff)],phase:'hunt',caseId:cs.id,diff,win:null,why:'',ev:[],n:0}; let evs=[],eid=0; const say=(k,d)=>evs.push(Object.assign({id:++eid,k},d));
 const slots5=shuf([0,1,2,3,4]); let hs=shuf(MAP.spawn);
 const P=S.p=o.seats.map((s,i)=>{const c=s.role==='chaser',q=c?MAP.chaserSpawn:hs.pop();return{i,role:s.role,name:s.name||D.ROLES[s.role].n,human:!!s.human,x:q[0],y:q[1],f:0,mv:0,st:'ok',tr:0,sh:0,inv:0,stun:c?6:0,cd:c?14:6,q:null,act:0,ix:0,iy:0,use:0,panel:0,res:0,stat:{crack:0,save:0,ok:0,no:0,caught:0},ai:{}};});
 const ch=P.find(p=>p.role==='chaser'), hunters=P.filter(p=>p.role!=='chaser');
 const M=S.m=shuf(MAP.machines).slice(0,5).map((q,i)=>({i,x:q[0],y:q[1],pr:0,done:0,hide:0,pt:slots5[i],v:rnd()<.5?0:1,by:-1}));
 S.doors=[];S.noise=null;S.hint=0;S.line=0;S.hand=[];S.slots=[null,null,null,null];S.safe=0;S.mark=-1;S.counter=0;S.verify=0;
 const bad=shuf(cs.bad.slice(1)); bad.unshift(cs.bad[0]); let badN=0; const log=[]; let cid=0; const card=(n,src,w)=>{S.hand.push({id:cid++,n,src,w});}; const addBad=()=>{if(badN<bad.length){const b=bad[badN++];card(b[0],b[1],-1);return b[0];}return null;}; addBad();addBad();
 const tq=[18,16,15,14,12][Math.min(4,diff)], vis=[3.8,4.4,5,5.6,6.2][Math.min(4,diff)], cv=[2.9,3.1,3.28,3.42,3.52][Math.min(4,diff)], PV=3.45;
 const quickQ=p=>{const u=p.used=p.used||[];let l=D.QUICK.filter(q=>!u.includes(q.id));if(!l.length){p.used=[];l=D.QUICK;}const q=l[rnd()*l.length|0];p.used.push(q.id);return q;};
 const ask=(p,q,kind,extra)=>{const cut=S.hint>0&&kind==='m'?(()=>{S.hint=0;const w=[0,1,2].filter(x=>x!==q.a);return w[rnd()*2|0];})():-1; p.q=Object.assign({id:q.id,kind,t:tq,max:tq,cut,bt:p.human?0:3+rnd()*3},extra||{});};
 const noise=(x,y,who)=>{S.noise={x,y,t:4,id:++eid};};
 function rec(p,q,choice,ok){ p.stat[ok?'ok':'no']++; if(p.human)log.push({i:p.i,id:q.id,c:choice,ok,e:q.e}); }
 function answer(i,choice){ const p=P[i]; if(!p||!p.q||S.phase==='end')return; const Q=p.q;
  if(Q.kind==='fake'){ const ok=choice===Q.a; p.q=null; p.stat[ok?'ok':'no']++; if(ok){const n=addBad(); let m=M.filter(m=>!m.done).sort((a,b)=>b.pr-a.pr)[0]; if(m){m.hide=8;m.pr=Math.max(0,m.pr-.2);} say('fog',{i,n,m:m?m.i:-1});} else {p.cd=12;say('fakeNo',{i});} return; }
  const q=D.QMAP[Q.id]; const ok=choice===q.a; rec(p,q,choice,ok);
  if(Q.kind==='m'){ const m=M[Q.m]; p.q=null;m.by=-1; if(p.human)p.inv=3; if(ok){m.done=1;p.stat.crack++; const pt=m.pt; let got; if(pt<4){card(cs.slots[pt],cs.src[pt],pt);got=cs.slots[pt];} else {S.counter=1;got=cs.counter; const b=S.hand.findIndex(c=>c.n===cs.bad[0][0]); if(b>=0)S.hand.splice(b,1);} say('got',{i,m:m.i,pt,n:got,src:pt<4?cs.src[pt]:'反面证据',q:q.id}); if(M.every(m=>m.done)){S.phase='gate';S.safe=0;say('gate',{});} } else {m.pr=.6;m.v=1-m.v;noise(m.x,m.y);say('miss',{i,m:m.i,q:q.id,c:choice});} }
  else if(Q.kind==='t'){ p.q=null; if(ok){p.free=Math.max(.01,2.5-p.tr);say('self',{i,q:q.id});} else {p.wait=6;say('selfNo',{i,q:q.id,c:choice});} } }
 function skill(p){ if(p.cd>0||p.st!=='ok'||p.q||p.panel||S.phase==='end')return; const r=p.role; p.cd=D.ROLES[r].cd;
  if(r==='interviewer'){S.hint=1;say('sk',{i:p.i});} else if(r==='analyst'){S.line=6; if(S.phase==='gate'){const b=S.hand.find(c=>c.w<0&&c.id!==S.mark);if(b)S.mark=b.id;} say('sk',{i:p.i});}
  else if(r==='designer'){const x=p.x,y=p.y;S.doors.push({x,y,t:8});say('sk',{i:p.i});} else if(r==='manager'){hunters.forEach(h=>{if(hyp(h.x-p.x,h.y-p.y)<2.6)h.sh=4;});say('sk',{i:p.i});}
  else { if(p.human){const good=shuf([0,1,2,3]).slice(0,2).map(k=>cs.slots[k]),b=bad[Math.min(badN,bad.length-1)][0],op=shuf([...good,b]);p.q={id:'fake',kind:'fake',t:12,max:12,cut:-1,bt:0,op,a:op.indexOf(b)};} else {const n=addBad();const m=M.filter(m=>!m.done).sort((a,b)=>b.pr-a.pr)[0];if(m){m.hide=8;m.pr=Math.max(0,m.pr-.15);}say('fog',{i:p.i,n,m:m?m.i:-1});} } }
 function place(i,c,s){ const p=P[i]; if(!p||!p.panel||S.verify>0)return; if(c===null){if(s>=0&&s<4)S.slots[s]=null;return;} if(!S.hand.some(h=>h.id===c)||S.slots.includes(c))return; if(s==null||s<0)s=S.slots.indexOf(null); if(s<0||s>3)return; S.slots[s]=c; if(S.slots.every(x=>x!==null)){S.verify=1.1;} }
 function doVerify(){ const ok=S.slots.every((id,s)=>S.hand.find(h=>h.id===id).w===s); if(ok){end(true,'你们用证据说清了一个真问题');} else {const w=S.slots.map((id,s)=>S.hand.find(h=>h.id===id).w===s?null:s).filter(x=>x!==null);S.left=Math.max(1,S.left-20);noise(0,6.6);say('gateNo',{n:w.length});w.forEach(s=>S.slots[s]=null);} }
 function end(w,why){ if(S.phase==='end')return; S.phase='end';S.win=w;S.why=why;P.forEach(p=>{p.q=null;p.panel=0;});say('end',{w}); }
 function input(i,d){const p=P[i];if(!p)return;const l=hyp(d.x||0,d.y||0);p.ix=l>1?d.x/l:(d.x||0);p.iy=l>1?d.y/l:(d.y||0);p.act=d.a?1:0;if(d.s)p.use=1;if(d.close)p.panel=0;}
 const dr=()=>S.doors.map(d=>[d.x-.5,d.y-.5,d.x+.5,d.y+.5]);
 function go(p,t,dt,near){ const A=p.ai; const ex=p===ch?dr():null; if(!t){p.ix=p.iy=0;return true;} const d=hyp(t.x-p.x,t.y-p.y); if(d<(near||.3)){p.ix=p.iy=0;return true;}
  A.rp=(A.rp||0)-dt; if(clearLine(p,t,ex)){A.path=null;p.ix=(t.x-p.x)/d;p.iy=(t.y-p.y)/d;return false;}
  if(!A.path||A.rp<=0||hyp(A.tx-t.x,A.ty-t.y)>1){A.path=path(p,t,ex);A.tx=t.x;A.ty=t.y;A.rp=.7+rnd()*.3;}
  while(A.path.length>1&&clearLine(p,A.path[1],ex))A.path.shift(); const n=A.path[0]; if(!n){p.ix=p.iy=0;return false;} const e=hyp(n.x-p.x,n.y-p.y); if(e<.18){A.path.shift();} if(e>.01){p.ix=(n.x-p.x)/e;p.iy=(n.y-p.y)/e;} return false; }
 function botH(p,dt){ const A=p.ai; p.act=0; if(p.st!=='ok'||p.q){p.ix=p.iy=0;return;} const dc=hyp(ch.x-p.x,ch.y-p.y),see=dc<5.6&&los(p,ch)&&ch.stun<1.2&&p.sh<1&&p.inv<=0;
  if(see||A.fl>0){ A.fl=(see?1.1:A.fl-dt); if(p.role==='manager'&&dc<2.2)skill(p); if(p.role==='designer'&&dc<3&&dc>1.2)skill(p); A.ft=(A.ft||0)-dt; if(!A.fp||A.ft<=0||hyp(A.fp.x-p.x,A.fp.y-p.y)<.6){let b=null,bs=-1e9;for(const s of SPOTS){const a=hyp(s.x-ch.x,s.y-ch.y),m=hyp(s.x-p.x,s.y-p.y);if(m<1.5)continue;const dot=((s.x-p.x)*(ch.x-p.x)+(s.y-p.y)*(ch.y-p.y))/(m*(dc||1));const v=a-.55*m-3*Math.max(0,dot)+rnd();if(v>bs){bs=v;b=s;}}A.fp=b;A.ft=1.4;} go(p,A.fp,dt); return; }
  if(p.role==='interviewer'&&p.cd<=0&&!S.hint&&rnd()<dt*.12)skill(p);
  const tr=hunters.filter(h=>h!==p&&h.st==='trap'); for(const h of tr){ const cl=hunters.filter(x=>x.st==='ok'&&!x.human&&!x.q).sort((a,b)=>hyp(a.x-h.x,a.y-h.y)-hyp(b.x-h.x,b.y-h.y))[0]; if(cl===p&&hyp(ch.x-h.x,ch.y-h.y)>2.6){ if(go(p,h,dt,1.1))p.act=1; return; } }
  if(S.phase==='gate'){ const k=hunters.indexOf(p); go(p,{x:[-2.6,2.6,-1.6,1.6][k],y:[5.4,5.4,4.4,4.4][k]},dt,.5); if(!hunters.some(h=>h.human)&&k===hunters.findIndex(h=>h.st==='ok')){ A.gt=(A.gt||0)+dt; if(A.gt>9){ if(go(p,{x:0,y:6.7},dt,.6)){p.panel=1;A.pt=(A.pt||0)+dt;if(A.pt>2.2&&S.verify<=0){A.pt=0;const s=S.slots.indexOf(null);if(s>=0){const free=S.hand.filter(c=>!S.slots.includes(c.id));const good=free.find(c=>c.w===s);const c=rnd()<.82?good:free[rnd()*free.length|0];place(p.i,(c||free[0]).id,s);}}} } } return; }
  let m=A.m!=null?M[A.m]:null; if(!m||m.done||m.hide>0||(m.by>=0&&m.by!==p.i)){ const l=M.filter(m=>!m.done&&m.hide<=0&&m.by<0); let b=null,bs=1e9; for(const q of l){const c=hunters.filter(h=>h!==p&&(h.ai.m===q.i&&!h.human||h.human&&hyp(h.x-q.x,h.y-q.y)<2)).length; const v=hyp(q.x-p.x,q.y-p.y)+c*9+(hyp(q.x-ch.x,q.y-ch.y)<4?8:0)+rnd()*2;if(v<bs){bs=v;b=q;}} m=b;A.m=b?b.i:null;A.off=null; }
  if(!m){go(p,SPOTS[(p.i*5+(S.t/9|0))%SPOTS.length],dt,.5);return;}
  if(hyp(m.x-p.x,m.y-p.y)<1.45){p.ix=p.iy=0;p.act=1;} else go(p,m,dt,1.3); }
 function botC(p,dt){ const A=p.ai; if(p.stun>0){p.ix=p.iy=0;return;} let b=null,bd=1e9; for(const h of hunters){ if(h.st!=='ok'||h.sh>0||h.inv>0||(S.safe>0&&hyp(h.x,h.y-7.2)<2.6))continue; const d=hyp(h.x-p.x,h.y-p.y); if(d<vis&&los(p,h)){const v=d+(A.tg===h.i?-1.5:0)+(h.human?0:.4);if(v<bd){bd=v;b=h;}} }
  if(b){ if(A.tg!==b.i){A.tg=b.i;A.ch=0;} A.ch+=dt; A.last={x:b.x,y:b.y};A.lt=2.2; if(A.ch>[5,6,7.5,9,11][Math.min(4,diff)]){A.tire=5;A.ch=0;A.tg=null;A.last=null;} if(!(A.tire>0)){go(p,b,dt,.1);return;} }
  A.tire=(A.tire||0)-dt; if(p.cd<=0&&S.t>40&&rnd()<dt*.15)skill(p);
  if(A.last&&(A.lt-=dt)>0&&!(A.tire>0)){ if(go(p,A.last,dt,.4))A.last=null; return; }
  if(S.noise&&S.noise.id!==A.nid&&hyp(S.noise.x-p.x,S.noise.y-p.y)<22){A.nid=S.noise.id;A.pt={x:S.noise.x,y:S.noise.y};A.pw=0;}
  if(!A.pt||A.pw>1.6){ const l=S.phase==='gate'?[{x:0,y:4.2},SPOTS[1],SPOTS[2],SPOTS[0]]:M.filter(m=>!m.done).map(m=>({x:m.x,y:m.y,w:m.pr})); let q=l[rnd()*l.length|0]; if(S.phase!=='gate'&&rnd()<.25+.08*diff){q=l.slice().sort((a,b)=>b.w-a.w)[0];} if(rnd()<.3)q=SPOTS[rnd()*SPOTS.length|0]; A.pt=q;A.pw=0; }
  if(go(p,A.pt,dt,1.5))A.pw=(A.pw||0)+dt; }
 function step(dt){ if(S.phase==='end')return; S.t+=dt;S.left-=dt;S.n++; if(S.left<=0){S.left=0;end(false,'时间到，真相还没拼出来');return;}
  if(S.noise&&(S.noise.t-=dt)<=0)S.noise=null; if(S.line>0)S.line-=dt; if(S.safe>0)S.safe-=dt; S.doors.forEach(d=>d.t-=dt);S.doors=S.doors.filter(d=>d.t>0); if(S.verify>0&&(S.verify-=dt)<=0){S.verify=0;doVerify();if(S.phase==='end')return;}
  M.forEach(m=>{if(m.hide>0)m.hide-=dt;m.on=0;});
  for(const p of P){ if(!p.human){p===ch?botC(p,dt):botH(p,dt);} if(p.cd>0)p.cd-=dt;if(p.sh>0)p.sh-=dt;if(p.inv>0)p.inv-=dt;if(p.stun>0)p.stun-=dt; if(p.use){p.use=0;skill(p);}
   if(p.q){ p.q.t-=dt; if(!p.human&&p.q.kind!=='fake'){ if((p.q.bt-=dt)<=0){const q=D.QMAP[p.q.id];answer(p.i,rnd()<.72+.04*(4-diff)?q.a:(q.a+1+(rnd()*2|0))%3);} } else if(p.q.t<=0)answer(p.i,-1); }
   if(S.phase==='end')return;
   if(p.st==='trap'){ p.tr+=dt;p.mv=0;p.panel=0; if(p.free>0&&(p.free-=dt)<=0){p.st='ok';p.inv=2.5;p.free=0;p.q=null;say('free',{i:p.i});continue;} if(p.wait>0)p.wait-=dt; if(p.human&&!p.q&&!(p.wait>0)&&!(p.free>0)&&p.tr>1.2)ask(p,quickQ(p),'t'); if(!p.human&&p.tr>15){p.st='ok';p.inv=2.5;say('free',{i:p.i});}
     let on=false; for(const h of hunters) if(h!==p&&h.st==='ok'&&h.act&&!h.q&&hyp(h.x-p.x,h.y-p.y)<1.5){on=true;p.res+=dt/2.2;if(p.res>=1){p.st='ok';p.inv=2.5;p.res=0;p.q=null;p.free=0;h.stat.save++;say('save',{i:h.i,o:p.i});break;}} if(!on&&p.res>0)p.res=Math.max(0,p.res-dt*.5); continue; }
   const frz=p.panel||(p.q&&p.q.kind!=='fake')||p.stun>0; let vx=frz?0:p.ix,vy=frz?0:p.iy; const sp=p===ch?(p.human?3.62:cv)*(p.ai.tire>0?.6:1):PV*(p.human?1:.93); const l=hyp(vx,vy); p.mv=l>.05?1:0; if(p.mv){p.f=Math.atan2(vy,vx);p.x+=vx*sp*dt;p.y+=vy*sp*dt;push(p,R,p===ch?dr():null); if(p===ch&&S.safe>0){const d=hyp(p.x,p.y-7.2);if(d<2.6){p.x=p.x/d*2.6;p.y=7.2+(p.y-7.2)/d*2.6;}}}
   if(p!==ch&&p.act&&!p.q&&!p.panel){ const near=hunters.some(h=>h!==p&&h.st==='trap'&&hyp(h.x-p.x,h.y-p.y)<1.5); if(!near){ if(S.phase==='hunt'){ let b=null,bd=1.6; for(const m of M){const d=hyp(m.x-p.x,m.y-p.y);if(!m.done&&m.by<0&&d<bd){bd=d;b=m;}} if(b&&b.hide<=0&&!p.mv){b.on++;p.f=Math.atan2(b.y-p.y,b.x-p.x);b.pr+=dt/(p.human?13:(hunters.some(h=>h.human)?52:26))*(p.role==='manager'?1.5:1); if(b.pr>=1){b.pr=1;b.by=p.i;ask(p,cs.pts[b.pt][b.v],'m',{m:b.i});}} } else if(S.phase==='gate'&&p.human&&hyp(p.x,p.y-7.0)<1.9){p.panel=1;p.act=0;if(!S.opened){S.opened=1;S.safe=35;say('safe',{});}} } }
  }
  if(ch.stun<=0&&!(ch.q))for(const h of hunters){ if(h.st==='ok'&&h.inv<=0&&hyp(h.x-ch.x,h.y-ch.y)<.8){ if(h.sh>0){ch.stun=2;h.sh=0;h.inv=1.2;say('block',{i:h.i});break;} if(h.q&&h.q.kind==='m')M[h.q.m].by=-1,M[h.q.m].pr=.8; h.q=null;h.st='trap';h.tr=0;h.res=0;h.wait=0;h.free=0;h.panel=0;h.stat.caught++;ch.stat.crack++;ch.stun=[6.5,5.8,5.2,4.6,4][Math.min(4,diff)];S.left=Math.max(1,S.left-10);say('trap',{i:h.i});break; } }
  if(hunters.every(h=>h.st==='trap'))end(false,'四个人都被迷雾困住了'); }
 const r2=v=>Math.round(v*100)/100;
 function snap(){ return {t:r2(S.t),left:r2(S.left),ph:S.phase,cs:S.caseId,win:S.win,why:S.why,noise:S.noise&&{x:S.noise.x,y:S.noise.y,id:S.noise.id},hint:S.hint,line:r2(S.line),safe:r2(S.safe),mark:S.mark,hand:S.hand.map(c=>({id:c.id,n:c.n,src:c.src})),slots:S.slots,verify:S.verify>0?1:0,counter:S.counter,doors:S.doors.map(d=>({x:r2(d.x),y:r2(d.y),t:r2(d.t)})),
  m:M.map(m=>({x:m.x,y:m.y,pr:r2(m.pr),d:m.done,h:m.hide>0?1:0,on:m.on,by:m.by})),p:P.map(p=>({role:p.role,name:p.name,hu:p.human?1:0,x:r2(p.x),y:r2(p.y),f:r2(p.f),mv:p.mv,st:p.st,sh:p.sh>0?1:0,inv:p.inv>0?1:0,stun:p.stun>0?1:0,cd:r2(Math.max(0,p.cd)),q:p.q,panel:p.panel,res:r2(p.res),wait:r2(p.wait||0),free:p.free>0?1:0,stat:p.stat})),ev:evs.slice(-14)}; }
 return {S,step,input,answer,place,snap,log,P,ch,hunters,cs}; }
const API={create,los,path,SPOTS,FREE,NX,NY,RECT};
if(typeof module!=='undefined')module.exports=API; else g.GSim=API;
})(this);
