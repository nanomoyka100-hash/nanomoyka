"use client";import{b as te,d as Ye,e as Se}from"./chunk-74ABM4WM.js";var S=te(Ye(),1);var re=te(Se(),1),Me=8,H=24,ne=4,Ae=1.3,Ke=.06,Fe=2.6,je=1.6,_e=["#120f17","#2a0f0a","#9a3412","#f97316","#fed7aa"],Je={linear:0,radial:1},ie=.2,Qe=`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,Ze=`#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform float uTime;
uniform vec3 uRamp[8];
uniform int uCount;
uniform int uType;
uniform vec2 uDir;
uniform float uExtent;
uniform float uBands;
uniform float uSoftness;
uniform float uFlow;
uniform float uScale;
uniform float uSilk;
uniform vec4 uStir[24];
uniform float uStirWeight[24];
uniform vec4 uTwirl[4];
uniform vec2 uSeed;
uniform float uContrast;
uniform float uSaturation;
uniform float uSettle;
uniform float uReveal;
in vec2 vUv;
out vec4 outColor;

vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash2(i), f);
  float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec2 drift(vec2 p, float t) {
  vec2 w1 = vec2(
    noise(p * 0.85 + vec2(t * 0.11, t * 0.07)),
    noise(p * 0.85 + vec2(4.1, 1.7) - vec2(t * 0.08, t * 0.12))
  );
  vec2 w2 = vec2(
    noise(p * 1.55 + w1 * 1.8 + vec2(1.3, 7.1) + t * 0.05),
    noise(p * 1.55 + w1 * 1.8 + vec2(6.4, 2.2) - t * 0.06)
  );
  return (w1 - 0.5) * 1.1 + (w2 - 0.5) * 0.55;
}

vec2 warp(vec2 p) {
  vec2 q = p / uScale;
  if (uType == 1) {
    float turn = uTime * 0.35;
    q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
  } else {
    q += vec2(-uDir.y, uDir.x) * uTime * 0.45;
  }
  return p + drift(q + uSeed, uTime) * uFlow * uScale * uSettle;
}

float coord(vec2 p) {
  vec2 w = warp(p);
  return uType == 1 ? 1.0 - length(w) * 1.1 : dot(w, uDir) / uExtent + 0.5;
}

