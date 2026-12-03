"use client";import{b as gt,d as de,e as jt}from"./chunk-74ABM4WM.js";var G=gt(de(),1);var At=gt(jt(),1),me=`#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aMotion;
layout(location = 2) in vec2 aState;

uniform vec2 uResolution;
uniform float uSize;
uniform float uSwell;
uniform float uStretch;
uniform float uGlow;

out vec2 vLocal;
out vec2 vPoint;
out float vLength;
out float vRadius;
out float vEnergy;

void main() {
  float energy = aState.x;
  float radius = 0.5 * uSize * aState.y * (1.0 + uSwell * energy);
  float speed = length(aMotion.zw);
  float angle = speed > 0.001 ? atan(aMotion.w, aMotion.z) : 0.0;
  float axis = floor(angle / 1.5707963 + 0.5) * 1.5707963;
  angle = axis + (angle - axis) * smoothstep(8.0, 70.0, speed);
  vec2 dir = vec2(cos(angle), sin(angle));
  float halfLength = min(uSize * 2.0, speed * uStretch * 0.02);
  float pad = radius * (1.0 + uGlow * energy * 2.5) + 2.0;
  vec2 local = aCorner * vec2(halfLength + pad, pad);
  vec2 point = aMotion.xy + dir * local.x + vec2(-dir.y, dir.x) * local.y;
  vLocal = local;
  vPoint = point;
  vLength = halfLength;
  vRadius = radius;
  vEnergy = energy;
  vec2 clip = point / uResolution * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`,ve=`#version 300 es
precision highp float;

in vec2 vLocal;
in vec2 vPoint;
in float vLength;
in float vRadius;
in float vEnergy;

uniform vec2 uResolution;
uniform vec3 uBase;
uniform vec3 uActive;
uniform float uGlow;
uniform float uOpacity;
uniform float uFade;
uniform int uShape;

out vec4 outColor;

float smootherstep01(float t) {
  t = clamp(t, 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

void main() {
  float d;
  if (uShape == 1) {
    float corner = vRadius * 0.3;
    vec2 q = abs(vLocal) - vec2(vLength + vRadius, vRadius) + corner;
    d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  } else {
    d = length(vec2(max(abs(vLocal.x) - vLength, 0.0), vLocal.y)) - vRadius;
  }
  float aa = max(fwidth(d), 0.0001);
  float body = clamp(0.5 - d / aa, 0.0, 1.0);
  float halo = uGlow * vEnergy * 0.5 * exp(-max(d, 0.0) / max(vRadius * 1.3, 0.6));
  float alpha = body + (1.0 - body) * halo;
  vec3 color = mix(uBase, uActive, clamp(vEnergy * 1.2, 0.0, 1.0));
  float fade = 1.0;
  if (uFade > 0.0) {
    vec2 edge = min(vPoint, uResolution - vPoint) / (uFade * 0.4 * min(uResolution.x, uResolution.y));
    fade = smootherstep01(edge.x) * smootherstep01(edge.y);
  }
  alpha *= uOpacity * fade;
  outColor = vec4(color * alpha, alpha);
}
`,Kt=w=>{let m=/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(w).trim());if(!m)return[1,1,1];let S=m[1].length===3?m[1].replace(/./g,A=>A+A):m[1];return[0,2,4].map(A=>parseInt(S.slice(A,A+2),16)/255)},wt=w=>{let m=Math.min(1,Math.max(0,w));return m*m*m*(m*(m*6-15)+10)},pe=w=>{let S=w-1;return 1+S*S*((1.9+1)*S+1.9)},Jt=(w,m,S)=>{let A=w.createShader(m);return w.shaderSource(A,S),w.compileShader(A),A},ye=({dotSize:w=5,gap:m=18,baseColor:S="#3a3446",activeColor:A="#ffffff",proximity:Mt=140,strength:Qt=1,bounce:Zt=.6,tension:te=.4,returnDuration:ee=.8,shockRadius:ne=320,shockStrength:oe=5,swell:bt=.8,stretch:Rt=.5,glow:Ft=.5,shape:St="circle",fade:Et=0,opacity:Lt=1,intro:re=!0,mouseInteraction:Bt=!0,clickShock:ae=!0,paused:_t=!1,dpr:ie,className:se="",style:ce})=>{let Ot=(0,G.useRef)(null),ot=(0,G.useRef)(null),Pt={dotSize:w,gap:m,baseColor:S,activeColor:A,proximity:Mt,strength:Qt,bounce:Zt,tension:te,returnDuration:ee,shockRadius:ne,shockStrength:oe,swell:bt,stretch:Rt,glow:Ft,shape:St,fade:Et,opacity:Lt,intro:re,mouseInteraction:Bt,clickShock:ae,paused:_t,dpr:ie},b=(0,G.useRef)(Pt);return b.current=Pt,(0,G.useEffect)(()=>{let E=Ot.current;if(!E)return;let t=E.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1});if(!t)return;let q=t.createProgram();if(t.attachShader(q,Jt(t,t.VERTEX_SHADER,me)),t.attachShader(q,Jt(t,t.FRAGMENT_SHADER,ve)),t.linkProgram(q),!t.getProgramParameter(q,t.LINK_STATUS))return;let R={};for(let o of["uResolution","uSize","uSwell","uStretch","uGlow","uBase","uActive","uOpacity","uFade","uShape"])R[o]=t.getUniformLocation(q,o);let dt=t.createVertexArray();t.bindVertexArray(dt);let Tt=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,Tt),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0);let rt=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,rt),t.enableVertexAttribArray(1),t.vertexAttribPointer(1,4,t.FLOAT,!1,24,0),t.vertexAttribDivisor(1,1),t.enableVertexAttribArray(2),t.vertexAttribPointer(2,2,t.FLOAT,!1,24,16),t.vertexAttribDivisor(2,1),t.bindVertexArray(null);let Q=window.matchMedia("(prefers-reduced-motion: reduce)").matches,h={width:0,height:0,left:0,top:0,ratio:1},v={count:0,cols:1,rows:1,cell:1,centerX:0,centerY:0,reach:1},O=new Float32Array(0),s=new Float32Array(0),c=new Float32Array(0),Z=new Float32Array(0),at=new Float32Array(0),x=new Float32Array(0),mt=new Float32Array(0),P=new Float32Array(0),e={x:0,y:0,vx:0,vy:0,time:0,inside:!1,presence:0},X=[],F=b.current.intro&&!Q?-1:null,it=!0,H=0,vt=0,It=()=>{let{dotSize:o,gap:n}=b.current,r=Math.max(2,o+n),d=Math.max(1,Math.floor((h.width+n)/r)),M=Math.max(1,Math.floor((h.height+n)/r)),L=(h.width-(d*r-n))/2+o/2,g=(h.height-(M*r-n))/2+o/2,u=d*M;O=new Float32Array(u*2),s=new Float32Array(u*2),c=new Float32Array(u*2),Z=new Float32Array(u*2),at=new Float32Array(u*2),x=new Float32Array(u*4),mt=new Float32Array(u),P=new Float32Array(u*6);for(let y=0;y<M;y++)for(let f=0;f<d;f++){let B=(y*d+f)*2;O[B]=L+f*r,O[B+1]=g+y*r}Object.assign(v,{count:u,cols:d,rows:M,cell:r,centerX:h.width/2,centerY:h.height/2,reach:Math.hypot(h.width,h.height)/2}),t.bindBuffer(t.ARRAY_BUFFER,rt),t.bufferData(t.ARRAY_BUFFER,P.byteLength,t.DYNAMIC_DRAW)},Dt=()=>{let o=E.getBoundingClientRect(),n=Math.min(b.current.dpr??window.devicePixelRatio??1,2),r=Math.max(1,Math.round(o.width)),d=Math.max(1,Math.round(o.height));Object.assign(h,{width:r,height:d,left:o.left,top:o.top,ratio:n}),E.width=Math.round(r*n),E.height=Math.round(d*n),It(),st(performance.now())},le=(o,n)=>{let r=b.current,d=Q?0:1,M=1-.85*Math.min(1,Math.max(0,r.bounce)),L=4/(M*Math.max(.2,r.returnDuration)),g=L*L,u=2*M*L,y=Math.max(1,r.proximity),f=Math.hypot(e.vx,e.vy),B=r.mouseInteraction&&e.inside?6500*Math.tanh(f/900)*r.strength*d:0,ct=f>.001?e.vx/f:0,lt=f>.001?e.vy/f:0,I=v.cell*1.4,tt=650,D=X.map(l=>{let i=(n-l.start)/1e3*tt,p=wt(1-i/Math.max(1,r.shockRadius));return{...l,front:i,amplitude:p*r.shockStrength*v.cell*.24*d}}),_=(Math.max(0,r.tension)*900)**2/(v.cell*v.cell),W=Math.sqrt(_)*.06,fe=Math.sqrt(g+8*_)+u+8*W,qt=Math.min(24,Math.max(1,Math.ceil(o/Math.min(1/120,1.2/fe)))),yt=o/qt;for(let l=0;l<v.count;l++){let i=l*2,p=O[i],a=O[i+1],j=0,K=0;if(B>0){let Y=p+s[i]-e.x,et=a+s[i+1]-e.y,z=Math.hypot(Y,et);if(z<y){let $=wt(1-z/y)*B,J=z>.001?Y/z:0,nt=z>.001?et/z:0;j+=$*(ct+J*.6),K+=$*(lt+nt*.6)}}let V=0,N=0,U=0,k=0;for(let Y of D){if(Y.amplitude<=0)continue;let et=p-Y.x,z=a-Y.y,$=Math.hypot(et,z),J=($-Y.front)/I;if(Math.abs(J)<3&&$>.001){let nt=et/$,xt=z/$,Wt=Math.exp(-J*J),ht=Y.amplitude*Wt,$t=Y.amplitude*2*J*Wt/I*tt;V+=nt*ht,N+=xt*ht,U+=nt*$t,k+=xt*$t,j+=nt*ht*g*.35,K+=xt*ht*g*.35}}Z[i]=j,Z[i+1]=K;let ft=l*4;x[ft]=V,x[ft+1]=N,x[ft+2]=U,x[ft+3]=k}let{cols:ut,rows:Xt}=v,C=ut*2;for(let l=0;l<qt;l++){for(let i=0;i<Xt;i++)for(let p=0;p<ut;p++){let a=(i*ut+p)*2,j=Z[a]-g*s[a]-u*c[a],K=Z[a+1]-g*s[a+1]-u*c[a+1];if(_>0){let V=-4*s[a],N=-4*s[a+1],U=-4*c[a],k=-4*c[a+1];p>0&&(V+=s[a-2],N+=s[a-1],U+=c[a-2],k+=c[a-1]),p<ut-1&&(V+=s[a+2],N+=s[a+3],U+=c[a+2],k+=c[a+3]),i>0&&(V+=s[a-C],N+=s[a-C+1],U+=c[a-C],k+=c[a-C+1]),i<Xt-1&&(V+=s[a+C],N+=s[a+C+1],U+=c[a+C],k+=c[a+C+1]),j+=_*V+W*U,K+=_*N+W*k}at[a]=c[a]+j*yt,at[a+1]=c[a+1]+K*yt}for(let i=0;i<s.length;i++)c[i]=at[i],s[i]+=c[i]*yt}for(let l=0;l<v.count;l++){let i=l*2,p=l*4;mt[l]=Math.min(1,Math.hypot(c[i]+x[p+2],c[i+1]+x[p+3])/380*.85+Math.hypot(s[i]+x[p],s[i+1]+x[p+1])/(v.cell*2.2)*.35)}for(let l=X.length-1;l>=0;l--)D[l].front>r.shockRadius+I*3&&X.splice(l,1);let Ht=1-Math.exp(-o/.08);e.vx-=e.vx*Ht,e.vy-=e.vy*Ht;let he=r.mouseInteraction&&e.inside?1:0;e.presence+=(he-e.presence)*(1-Math.exp(-o/.2))},st=o=>{let n=b.current,r=Math.max(1,n.proximity),M=(F===null?1/0:F<0?0:(o-F)/1e3)*v.reach*1.25,L=v.cell*4;for(let y=0;y<v.count;y++){let f=y*2,B=y*4,ct=O[f]+s[f]+x[B],lt=O[f+1]+s[f+1]+x[B+1],I=mt[y];if(e.presence>.001){let _=Math.hypot(ct-e.x,lt-e.y);_<r&&(I=Math.max(I,wt(1-_/r)*.4*e.presence))}let tt=1;if(F!==null){let _=Math.hypot(O[f]-v.centerX,O[f+1]-v.centerY),W=Math.min(1,Math.max(0,(M-_)/L));tt=W>=1?1:Math.max(0,pe(W)),I=Math.max(I,Math.sin(W*Math.PI)*.6)}let D=y*6;P[D]=ct,P[D+1]=lt,P[D+2]=c[f]+x[B+2],P[D+3]=c[f+1]+x[B+3],P[D+4]=I,P[D+5]=tt}let g=Kt(n.baseColor),u=Kt(n.activeColor);t.viewport(0,0,E.width,E.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT),t.enable(t.BLEND),t.blendFunc(t.ONE,t.ONE_MINUS_SRC_ALPHA),t.useProgram(q),t.uniform2f(R.uResolution,h.width,h.height),t.uniform1f(R.uSize,Math.max(.5,n.dotSize)),t.uniform1f(R.uSwell,Q?0:Math.max(0,n.swell)),t.uniform1f(R.uStretch,Q?0:Math.max(0,n.stretch)),t.uniform1f(R.uGlow,Math.max(0,n.glow)),t.uniform3f(R.uBase,g[0],g[1],g[2]),t.uniform3f(R.uActive,u[0],u[1],u[2]),t.uniform1f(R.uOpacity,Math.min(1,Math.max(0,n.opacity))),t.uniform1f(R.uFade,Math.min(1,Math.max(0,n.fade))),t.uniform1i(R.uShape,n.shape==="square"?1:0),t.bindVertexArray(dt),t.bindBuffer(t.ARRAY_BUFFER,rt),t.bufferSubData(t.ARRAY_BUFFER,0,P),t.drawArraysInstanced(t.TRIANGLE_STRIP,0,4,v.count),t.bindVertexArray(null)},ue=o=>{if(X.length)return!1;if(F!==null){if(F<0||(o-F)/1e3<1.6)return!1;F=null}if(Math.abs(e.vx)+Math.abs(e.vy)>1)return!1;let n=b.current.mouseInteraction&&e.inside?1:0;if(Math.abs(n-e.presence)>.002)return!1;for(let r=0;r<s.length;r++)if(Math.abs(s[r])>.02||Math.abs(c[r])>.5)return!1;return!0},Yt=o=>{if(H=0,b.current.paused||!it)return;F!==null&&F<0&&(F=o);let n=Math.min(.05,(o-vt)/1e3||0);vt=o,le(n,o),st(o),ue(o)||(H=requestAnimationFrame(Yt))},T=()=>{H||b.current.paused||!it||(vt=performance.now(),H=requestAnimationFrame(Yt))},zt=o=>{let n=E.getBoundingClientRect();return h.left=n.left,h.top=n.top,[o.clientX-n.left,o.clientY-n.top]},Ct=o=>{if(!b.current.mouseInteraction)return;let[n,r]=zt(o),d=n>=0&&r>=0&&n<=h.width&&r<=h.height,M=o.timeStamp||performance.now();if(d&&e.inside&&e.time){let L=Math.max(4,M-e.time)/1e3,g=(n-e.x)/L,u=(r-e.y)/L;e.vx+=(g-e.vx)*.6,e.vy+=(u-e.vy)*.6}else e.vx=0,e.vy=0;e.x=n,e.y=r,e.time=M,(d!==e.inside||d)&&(e.inside=d,T())},pt=()=>{e.inside=!1,e.time=0,T()},Vt=o=>{o.relatedTarget||pt()},Nt=o=>{if(!b.current.clickShock||Q)return;let[n,r]=zt(o);n<0||r<0||n>h.width||r>h.height||(X.push({x:n,y:r,start:performance.now()}),X.length>6&&X.shift(),T())};window.addEventListener("pointermove",Ct,{passive:!0}),window.addEventListener("pointerdown",Nt,{passive:!0}),window.addEventListener("pointerout",Vt),window.addEventListener("blur",pt);let Ut=new ResizeObserver(()=>{Dt(),T()});Ut.observe(E);let kt=new IntersectionObserver(([o])=>{it=o.isIntersecting,it&&T()});kt.observe(E);let Gt=()=>{document.hidden?(cancelAnimationFrame(H),H=0):T()};return document.addEventListener("visibilitychange",Gt),Dt(),T(),ot.current={rebuild:()=>{It(),st(performance.now()),T()},refresh:()=>{st(performance.now()),T()}},()=>{cancelAnimationFrame(H),Ut.disconnect(),kt.disconnect(),window.removeEventListener("pointermove",Ct),window.removeEventListener("pointerdown",Nt),window.removeEventListener("pointerout",Vt),window.removeEventListener("blur",pt),document.removeEventListener("visibilitychange",Gt),t.deleteBuffer(Tt),t.deleteBuffer(rt),t.deleteVertexArray(dt),t.deleteProgram(q),ot.current=null}},[]),(0,G.useEffect)(()=>{ot.current?.rebuild()},[w,m]),(0,G.useEffect)(()=>{ot.current?.refresh()},[S,A,bt,Rt,Ft,St,Et,Lt,_t,Mt,Bt]),(0,At.jsx)("div",{className:`dot-grid ${se}`.trim(),style:ce,children:(0,At.jsx)("canvas",{ref:Ot,className:"dot-grid__canvas"})})},Ae=ye;export{Ae as default};
