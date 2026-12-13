import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { BradburyValidator, Votes } from '../lib/bradbury';
import { WORLD_MASK_B64 } from '../lib/worldMask';

export interface ValidatorGlobeProps {
  bradburyValidators: BradburyValidator[];
  bradburyBlock: number;
  totalStakedGen: number;
  activeCount: number;
  quarantinedCount: number;
  activePulse: boolean;
  isBreachPreview: boolean;
  expanded?: boolean;
  focusedAddress?: string | null;
  onExpandClick?: () => void;
  votes?: Votes;
  voteError?: boolean;
  maxLabels?: number;
  pingTrigger?: number;
  onCometSound?: () => void;
  onPingArc?: () => void;
  tinted?: boolean;
  latestOpUid?: string | null;
  studioBlock?: number | null;
}

const DEG = Math.PI / 180;
const AUTO_SPIN_RAD_PER_SEC = 3.2 * DEG;
const FLING_THRESHOLD = Math.PI / 2;
const RIPPLE_CLICK_REACH = 25 * DEG;
const RIPPLE_LAND_REACH = 12 * DEG;
const RIPPLE_WIDTH = 5 * DEG;
const BOUNCE_DURS = Array.from({ length: 3 }, (_, i) => 280 * Math.sqrt(0.35) ** i);
const RIPPLE_LIFE = 200 + BOUNCE_DURS.reduce((a, b) => a + b, 0);
const MAX_TILT = 75 * DEG;
const QUADRANTS: Array<[number, number]> = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];
const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

function bounceCurve(t: number): number {
  if (t < 0) return 0;
  let rem = t;
  for (let i = 0; i < BOUNCE_DURS.length; i++) {
    const d = BOUNCE_DURS[i];
    if (rem < d) {
      const u = rem / d;
      return 0.35 ** i * 4 * u * (1 - u);
    }
    rem -= d;
  }
  return 0;
}

function isLandBit(mask: Uint8Array, latDeg: number, lonDeg: number): boolean {
  const row = Math.min(179, Math.max(0, Math.floor(90 - latDeg)));
  const col = Math.min(359, Math.max(0, Math.floor(lonDeg + 180)));
  const idx = 360 * row + col;
  return (mask[idx >> 3] & (128 >> (idx & 7))) !== 0;
}

function latLonToVec({ lat, lon }: { lat: number; lon: number }): [number, number, number] {
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
}