vec3 labToRgb(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  for (int i = 0; i < 24; i++) {
    float w = uStirWeight[i];
    if (w <= 0.0) continue;
    vec2 d = p - uStir[i].xy;
    p -= uStir[i].zw * w * exp(-dot(d, d) / 0.045);
  }
  for (int i = 0; i < 4; i++) {
    float angle = uTwirl[i].z;
    if (angle == 0.0) continue;
    vec2 d = p - uTwirl[i].xy;
    float a = angle * exp(-dot(d, d) / (uTwirl[i].w * uTwirl[i].w));
    float c = cos(a);
    float s = sin(a);
    p = uTwirl[i].xy + mat2(c, -s, s, c) * d;
  }
  float raw = coord(p);
  float s = raw;
  if (uBands > 1.0) {
    s *= uBands;
    float cycle = floor(s);
    s = fract(s);
    if (mod(cycle, 2.0) > 0.5) s = 1.0 - s;
  }
  s = clamp(s, 0.0, 1.0);
  float scaled = s * float(uCount - 1);
  int index = int(min(floor(scaled), float(uCount - 2)));
  float f = scaled - float(index);
  float edge = max(uSoftness * 0.5, fwidth(scaled) * 0.75);
  float shaped = smoothstep(0.5 - edge, 0.5 + edge, f);
  vec3 from = uRamp[0];
  vec3 to = uRamp[1];
  for (int i = 0; i < 7; i++) {
    if (i == index) {
      from = uRamp[i];
      to = uRamp[i + 1];
    }
  }
  vec3 lab = mix(from, to, shaped);
  if (uSilk > 0.0) {
    vec2 grad = vec2(coord(p + vec2(0.004, 0.0)) - raw, coord(p + vec2(0.0, 0.004)) - raw) / 0.004;
    vec2 slope = grad * sin(3.14159265 * clamp(raw, 0.0, 1.0) * uBands) * uSilk * 4.0;
    vec3 normal = normalize(vec3(-slope, 1.0));
    vec3 light = normalize(vec3(-uDir.y, uDir.x, 1.2));
    float diffuse = dot(normal, light) - light.z;
    lab = uRamp[0] + (lab - uRamp[0]) * (1.0 + (diffuse * 0.35 + max(diffuse, 0.0) * diffuse * 0.6) * uSilk);
  }
  lab = mix(uRamp[0], lab, smoothstep(0.0, 1.0, uReveal * 1.5 - length(vUv - 0.5) * 0.6));
  lab.x = (lab.x - 0.55) * uContrast + 0.55;
  lab.yz *= uSaturation;
  outColor = vec4(encode(labToRgb(lab)), 1.0);
}`,et=`#version 300 es
precision highp float;
uniform sampler2D uField;
uniform float uGrain;
uniform float uGrainSize;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float clump(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec3 color = texture(uField, vUv).rgb;
  vec2 pixel = gl_FragCoord.xy + uFrame * vec2(17.0, 59.0);
  float fine = hash(pixel) + hash(pixel + 7.13) - 1.0;
  float coarse = (clump(pixel / max(uGrainSize, 1.0)) - 0.5) * 2.0;
  float grain = mix(fine, coarse, clamp(uGrainSize - 1.0, 0.0, 1.0) * 0.8);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color += grain * uGrain * (0.45 + 2.2 * luma * (1.0 - luma));
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`,v=(n,g,h)=>Math.min(h,Math.max(g,n)),oe=n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4,tt=([n,g,h])=>{let l=oe(n),f=oe(g),T=oe(h),M=Math.cbrt(.4122214708*l+.5363325363*f+.0514459929*T),w=Math.cbrt(.2119034982*l+.6806995451*f+.1073969566*T),y=Math.cbrt(.0883024619*l+.2817188376*f+.6299787005*T);return[.2104542553*M+.793617785*w-.0040720468*y,1.9779984951*M-2.428592205*w+.4505937099*y,.0259040371*M+.7827717662*w-.808675766*y]},Le=(n,g,h)=>{let l=n.createShader(g);return l?(n.shaderSource(l,h),n.compileShader(l),n.getShaderParameter(l,n.COMPILE_STATUS)?l:(n.deleteShader(l),null)):null},Ue=(n,g)=>{let h=Le(n,n.VERTEX_SHADER,Qe),l=Le(n,n.FRAGMENT_SHADER,g),f=n.createProgram();if(!h||!l||!f)return null;if(n.attachShader(f,h),n.attachShader(f,l),n.linkProgram(f),n.deleteShader(h),n.deleteShader(l),!n.getProgramParameter(f,n.LINK_STATUS))return n.deleteProgram(f),null;let T={},M=n.getProgramParameter(f,n.ACTIVE_UNIFORMS);for(let w=0;w<M;w++){let y=n.getActiveUniform(f,w);if(!y)continue;let G=y.name.replace(/\[0\]$/,"");T[G]=n.getUniformLocation(f,G)}return{program:f,uniforms:T}},nt=({colors:n=_e,type:g="linear",angle:h=55,bands:l=1,speed:f=1,flow:T=.8,scale:M=1,softness:w=1,silk:y=.35,grainAmount:G=.08,grainSize:De=1.2,grainAnimated:Pe=!0,contrast:Ce=1,saturation:Ie=1,variation:ze=0,interactive:qe=!0,stir:Xe=1,clickSwirl:ke=!0,intro:Ge=!0,lightMode:Oe=!1,dpr:Be,className:ae="",style:Ne,...We})=>{let se=(0,S.useRef)(null),ce=(0,S.useRef)(null),Y=(0,S.useRef)(null),O=(Array.isArray(n)&&n.length?n:_e).slice(0,Me),ue={colors:O.length>1?O:[O[0],O[0]],type:Je[g]??0,angle:h,bands:v(l,1,8),speed:Math.max(0,f),flow:v(T,0,3),scale:v(M,.25,3),softness:v(w,0,1),silk:v(y,0,1),grainAmount:v(G,0,.5),grainSize:v(De,.5,4),grainAnimated:Pe,contrast:v(Ce,.2,2),saturation:v(Ie,0,2),variation:Math.max(0,ze),interactive:qe,stir:v(Xe,0,2),clickSwirl:ke,intro:Ge,lightMode:Oe,dpr:Be},R=(0,S.useRef)(ue);return R.current=ue,(0,S.useEffect)(()=>{let _=se.current,E=ce.current,e=E?.getContext("webgl2",{alpha:!1,antialias:!1,depth:!1,stencil:!1});if(!_||!E||!e)return;let B=Ue(e,Ze),N=Ue(e,et);if(!B||!N)return;let s=B.uniforms,W=N.uniforms,le=e.createVertexArray(),z=e.createTexture();e.bindTexture(e.TEXTURE_2D,z),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE);let K=e.createFramebuffer(),L={width:0,height:0},U=document.createElement("canvas").getContext("2d",{willReadFrequently:!0}),fe=new Map,Ve=t=>{let i=String(t),o=fe.get(i);if(o)return o;let c=[0,0,0];if(U){U.clearRect(0,0,1,1),U.fillStyle="#000000",U.fillStyle=i,U.fillRect(0,0,1,1);let[A,F,x]=U.getImageData(0,0,1,1).data;c=[A/255,F/255,x/255]}return fe.set(i,c),c},D=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,m={width:1,height:1,ratio:1},j=new Float32Array(Me*3),me=new Float32Array(H*4),J=new Float32Array(H),Q=new Float32Array(ne*4),d=[],p=[],r={x:.5,y:.5,sx:.5,sy:.5,vx:0,inside:!1,fresh:!0},de="",he=0,b=R.current.intro&&!D?0:1,Z=0,ee=0,q=0,P=0,V=!0,$e=()=>{let t=R.current,i=`${t.colors.join(",")}|${t.lightMode}`;if(i===de)return;de=i;let o=t.colors.map(c=>tt(Ve(c)));if(!t.lightMode)o.forEach((c,A)=>j.set(c,A*3));else{let c=o.map(([F])=>Math.abs(F-o[0][0])<.1),A=o.filter((F,x)=>!c[x]).reverse();o.forEach((F,x)=>{let[X,I,a]=c[x]?[1,0,0]:A.shift();j.set([X+(1-X)*ie,I*(1-ie),a*(1-ie)],x*3)})}},ve=()=>{let t=R.current,i=m.width/m.height;$e(),e.bindVertexArray(le),e.disable(e.BLEND),e.bindFramebuffer(e.FRAMEBUFFER,K),e.viewport(0,0,L.width,L.height),e.useProgram(B.program),e.uniform1f(s.uAspect,i),e.uniform1f(s.uTime,he),e.uniform3fv(s.uRamp,j),e.uniform1i(s.uCount,t.colors.length);let o=t.angle*Math.PI/180;e.uniform1i(s.uType,t.type),e.uniform2f(s.uDir,Math.sin(o),Math.cos(o)),e.uniform1f(s.uExtent,i*Math.abs(Math.sin(o))+Math.abs(Math.cos(o))),e.uniform1f(s.uBands,t.bands),e.uniform1f(s.uSoftness,t.softness),e.uniform1f(s.uFlow,t.flow),e.uniform1f(s.uScale,t.scale),e.uniform1f(s.uSilk,t.silk),e.uniform4fv(s.uStir,me),e.uniform1fv(s.uStirWeight,J),e.uniform4fv(s.uTwirl,Q),e.uniform2f(s.uSeed,t.variation*3.17,t.variation*1.91),e.uniform1f(s.uContrast,t.contrast),e.uniform1f(s.uSaturation,t.saturation),e.uniform1f(s.uSettle,b*b*(3-2*b)),e.uniform1f(s.uReveal,b),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,E.width,E.height),e.useProgram(N.program),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,z),e.uniform1i(W.uField,0),e.uniform1f(W.uGrain,t.grainAmount),e.uniform1f(W.uGrainSize,t.grainSize*m.ratio),e.uniform1f(W.uFrame,Z),e.drawArrays(e.TRIANGLES,0,3)},pe=()=>{let t=R.current;m.width=Math.max(1,_.clientWidth),m.height=Math.max(1,_.clientHeight),m.ratio=Math.min(t.dpr||window.devicePixelRatio||1,2),E.width=Math.max(1,Math.round(m.width*m.ratio)),E.height=Math.max(1,Math.round(m.height*m.ratio));let i=Math.max(1,Math.round(E.width/2)),o=Math.max(1,Math.round(E.height/2));(i!==L.width||o!==L.height)&&(L.width=i,L.height=o,e.bindTexture(e.TEXTURE_2D,z),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,i,o,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,K),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,z,0),e.bindFramebuffer(e.FRAMEBUFFER,null)),ve(),C()},He=(t,i)=>{let o=R.current,c=1-Math.exp(-t/.06),A=r.sx,F=r.sy;r.sx+=(r.x-r.sx)*c,r.sy+=(r.y-r.sy)*c;let x=(r.sx-A)/t*i,X=(r.sy-F)/t;r.vx=x;let I=d[0];if(d.forEach(a=>{a.done&&(a.age+=t)}),o.interactive&&r.inside&&Math.hypot(x,X)>.02&&!D){(!I||I.done)&&(d.unshift({x:0,y:0,vx:0,vy:0,age:0,grow:0,done:!1}),d.length>H&&d.pop());let a=d[0];a.x=(r.sx-.5)*i,a.y=r.sy-.5,a.vx=x,a.vy=X,a.grow=Math.min(1,a.grow+t/Ke),a.done=a.grow>=1}else I&&(I.done=!0);for(;d.length&&d[d.length-1].age>Ae;)d.pop();for(let a=0;a<H;a++){let u=d[a];if(!u){J[a]=0;continue}let k=1-u.age/Ae,$=Math.min(1,2.2/Math.max(Math.hypot(u.vx,u.vy),.001));me.set([u.x,u.y,u.vx*$,u.vy*$],a*4),J[a]=k*k*u.grow*o.stir*.05}for(p.forEach(a=>{a.age+=t});p.length&&p[p.length-1].age>Fe;)p.pop();for(let a=0;a<ne;a++){let u=p[a];if(!u){Q[a*4+2]=0;continue}let k=u.age/Fe,$=Math.min(1,u.age/.18)*(1-k)*(1-k);Q.set([u.x,u.y,u.direction*2.4*$,.16+.1*Math.min(1,u.age/.5)],a*4)}},xe=t=>{if(q=0,!V||document.hidden)return;let i=R.current,o=P?v((t-P)/1e3,.001,.05):1/60;P=t,D||(he+=o*i.speed*.16),b<1&&(b=Math.min(1,b+o/je)),ee+=o,i.grainAnimated&&!D&&ee>1/24&&(ee=0,Z=(Z+1)%97),He(o,m.width/m.height),ve(),!D&&(i.speed>0||i.grainAnimated)||b<1||d.length>0||p.length>0?q=requestAnimationFrame(xe):P=0};function C(){!q&&V&&!document.hidden&&(q=requestAnimationFrame(xe))}let ge=t=>{let i=_.getBoundingClientRect(),o=(t.clientX-i.left)/Math.max(1,i.width),c=1-(t.clientY-i.top)/Math.max(1,i.height);r.inside=o>=0&&o<=1&&c>=0&&c<=1,r.x=o,r.y=c,(r.fresh||!r.inside)&&(r.sx=o,r.sy=c,r.fresh=!1)},we=t=>{ge(t),(r.inside||d.length)&&C()},Ee=t=>{ge(t);let i=R.current;!r.inside||!i.clickSwirl||D||(p.unshift({x:(r.x-.5)*(m.width/m.height),y:r.y-.5,age:0,direction:r.vx<0?1:-1}),p.length>ne&&p.pop(),C())},Te=()=>{r.inside=!1},ye=()=>{P=0,C()},Re=new ResizeObserver(pe);Re.observe(_);let be=new IntersectionObserver(t=>{V=t.some(i=>i.isIntersecting),V&&(P=0,C())});return be.observe(_),window.addEventListener("pointermove",we,{passive:!0}),window.addEventListener("pointerdown",Ee,{passive:!0}),document.documentElement.addEventListener("pointerleave",Te),document.addEventListener("visibilitychange",ye),pe(),Y.current=C,()=>{cancelAnimationFrame(q),Y.current=null,Re.disconnect(),be.disconnect(),window.removeEventListener("pointermove",we),window.removeEventListener("pointerdown",Ee),document.documentElement.removeEventListener("pointerleave",Te),document.removeEventListener("visibilitychange",ye),e.deleteTexture(z),e.deleteFramebuffer(K),e.deleteVertexArray(le),e.deleteProgram(B.program),e.deleteProgram(N.program),E.isConnected||e.getExtension("WEBGL_lose_context")?.loseContext()}},[]),(0,S.useEffect)(()=>{Y.current?.()}),(0,re.jsx)("div",{ref:se,className:`grainient-container${ae?` ${ae}`:""}`,style:Ne,...We,children:(0,re.jsx)("canvas",{ref:ce,className:"grainient-canvas","aria-hidden":"true"})})},at=nt;export{at as default};
