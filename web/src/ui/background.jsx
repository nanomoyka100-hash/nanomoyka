// Живой фон: пользователь выбирает один из фонов React Bits, остальные даже не загружаются
import { lazy, memo, Suspense, useEffect, useState } from 'react';
import { useStore } from '../lib/store.js';
import { Boundary } from './boundary.jsx';

const BLUES = ['#0b55e0', '#ff6a00', '#38a3ff'];
const LIGHT_BLUES = ['#4d8dff', '#ff9c45', '#6cc3ff'];
const GRAIN_DARK = ['#050b1f', '#0b3c9e', '#d85a00', '#081330'];
const GRAIN_LIGHT = ['#eef4ff', '#a9ccff', '#ffd0a6', '#dceaff'];
const rgb = (r, g, b) => [r / 255, g / 255, b / 255];
const C = {
  threadsDark: rgb(56, 163, 255), threadsLight: rgb(11, 85, 224), threadsAccent: rgb(255, 106, 0),
  irisDark: rgb(30, 90, 230), irisLight: rgb(170, 205, 255),
};

const one = (load, props) => ({ View: lazy(load), props });
export const BACKGROUNDS = {
  aurora: one(() => import('../rb/Aurora/Aurora.jsx'), (d) => ({ colorStops: d ? BLUES : LIGHT_BLUES, lightMode: !d, height: 0.6, amplitude: 1.1, speed: 0.7, mouseInteraction: false, dpr: 1 })),
  softAurora: one(() => import('../rb/SoftAurora/SoftAurora.jsx'), (d) => ({ color1: d ? '#38a3ff' : '#4d8dff', color2: '#ff6a00', lightMode: !d, speed: 0.5, enableMouseInteraction: false, clickPulse: false })),
  silk: one(() => import('../rb/Silk/Silk.jsx'), (d) => ({ color: d ? '#12357f' : '#a8c8ff', sheenColor: d ? '#ff8a2b' : '#ffd3ac', lightMode: !d, speed: 3, mouseInteraction: false, clickRipple: false, dpr: 1 })),
  waves: one(() => import('../rb/Waves/Waves.jsx'), (d) => ({ lineColor: d ? '#2f6fd8' : '#7fa9ee', accentColor: '#ff6a00', lightMode: !d, spacing: 14, amplitude: 24, speed: 0.7, mouseInteraction: false, clickRipple: false, dpr: 1 })),
  gradientWaves: one(() => import('../rb/GradientWaves/GradientWaves.jsx'), (d) => ({ horizonColor: d ? '#ff6a00' : '#ffb473', waveColor: d ? '#0b55e0' : '#5c9bff', crestColor: d ? '#7cc4ff' : '#ffffff', lightMode: !d, speed: 0.3, quality: 'low', mouseInteraction: false, swellOnClick: false, dpr: 1 })),
  threads: one(() => import('../rb/Threads/Threads.jsx'), (d) => ({ color: d ? C.threadsDark : C.threadsLight, accentColor: C.threadsAccent, enableMouseInteraction: false, amplitude: 1.4 })),
  lightRays: one(() => import('../rb/LightRays/LightRays.jsx'), (d) => ({ raysColor: d ? '#4aa8ff' : '#0b55e0', lightMode: !d, raysSpeed: 0.8, followMouse: false, clickPulse: false, maxDevicePixelRatio: 1 })),
  particles: one(() => import('../rb/Particles/Particles.jsx'), (d) => ({ particleColors: d ? BLUES : LIGHT_BLUES, lightMode: !d, particleCount: 110, particleBaseSize: 90, speed: 0.08, moveParticlesOnHover: false, clickBurst: false, pixelRatio: 1 })),
  dotGrid: one(() => import('../rb/DotGrid/DotGrid.jsx'), (d) => ({ baseColor: d ? '#1c3470' : '#b8cdf3', activeColor: '#ff6a00', dotSize: 4, gap: 22, dpr: 1 })),
  rippleGrid: one(() => import('../rb/RippleGrid/RippleGrid.jsx'), (d) => ({ color: d ? '#2f86ff' : '#0b55e0', lightMode: !d, cellSize: 44, mouseInteraction: false, clickRipple: false, dpr: 1 })),
  iridescence: one(() => import('../rb/Iridescence/Iridescence.jsx'), (d) => ({ color: d ? C.irisDark : C.irisLight, speed: 0.5, mouseReact: false, clickSwirl: false, resolution: 0.5 })),
  lineWaves: one(() => import('../rb/LineWaves/LineWaves.jsx'), (d) => ({ color1: '#0b55e0', color2: '#ff6a00', color3: '#38a3ff', lightMode: !d, speed: 0.25, lineCount: 48, enableMouseInteraction: false, clickRipple: false, maxDevicePixelRatio: 1 })),
  grainient: one(() => import('../rb/Grainient/Grainient.jsx'), (d) => ({ colors: d ? GRAIN_DARK : GRAIN_LIGHT, lightMode: !d, speed: 0.6, interactive: false, clickSwirl: false, dpr: 1 })),
};

const Live = memo(function Live({ name, theme }) {
  const entry = BACKGROUNDS[name];
  if (!entry) return null;
  const { View, props } = entry;
  return (
    <Boundary key={`${name}-${theme}`}>
      <Suspense fallback={null}><View {...props(theme === 'dark')} /></Suspense>
    </Boundary>
  );
});

export function Background() {
  const name = useStore((s) => s.bg);
  const theme = useStore((s) => s.theme);
  // Фон включается после первой отрисовки, чтобы не задерживать само приложение
  const [ready, setReady] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setReady(true), 350); return () => clearTimeout(timer); }, []);
  return <div className={`bg bg-${name}`} aria-hidden="true">{ready && <Live name={name} theme={theme} />}</div>;
}