function slerpLatLon(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
  t: number
): { lat: number; lon: number } {
  const va = latLonToVec(a);
  const vb = latLonToVec(b);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  const [wa, wb] =
    Math.sin(omega) < 1e-6
      ? [1 - t, t]
      : [Math.sin((1 - t) * omega) / Math.sin(omega), Math.sin(t * omega) / Math.sin(omega)];
  const x = wa * va[0] + wb * vb[0];
  const y = wa * va[1] + wb * vb[1];
  const z = wa * va[2] + wb * vb[2];
  return { lat: Math.atan2(z, Math.hypot(x, y)), lon: Math.atan2(y, x) };
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function rectsOverlap(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

// Precompute Natural Earth land points once at module load
const LAND_DATA = (() => {
  const rawMask = Uint8Array.from(atob(WORLD_MASK_B64), (c) => c.charCodeAt(0));
  const coords: number[] = [];
  const pool: Array<[number, number]> = [];
  for (let lat = -89.2; lat < 90; lat += 1.6) {
    const n = Math.max(1, Math.round((360 * Math.cos(lat * DEG)) / 1.6));
    for (let e = 0; e < n; e++) {
      const lon = -180 + ((e + 0.5) * 360) / n;
      if (isLandBit(rawMask, lat, lon)) {
        coords.push(lat * DEG, lon * DEG);
        if (lat > -52 && lat < 68) pool.push([lat, lon]);
      }
    }
  }
  const land = Float32Array.from(coords);
  const count = land.length / 2;
  const sinLat = new Float32Array(count);
  const cosLat = new Float32Array(count);
  const sinLon = new Float32Array(count);
  const cosLon = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    sinLat[i] = Math.sin(land[2 * i]);
    cosLat[i] = Math.cos(land[2 * i]);
    sinLon[i] = Math.sin(land[2 * i + 1]);
    cosLon[i] = Math.cos(land[2 * i + 1]);
  }
  return { land, count, sinLat, cosLat, sinLon, cosLon, pool };
})();

function hashAddress(addr: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < addr.length; i++) {
    h ^= addr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

interface PlottedValidator extends BradburyValidator {
  latDeg: number;
  lonDeg: number;
}

// Keep schematic positions stable across rank changes, roster updates and fly-out.
const slots = new Map<string,[number,number]>()
function assignValidatorSlots(validators: BradburyValidator[]): PlottedValidator[] {
  const addresses = new Set(validators.map(v=>v.address.toLowerCase()))
  for (const key of slots.keys()) if(!addresses.has(key)) slots.delete(key)
  const chosen = Array.from(slots.values())
  const pool = LAND_DATA.pool;
  return validators.map((v) => {
    const key=v.address.toLowerCase()
    const saved=slots.get(key)
    if(saved)return {...v,latDeg:saved[0],lonDeg:saved[1]}
    const h = hashAddress(key);
    let best = pool[h % pool.length];
    for (let attempt = 0; attempt < 28; attempt++) {
      const cand = pool[(h + attempt * 997) % pool.length];
      const tooClose = chosen.some(([la, lo]) => Math.hypot(la - cand[0], (lo - cand[1]) * 0.65) < 13);
      if (!tooClose) {
        best = cand;
        break;
      }
    }
    chosen.push(best);
    slots.set(key,best)
    return { ...v, latDeg: best[0], lonDeg: best[1] };
  });
}

// Shared orientation between docked card & expanded fullscreen globe for seamless FLIP continuity
const sharedView = {
  spin: -0.6,
  tilt: 0.22,
  velocity: 0,
  roll: 0,
  pitchVelocity: 0,
  rollVelocity: 0,
  targetSpin: null as number | null,
  targetTilt: null as number | null,
  lastCurSpin: -0.6,
};

interface Ripple {
  lat: number;
  lon: number;
  at: number;
  reach: number;
  bounces: boolean;
}

interface Arc {
  from: { lat: number; lon: number };
  to: { lat: number; lon: number };
  at: number;
}

export function ValidatorGlobe(props: ValidatorGlobeProps) {
  const {
    bradburyValidators,
    bradburyBlock,
    activeCount,
    expanded = false,
    focusedAddress = null,
    onExpandClick,
    votes,
    maxLabels,
    pingTrigger = 0,
    onCometSound,
    onPingArc,
    tinted = false,
    latestOpUid = null,
    studioBlock = null,
  } = props;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const participants = useMemo(()=>new Set(votes?.events.map(e=>e.address.toLowerCase())),[votes])
  const plotted = useMemo(() => assignValidatorSlots(bradburyValidators), [bradburyValidators]);

  const stateRef = useRef({
    plotted, participants,
    expanded,
    focusedAddress,
    onExpandClick,
    maxLabels: maxLabels ?? (expanded ? 20 : 4),
    onCometSound,
    onPingArc,
  });
  stateRef.current = {
    plotted, participants,
    expanded,
    focusedAddress,
    onExpandClick,
    maxLabels: maxLabels ?? (expanded ? 20 : 4),
    onCometSound,
    onPingArc,
  };

  const ripplesRef = useRef<Ripple[]>([]);
  const arcsRef = useRef<Arc[]>([]);
  const lastBlockRef = useRef<number>(bradburyBlock);


  const seenVoteKeysRef = useRef<Set<string>>(new Set());
  const lastPingTriggerRef = useRef<number>(pingTrigger);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  // Helper to check if a validator node is currently facing the visible front hemisphere
  const isFrontFacing = (n: PlottedValidator): boolean => {
    const la = n.latDeg * DEG;
    const lo = n.lonDeg * DEG + sharedView.lastCurSpin;
    const f = Math.cos(la) * Math.cos(lo);
    const z = f * Math.cos(sharedView.tilt) + Math.sin(la) * Math.sin(sharedView.tilt);
    return z > 0.08;
  };

  // A schematic arc, never an observed network route.
  const emitValidatorArc = (fromNode?: PlottedValidator, toNode?: PlottedValidator) => {
    if (document.hidden || (!stateRef.current.expanded && document.querySelector('.earth.wide'))) return;
    const nodes = stateRef.current.plotted;
    if (nodes.length < 2) return;
    const activeNodes = nodes.filter((n) => n.status === 'active');
    const basePool = activeNodes.length >= 2 ? activeNodes : nodes;
    const frontPool = basePool.filter(isFrontFacing);
    const pool = frontPool.length >= 2 ? frontPool : basePool;

    const a = fromNode ?? pool[Math.floor(Math.random() * pool.length)];
    const peers = pool.filter(n=>n.address!==a.address);
    const distant = peers.filter(n=>Math.hypot(n.latDeg-a.latDeg, ((n.lonDeg-a.lonDeg+540)%360)-180)>54);
    const destCandidates = distant.length ? distant : peers;
    const b =
      toNode ??
      destCandidates[Math.floor(Math.random() * destCandidates.length)] ??
      basePool[(basePool.indexOf(a) + 3) % basePool.length];

    if (arcsRef.current.length >= 7) arcsRef.current.shift();
    const now = performance.now();
    ripplesRef.current.push({
      lat: a.latDeg * DEG,
      lon: a.lonDeg * DEG,
      at: now,
      reach: RIPPLE_CLICK_REACH,
      bounces: false,
    });
    arcsRef.current.push({
      from: { lat: a.latDeg * DEG, lon: a.lonDeg * DEG },
      to: { lat: b.latDeg * DEG, lon: b.lonDeg * DEG },
      at: now,
    });
    stateRef.current.onCometSound?.();
  };

  // Schedule a clean staggered burst of node-to-node flights (e.g. block propagation / batch of real votes)
  const emitStaggeredWave = (
    flights: Array<{ from?: PlottedValidator; to?: PlottedValidator; delayMs: number }>
  ) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const f of flights) {
      if (f.delayMs <= 0) {
        emitValidatorArc(f.from, f.to);
      } else {
        const id = window.setTimeout(() => {
          timersRef.current = timersRef.current.filter((x) => x !== id);
          emitValidatorArc(f.from, f.to);
        }, f.delayMs);
        timersRef.current.push(id);
      }
    }
  };

  // Exact Resend FLIP WAAPI fly-out (700ms elastic spring overshoot from the docked card rect!)
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!expanded || !el) return;
    const docked = document.querySelector('.earth:not(.wide) .resend-globe-stage');
    if (!docked || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const fromRect = docked.getBoundingClientRect();
    const toRect = el.getBoundingClientRect();
    if (fromRect.width < 10 || toRect.width < 10) return;

    const dx = fromRect.left + fromRect.width / 2 - (toRect.left + toRect.width / 2);
    const dy = fromRect.top + fromRect.height / 2 - (toRect.top + toRect.height / 2);
    const sc = Math.min(fromRect.width, fromRect.height) / Math.min(toRect.width, toRect.height);

    for (const anim of el.getAnimations()) anim.cancel();
    el.animate(
      [
        {transform:`translate(${dx}px,${dy}px) scale(${sc})`,filter:'brightness(1)'},
        {transform:`translate(${dx*.13}px,${dy*.13-15}px) scale(.93)`,filter:'brightness(1.65)',offset:.52},
        {transform:'scale(1.045)',filter:'brightness(1.12)',offset:.76},
        {transform:'none',filter:'brightness(1)'}
      ],
      { duration: 780, easing: 'cubic-bezier(.22,.68,.35,1)' }
    );
    emitStaggeredWave([{ delayMs: 260 }, { delayMs: 560 }]);
  }, [expanded]);

  // A new block triggers three illustrative flights.
  useEffect(() => {
    if (bradburyBlock > 0 && bradburyBlock !== lastBlockRef.current) {
      lastBlockRef.current = bradburyBlock;
      emitStaggeredWave([
        { delayMs: 0 },
        { delayMs: 320 },
        { delayMs: 700 },
      ]);
    }
  }, [bradburyBlock]);

  // Studio and RPC activity flash the outer frame only. Flights are schematic.
  // A fresh vote starts a flight at the corresponding validator's display slot.
  useEffect(() => {
    const events = votes?.events;
    if (!events?.length || plotted.length < 2) return;
    const fresh = events.filter((e) => !seenVoteKeysRef.current.has(e.key));
    if (fresh.length === 0) return;

    const isFirstBatch = seenVoteKeysRef.current.size === 0;
    for (const ev of fresh) seenVoteKeysRef.current.add(ev.key);

    // Keep seen set bounded
    if (seenVoteKeysRef.current.size > 240) {
      seenVoteKeysRef.current = new Set(events.map((e) => e.key));
    }

    const toAnimate = fresh.filter(e=>plotted.some(v=>v.address.toLowerCase()===e.address.toLowerCase())).slice(0, isFirstBatch ? 5 : 8);
    emitStaggeredWave(
      toAnimate.map((ev, idx) => ({
        from: plotted.find((v) => v.address.toLowerCase() === ev.address.toLowerCase()),
        delayMs: idx * 280,
      }))
    );
  }, [votes, plotted]);

  // A background refresh must not re-focus the camera or replay the sound.
  const focusedSlot=plotted.find(v=>v.address.toLowerCase()===focusedAddress?.toLowerCase())
  useEffect(() => {
    if (!focusedAddress || !expanded) return;
    const target = plotted.find((v) => v.address.toLowerCase() === focusedAddress.toLowerCase());
    if (!target) return;
    sharedView.targetSpin = -target.lonDeg * DEG;
    sharedView.targetTilt = Math.max(-MAX_TILT * 0.55, Math.min(MAX_TILT * 0.55, target.latDeg * DEG * 0.65));
    const peer = plotted[0]?.address === target.address ? plotted[1] : plotted[0];
    if (peer) emitValidatorArc(peer, target);
  }, [focusedAddress, expanded, focusedSlot?.latDeg, focusedSlot?.lonDeg]);

  // External manual ping trigger (e.g. [Space] Ping Arc button in fullscreen HUD)
  useEffect(() => {
    if (pingTrigger === lastPingTriggerRef.current) return;
    lastPingTriggerRef.current = pingTrigger;
    emitValidatorArc(undefined, undefined);
  }, [pingTrigger]);

  // Main Resend Canvas 2D Globe renderer + full mouse drag/spin in BOTH docked & expanded modes
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bootTime = Date.now();
    const fontFamily = getComputedStyle(canvas).fontFamily || 'JetBrains Mono, monospace';
    const labelQuadCache = new Map<string, number>();

    let isVisible = true;
    const io = new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting;
    });
    io.observe(canvas);

    const geom = { cx: 0, cy: 0, radius: 100 };
    const pointer = { x: 0, y: 0, active: false };
    let drag: {
      x: number;
      y: number;
      startX: number;
      startY: number;
      distance: number;
      at: number;
      pointerId: number;
      roll: boolean;
    } | null = null;
    let flingLog: Array<{ at: number; angle: number }> = [];
    let curSpin = sharedView.spin;
    let curTilt = sharedView.tilt;
    let lastFrameMs = performance.now();

    const dprScale = () => canvas.width / Math.max(1, canvas.clientWidth);

    const updatePointer = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const s = canvas.width / Math.max(1, r.width);
      pointer.x = (e.clientX - r.left) * s;
      pointer.y = (e.clientY - r.top) * s;
      pointer.active = true;
    };

    const insideSphere = () => Math.hypot(pointer.x - geom.cx, pointer.y - geom.cy) < geom.radius;

    const screenToLatLon = (px: number, py: number) => {
      const a = sharedView.roll
      const dx=(px-geom.cx)/geom.radius, dy=(py-geom.cy)/geom.radius
      const nx=dx*Math.cos(a)+dy*Math.sin(a), ny=dx*Math.sin(a)-dy*Math.cos(a)
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      return {
        lat: Math.asin(Math.min(1, Math.max(-1, ny * Math.cos(curTilt) + nz * Math.sin(curTilt)))),
        lon: Math.atan2(nx, nz * Math.cos(curTilt) - ny * Math.sin(curTilt)) - curSpin,
      };
    };

    const fireClickArc = (px: number, py: number) => {
      const origin = screenToLatLon(px, py);
      const nodes = stateRef.current.plotted.filter(isFrontFacing)
      const destNode = nodes.sort((a,b)=>Math.hypot(b.latDeg*DEG-origin.lat,Math.sin((b.lonDeg*DEG-origin.lon)/2))-Math.hypot(a.latDeg*DEG-origin.lat,Math.sin((a.lonDeg*DEG-origin.lon)/2)))[0]
      const now = performance.now();
      ripplesRef.current.push({
        lat: origin.lat,
        lon: origin.lon,
        at: now,
        reach: RIPPLE_CLICK_REACH,
        bounces: false,
      });
      arcsRef.current.push({
        from: origin,
        to: destNode ? { lat: destNode.latDeg * DEG, lon: destNode.lonDeg * DEG } : {lat:0,lon:-curSpin},
        at: now,
      });
      stateRef.current.onCometSound?.();
      stateRef.current.onPingArc?.();
    };

    const trackFling = (deltaAngle: number, now: number) => {
      if (stateRef.current.expanded || !stateRef.current.onExpandClick) return;
      flingLog = flingLog.filter((item) => now - item.at < 300);
      flingLog.push({ at: now, angle: Math.abs(deltaAngle) });
      const total = flingLog.reduce((sum, item) => sum + item.angle, 0);
      if (total >= FLING_THRESHOLD) {
        flingLog = [];
        drag = null;
        stateRef.current.onExpandClick();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      updatePointer(e);
      if (!insideSphere()) return;
      drag = {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        distance: 0,
        at: performance.now(),
        pointerId: e.pointerId, roll:e.shiftKey,
      };
      sharedView.velocity = sharedView.pitchVelocity = sharedView.rollVelocity = 0;
      sharedView.targetSpin = null;
      sharedView.targetTilt = null;
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e);
      if (!drag) return;
      const now = performance.now();
      const dxPx = e.clientX - drag.x;
      const dyPx = e.clientY - drag.y;
      drag.distance += Math.hypot(dxPx, dyPx);
      const k = dprScale() / Math.max(1, geom.radius);
      const c=Math.cos(sharedView.roll), sn=Math.sin(sharedView.roll)
      const dSpin = drag.roll?0:(dxPx*c+dyPx*sn)*k
      const dTilt = drag.roll?0:(dyPx*c-dxPx*sn)*k
      const dRoll = drag.roll?(dxPx+dyPx)*k:0
      sharedView.spin += dSpin
      sharedView.tilt = Math.min(MAX_TILT, Math.max(-MAX_TILT, sharedView.tilt + dTilt))
      sharedView.roll += dRoll
      const invDt = reducedMotion ? 0 : 1/Math.max(9, now-drag.at)
      sharedView.velocity=dSpin*invDt
      sharedView.pitchVelocity=dTilt*invDt
      sharedView.rollVelocity=dRoll*invDt
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.at = now;
      trackFling(dSpin, now);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!drag) return;
      const wasClick = drag.distance < 5;
      const elapsed = performance.now() - drag.at;
      if (elapsed > 80) sharedView.velocity = sharedView.pitchVelocity = sharedView.rollVelocity = 0;
      if (canvas.hasPointerCapture(drag.pointerId)) {
        canvas.releasePointerCapture(drag.pointerId);
      }
      drag = null;

      if (wasClick) {
        updatePointer(e);
        if (insideSphere()) {
          if (stateRef.current.expanded) {
            fireClickArc(pointer.x, pointer.y);
          } else {
            stateRef.current.onExpandClick?.();
          }
        }
      }
    };

    const onPointerCancel = () => {
      drag = null;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const draw = () => {
      if (document.hidden || canvas.width === 0 || !isVisible) return;
      // Pause docked canvas render while fullscreen modal is open (saves GPU + keeps shared orientation clean)
      if (!stateRef.current.expanded && document.querySelector('.earth.wide')) return;

      const now = performance.now();
      const dt = Math.min(100, now - lastFrameMs);
      lastFrameMs = now;

      const W = canvas.width;
      const H = canvas.height;
      const sc = dprScale();
      const R = (H / 2.8) * 0.88;
      const cx = W / 2;
      const cy = H / 2;
      geom.cx = cx;
      geom.cy = cy;
      geom.radius = R;

      if (!drag && sharedView.velocity !== 0) {
        sharedView.spin += sharedView.velocity * dt;
        trackFling(sharedView.velocity * dt, now);
        sharedView.velocity *= 0.95 ** (dt / 16.7);
        if (Math.abs(sharedView.velocity) < 1e-5) sharedView.velocity = 0;
      }

      if(!drag){
        sharedView.tilt=Math.max(-MAX_TILT,Math.min(MAX_TILT,sharedView.tilt+sharedView.pitchVelocity*dt))
        sharedView.roll+=sharedView.rollVelocity*dt
        sharedView.pitchVelocity*=.90**(dt/16.7)
        sharedView.rollVelocity*=.92**(dt/16.7)
      }
      const clockMs = reducedMotion ? bootTime : Date.now();
      const baseAutoSpin = (clockMs / 1000) * AUTO_SPIN_RAD_PER_SEC;

      if (sharedView.targetSpin !== null) {
        const currentTotal = baseAutoSpin + sharedView.spin;
        const delta = sharedView.targetSpin - currentTotal;
        const diff = Math.atan2(Math.sin(delta), Math.cos(delta));
        sharedView.spin += diff * (1 - 0.86 ** (dt / 16.7));
        if (Math.abs(diff) < 0.01) sharedView.targetSpin = null;
      }

      curSpin = baseAutoSpin + sharedView.spin;
      sharedView.lastCurSpin = curSpin;

      if (!drag) {
        const restTilt = sharedView.targetTilt ?? sharedView.tilt;
        sharedView.tilt += (restTilt - sharedView.tilt) * (1 - 0.96 ** (dt / 16.7));
        if (sharedView.targetTilt !== null && Math.abs(sharedView.tilt - sharedView.targetTilt) < 0.01) {
          sharedView.targetTilt = null;
        }
      }
      curTilt = sharedView.tilt;

      const cr=Math.cos(sharedView.roll), sr=Math.sin(sharedView.roll)
      const sinT = Math.sin(curTilt);
      const cosT = Math.cos(curTilt);

      const project = (latDeg: number, lonDeg: number) => {
        const la = latDeg * DEG;
        const lo = lonDeg * DEG + curSpin;
        const sLa = Math.sin(la);
        const cLa = Math.cos(la);
        const f = cLa * Math.cos(lo);
        return {
          x: cx + R * (cr*cLa*Math.sin(lo)+sr*(sLa*cosT-f*sinT)),
          y: cy + R * (sr*cLa*Math.sin(lo)-cr*(sLa*cosT-f*sinT)),
          z: f * cosT + sLa * sinT,
        };
      };

      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.lineWidth = sc;

      ctx.save()
      const edge=ctx.createRadialGradient(cx,cy,R*.77,cx,cy,R*1.105)
      edge.addColorStop(0,'rgba(255,255,255,0)')
      edge.addColorStop(.68,'rgba(255,255,255,.054)')
      edge.addColorStop(.69,'rgba(255,255,255,.12)')
      edge.addColorStop(1,'rgba(255,255,255,0)')
      ctx.fillStyle=edge
      ctx.fillRect(cx-R*1.11,cy-R*1.11,R*2.22,R*2.22)
      ctx.strokeStyle='rgba(255,255,255,.28)'
      ctx.beginPath();ctx.arc(cx,cy,R,0,2*Math.PI);ctx.stroke()
      ctx.restore()

      // Advance landed arcs (1150ms crisp flight) -> trigger damped 3-bounce shockwave ripples
      const ARC_DUR = 1150;
      const arcs = arcsRef.current;
      const ripples = ripplesRef.current;
      while (arcs.length > 0 && now - arcs[0].at > ARC_DUR) {
        const landed = arcs.shift();
        if (landed) {
          ripples.push({
            lat: landed.to.lat,
            lon: landed.to.lon,
            at: now,
            reach: RIPPLE_LAND_REACH,
            bounces: true,
          });
        }
      }
      while (ripples.length > 0 && now - ripples[0].at > RIPPLE_LIFE) ripples.shift();

      const activeRipples = ripples.map((rp) => {
        const age = now - rp.at;
        const p = Math.min(1, age / 700);
        return {
          sinLat: Math.sin(rp.lat),
          cosLat: Math.cos(rp.lat),
          lon: rp.lon,
          reach: rp.reach,
          bounces: rp.bounces,
          since: age,
          radius: p * rp.reach,
          strength: 1 - p,
        };
      });

      const sampleWave = (latRad: number, lonRad: number) => {
        let swell = 0;
        let lift = 0;
        for (const rp of activeRipples) {
          const dist = Math.acos(
            Math.min(1, rp.sinLat * Math.sin(latRad) + rp.cosLat * Math.cos(latRad) * Math.cos(lonRad - rp.lon))
          );
          swell = Math.max(swell, rp.strength * Math.max(0, 1 - Math.abs(dist - rp.radius) / RIPPLE_WIDTH));
          if (rp.bounces && dist < rp.reach) {
            lift = Math.max(lift, (1 - dist / rp.reach) * bounceCurve(rp.since - (200 * dist) / rp.reach));
          }
        }
        return { swell, lift: 0.08 * lift * R };
      };

      // Draw crisp bright white stippled continent pixel squares (Exact Resend BFCM brightness & contrast!)
      const dotBase = Math.max(1, Math.round((stateRef.current.expanded ? 1.7 : 1.55) * sc));
      ctx.fillStyle = 'rgb(255 255 255 / 0.82)';
      const sinSpin = Math.sin(curSpin);
      const cosSpin = Math.cos(curSpin);
      const { land, count, sinLat, cosLat, sinLon, cosLon } = LAND_DATA;
      let lastAlpha = -1;

      for (let i = 0; i < count; i++) {
        const sLon = sinLon[i] * cosSpin + cosLon[i] * sinSpin;
        const f = cosLat[i] * (cosLon[i] * cosSpin - sinLon[i] * sinSpin);
        const z = f * cosT + sinLat[i] * sinT;
        if (z <= 0) continue;

        const dx=cosLat[i]*sLon, dy=sinLat[i]*cosT-f*sinT
        const px=cx+R*(dx*cr+dy*sr), py=cy+R*(dx*sr-dy*cr);
        const wave = activeRipples.length > 0 ? sampleWave(land[2 * i], land[2 * i + 1]) : { swell: 0, lift: 0 };
        const sz = Math.round(dotBase * (1 + 2 * wave.swell));
        const alpha = Math.min(1, z / 0.17) * (.48+.5*z);
        if (alpha !== lastAlpha) {
          lastAlpha = alpha;
          ctx.globalAlpha = alpha;
        }
        ctx.fillRect(Math.round(px - sz / 2), Math.round(py - wave.lift - sz / 2), sz, sz);
      }

      // Draw real Bradbury validator markers + anti-collision 4-quadrant labels
      ctx.globalAlpha = 1;
      const nodes = stateRef.current.plotted;
      const maxLbl = stateRef.current.maxLabels;
      const visibleNodes = nodes;
      const maxStake = Math.max(
        1,
        ...nodes.map((n) => (Number.isFinite(n.totalStakeGen) ? n.totalStakeGen : 1))
      );
      const markerMaxHalf = (stateRef.current.expanded ? 4.2 : 3.4) * sc;
      const fontScale = (stateRef.current.expanded ? 1.2 : 0.88) * sc;
      const lineH = 13 * fontScale;
      const pad = 5 * fontScale;
      ctx.font = `600 ${10.5 * fontScale}px ${fontFamily}`;
      ctx.textBaseline = 'middle';

      const focusedLower = stateRef.current.focusedAddress?.toLowerCase() ?? null;
      const projectedMarkers: Array<{
        v: PlottedValidator;
        idx: number;
        half: number;
        isSel: boolean;
        x: number;
        y: number;
        z: number;
      }> = [];

      for (let idx = 0; idx < visibleNodes.length; idx++) {
        const v = visibleNodes[idx];
        const pt = project(v.latDeg, v.lonDeg);
        if (pt.z <= 0) continue;
        const isSel = focusedLower === v.address.toLowerCase();
        const stakeVal = Number.isFinite(v.totalStakeGen) ? v.totalStakeGen : maxStake * 0.25;
        const half =
          Math.max(sc * 1.4, Math.round(markerMaxHalf * (0.4 + 0.6 * Math.sqrt(stakeVal / maxStake)))) +
          (isSel ? 2.2 * sc : 0);
        projectedMarkers.push({ v, idx, half, isSel, ...pt });
      }

      const occupied: Box[] = projectedMarkers.map(({ x, y, half }) => ({
        left: x - half,
        top: y - half,
        right: x + half,
        bottom: y + half,
      }));

      const frame = stageRef.current
      const roomX = Math.min(W, (frame?.clientWidth??W)*sc)/2
      const roomY = Math.min(H,(frame?.clientHeight??H)*sc)/2-(stateRef.current.expanded?8:29)*sc
      for (const m of projectedMarkers) {
        ctx.globalAlpha = Math.min(1, m.z / 0.2);
        ctx.fillStyle = '#ffffff';
        const hovered=pointer.active&&!drag&&Math.hypot(m.x-pointer.x,m.y-pointer.y)<12*sc
        const highlight=m.isSel||hovered
        if(highlight||stateRef.current.participants.has(m.v.address.toLowerCase())){
          ctx.save()
          ctx.strokeStyle=highlight?'#fff':'rgba(255,255,255,.65)'
          ctx.lineWidth=sc
          ctx.beginPath();ctx.arc(m.x,m.y,m.half+(highlight?6:3)*sc,0,Math.PI*2);ctx.stroke()
          ctx.restore()
        }
        if(m.v.status==='inactive')ctx.globalAlpha*=.42
        if (m.v.status === 'quarantined') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6 * sc;
          ctx.strokeRect(m.x - m.half, m.y - m.half, 2 * m.half, 2 * m.half);
        } else {
          ctx.fillRect(m.x - m.half, m.y - m.half, 2 * m.half, 2 * m.half);
        }

        if (m.idx >= maxLbl && !highlight) continue;

        const name = m.v.moniker.length > 15 ? `${m.v.moniker.slice(0, 14)}…` : m.v.moniker;
        const stakeTxt = Number.isFinite(m.v.totalStakeGen)
          ? `${COMPACT.format(Math.round(m.v.totalStakeGen))} GEN`
          : m.v.status.toUpperCase();
        const textW = Math.max(ctx.measureText(name).width, ctx.measureText(stakeTxt).width);

        const boxFor = (qIdx: number): Box => {
          const [qx, qy] = QUADRANTS[qIdx];
          const left = qx === 1 ? m.x + m.half + pad : m.x - m.half - pad - textW;
          const top = qy === 1 ? m.y + 0.5 * m.half : m.y - 0.5 * m.half - 2 * lineH;
          return { left, top, right: left + textW, bottom: top + 2 * lineH };
        };

        const fits = (box: Box) =>
          box.left >= cx-roomX+7*sc && box.right <= cx+roomX-7*sc &&
          box.top >= cy-roomY && box.bottom <= cy+roomY &&
          !occupied.some((o) => rectsOverlap(box, o));

        const prevQ = labelQuadCache.get(m.v.address);
        const order = prevQ !== undefined ? [prevQ, 0, 1, 2, 3] : [0, 1, 2, 3];
        const chosenQ = order.find((q) => fits(boxFor(q)));
        if (chosenQ === undefined && !highlight) {
          labelQuadCache.delete(m.v.address);
          continue;
        }
        const qFinal = chosenQ ?? 0;
        labelQuadCache.set(m.v.address, qFinal);
        const box = boxFor(qFinal);
        occupied.push({left:box.left-5*sc,top:box.top-3*sc,right:box.right+5*sc,bottom:box.bottom+3*sc})
        ctx.fillStyle='rgba(0,0,0,.84)'
        ctx.fillRect(box.left-3*sc,box.top-2*sc,textW+6*sc,2*lineH+4*sc)

        ctx.textAlign = QUADRANTS[qFinal][0] === 1 ? 'left' : 'right';
        const tx = QUADRANTS[qFinal][0] === 1 ? box.left : box.right;
        ctx.strokeStyle = 'rgb(0 0 0)';
        ctx.lineWidth = 3.2 * sc;
        ctx.lineJoin = 'round';
        ctx.strokeText(name, tx, box.top + lineH * 0.5);
        ctx.strokeText(stakeTxt, tx, box.top + lineH * 1.5);
        ctx.lineWidth = sc;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(name, tx, box.top + lineH * 0.5);
        ctx.fillStyle = 'rgb(255 255 255 / 0.70)';
        ctx.fillText(stakeTxt, tx, box.top + lineH * 1.5);
      }

      // Rings are projected with the sphere, so impacts stay attached while dragging.
      ctx.save()
      ctx.strokeStyle='#fff'
      for(const wave of ripples){
        const center=project(wave.lat/DEG,wave.lon/DEG)
        if(center.z<=0)continue
        const t=Math.min(1,(now-wave.at)/RIPPLE_LIFE)
        ctx.globalAlpha=(1-t)**2
        ctx.lineWidth=1.3*sc
        ctx.beginPath()
        ctx.ellipse(center.x,center.y,(4+30*t)*sc,(4+30*t)*sc*Math.max(.22,center.z),
          Math.atan2(center.y-cy,center.x-cx)+Math.PI/2,0,Math.PI*2)
        ctx.stroke()
      }
      ctx.restore()
      // A tapered luminous trail follows each great-circle flight.
      ctx.fillStyle = '#ffffff';
      for (const arc of arcs) {
        const p = (now - arc.at) / ARC_DUR;
        ctx.save()
        for (let seg = 22; seg >= 0; seg--) {
          const t = p - 0.012 * seg;
          if (t < 0 || t > 1) continue;
          const pos = slerpLatLon(arc.from, arc.to, t);
          const pr = project(pos.lat / DEG, pos.lon / DEG);
          const lift = 1 + 0.21 * Math.sin(Math.PI * t);
          const ax = cx + (pr.x - cx) * lift;
          const ay = cy + (pr.y - cy) * lift;
          if (pr.z <= 0 && Math.hypot(ax - cx, ay - cy) <= R) continue;
          const energy=1-seg/23
          const k=(seg===0?3.25:.5+1.25*energy)*sc
          ctx.globalAlpha=energy*energy
          if(seg===0){ctx.shadowColor='#fff';ctx.shadowBlur=12*sc}
          ctx.fillRect(ax-k,ay-k,2*k,2*k)
        }
        ctx.restore()
      }

      canvas.style.cursor = drag
        ? 'grabbing'
        : pointer.active && insideSphere()
          ? stateRef.current.expanded
            ? 'grab'
            : 'grab'
          : '';
      ctx.globalAlpha = 1;
    };

    const syncSize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (w > 0 && h > 0 && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
        draw();
      }
    };

    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    syncSize();

    let rafId = requestAnimationFrame(function tick() {
      rafId = requestAnimationFrame(tick);
      draw();
    });

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [expanded]);

  return (
    <div className={`earth ${expanded ? 'wide' : ''} ${tinted ? 'tinted-globe' : ''}`}>
      <div className="globe-edge-flash" key={String(studioBlock)+latestOpUid} aria-hidden="true"/>
      <div className="resend-globe-stage" ref={stageRef}>
        <div className="resend-globe-circle" />
        <canvas
          ref={canvasRef}
          className="resend-globe-canvas"
          aria-label={
            expanded
              ? 'Interactive 3D Bradbury Validator Globe — drag to spin, click to draw a visual arc'
              : 'GenLayer Bradbury Validator Globe — drag to spin or click to expand fullscreen'
          }
        />
      </div>

      {!expanded && (
        <>
          <div className="globe-hud-top">
            <span className="globe-hud-badge">
              {bradburyValidators.length > 0
                ? `${activeCount}/${bradburyValidators.length} ACTIVE · CHAIN 4221`
                : 'BRADBURY · CHAIN 4221'}
            </span>
            <button
              type="button"
              onClick={onExpandClick}
              className="globe-hud-expand"
            >
              [F] FLY OUT ↗
            </button>
          </div>
          <div className="globe-hud-bottom">
            <span>Simulated routes · Locations unknown</span>
            <b key={bradburyBlock}>
              {bradburyBlock > 0 ? `#${bradburyBlock.toLocaleString('en-US')}` : '#…'}
            </b>
          </div>
        </>
      )}
    </div>
  );
}
