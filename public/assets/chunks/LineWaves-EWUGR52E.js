"use client";import{b as D,d as Te,e as ue}from"./chunk-74ABM4WM.js";var p=D(Te(),1);var X=D(ue(),1),Ie=24e5,q=4,Fe=`#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`,We=`#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uPixel;
uniform float uTime;
uniform float uLines;
uniform float uWidth;
uniform float uGlow;
uniform float uBrightness;
uniform float uHighlight;
uniform float uHighlightWidth;
uniform float uWarp;
uniform float uScale;
uniform float uRotation;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uCycle;
uniform float uEdge;
uniform vec4 uMouse;
uniform vec4 uRipples[${q}];
uniform float uReveal;
uniform float uLight;
uniform float uOpacity;
out vec4 fragColor;

vec2 rotate(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}

float smootherstep(float edge0, float edge1, float x) {
  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

float bend(vec2 p, float t) {
  vec2 q = p * 2.0 / uScale;
  float w = 0.6 * sin(q.x * 0.55 + t * 0.4 + 0.6 * sin(q.y * 0.9 - t * 0.28));
  w += 0.21 * sin(q.x * 1.3 - t * 0.33 + q.y * 0.8 + 1.3);
  w += 0.12 * sin(q.y * 2.3 + q.x * 0.9 - t * 0.37 + 0.4);
  return w * uWarp * uScale * 0.46;
}

float river(vec2 p, float y, float t) {
  float drift = 0.7 * (0.18 * sin(p.x * 1.6 - t * 0.33 + 0.7) + 0.1 * sin(p.x * 3.1 + t * 0.21));
  float center = 0.5 * (0.2 * sin(t * 0.17) + 0.08 * sin(t * 0.29 + 1.3));
  float width = 0.13 * uHighlightWidth;
  float near = (y - center - drift) / width;
  float far = (y + 0.22 * sin(t * 0.13 + 2.0) - drift * 0.6 + 0.3) / (width * 0.55);
  return max(exp(-near * near), exp(-far * far) * 0.7);
}

vec3 palette(float x) {
  x = fract(x) * 3.0;
  if (x < 1.0) return mix(uColor1, uColor2, smoothstep(0.0, 1.0, x));
  if (x < 2.0) return mix(uColor2, uColor3, smoothstep(1.0, 2.0, x));
  return mix(uColor3, uColor1, smoothstep(2.0, 3.0, x));
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = rotate((gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y, uRotation);
  float t = uTime;

  vec2 mouse = rotate(uMouse.xy, uRotation);
  vec2 toMouse = p - mouse;
  float lens = exp(-dot(toMouse, toMouse) / (uMouse.w * uMouse.w));
  p.y -= (p.y - mouse.y) * lens * uMouse.z;

  float ring = 0.0;
  for (int i = 0; i < ${q}; i++) {
    vec4 ripple = uRipples[i];
    if (ripple.w <= 0.0) continue;
    float x = (length(p - rotate(ripple.xy, uRotation)) - ripple.z * 0.6) / 0.08;
    float fade = exp(-ripple.z * 1.3) * smoothstep(0.0, 0.12, ripple.z);
    float bump = exp(-x * x);
    p.y -= x * bump * 0.07 * fade;
    ring += bump * fade;
  }

  float w = bend(p, t);
  float y = p.y + w;
  float phi = y * uLines;
  float fw = max(fwidth(phi), 1e-5);
  float crowd = smoothstep(0.18, 0.5, fw);

  float fold = smoothstep(1.3, 2.2, fw * uResolution.y / uLines);
  float shimmer = mix(1.0, smoothstep(0.15, 0.85, noise(vec2(y * 1.6 + t * 0.07, p.x * 0.55 - t * 0.22))), 0.5);
  float lit = max(river(p, y, t), fold * 0.9) * shimmer;
  float light = mix(1.0, 0.07 + 0.93 * lit, uHighlight);
  light += (1.0 - light) * min(lens * step(0.0001, uMouse.z) * 0.9 + ring * 0.6, 1.0);

  float dist = abs(fract(phi + 0.5) - 0.5) / fw;
  float width = uWidth * uPixel * (1.0 + mix(1.5, 0.6, uLight) * lit * uHighlight);
  float cover = clamp(min(dist + width * 0.5, 0.5) - max(dist - width * 0.5, -0.5), 0.0, 1.0);
  cover = mix(cover, min(width * fw, 1.0), crowd);
  float halo = exp(-dist / (2.2 * uPixel)) * (1.0 - crowd) * uGlow;
  float thread = mix(1.0, 0.55 + 0.45 * hash(vec2(floor(phi + 0.5), 7.3)), 0.45 * (1.0 - crowd));

  float span = 0.5 * sqrt(aspect * aspect + 1.0);
  float sweep = -span + (2.0 * span + 0.6) * uReveal;
  float reveal = 1.0 - smoothstep(sweep - 0.6, sweep, p.x);

  float edge = 1.0;
  if (uEdge > 0.0) {
    float ex = min(uv.x, 1.0 - uv.x) * aspect;
    float ey = min(uv.y, 1.0 - uv.y);
    edge = smootherstep(0.0, uEdge * 0.5, ex) * smootherstep(0.0, uEdge * 0.5, ey);
  }

  vec3 tint = palette(y * 0.3 + p.x * 0.2 + uCycle);
  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;

  if (uLight > 0.5) {
    float low = min(tint.r, min(tint.g, tint.b));
    float chroma = max(tint.r, max(tint.g, tint.b)) - low;
    vec3 hue = (tint - low) / max(chroma, 1e-3);
    vec3 ink = mix(vec3(0.08), hue * 0.56 + 0.06, smoothstep(0.04, 0.2, chroma));
    float alpha = (cover + halo * 0.35) * thread * light * uBrightness * reveal * edge * 0.78 * uOpacity;
    alpha = clamp(alpha + grain, 0.0, 1.0);
    fragColor = vec4(ink * alpha, alpha);
    return;
  }

  float strength = (cover + halo) * thread * light * uBrightness * reveal * edge;
  vec3 color = clamp(tint * strength * uOpacity, 0.0, 1.0);
  float alpha = max(color.r, max(color.g, color.b));
  color = clamp(color + grain, 0.0, 1.0);
  fragColor = vec4(min(color, vec3(alpha)), alpha);
}`,h=(t,l,a)=>Math.min(a,Math.max(l,t)),U=t=>{let l=String(t||"").trim(),a=/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(l);if(a){let x=a[1].length===3?a[1].replace(/./g,d=>d+d):a[1];return[0,2,4].map(d=>parseInt(x.slice(d,d+2),16)/255)}let i=/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(l);return i?[i[1],i[2],i[3]].map(x=>h(parseFloat(x)/255,0,1)):[1,1,1]},he=(t,l,a)=>{let i=t.createShader(l);return i?(t.shaderSource(i,a),t.compileShader(i),t.getShaderParameter(i,t.COMPILE_STATUS)?i:(console.error(t.getShaderInfoLog(i)),t.deleteShader(i),null)):null},qe=t=>{let l=he(t,t.VERTEX_SHADER,Fe),a=he(t,t.FRAGMENT_SHADER,We),i=l&&a?t.createProgram():null;if(!l||!a||!i)return l&&t.deleteShader(l),a&&t.deleteShader(a),null;if(t.attachShader(i,l),t.attachShader(i,a),t.linkProgram(i),t.deleteShader(l),t.deleteShader(a),!t.getProgramParameter(i,t.LINK_STATUS))return console.error(t.getProgramInfoLog(i)),t.deleteProgram(i),null;let x={},d=t.getProgramParameter(i,t.ACTIVE_UNIFORMS);for(let S=0;S<d;S++){let C=t.getActiveUniform(i,S);C&&(x[C.name.replace(/\[0\]$/,"")]=t.getUniformLocation(i,C.name))}return{program:i,uniforms:x}},ze=({color1:t="#ffffff",color2:l="#ffffff",color3:a="#ffffff",colorCycleSpeed:i=1,speed:x=.3,lineCount:d=72,lineWidth:S=1.3,glow:C=.6,brightness:me=1,highlight:pe=1,highlightWidth:de=1,warpIntensity:ve=1,warpScale:ge=1,rotation:xe=-33,edgeFade:we=0,enableMouseInteraction:ye=!0,mouseInfluence:Re=2,clickRipple:Ee=!0,intro:Me=!0,lightMode:be=!1,opacity:Le=1,maxDevicePixelRatio:Se=2,className:N="",style:Ce})=>{let $=(0,p.useRef)(null),Y=(0,p.useRef)(null),z=(0,p.useRef)(null),[K,Pe]=(0,p.useState)(0),J={color1:U(t),color2:U(l),color3:U(a),cycleSpeed:i,speed:Math.max(0,x),lines:h(d,2,400),width:h(S,.25,12),glow:Math.max(0,C),brightness:Math.max(0,me),highlight:h(pe,0,1),highlightWidth:h(de,.2,5),warp:h(ve,0,3),scale:h(ge,.2,4),rotation:xe*Math.PI/180,edge:h(we,0,1),mouse:ye,influence:h(Re,0,3),clickRipple:Ee,intro:Me,light:be,opacity:h(Le,0,1),maxRatio:h(Se,.5,3)},P=(0,p.useRef)(J);return P.current=J,(0,p.useEffect)(()=>{z.current?.()}),(0,p.useEffect)(()=>{let A=$.current,f=Y.current;if(!A||!f)return;let o=f.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"high-performance"}),I=o?qe(o):null;if(!o||!I)return;let _=window.matchMedia("(prefers-reduced-motion: reduce)").matches,Q=o.createVertexArray(),w={width:1,height:1,ratio:1},y={x:0,y:0,inside:!1},s={x:0,y:0,presence:0,ready:!1},v=[],b=new Float32Array(q*4),Z=Math.random()*60,j=0,T=P.current.intro&&!_&&K===0?0:1,R=0,F=0,H=!0,k=document.visibilityState!=="hidden",O=!1,V=!1,Ae=()=>{let r=P.current,e=A.getBoundingClientRect(),c=Math.max(1,e.width),m=Math.max(1,e.height),E=Math.min(window.devicePixelRatio||1,r.maxRatio,Math.sqrt(Ie/(c*m))),L=Math.max(1,Math.round(c*E)),n=Math.max(1,Math.round(m*E));(f.width!==L||f.height!==n)&&(f.width=L,f.height=n),w.width=c,w.height=m,w.ratio=L/c},G=()=>{V=!0,g()},ee=(r,e)=>[(r-w.width/2)/w.height,(w.height/2-e)/w.height],te=r=>{if(R=0,V&&(V=!1,Ae()),O)return;let e=P.current,c=h((r-F)/1e3||0,0,.05);F=Math.max(F,r),Z+=c*e.speed*2.5*(_?.25:1),j+=c*e.speed*e.cycleSpeed*.05,T<1&&(T=Math.min(1,T+c/1.8));let m=e.mouse&&y.inside&&!_;if(m){let[u,M]=ee(y.x,y.y);s.ready||(s.x=u,s.y=M,s.ready=!0);let fe=1-Math.exp(-c*10);s.x+=(u-s.x)*fe,s.y+=(M-s.y)*fe}let E=m?1:0;s.presence+=(E-s.presence)*(1-Math.exp(-c*5)),s.presence<.002&&!m&&(s.ready=!1);for(let u=v.length-1;u>=0;u--)v[u].age+=c,v[u].age>2.6&&v.splice(u,1);b.fill(0),v.forEach((u,M)=>{b[M*4]=u.x,b[M*4+1]=u.y,b[M*4+2]=u.age,b[M*4+3]=1});let L=1-Math.pow(1-T,3);o.viewport(0,0,f.width,f.height),o.useProgram(I.program),o.bindVertexArray(Q);let n=I.uniforms;o.uniform2f(n.uResolution,f.width,f.height),o.uniform1f(n.uPixel,w.ratio),o.uniform1f(n.uTime,Z),o.uniform1f(n.uLines,e.lines),o.uniform1f(n.uWidth,e.width),o.uniform1f(n.uGlow,e.glow),o.uniform1f(n.uBrightness,e.brightness),o.uniform1f(n.uHighlight,e.highlight),o.uniform1f(n.uHighlightWidth,e.highlightWidth),o.uniform1f(n.uWarp,e.warp*(.25+.75*L)),o.uniform1f(n.uScale,e.scale),o.uniform1f(n.uRotation,e.rotation),o.uniform3f(n.uColor1,e.color1[0],e.color1[1],e.color1[2]),o.uniform3f(n.uColor2,e.color2[0],e.color2[1],e.color2[2]),o.uniform3f(n.uColor3,e.color3[0],e.color3[1],e.color3[2]),o.uniform1f(n.uCycle,j),o.uniform1f(n.uEdge,e.edge),o.uniform4f(n.uMouse,s.x,s.y,s.presence*e.influence*.16,.2),o.uniform4fv(n.uRipples,b),o.uniform1f(n.uReveal,L),o.uniform1f(n.uLight,e.light?1:0),o.uniform1f(n.uOpacity,e.opacity),o.drawArrays(o.TRIANGLES,0,3);let _e=Math.abs(E-s.presence)>.002;(e.speed>0&&!_||T<1||_e||v.length>0||m)&&H&&k&&(R=requestAnimationFrame(te))},g=()=>{R||O||!H||!k||(F=performance.now(),R=requestAnimationFrame(te))};z.current=()=>{G(),g()};let oe=r=>{let e=A.getBoundingClientRect();return{x:r.clientX-e.left,y:r.clientY-e.top,inside:r.clientX>=e.left&&r.clientX<=e.right&&r.clientY>=e.top&&r.clientY<=e.bottom}},ie=r=>{let e=oe(r);y.x=e.x,y.y=e.y,y.inside=e.inside,g()},re=r=>{let e=P.current,c=oe(r);if(!c.inside||!e.clickRipple||_)return;let[m,E]=ee(c.x,c.y);v.push({x:m,y:E,age:0}),v.length>q&&v.shift(),g()},B=()=>{y.inside=!1,g()},W=r=>{r.pointerType!=="mouse"&&B()};window.addEventListener("pointermove",ie,{passive:!0}),window.addEventListener("pointerdown",re,{passive:!0}),window.addEventListener("pointerup",W,{passive:!0}),window.addEventListener("pointercancel",W,{passive:!0}),document.documentElement.addEventListener("pointerleave",B);let ne=r=>{r.preventDefault(),O=!0,cancelAnimationFrame(R),R=0},ae=()=>Pe(r=>r+1);f.addEventListener("webglcontextlost",ne),f.addEventListener("webglcontextrestored",ae);let se=new ResizeObserver(()=>{G(),g()});se.observe(A);let le=new IntersectionObserver(r=>{H=r.some(e=>e.isIntersecting),g()});le.observe(A);let ce=()=>{k=document.visibilityState!=="hidden",g()};return document.addEventListener("visibilitychange",ce),G(),g(),()=>{cancelAnimationFrame(R),z.current=null,se.disconnect(),le.disconnect(),window.removeEventListener("pointermove",ie),window.removeEventListener("pointerdown",re),window.removeEventListener("pointerup",W),window.removeEventListener("pointercancel",W),document.documentElement.removeEventListener("pointerleave",B),document.removeEventListener("visibilitychange",ce),f.removeEventListener("webglcontextlost",ne),f.removeEventListener("webglcontextrestored",ae),o.isContextLost()||(o.deleteVertexArray(Q),o.deleteProgram(I.program))}},[K]),(0,X.jsx)("div",{ref:$,className:`line-waves${N?` ${N}`:""}`,style:Ce,children:(0,X.jsx)("canvas",{ref:Y,className:"line-waves__canvas","aria-hidden":"true"})})},Ge=ze;export{Ge as default};
