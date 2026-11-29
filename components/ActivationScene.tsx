"use client";

import { useEffect, useRef } from "react";

/* =================================================================== */
/* VECTOR ACTIVATION — CINEMATIC SCENE                                  */
/*                                                                      */
/* Rendered entirely in the browser on one <canvas> (no video files).   */
/*                                                                      */
/* MASTER CLOCK: HTMLAudioElement.currentTime of the activation         */
/* soundtrack. Every frame is a pure function of that time, so the      */
/* visuals can never drift from the music (pause / seek / lag safe).    */
/*                                                                      */
/* TIMELINE below was measured from VECTOR_ACTIVATION_37_.mp3           */
/* (36.74 s, 125 BPM, beat grid starts at 8.002 s):                     */
/*   0.0 - 4.3   dark sub-bass bed, one deep boom at 1.0 s              */
/*   4.3 - 8.0   quiet digital texture, tick clusters, rising tension   */
/*   8.0         THE DROP - beat grid starts, full power                */
/*   8.0 - 17.4  groove, accent fill into 11.84                         */
/*   17.4 - 19.5 build-up into the strongest hit of the track (19.5)    */
/*   19.5 - 23.3 peak, then a pull-back                                 */
/*   23.36       second major hit - final section begins                */
/*   23.4 - 32.7 sustained, steadily brightening plateau                */
/*   32.72       last big accent -> FINAL CHARGE begins                 */
/*   32.7 - 35.0 beats keep driving; the music's body ends at ~34.9 s   */
/*   34.0 - 36.0 single final glare; dashboard appears immediately after */
/*   36.741678    source MP3 ends naturally; audio is not cut early       */
/*   37.200      retained internal climax reference for build-up curves   */
/* =================================================================== */

export const TL = {
  THUMP: 1.0,
  DIGITAL: 4.3,
  INHALE: 7.45,
  DROP: 8.0,
  ACCENT: 11.84,
  CHARGE: 17.4,
  HIT_1: 19.5,
  EASE: 21.3,
  HIT_2: 23.36,
  RISE: 28.9,
  FINAL: 32.72, // last big accent: start of the final charge
  CLIMAX: 37.2, // retained visual-build reference; dashboard reveals at 36.0
  END: 36.741678,
} as const;

/** Begin the controlled fade where the soundtrack’s measured outro becomes pronounced. */
export const ACTIVATION_FADE_START = 34.8;

/** The existing final glare ends here; the dashboard is revealed immediately after it. */
export const ACTIVATION_REVEAL_TIME = 36.0;

const BEAT0 = 8.002;
const BEAT = 0.48; // 125 BPM

const ENV_FPS = 20;
const ENV_BASS = "00000f3461859ca8a89c9eaabecee0edf5f3f8f9fcf1e0c8bbb0b3b5bbbdc2cad4dbdad2c8baa28e8a9db3c3c5beb3a18d868fa0a9ada9a088766f7b827b7676868f8671646a7a888e90897663595954534f555b6a716d5f554b36332b2f281e343034211635283b1e28332a3520383d3921091a252e2f262c1d383735332b311b182924311d3942413d203c3a473b2a3627281e192f20241923383642334980c7f7fdf5f0eeeff1f0f2f2edeae5e9e5e4dfdddadde7ecedefebe7dadee2ece9e2dbd5d9dde4e4e4e0dcd5d1ccb799918f908897b0bdb8a3a2acc4ced2d6dde4e6e7e5e1d1cdccd4cfc6b7a4b5c8e7ecf0eee8e4e1e5ecf1f4f2f1f1efefedecece9eceef7fbfcfbf6f5f2f0ede9e7dddedee9e7e8e4e0e2e3e5dfd4d9dde8dddbdae2e2dfd5ccc8cfd3d1c9cdd9e7eadcd0cec8d5daefeeeff2f3f2edeae8e3e8eaf1f2f9f7f5f1efeff0eae1dae2ecede5dbdde1ded9d7e2e2dbd6d4d2cacbd0d8dde2e6e3e2e0e1e4e8eae5e2d6d1ccd1d5d7d8d8d9e0e7ece8dbcaacb5c6e3e7e9ede9e9e9e6dad7dce6eae3e1e3f0f5f2ebf0f6fbf9f5f3f3f7f7f3f3f0eae4e4ebe5e1dcdcdadcdadad4d3cbc7c3d0dae7e2d8cac3ced9d7c5bfc2c8ced2d9d9d9d0c2c4d1e4e8e4ddcecfd7e5eae5eaf1f2f1e7ece8e7e7dee1d5d8d1d3d4d8ddd7cec5c0c4c3c7cdced4cfd8d6dcdbd9dbd8dfd9d6d9dce0dad7dddce1d5d2d1d3dacfd1c6c1babbc3bfb8a9a0a8aebcbdc8cacac4b8bdccdbdcd5d0c9c6c1bab7bcc3c3c0ccd8e4dcd3cecfccbbb4b3bcb1a5a6b3c4c8cccac0c1c3c8c6c7d0d8d4d6d7e0e6e9efeae9e4ded1cfc5c2bcbdc4c2c7c7ceccc7c0bdbec1c1b9a8a89fa5afc0c8c0c0d0e0eef0f0efe2dedad7cfcbd0cec8bdb7b3b3b9c4c7cac5c3bfc1c8cccac7cbcdd6d4d4d3d7dcdddeddd2c7c3c8d1c7bcaeb4b8bdbfc2b9aea49e9b91969aa1a19e979190928f828f9eb1aaaa9b815e442b120301010000000000000000000000000000000000000000000000000000000000";
const ENV_MID = "00000a0e0e04050a14232f44546566748eaeab9b8e8e948b8479777874625c5f78827e6b554e4a4b433e4d585236180b081a344b3d220500000009171d130a0b0b0600000711150e050000000000000000000e0e4779a8a88b836e727a7260374a6174624376a7d9d0b8bbabab978d9693947d797971838b9a807893a8b7a192897f948b8e716a7575816c849cb8c4b1b3b1acaa95a6a29c89647672999da0a29fb5b7c0c7c0cac3d3d1ccc5b5c2c6cdcbcbe0eaeee2d7dbdbe6e7e8e6d9d5c6c6c2bdc4bdc0acaeb7bbc5becbc9c6c9b9c0b1b8b5adb6afcbd6dfdcc6c9c0cbcec9cbbab7a3969ea0bcb6b9b3abc1c9e1dbd4d5cfdcd8d3c4b2b9b9c7c5c4cdd3e4dfdbd8dce9e8e8ded6d2c6cdc5cfcdcacbbcc6c7cbc8c0cfd2d3d0c4cbbec2bab6bebcd6ddece5d0d2cdded5c8c7bfc6b6b4b7b3bcb5c9bfcfcbd5cfcfdce6e1dcd7e2d8d6d5e1e8e9e7eaeaecedf1f5f3f6f4f8f2f7f9fef8f8f7f5f4f4ebe8e4ece9eeeae5e2e6e1d9d8e0ddd2c3bccad2d9cfd2d5d7dbd8d1c0c0c6bdb2a5a1a19bb0acb6b4b6b8b5b9b3b0babbcdcfdbd4cccbcedadfe2e1dddedcdddedadbd6cfc7c7c8bfafa4a5a6a8a8a6abadaab3b5c2b3a899879399aca29fb3c3d9ccc2b9b1bfb7b6a497978a9e9c9f948aa3b1c9c4bfbdb8bfc0bfc9ced3c5bebfc0ccd2e1dbded8d9dad8e0dbdbd6d4d8d7d2d3d4ddd7d0c6c0c6cad4d2cccbcacfcfcdd4d0d5d4d9d6d5d8d8ddd5d1cbcad4d9dad5d6dbd3cfccd5d3d2d4d1d7d4d6d5d1d8dce6e7e3dedbdad7d6dfe9efebeaebecededf4f3eee8e7ebe6e0e3eaefe4dad1d3dbdadfd8d7d1d4dcdde0d9d8d9dbdfdee4e6e6e8e1e2dbd7d0c8cdcacbc5bdc2c4cac5c7ced0d0cbd1d8d1c9bfc7cccdd2d3dad8d9d3cdd8dfe3d9d6dbddded5cfd3d7dcd4d3d1d3cec9cac8cccacdd4d4cfc4c5ced2d6d4d3cfcac6c0c1c0c1bfb8b5b1b8bab8b8acaca5aaabaaaca19c88817b7f847c7b6a69514d3d352c1a1b0d0d05090a090403080808020b0b130a0c0202000000";
const ENV_HIGH = "0e0f10050400010608070304090f1a21262b3240464c4b4a443a2f201408030202020000000000000000000000000000000000000000030608050106060600000000000000010707060308141b1d1f2438526d808b9ba9b1b2b2b0acaaa7a5a4a3a4a3a4a4a4a4a4a5a5a7a7a8a6a5a5a4a29f9e9f9fa09f9f9f9e9d9c9b9a9895908e8a8784817d78767776706967616c72726b5b615450454550535a547299babeaeaeadadadaaafadaaa7a1aca7a89f9da8a6aca6aaafafb6bac2beb4aeabb2aca8a09ba9a5a99992988a9c8e9b9f96a9a8b9af9cb1bfd1baa6a59eb3b5bfb3a3aa94998695a5b1c2b7c6cbd2d4d0d6d5d9e0dfe1d8d9dbdee4dee0dfdbdcd0d5c8cecfd3d8d3d4c7c0b8b0bec4d1cbc3c9c4cdc5c7ccced5d1d5d3d0d2d1d6d1cfd0d0d2cac6bfbec3bfc0b3b2b1aeb0a5aaa9a8a7a9c6d2e8e6eadcd1c1b5aaaeabaca09ea2a3a7a6b0b3b4b5b7bcbabcbbbcbab4aea5a1a7a6aa9d9ea3a1a3939c989396879787878486a08b8e92a8b69090798d989ca485918b7b7c527b708a8199bebdb09d9da5a4aba2a5a6a7aba9b0b0b0b3b7c0bebebdc1c8d3dde5eaedece7d7c9bfbfc1c3cad3d9d9d4cec9c6c4c4c6c2bdb6b0b2acb2b2b4b1a3a4949ea3a4a28b9b8d8f867f958b978aa0bed7ddd7d2d3d1cdcdc8d3d9e1dad4d4d0cfcbcfd5dce3e3e0dfd9d9cfd5dce2e2dbdfdbdad5d3dde6ebe9e4e8e2e3dadee1e6e6e0e1dfe1e0dcdcdee1e3dee1dbddd9dde5e7eae0e0dfdfe5dfe4e2e5e5e2e3e1e0e6e2e7dee6e0e4e0dde1dfe1e2e0e6e3e7e5e1e3dde1dcdfdbe5e9edf0f3fcf8f2ede6e8e4e6e2e0e7ebf0e7e5e7e7e4dde4e9f1f2f0edeae9ebebf1f2f6f8f8f5eeebe7ecf1f2f0ebede5e4e0e0e8eff4f0ece9e1e1e0e5ebecf2f0f0eee8ede8f3f0f0edeff7f8f9f5f0efeff3f2f0ede9e8e7e9ebebededede8e8e9e7e7e5e9e5e8e8e7e4dfdde0dfe1dedddcd4d8d5cfc4c4cbd1d0cec8bebaafa8a09d9b9698959590918c877f7e8085888c8c9293938b7f6f59371a";

// Small digital "tick" events heard in the 4.3 - 8.0 s data section.
const TICKS = [4.27, 4.52, 4.86, 5.11, 5.22, 6.56, 6.79, 7.04, 7.28, 7.51];
// Strongest accents after the drop (time, strength 0..1).
const ACCENTS: ReadonlyArray<readonly [number, number]> = [[9.2,0.48],[9.91,0.6],[10.16,0.62],[10.4,0.6],[10.63,0.63],[11.12,0.73],[11.35,0.62],[11.6,0.84],[11.83,0.96],[12.07,0.49],[12.32,0.47],[12.56,0.5],[12.79,0.47],[13.04,0.63],[13.51,0.74],[14.0,0.46],[14.95,0.54],[15.2,0.56],[15.44,0.62],[15.67,0.47],[17.36,0.49],[17.6,0.6],[17.84,0.49],[18.09,0.49],[18.32,0.62],[18.68,0.62],[18.92,0.56],[19.17,0.5],[19.48,1.0],[22.64,0.52],[22.88,0.49],[23.12,0.52],[23.35,0.96],[27.2,0.46],[28.87,0.62],[31.03,0.54],[32.0,0.45],[32.71,0.47]];

/* ------------------------------------------------------------------ */
/* Math helpers                                                        */
/* ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeIn = (x: number) => Math.pow(clamp01(x), 3);
const easeOutBack = (x: number) => {
  const k = clamp01(x) - 1;
  return 1 + 2.2 * k * k * k + 1.2 * k * k;
};
const decay = (t: number, t0: number, rate: number) =>
  t < t0 ? 0 : Math.exp(-(t - t0) * rate);

/* Colour grade: the accent colour moves from deep teal-blue, through
   electric blue, to cyan-white as the system powers up. */
type RGB = [number, number, number];
const PALETTE: ReadonlyArray<readonly [number, RGB]> = [
  [0, [46, 100, 165]],
  [4.3, [58, 134, 212]],
  [8, [46, 150, 255]],
  [19.5, [64, 172, 255]],
  [23.36, [78, 196, 255]],
  [32.72, [140, 222, 255]],
  [35, [200, 242, 255]],
];
function paletteAt(t: number, out: RGB) {
  let i = 1;
  while (i < PALETTE.length - 1 && t > PALETTE[i][0]) i++;
  const [t0, c0] = PALETTE[i - 1];
  const [t1, c1] = PALETTE[i];
  const k = smooth(seg(t, t0, t1));
  out[0] = lerp(c0[0], c1[0], k);
  out[1] = lerp(c0[1], c1[1], k);
  out[2] = lerp(c0[2], c1[2], k);
}
function toWhite(c: RGB, k: number, out: RGB) {
  out[0] = lerp(c[0], 255, k);
  out[1] = lerp(c[1], 255, k);
  out[2] = lerp(c[2], 255, k);
}
const rgbaOf = (c: RGB, a: number) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a < 0 ? 0 : a > 1 ? 1 : a})`;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function decodeEnv(hex: string): Float32Array {
  const n = Math.floor(hex.length / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) / 255;
  return out;
}

function sampleEnv(env: Float32Array, t: number): number {
  const x = t * ENV_FPS;
  if (x <= 0) return env[0] ?? 0;
  const i = Math.floor(x);
  if (i >= env.length - 1) return env[env.length - 1] ?? 0;
  const f = x - i;
  return env[i] * (1 - f) + env[i + 1] * f;
}

/** Forward travel speed of the tunnel / grid (world units per second). */
function travelSpeed(t: number): number {
  return (
    16 +
    240 * smooth(seg(t, 7.9, 9.0)) +
    360 * smooth(seg(t, 23.3, 24.4)) +
    520 * smooth(seg(t, 28.9, 32.7)) +
    460 * smooth(seg(t, TL.FINAL, TL.CLIMAX)) +
    380 * decay(t, TL.HIT_1, 3) +
    420 * decay(t, TL.DROP, 2.4)
  );
}

/* Pre-integrated travel distance (deterministic function of time). */
const DIST = (() => {
  const n = Math.ceil(TL.END * 40) + 40;
  const out = new Float32Array(n);
  let d = 0;
  for (let i = 1; i < n; i++) {
    d += travelSpeed(i / 40) / 40;
    out[i] = d;
  }
  return out;
})();

function travelDist(t: number): number {
  const x = Math.max(0, t) * 40;
  const i = Math.floor(x);
  if (i >= DIST.length - 1) return DIST[DIST.length - 1];
  return lerp(DIST[i], DIST[i + 1], x - i);
}

/** Extra rotation phase (integrated, so speed changes never cause jumps). */
function finalSpin(t: number): number {
  const T = TL.CLIMAX - TL.FINAL;
  const u = seg(t, TL.FINAL, TL.CLIMAX);
  let v = 6 * T * (u * u * u - (u * u * u * u) / 2);
  if (t > TL.CLIMAX) v += 3 * (t - TL.CLIMAX);
  return v;
}

function beatState(t: number) {
  if (t < BEAT0) return { idx: -1, phase: 1, pulse: 0, bar: 0 };
  const x = (t - BEAT0) / BEAT;
  const idx = Math.floor(x);
  const phase = x - idx;
  const pulse = Math.pow(1 - phase, 3);
  return { idx, phase, pulse, bar: idx % 4 === 0 ? pulse : 0 };
}

/* ------------------------------------------------------------------ */
/* Static scene data (built once)                                      */
/* ------------------------------------------------------------------ */

const PHI = (1 + Math.sqrt(5)) / 2;

function buildIcosahedron(radius: number) {
  const raw: number[][] = [];
  for (const a of [-1, 1]) {
    for (const b of [-PHI, PHI]) {
      raw.push([0, a, b], [a, b, 0], [b, 0, a]);
    }
  }
  const len = Math.hypot(1, PHI);
  const verts = raw.map((v) => v.map((c) => (c / len) * radius));
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < verts.length; i++) {
    for (let j = i + 1; j < verts.length; j++) {
      const d = Math.hypot(
        verts[i][0] - verts[j][0],
        verts[i][1] - verts[j][1],
        verts[i][2] - verts[j][2]
      );
      if (Math.abs(d - (2 / len) * radius) < radius * 0.02) edges.push([i, j]);
    }
  }
  // Reveal order: top of the shape first.
  const edgeY = (e: [number, number]) => verts[e[0]][1] + verts[e[1]][1];
  edges.sort((a, b) => edgeY(b) - edgeY(a));
  return { verts, edges };
}

const ICO = buildIcosahedron(105);

const OCTA_R = 205;
const OCTA_VERTS = [
  [OCTA_R, 0, 0],
  [-OCTA_R, 0, 0],
  [0, OCTA_R, 0],
  [0, -OCTA_R, 0],
  [0, 0, OCTA_R],
  [0, 0, -OCTA_R],
];
const OCTA_EDGES: Array<[number, number]> = [
  [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 2], [1, 3], [1, 4], [1, 5],
  [2, 4], [4, 3], [3, 5], [5, 2],
];

const RINGS = [
  { r: 150, ax: 1.15, ay: 0.2, wx: 0.11, wy: 0.17, a: 1.0, b: 2.3, a2: 8.0 },
  { r: 218, ax: 0.35, ay: 1.0, wx: -0.13, wy: 0.09, a: 4.3, b: 6.0, a2: 8.0 },
  { r: 290, ax: 1.35, ay: -0.7, wx: 0.07, wy: -0.14, a: 6.3, b: 7.7, a2: 8.0 },
];

const PANELS = [
  { kind: 0, label: "DIRECTION", theta: 0.0, row: -1 },
  { kind: 1, label: "CHECKLIST", theta: 1.05, row: 1 },
  { kind: 2, label: "MARKET", theta: 2.1, row: -1 },
  { kind: 3, label: "JOURNAL", theta: 3.15, row: 1 },
  { kind: 4, label: "RISK", theta: 4.2, row: -1 },
  { kind: 5, label: "SESSION", theta: 5.25, row: 1 },
];

// Candle series (one candle per beat after the drop).
const CANDLES = (() => {
  const r = rng(77);
  const out: Array<{ o: number; c: number; h: number; l: number }> = [];
  let price = 0;
  for (let i = 0; i < 26; i++) {
    const open = price;
    const close = price + (r() - 0.38) * 46;
    const hi = Math.max(open, close) + r() * 22;
    const lo = Math.min(open, close) - r() * 22;
    out.push({ o: open, c: close, h: hi, l: lo });
    price = close;
  }
  return out;
})();

// Trace A (digital phase) and trace B (ascent after the second hit).
function buildTrace(seed: number, n: number, amp: number, slope: number) {
  const r = rng(seed);
  const pts: number[] = [];
  let y = 0;
  for (let i = 0; i < n; i++) {
    y += (r() - 0.5) * amp + slope;
    pts.push(y);
  }
  return pts;
}
const TRACE_A = buildTrace(11, 56, 34, -0.3);
const TRACE_B = buildTrace(5, 64, 30, -5.4);

// Streaming data particles + orbit fragments.
const STREAM = (() => {
  const r = rng(2024);
  return Array.from({ length: 120 }, () => ({
    ang: r() * TAU,
    rad: 140 + Math.pow(r(), 0.7) * 820,
    z0: r() * 3000,
    len: 0.6 + r() * 1.4,
    w: 0.6 + r() * 1.2,
  }));
})();

const ORBIT = (() => {
  const r = rng(909);
  return Array.from({ length: 64 }, () => ({
    r0: 130 + r() * 330,
    ax: r() * TAU,
    ay: r() * TAU,
    ph: r() * TAU,
    sp: 0.25 + r() * 0.55,
    sz: 1.2 + r() * 2.2,
  }));
})();

const SHOCKS: Array<{ t: number; s: number; w: number }> = [
  { t: TL.THUMP, s: 0.7, w: 1.6 },
  { t: TL.DROP, s: 1.0, w: 1.9 },
  { t: TL.ACCENT, s: 0.55, w: 1.4 },
  { t: TL.HIT_1, s: 1.0, w: 2.0 },
  { t: TL.HIT_2, s: 1.0, w: 2.1 },
  { t: TL.FINAL, s: 0.9, w: 1.7 },
  { t: TL.CLIMAX, s: 1.0, w: 1.2 },
];

const PHASES: Array<{ t: number; label: string }> = [
  { t: 0.5, label: "SYSTEM INITIALIZING" },
  { t: TL.DIGITAL, label: "ESTABLISHING DATA LINK" },
  { t: TL.DROP, label: "VECTOR CORE ONLINE" },
  { t: TL.CHARGE, label: "CHARGING CORE" },
  { t: TL.HIT_1, label: "SYSTEMS INTEGRATED" },
  { t: TL.HIT_2, label: "VECTOR ACTIVATED" },
  { t: 31.04, label: "SYSTEM OPERATIONAL" },
  { t: 33.3, label: "LAUNCHING VECTOR" },
];

const MODULES: Array<{ t: number; label: string }> = [
  { t: 9.92, label: "DIRECTION ENGINE LINKED" },
  { t: 11.84, label: "CHECKLIST MATRIX LOADED" },
  { t: 13.76, label: "MARKET INTELLIGENCE ONLINE" },
  { t: 15.68, label: "JOURNAL ARCHIVE SYNCED" },
];

const SYNC_KEYS: Array<[number, number]> = [
  [0.4, 0], [4.3, 8], [8, 22], [17.4, 58], [19.5, 72], [23.36, 84], [32.7, 100],
];

function syncPercent(t: number): number {
  if (t <= SYNC_KEYS[0][0]) return 0;
  for (let i = 1; i < SYNC_KEYS.length; i++) {
    if (t <= SYNC_KEYS[i][0]) {
      const [t0, v0] = SYNC_KEYS[i - 1];
      const [t1, v1] = SYNC_KEYS[i];
      return Math.round(lerp(v0, v1, (t - t0) / (t1 - t0)));
    }
  }
  return 100;
}

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */

type DrawOptions = { waiting: boolean; reduced: boolean };

type Renderer = {
  resize: (w: number, h: number, dpr: number) => void;
  draw: (t: number, opts: DrawOptions) => void;
};

function makeSprite(size: number, stops: Array<[number, string]>) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, col] of stops) grad.addColorStop(o, col);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

function gaussSprite(size: number, inner: RGB, outer: RGB, k: number) {
  const stops: Array<[number, string]> = [];
  for (let i = 0; i <= 16; i++) {
    const r = i / 16;
    const a = Math.exp(-k * r * r) * (1 - Math.pow(r, 4));
    const m = smooth(r * 1.15);
    stops.push([
      r,
      `rgba(${Math.round(lerp(inner[0], outer[0], m))},${Math.round(
        lerp(inner[1], outer[1], m)
      )},${Math.round(lerp(inner[2], outer[2], m))},${a.toFixed(4)})`,
    ]);
  }
  return makeSprite(size, stops);
}

function createRenderer(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext("2d", { alpha: false }) as CanvasRenderingContext2D;

  const bass = decodeEnv(ENV_BASS);
  const mid = decodeEnv(ENV_MID);
  const high = decodeEnv(ENV_HIGH);

  // Gaussian-style falloff (many stops) removes the visible "rings" and banding
  // that a 3-stop radial gradient produces, and gives a more physical glow.
  const glowBlue = gaussSprite(256, [255, 255, 255], [36, 128, 255], 6.0);
  const glowWhite = gaussSprite(256, [255, 255, 255], [150, 205, 255], 3.4);
  const glowCyan = gaussSprite(256, [225, 252, 255], [0, 190, 255], 5.2);

  // Film grain tile: dithers the dark gradients (prevents banding) and adds texture.
  const noiseTile = document.createElement("canvas");
  noiseTile.width = 192;
  noiseTile.height = 192;
  {
    const nctx = noiseTile.getContext("2d");
    if (nctx) {
      const img = nctx.createImageData(192, 192);
      const nr = rng(4242);
      for (let i = 0; i < 192 * 192; i++) {
        const v = nr();
        img.data[i * 4] = 255;
        img.data[i * 4 + 1] = 255;
        img.data[i * 4 + 2] = 255;
        img.data[i * 4 + 3] = Math.floor(v * v * 255);
      }
      nctx.putImageData(img, 0, 0);
    }
  }
  const noisePattern = ctx.createPattern(noiseTile, "repeat");

  // Bloom chain (1/2, 1/4, 1/8 resolution) - cheap shader-like light bleed.
  const bloomCanvases: HTMLCanvasElement[] = [];
  const bloomCtxs: CanvasRenderingContext2D[] = [];
  const ACC: RGB = [0, 0, 0];
  const ACC_L: RGB = [0, 0, 0];
  const ACC_H: RGB = [0, 0, 0];

  let W = 1;
  let H = 1;
  let dpr = 1;
  let vignette: HTMLCanvasElement | null = null;

  // Projected point scratch.
  const P = { x: 0, y: 0, k: 1 };
  const Q = { x: 0, y: 0, k: 1 };
  let CX = 0;
  let CY = 0;
  let S = 1;

  const F = 900;
  const CAM = 900;

  function project(out: typeof P, x: number, y: number, z: number) {
    const k = F / Math.max(80, CAM + z);
    out.k = k;
    out.x = CX + x * k * S;
    out.y = CY + y * k * S;
  }

  // 3D rotate X then Y; result in R.
  const R = { x: 0, y: 0, z: 0 };
  function rot(x: number, y: number, z: number, ax: number, ay: number) {
    const cx = Math.cos(ax);
    const sx = Math.sin(ax);
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const cy = Math.cos(ay);
    const sy = Math.sin(ay);
    R.x = x * cy + z1 * sy;
    R.y = y1;
    R.z = -x * sy + z1 * cy;
  }

  function glow(x: number, y: number, radius: number, alpha: number, sprite = glowBlue) {
    if (alpha <= 0.002 || radius <= 0.5) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  }

  function spaced(text: string, x: number, y: number, spacing: number, align: "left" | "center" | "right" = "center") {
    let width = 0;
    const widths: number[] = [];
    for (const ch of text) {
      const w = ctx.measureText(ch).width;
      widths.push(w);
      width += w + spacing;
    }
    width -= spacing;
    let cursor = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
    let i = 0;
    for (const ch of text) {
      ctx.fillText(ch, cursor, y);
      cursor += widths[i++] + spacing;
    }
  }

  function resize(w: number, h: number, ratio: number) {
    W = Math.max(2, Math.floor(w));
    H = Math.max(2, Math.floor(h));
    dpr = ratio;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);

    const v = document.createElement("canvas");
    v.width = Math.max(2, Math.floor(W / 2));
    v.height = Math.max(2, Math.floor(H / 2));
    const g = v.getContext("2d");
    if (g) {
      const grad = g.createRadialGradient(v.width / 2, v.height / 2, Math.min(v.width, v.height) * 0.35, v.width / 2, v.height / 2, Math.hypot(v.width, v.height) * 0.55);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,0.72)");
      g.fillStyle = grad;
      g.fillRect(0, 0, v.width, v.height);
    }
    vignette = v;

    // (Re)build the bloom chain for the new backing-store size.
    bloomCanvases.length = 0;
    bloomCtxs.length = 0;
    let bw = canvas.width;
    let bh = canvas.height;
    for (let i = 0; i < 3; i++) {
      bw = Math.max(2, Math.floor(bw / 2));
      bh = Math.max(2, Math.floor(bh / 2));
      const c = document.createElement("canvas");
      c.width = bw;
      c.height = bh;
      const g = c.getContext("2d");
      if (!g) continue;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      bloomCanvases.push(c);
      bloomCtxs.push(g);
    }
  }

  /** Blurred copy of the frame added back on top: light bleeds off bright structures. */
  function bloomPass(strength: number) {
    if (strength < 0.01 || bloomCanvases.length < 3) return;
    let src: HTMLCanvasElement = canvas;
    for (let i = 0; i < 3; i++) {
      const g = bloomCtxs[i];
      g.globalCompositeOperation = "copy";
      g.drawImage(src, 0, 0, bloomCanvases[i].width, bloomCanvases[i].height);
      src = bloomCanvases[i];
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = strength;
    ctx.drawImage(bloomCanvases[1], 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = strength * 0.9;
    ctx.drawImage(bloomCanvases[2], 0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  /* ---------------- panel content (pseudo-3D cards) ---------------- */

  function panelContent(kind: number, w: number, h: number, t: number, a: number) {
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = `rgba(150,215,255,${0.75 * a})`;
    ctx.fillStyle = `rgba(150,215,255,${0.75 * a})`;
    const x0 = -w / 2 + 16;
    const y0 = -h / 2 + 38;
    const iw = w - 32;
    const ih = h - 56;
    if (kind === 0) {
      for (let i = 0; i < 3; i++) {
        const yy = y0 + i * (ih / 3) + 8;
        ctx.fillStyle = `rgba(120,190,255,${0.35 * a})`;
        ctx.fillRect(x0, yy, iw * 0.25, 4);
        ctx.fillStyle = `rgba(190,235,255,${0.85 * a})`;
        ctx.fillRect(x0 + iw * 0.3, yy, iw * (0.35 + 0.3 * Math.abs(Math.sin(t * 0.8 + i))), 4);
        ctx.beginPath();
        ctx.moveTo(x0 + iw - 14, yy + 6);
        ctx.lineTo(x0 + iw - 7, yy - 3);
        ctx.lineTo(x0 + iw, yy + 6);
        ctx.stroke();
      }
    } else if (kind === 1) {
      for (let i = 0; i < 4; i++) {
        const yy = y0 + i * (ih / 4) + 6;
        ctx.strokeRect(x0, yy - 5, 9, 9);
        const done = (t * 1.3 + i * 0.9) % 6 < 4.2 + i * 0.4;
        if (done) {
          ctx.beginPath();
          ctx.moveTo(x0 + 2, yy);
          ctx.lineTo(x0 + 4.5, yy + 3);
          ctx.lineTo(x0 + 8, yy - 3);
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(150,215,255,${0.4 * a})`;
        ctx.fillRect(x0 + 18, yy - 2, iw * (0.45 + 0.1 * i), 3);
      }
    } else if (kind === 2) {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const px = x0 + (iw * i) / 24;
        const py = y0 + ih * 0.8 - (i / 24) * ih * 0.55 - Math.sin(i * 0.9 + t * 1.5) * 9 - Math.sin(i * 2.3) * 6;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else if (kind === 3) {
      for (let i = 0; i < 4; i++) {
        const yy = y0 + i * (ih / 4) + 4;
        ctx.fillStyle = `rgba(150,215,255,${0.55 * a})`;
        ctx.fillRect(x0, yy, iw * (0.9 - i * 0.14), 3);
        ctx.fillStyle = `rgba(150,215,255,${0.25 * a})`;
        ctx.fillRect(x0, yy + 7, iw * (0.6 - i * 0.08), 2);
      }
    } else if (kind === 4) {
      ctx.beginPath();
      ctx.arc(0, y0 + ih * 0.62, ih * 0.5, Math.PI, TAU);
      ctx.stroke();
      const ang = Math.PI + Math.PI * (0.3 + 0.2 * Math.sin(t * 0.7));
      ctx.beginPath();
      ctx.moveTo(0, y0 + ih * 0.62);
      ctx.lineTo(Math.cos(ang) * ih * 0.46, y0 + ih * 0.62 + Math.sin(ang) * ih * 0.46);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, y0 + ih * 0.5, ih * 0.42, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, y0 + ih * 0.5, ih * 0.42, -Math.PI / 2, -Math.PI / 2 + TAU * ((t * 0.12) % 1));
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  /* ---------------- main draw ---------------- */

  function draw(t: number, opts: DrawOptions) {
    const reduced = opts.reduced;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#03070d";
    ctx.fillRect(0, 0, W, H);

    const bs = beatState(t);
    paletteAt(t, ACC);
    toWhite(ACC, 0.4, ACC_L);
    toWhite(ACC, 0.74, ACC_H);
    const bassE = sampleEnv(bass, t);
    const midE = sampleEnv(mid, t);
    const highE = sampleEnv(high, t);
    // Beat pulses keep growing through the final charge (32.72 -> 35.0).
    const beatAmp = (reduced ? 0.4 : 1) * (1 + 0.9 * seg(t, TL.FINAL, TL.CLIMAX));
    const finalHit = decay(t, TL.FINAL, 4.5);

    // ---- camera: composition scale, drift, shake, push ----
    S = Math.min(W / 1600, H / 900);
    const hit1 = decay(t, TL.HIT_1, 5);
    const hit2 = decay(t, TL.HIT_2, 5);
    const drop = decay(t, TL.DROP, 5);
    const shakeAmp = reduced ? 0 : (drop * 7 + hit1 * 9 + hit2 * 9 + finalHit * 6 + decay(t, TL.THUMP, 7) * 4);
    const shx = Math.sin(t * 61) * shakeAmp;
    const shy = Math.cos(t * 53) * shakeAmp;
    const baseCX = W / 2;
    const baseCY = H * 0.47;
    const push = 1 + 0.05 * easeOut(seg(t, TL.DROP, 9.5)) + 0.07 * seg(t, TL.RISE, TL.FINAL) + 0.11 * easeIn(seg(t, TL.FINAL, TL.CLIMAX)) + 0.05 * hit1 + 0.05 * hit2 + 0.03 * drop;
    const sBase = S;

    // Background ambient (parallax layer: moves least).
    CX = baseCX + Math.sin(t * 0.31) * 6 + shx * 0.3;
    CY = baseCY + Math.cos(t * 0.27) * 4 + shy * 0.3;
    S = sBase;

    const ambient =
      0.1 + 0.18 * seg(t, 1, 4) + 0.22 * seg(t, TL.DIGITAL, 8) + 0.28 * seg(t, 8, 9) + 0.25 * seg(t, TL.RISE, TL.FINAL) + 0.25 * seg(t, TL.FINAL, TL.CLIMAX) + bassE * 0.18;
    ctx.globalCompositeOperation = "lighter";
    glow(CX, CY, Math.max(W, H) * 0.55, Math.min(0.55, ambient * 0.55));
    // Horizon haze: atmospheric depth where the grid meets the dark.
    {
      const hz = 0.07 * seg(t, 2, 4) + 0.11 * seg(t, TL.DROP, 9) + 0.1 * seg(t, TL.RISE, TL.CLIMAX);
      if (hz > 0.01) {
        ctx.save();
        ctx.translate(CX, CY);
        ctx.scale(1, 0.07);
        ctx.globalAlpha = Math.min(0.5, hz);
        ctx.drawImage(glowBlue, -W * 0.75, -W * 0.75, W * 1.5, W * 1.5);
        ctx.restore();
      }
    }

    /* ---------------- floor / ceiling grid ---------------- */
    const gridA = 0.12 * seg(t, 1.8, 4) + 0.12 * seg(t, TL.DIGITAL, 8) + 0.4 * seg(t, 8, 8.6) + 0.12 * seg(t, TL.RISE, TL.FINAL) + 0.12 * seg(t, TL.FINAL, TL.CLIMAX) + 0.22 * bs.pulse * beatAmp * seg(t, 8, 8.2) + 0.25 * bs.bar * beatAmp;
    if (gridA > 0.004) {
      const dist = travelDist(t);
      const Y0 = 330;
      const ZN = 40;
      const ZF = 2600;
      ctx.lineWidth = Math.max(1, 1.1 * S);
      for (const side of [1, -1]) {
        // Receding horizontal bars (move toward the camera).
        const spacing = 170;
        for (let j = 0; j < 17; j++) {
          const z = ZN + (((j * spacing - dist) % (spacing * 17)) + spacing * 17) % (spacing * 17);
          project(P, -2200, side * Y0, z);
          project(Q, 2200, side * Y0, z);
          const fog = Math.pow(1 - z / (spacing * 17 + ZN), 1.6);
          ctx.strokeStyle = rgbaOf(ACC, Math.min(0.85, gridA * fog * (side === 1 ? 1 : 0.55)));
          ctx.beginPath();
          ctx.moveTo(P.x, P.y);
          ctx.lineTo(Q.x, Q.y);
          ctx.stroke();
        }
        // Converging vertical lines.
        for (let i = -9; i <= 9; i++) {
          const x = i * 230;
          let prevX = 0;
          let prevY = 0;
          for (let s = 0; s <= 4; s++) {
            const z = ZN + (s / 4) * (ZF - ZN);
            const zz = ZN + Math.pow(s / 4, 1.7) * (ZF - ZN);
            project(P, x, side * Y0, zz);
            if (s > 0) {
              const a = gridA * Math.pow(1 - s / 5, 1.4) * (side === 1 ? 0.8 : 0.45);
              ctx.strokeStyle = rgbaOf(ACC, Math.min(0.7, a));
              ctx.beginPath();
              ctx.moveTo(prevX, prevY);
              ctx.lineTo(P.x, P.y);
              ctx.stroke();
            }
            prevX = P.x;
            prevY = P.y;
            void z;
          }
        }
      }
    }

    // Light pool on the floor under the structure (grounds the scene in 3D).
    {
      const pool = 0.09 * seg(t, TL.DROP, 9) + 0.2 * (drop + hit1 + hit2 + finalHit) + 0.17 * seg(t, TL.RISE, TL.CLIMAX) + 0.1 * bassE * seg(t, 8, 9);
      if (pool > 0.01) {
        ctx.save();
        ctx.translate(CX, CY + 330 * sBase);
        ctx.scale(1, 0.17);
        ctx.globalAlpha = Math.min(0.5, pool);
        ctx.drawImage(glowBlue, -620 * sBase, -620 * sBase, 1240 * sBase, 1240 * sBase);
        ctx.restore();
      }
    }

    /* ---------------- foreground group camera ---------------- */
    CX = baseCX + Math.sin(t * 0.31) * 14 + shx;
    CY = baseCY + Math.cos(t * 0.27) * 9 + shy;
    S = sBase * push;

    /* ---------------- radial light beams ---------------- */
    const beamA =
      0.55 * decay(t, TL.DROP, 1.7) * seg(t, 7.95, 8.02) +
      0.8 * decay(t, TL.HIT_1, 1.3) * seg(t, 19.45, 19.52) +
      0.8 * decay(t, TL.HIT_2, 1.3) * seg(t, 23.3, 23.4) +
      0.1 * seg(t, 8.8, 11) * (1 - seg(t, 17, 18)) +
      0.1 * seg(t, 21.5, 24) +
      0.35 * seg(t, TL.RISE, TL.FINAL) +
      0.3 * seg(t, TL.FINAL, TL.CLIMAX) +
      0.6 * decay(t, TL.FINAL, 2.2) +
      0.22 * decay(t, TL.THUMP, 3) * seg(t, 0.95, 1.02);
    if (beamA > 0.01) {
      const L = Math.hypot(W, H);
      const count = 12;
      const g = ctx.createLinearGradient(0, 0, L, 0);
      g.addColorStop(0, rgbaOf(ACC_H, 0.95));
      g.addColorStop(0.12, rgbaOf(ACC_L, 0.55));
      g.addColorStop(0.35, rgbaOf(ACC, 0.22));
      g.addColorStop(1, rgbaOf(ACC, 0));
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * TAU + t * 0.07 + (i % 2) * 0.05;
        ctx.save();
        ctx.translate(CX, CY);
        ctx.rotate(ang);
        ctx.globalAlpha = Math.min(0.8, beamA * (i % 3 === 0 ? 1 : 0.55));
        ctx.fillStyle = g;
        const wdt = (i % 3 === 0 ? 5 : 2.4) * S * (1 + hit1 * 2 + hit2 * 2);
        ctx.fillRect(0, -wdt / 2, L, wdt);
        ctx.restore();
      }
    }
    // Vertical light pillar at the opening thump.
    const thump = decay(t, TL.THUMP, 4.5) * seg(t, 0.8, 1.0);
    if (thump > 0.01) {
      const g = ctx.createLinearGradient(CX - 3 * S, 0, CX + 3 * S, 0);
      g.addColorStop(0, "rgba(120,190,255,0)");
      g.addColorStop(0.5, "rgba(220,242,255,0.95)");
      g.addColorStop(1, "rgba(120,190,255,0)");
      ctx.globalAlpha = thump * 0.9;
      ctx.fillStyle = g;
      ctx.fillRect(CX - 3 * S - 2, 0, 6 * S + 4, H);
      // horizontal flare
      const gh = ctx.createLinearGradient(0, CY - 2, 0, CY + 2);
      gh.addColorStop(0, "rgba(120,190,255,0)");
      gh.addColorStop(0.5, "rgba(230,245,255,1)");
      gh.addColorStop(1, "rgba(120,190,255,0)");
      ctx.fillStyle = gh;
      ctx.globalAlpha = thump * 0.8 * seg(t, 0.9, 1.1);
      ctx.fillRect(CX - W * 0.45 * easeOut(seg(t, 0.95, 1.5)), CY - 2, W * 0.9 * easeOut(seg(t, 0.95, 1.5)), 4);
    }

    /* ---------------- chart traces & candles ---------------- */
    // Trace A: thin data trace drawn during the digital section.
    {
      const p = easeOut(seg(t, TL.DIGITAL, 7.6));
      const fade = 1 - seg(t, 11.5, 12.6);
      if (p > 0 && fade > 0) {
        ctx.lineWidth = Math.max(1, 1.4 * S);
        const n = Math.floor(p * (TRACE_A.length - 1));
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          project(P, -760 + (i / (TRACE_A.length - 1)) * 1520, 175 + TRACE_A[i] * 0.55, 220);
          if (i === 0) ctx.moveTo(P.x, P.y);
          else ctx.lineTo(P.x, P.y);
        }
        ctx.strokeStyle = "rgba(90,170,255,0.9)";
        ctx.globalAlpha = (0.22 + 0.5 * seg(t, 7.8, 8.1) * (1 - seg(t, 8.1, 9))) * fade;
        ctx.stroke();
        project(P, -760 + (n / (TRACE_A.length - 1)) * 1520, 175 + TRACE_A[n] * 0.55, 220);
        glow(P.x, P.y, 26 * S, 0.8 * fade * (p < 1 ? 1 : 0.3));
        // vertical scanning bar following the trace head
        if (p < 1) {
          ctx.globalAlpha = 0.18;
          ctx.fillStyle = "rgba(120,200,255,1)";
          ctx.fillRect(P.x - 1, CY - 230 * S, 2, 460 * S);
        }
      }
    }
    // Candles: one new candle per beat after the drop, then pulled into the core.
    {
      const pull = easeIn(seg(t, 18.7, TL.HIT_1));
      if (t >= BEAT0 && t < TL.HIT_1 + 0.05) {
        const lastIdx = Math.min(CANDLES.length - 1, Math.floor((t - BEAT0) / BEAT));
        let minV = 0;
        let maxV = 0;
        for (const c of CANDLES) {
          minV = Math.min(minV, c.l);
          maxV = Math.max(maxV, c.h);
        }
        const span = Math.max(1, maxV - minV);
        for (let i = 0; i <= lastIdx; i++) {
          const born = BEAT0 + i * BEAT;
          const grow = easeOut(seg(t, born, born + 0.28));
          const cd = CANDLES[i];
          const x = lerp(-650 + i * 50, 0, pull);
          const y0 = 330 - ((cd.l - minV) / span) * 150;
          const y1 = 330 - ((cd.h - minV) / span) * 150;
          const b0 = 330 - ((Math.min(cd.o, cd.c) - minV) / span) * 150;
          const b1 = 330 - ((Math.max(cd.o, cd.c) - minV) / span) * 150;
          const mid0 = (y0 + y1) / 2;
          const yy0 = lerp(mid0, y0, grow);
          const yy1 = lerp(mid0, y1, grow);
          const bb0 = lerp(mid0, b0, grow);
          const bb1 = lerp(mid0, b1, grow);
          const yShift = lerp(0, -330, pull);
          const up = cd.c >= cd.o;
          project(P, x, yy0 + yShift, 200);
          project(Q, x, yy1 + yShift, 200);
          const a = (0.35 + 0.5 * decay(t, born, 3.2)) * (1 - pull * 0.8);
          ctx.globalAlpha = a;
          ctx.strokeStyle = up ? "rgba(170,225,255,1)" : "rgba(70,130,200,1)";
          ctx.lineWidth = Math.max(1, 1.2 * S);
          ctx.beginPath();
          ctx.moveTo(P.x, P.y);
          ctx.lineTo(Q.x, Q.y);
          ctx.stroke();
          project(P, x - 9, bb0 + yShift, 200);
          project(Q, x + 9, bb1 + yShift, 200);
          ctx.fillStyle = up ? "rgba(150,215,255,0.9)" : "rgba(50,110,190,0.75)";
          ctx.fillRect(Math.min(P.x, Q.x), Math.min(P.y, Q.y), Math.abs(Q.x - P.x), Math.max(1.5, Math.abs(Q.y - P.y)));
          if (decay(t, born, 5) > 0.2) glow(P.x + (Q.x - P.x) / 2, P.y, 22 * S, 0.45 * decay(t, born, 5));
        }
      }
    }
    // Trace B: the "ascent" after the second hit.
    {
      const p = easeOut(seg(t, TL.HIT_2 + 0.15, 32.1));
      if (p > 0) {
        const n = Math.floor(p * (TRACE_B.length - 1));
        const wob = (i: number) => TRACE_B[i];
        for (const [lw, al] of [[7, 0.12], [1.8, 0.85]] as const) {
          ctx.beginPath();
          for (let i = 0; i <= n; i++) {
            project(P, -820 + (i / (TRACE_B.length - 1)) * 1640, 325 + (wob(i) - TRACE_B[0]) * 1.15, 120);
            if (i === 0) ctx.moveTo(P.x, P.y);
            else ctx.lineTo(P.x, P.y);
          }
          ctx.globalAlpha = al * (0.5 + 0.5 * seg(t, 24, 28));
          ctx.strokeStyle = "rgba(160,220,255,1)";
          ctx.lineWidth = lw * S;
          ctx.stroke();
        }
        project(P, -820 + (n / (TRACE_B.length - 1)) * 1640, 325 + (TRACE_B[n] - TRACE_B[0]) * 1.15, 120);
        glow(P.x, P.y, 46 * S, 0.9, glowWhite);
      }
    }
    // Vertical scan sweeps at the big moments.
    const sweeps: Array<[number, number, number]> = [
      [TL.DROP, 0.55, 0.5],
      [TL.ACCENT, 0.5, 0.4],
      [TL.HIT_1, 0.6, 0.7],
      [TL.HIT_2 + 0.05, 0.8, 0.7],
    ];
    for (const [st, dur, al] of sweeps) {
      const p = seg(t, st, st + dur);
      if (p > 0 && p < 1) {
        const x = lerp(-0.1, 1.1, easeOut(p)) * W;
        const wd = 90 * S;
        const g = ctx.createLinearGradient(x - wd, 0, x + wd, 0);
        g.addColorStop(0, "rgba(90,180,255,0)");
        g.addColorStop(0.5, "rgba(190,230,255,0.9)");
        g.addColorStop(1, "rgba(90,180,255,0)");
        ctx.globalAlpha = al * (1 - p) * 0.9;
        ctx.fillStyle = g;
        ctx.fillRect(x - wd, 0, wd * 2, H);
      }
    }

    /* ---------------- panel state helper ---------------- */
    const pull = easeIn(seg(t, TL.CHARGE + 0.6, TL.HIT_1));
    const octaSpin = finalSpin(t);
    const octaAx = 0.5 + t * 0.12 + 0.12 * octaSpin;
    const octaAy = t * 0.19 + 0.19 * octaSpin;
    const panelOut: Array<{ x: number; y: number; z: number; sc: number; a: number; yaw: number; content: number; i: number }> = [];
    for (let i = 0; i < PANELS.length; i++) {
      const pn = PANELS[i];
      const arrive = BEAT0 + i * 2 * BEAT;
      const fly = easeOut(seg(t, arrive, arrive + 1.35));
      const theta = pn.theta + 0.2 * Math.max(0, t - BEAT0) + 0.5 * pull;
      const rp = 470 * (1 - 0.9 * pull);
      let x = Math.sin(theta) * rp;
      let z = -Math.cos(theta) * rp * 0.35;
      let y = pn.row * 150 * (1 - 0.85 * pull);
      // fly-in from far behind
      x = lerp(x * 2.2, x, fly);
      y = lerp(y - 280, y, fly);
      z = lerp(z + 1500, z, fly);
      let sc = 1;
      let a = fly;
      let content = 1;
      let yaw = Math.abs(Math.cos(theta));
      if (t >= TL.HIT_1) {
        // integrate: panels become small chips on the octahedron cage vertices.
        const k = easeOutBack(seg(t, TL.HIT_1, TL.HIT_1 + 0.85));
        rot(OCTA_VERTS[i][0], OCTA_VERTS[i][1], OCTA_VERTS[i][2], octaAx, octaAy);
        x = R.x * k;
        y = R.y * k;
        z = R.z * k;
        sc = 0.3;
        a = 1;
        content = 0.0;
        yaw = 1;
      }
      panelOut.push({ x, y, z, sc, a, yaw: Math.max(0.14, yaw), content, i });
    }
    panelOut.sort((p1, p2) => p2.z - p1.z);

    const drawPanels = (front: boolean) => {
      for (const p of panelOut) {
        if ((p.z <= 0) !== front) continue;
        if (p.a <= 0.01) continue;
        project(P, p.x, p.y, p.z);
        const w = 205 * p.sc;
        const h = 124 * p.sc;
        const kk = P.k * S;
        ctx.save();
        ctx.translate(P.x, P.y);
        ctx.scale(kk * p.yaw, kk);
        ctx.globalCompositeOperation = "source-over";
        const depthDim = p.z > 0 ? 0.55 : 1;
        ctx.globalAlpha = p.a * depthDim;
        ctx.fillStyle = "rgba(8,24,40,0.78)";
        ctx.strokeStyle = "rgba(90,175,255,0.75)";
        ctx.lineWidth = 1.4 / Math.max(0.2, kk * p.yaw);
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, 9 * p.sc);
        ctx.fill();
        ctx.stroke();
        if (p.content > 0.02) {
          ctx.fillStyle = `rgba(190,232,255,${0.9 * p.content})`;
          ctx.font = "600 11px Inter, 'Segoe UI', sans-serif";
          ctx.textBaseline = "top";
          ctx.fillText(PANELS[p.i].label, -w / 2 + 16, -h / 2 + 13);
          ctx.globalCompositeOperation = "lighter";
          panelContent(PANELS[p.i].kind, w, h, t, p.content);
        } else {
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = "rgba(160,220,255,0.9)";
          ctx.fillRect(-w * 0.3, -h * 0.07, w * 0.6, h * 0.14);
        }
        ctx.restore();
        ctx.globalCompositeOperation = "lighter";
        glow(P.x, P.y, (p.content > 0 ? 110 : 40) * kk, 0.09 * p.a * depthDim);
      }
    };

    ctx.globalCompositeOperation = "lighter";

    // Back panels (behind the core)
    ctx.globalAlpha = 1;
    drawPanels(false);
    ctx.globalCompositeOperation = "lighter";

    /* ---------------- core ---------------- */
    const coreIgnite = easeOut(seg(t, 0.85, 1.25));
    const coreBase = 30 + 40 * seg(t, TL.DIGITAL, TL.DROP) + 22 * seg(t, TL.DROP, 8.8);
    const vShrink = 1 - 0.5 * seg(t, TL.HIT_2, TL.HIT_2 + 1.2) * (1 - seg(t, 33.4, TL.CLIMAX));
    const coreSize =
      (coreBase * vShrink + 34 * bassE * seg(t, 8, 8.6) + 22 * bs.pulse * beatAmp * seg(t, 8, 8.2) + 120 * (decay(t, TL.THUMP, 5) * seg(t, 0.9, 1.0)) + 110 * hit1 + 110 * hit2 + 80 * drop + 90 * seg(t, 30.4, TL.FINAL) + 40 * finalHit + 190 * easeIn(seg(t, 33.4, TL.CLIMAX))) * S;
    const inhale = seg(t, TL.INHALE, TL.DROP - 0.02);
    const coreAlpha =
      coreIgnite * (0.35 + 0.5 * seg(t, TL.DIGITAL, TL.DROP)) * (1 - 0.55 * inhale) + 0.5 * seg(t, 8, 8.1) + 0.2 * midE;
    glow(CX, CY, coreSize * 1.45, Math.min(1, coreAlpha * 0.4));
    glow(CX, CY, coreSize * 0.55, Math.min(1, coreAlpha * 0.85), glowWhite);
    // Cyan inner light + anamorphic lens streak (cinematic light interaction).
    glow(CX, CY, coreSize * 0.95, Math.min(0.35, coreAlpha * 0.2), glowCyan);
    {
      const streak = 0.05 * seg(t, TL.DROP, 9) + 0.2 * (drop + hit1 + hit2) + 0.16 * finalHit + 0.14 * seg(t, TL.FINAL, TL.CLIMAX);
      if (streak > 0.01) {
        ctx.save();
        ctx.translate(CX, CY);
        ctx.scale(1, 0.026);
        ctx.globalAlpha = Math.min(0.55, streak);
        ctx.drawImage(glowCyan, -W * 0.55, -W * 0.55, W * 1.1, W * 1.1);
        ctx.restore();
      }
    }

    // Gyroscope rings
    ctx.lineCap = "round";
    const fSpin = finalSpin(t);
    for (let ri = 0; ri < RINGS.length; ri++) {
      const rg = RINGS[ri];
      const built = easeOut(seg(t, rg.a, rg.b));
      if (built <= 0) continue;
      const popK = 1 + 0.16 * decay(t, rg.a2, 7) + 0.1 * hit1 + 0.1 * hit2 + 0.02 * bs.pulse * beatAmp;
      const ax = rg.ax + t * rg.wx * (1 + 3 * seg(t, TL.DROP, 8.6) + 1.5 * seg(t, TL.CHARGE, TL.HIT_1)) + rg.wx * fSpin;
      const ay = rg.ay + t * rg.wy * (1 + 3 * seg(t, TL.DROP, 8.6) + 1.5 * seg(t, TL.CHARGE, TL.HIT_1)) + rg.wy * fSpin;
      const radius = rg.r * popK * (1 - 0.18 * pull + 0.0);
      const N = 90;
      const start = t * (0.35 + ri * 0.12);
      const upto = Math.max(2, Math.floor(N * built));
      const power = 0.35 + 0.65 * seg(t, TL.DROP - 0.05, TL.DROP + 0.1) + 0.2 * (bassE + midE) * seg(t, 8, 9) + 0.5 * (hit1 + hit2) + 0.5 * seg(t, TL.RISE, TL.FINAL) + 0.3 * seg(t, TL.FINAL, TL.CLIMAX);
      for (const [lw, al, wh] of [[15, 0.05, 0], [5.5, 0.16, 0], [1.8, 0.8, 1]] as const) {
        ctx.beginPath();
        for (let j = 0; j <= upto; j++) {
          const ang = start + (j / N) * TAU;
          rot(Math.cos(ang) * radius, Math.sin(ang) * radius, 0, ax, ay);
          project(P, R.x, R.y, R.z);
          if (j === 0) ctx.moveTo(P.x, P.y);
          else ctx.lineTo(P.x, P.y);
        }
        ctx.globalAlpha = Math.min(1, al * power);
        ctx.strokeStyle = rgbaOf(wh ? ACC_H : ACC_L, 1);
        ctx.lineWidth = lw * S;
        ctx.stroke();
      }
      // head node
      const headAng = start + (upto / N) * TAU;
      rot(Math.cos(headAng) * radius, Math.sin(headAng) * radius, 0, ax, ay);
      project(P, R.x, R.y, R.z);
      if (built < 1) {
        glow(P.x, P.y, 34 * S, 0.95, glowWhite);
        glow(P.x, P.y, 60 * S, 0.35, glowCyan);
      }
      // tick marks with a travelling highlight
      if (built > 0.98) {
        const scan = t * (1.2 + ri * 0.4);
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * TAU;
          let dAng = Math.abs(((ang - scan) % TAU + TAU) % TAU);
          if (dAng > Math.PI) dAng = TAU - dAng;
          const lit = Math.exp(-dAng * 2.4);
          const inner = radius * 0.955;
          const outer = radius * (1.035 + 0.025 * lit);
          rot(Math.cos(ang) * inner, Math.sin(ang) * inner, 0, ax, ay);
          project(P, R.x, R.y, R.z);
          rot(Math.cos(ang) * outer, Math.sin(ang) * outer, 0, ax, ay);
          project(Q, R.x, R.y, R.z);
          ctx.globalAlpha = Math.min(1, (0.2 + 0.8 * lit) * power);
          ctx.strokeStyle = lit > 0.5 ? "rgba(235,248,255,1)" : rgbaOf(ACC, 1);
          ctx.lineWidth = Math.max(1, 1.3 * S);
          ctx.beginPath();
          ctx.moveTo(P.x, P.y);
          ctx.lineTo(Q.x, Q.y);
          ctx.stroke();
        }
      }
    }
    // Tick flashes on the ring set (digital-section events).
    for (const tk of TICKS) {
      const e = decay(t, tk, 9);
      if (e > 0.05) {
        const ang = tk * 2.1;
        const rg = RINGS[Math.floor(tk * 7) % 2 + 1];
        rot(Math.cos(ang) * rg.r, Math.sin(ang) * rg.r, 0, rg.ax + t * rg.wx, rg.ay + t * rg.wy);
        project(P, R.x, R.y, R.z);
        glow(P.x, P.y, 34 * S * e + 6, 0.9 * e, glowWhite);
      }
    }

    // Icosahedron: assembles edge by edge after the drop.
    {
      const built = seg(t, TL.DROP + 0.05, TL.ACCENT);
      if (built > 0) {
        const ax = 0.4 + t * 0.21;
        const ay = t * 0.33;
        const scl = (1 + 0.1 * bs.pulse * beatAmp * seg(t, 8, 8.2) + 0.5 * hit1 + 0.5 * hit2 + 0.25 * seg(t, 30.5, TL.FINAL) + 0.3 * seg(t, TL.FINAL, TL.CLIMAX)) * (1 - 0.35 * pull);
        const pw = 0.5 + 0.5 * seg(t, TL.DROP, 9) + 0.4 * (hit1 + hit2);
        ctx.lineWidth = Math.max(1, 1.5 * S);
        for (let e = 0; e < ICO.edges.length; e++) {
          const p = clamp01(built * 1.5 - (e / ICO.edges.length) * 0.5);
          if (p <= 0) continue;
          const [ia, ib] = ICO.edges[e];
          const a = ICO.verts[ia];
          const b = ICO.verts[ib];
          rot(a[0] * scl, a[1] * scl, a[2] * scl, ax, ay);
          project(P, R.x, R.y, R.z);
          rot(lerp(a[0], b[0], p) * scl, lerp(a[1], b[1], p) * scl, lerp(a[2], b[2], p) * scl, ax, ay);
          project(Q, R.x, R.y, R.z);
          ctx.globalAlpha = Math.min(1, 0.85 * pw);
          ctx.strokeStyle = rgbaOf(ACC_H, 1);
          ctx.beginPath();
          ctx.moveTo(P.x, P.y);
          ctx.lineTo(Q.x, Q.y);
          ctx.stroke();
        }
        for (let v = 0; v < ICO.verts.length; v++) {
          const a = ICO.verts[v];
          rot(a[0] * scl, a[1] * scl, a[2] * scl, ax, ay);
          project(P, R.x, R.y, R.z);
          glow(P.x, P.y, (9 + 8 * bs.pulse * beatAmp) * S * built, 0.8 * pw, glowWhite);
        }
      }
    }

    // Outer octahedron cage appears with the first big hit and holds the panel chips.
    {
      const built = easeOut(seg(t, TL.HIT_1, TL.HIT_1 + 0.9));
      if (built > 0) {
        const pw = 0.45 + 0.4 * seg(t, TL.HIT_2, 25) + 0.35 * (hit1 + hit2) + 0.35 * seg(t, TL.RISE, TL.FINAL) + 0.3 * seg(t, TL.FINAL, TL.CLIMAX);
        ctx.lineWidth = Math.max(1, 1.4 * S);
        ctx.strokeStyle = rgbaOf(ACC_L, 1);
        for (const [ia, ib] of OCTA_EDGES) {
          const a = OCTA_VERTS[ia];
          const b = OCTA_VERTS[ib];
          rot(a[0] * built, a[1] * built, a[2] * built, octaAx, octaAy);
          project(P, R.x, R.y, R.z);
          rot(b[0] * built, b[1] * built, b[2] * built, octaAx, octaAy);
          project(Q, R.x, R.y, R.z);
          ctx.globalAlpha = Math.min(1, 0.7 * pw);
          ctx.beginPath();
          ctx.moveTo(P.x, P.y);
          ctx.lineTo(Q.x, Q.y);
          ctx.stroke();
        }
      }
    }

    // Energy lines from each panel into the core while charging.
    if (t > TL.CHARGE + 0.4 && t < TL.HIT_1 + 0.15) {
      const k = seg(t, TL.CHARGE + 0.4, TL.HIT_1);
      for (const p of panelOut) {
        project(P, p.x, p.y, p.z);
        ctx.globalAlpha = 0.35 * k * (1 - seg(t, TL.HIT_1, TL.HIT_1 + 0.15));
        ctx.strokeStyle = "rgba(200,238,255,1)";
        ctx.lineWidth = Math.max(1, 1.6 * S);
        ctx.beginPath();
        ctx.moveTo(P.x, P.y);
        ctx.lineTo(lerp(P.x, CX, 0.6 * k), lerp(P.y, CY, 0.6 * k));
        ctx.stroke();
      }
    }

    // Orbit fragments
    {
      const on = seg(t, TL.DROP + 0.1, TL.DROP + 1.2);
      const pull2 = easeIn(seg(t, 33.4, TL.CLIMAX));
      if (on > 0) {
        const burst = decay(t, TL.HIT_1, 2.6) + decay(t, TL.HIT_2, 2.6) * 0.8;
        for (const o of ORBIT) {
          const ang = o.ph + t * o.sp;
          const rr = o.r0 * (1 - 0.82 * pull) * (1 + 0.9 * burst) * (1 - 0.5 * pull2);
          // previous position -> short light trail
          const angPrev = ang - o.sp * 0.07;
          rot(Math.cos(angPrev) * rr, Math.sin(angPrev) * rr, 0, o.ax + (t - 0.07) * 0.05, o.ay);
          project(Q, R.x, R.y, R.z);
          rot(Math.cos(ang) * rr, Math.sin(ang) * rr, 0, o.ax + t * 0.05, o.ay);
          project(P, R.x, R.y, R.z);
          const dim = R.z > 0 ? 0.5 : 1;
          const fa = Math.min(1, 0.55 * on * dim * (0.4 + highE));
          ctx.globalAlpha = fa * 0.55;
          ctx.strokeStyle = rgbaOf(ACC_L, 1);
          ctx.lineWidth = Math.max(1, o.sz * 0.6 * S * P.k);
          ctx.beginPath();
          ctx.moveTo(Q.x, Q.y);
          ctx.lineTo(P.x, P.y);
          ctx.stroke();
          ctx.globalAlpha = fa;
          ctx.fillStyle = rgbaOf(ACC_H, 1);
          const s = o.sz * S * P.k;
          ctx.fillRect(P.x - s / 2, P.y - s / 2, s, s);
          if (o.sz > 2.6) glow(P.x, P.y, 9 * S * P.k, fa * 0.5);
        }
      }
    }

    /* ---------------- the VECTOR "V" emblem (second hit) ---------------- */
    {
      const born = seg(t, TL.HIT_2, TL.HIT_2 + 1.1);
      if (born > 0) {
        const sc = (0.7 + 0.3 * easeOutBack(born)) * (1 + 0.04 * bassE + 0.05 * hit2 + 0.06 * seg(t, 31, TL.FINAL) + 0.04 * finalHit + 0.08 * easeIn(seg(t, TL.FINAL, TL.CLIMAX)));
        const alpha = easeOut(born);
        const yaw = Math.sin(t * 0.5) * 0.22;
        const floatY = Math.sin(t * 0.9) * 7;
        ctx.save();
        ctx.translate(CX, CY + floatY * S);
        ctx.scale(S * sc * Math.cos(yaw) * 1.0, S * sc);
        const pts: Array<[number, number]> = [
          [-190, -104], [-120, -104], [0, 70], [120, -104], [190, -104], [0, 132],
        ];
        // soft glow plate (additive, behind the solid shape)
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.32 * alpha;
        ctx.drawImage(glowBlue, -330, -250, 660, 500);
        // solid body
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = alpha;
        const g = ctx.createLinearGradient(-190, -104, 190, 132);
        g.addColorStop(0, "rgb(236,246,255)");
        g.addColorStop(0.42, "rgb(70,160,255)");
        g.addColorStop(1, "rgb(24,92,226)");
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(205,236,255,0.95)";
        ctx.stroke();
        // bevel sheen: light from above-left across the solid shape
        ctx.save();
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.clip();
        const sheen = ctx.createLinearGradient(0, -104, 0, 132);
        sheen.addColorStop(0, "rgba(255,255,255,0.42)");
        sheen.addColorStop(0.5, "rgba(255,255,255,0)");
        sheen.addColorStop(1, "rgba(0,30,120,0.28)");
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sheen;
        ctx.fillRect(-200, -110, 400, 250);
        ctx.restore();
        // glossy floor reflection (mirrored about the grid floor, fading out)
        ctx.save();
        ctx.transform(1, 0, 0, -0.55, 0, 511.5);
        const refl = ctx.createLinearGradient(0, 132, 0, -104);
        refl.addColorStop(0, `rgba(140,205,255,${0.2 * alpha})`);
        refl.addColorStop(1, "rgba(60,130,240,0)");
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = refl;
        ctx.fill();
        ctx.restore();
        ctx.globalCompositeOperation = "lighter";
        // ring (open arc like the brand mark)
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "rgba(90,175,255,0.9)";
        ctx.beginPath();
        ctx.arc(0, 8, 192, 2.35, 2.35 + TAU * 0.78 * easeOut(seg(t, TL.HIT_2 + 0.1, TL.HIT_2 + 1.4)));
        ctx.stroke();
        // metallic light sweep clipped to the V
        const sw = seg(t, TL.HIT_2 + 0.9, TL.HIT_2 + 2.0);
        const sw2 = seg(t, 28.9, 29.9);
        for (const p of [sw, sw2]) {
          if (p > 0 && p < 1) {
            ctx.save();
            ctx.beginPath();
            pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
            ctx.closePath();
            ctx.clip();
            const x = lerp(-300, 300, easeOut(p));
            const sg = ctx.createLinearGradient(x - 70, 0, x + 70, 0);
            sg.addColorStop(0, "rgba(255,255,255,0)");
            sg.addColorStop(0.5, "rgba(255,255,255,0.95)");
            sg.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = sg;
            ctx.globalAlpha = 0.9;
            ctx.fillRect(x - 70, -150, 140, 300);
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }

    // Front panels
    ctx.globalAlpha = 1;
    drawPanels(true);
    ctx.globalCompositeOperation = "lighter";

    /* ---------------- streaming data particles ---------------- */
    {
      const aOn = 0.12 * seg(t, TL.DIGITAL, 8) + 0.4 * seg(t, 8, 8.6) + 0.35 * seg(t, TL.HIT_2, 24.5) + 0.25 * seg(t, TL.RISE, TL.FINAL) + 0.25 * seg(t, TL.FINAL, TL.CLIMAX);
      if (aOn > 0.01) {
        const d = travelDist(t) * 1.4;
        const spd = travelSpeed(t);
        const ZR = 3000;
        ctx.lineWidth = Math.max(1, 1.1 * S);
        for (const s of STREAM) {
          const z = (((s.z0 - d) % ZR) + ZR) % ZR - 180;
          const x = Math.cos(s.ang) * s.rad;
          const y = Math.sin(s.ang) * s.rad * 0.62;
          project(P, x, y, z);
          project(Q, x, y, z + (28 + spd * 0.2) * s.len);
          const depth = 1 - clamp01((z + 180) / ZR);
          const al = Math.min(1, aOn * (0.25 + 0.75 * depth) * (0.5 + highE));
          const mx = (P.x + Q.x) / 2;
          const my = (P.y + Q.y) / 2;
          // faint tail, brighter head: reads as a light trail, not a plain line
          ctx.globalAlpha = al * 0.45;
          ctx.strokeStyle = rgbaOf(ACC, 1);
          ctx.beginPath();
          ctx.moveTo(Q.x, Q.y);
          ctx.lineTo(mx, my);
          ctx.stroke();
          ctx.globalAlpha = al;
          ctx.strokeStyle = depth > 0.82 ? "rgba(235,248,255,1)" : rgbaOf(ACC_L, 1);
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(P.x, P.y);
          ctx.stroke();
          if (depth > 0.72 && s.w > 1) glow(P.x, P.y, (5 + 12 * depth) * S, al * 0.45);
        }
      }
    }

    /* ---------------- accent micro-flashes (real onsets) ---------------- */
    for (const [at, st] of ACCENTS) {
      const e = decay(t, at, 11);
      if (e > 0.06 && t >= at) {
        const a = at * 12.9898;
        const ang = (Math.sin(a) * 43758.5453) % TAU;
        const rr = 160 + ((Math.sin(a * 1.7) * 7919) % 1 + 1) % 1 * 360;
        glow(CX + Math.cos(ang) * rr * S, CY + Math.sin(ang) * rr * 0.62 * S, 38 * S * st * e + 8, 0.55 * st * e);
      }
    }

    /* ---------------- shockwaves ---------------- */
    for (const sk of SHOCKS) {
      const p = (t - sk.t) / sk.w;
      if (p < 0 || p > 1) continue;
      const rr = (70 + 1250 * easeOut(p)) * S;
      const al = Math.pow(1 - p, 1.6) * sk.s;
      ctx.lineWidth = Math.max(1, (14 * (1 - p) + 1.5) * S);
      ctx.strokeStyle = rgbaOf(ACC_L, 1);
      ctx.globalAlpha = al * 0.55;
      ctx.beginPath();
      ctx.ellipse(CX, CY, rr, rr * 0.82, 0, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 2 * S);
      ctx.strokeStyle = "rgba(240,250,255,1)";
      ctx.globalAlpha = al * 0.9;
      ctx.beginPath();
      ctx.ellipse(CX, CY, rr, rr * 0.82, 0, 0, TAU);
      ctx.stroke();
    }

    /* ---------------- final glare + climax flash ---------------- */
    // This is the ONE final glare. It starts at 34.0 s and finishes at
    // ACTIVATION_REVEAL_TIME; the dashboard is revealed as soon as it ends.
    const GLARE_START = 34.0;
    const GLARE_END = ACTIVATION_REVEAL_TIME;

    // Fade the scene into a full-screen whiteout. Do NOT fade the glare
    // back to transparent: that would expose the VECTOR scene underneath
    // for a split second before the dashboard hand-off.
    const white = smooth(seg(t, GLARE_START, GLARE_END));

    // Bloom first (so the white-out itself is not blurred twice).
    const bloomK = Math.min(
      0.3,
      0.1 + 0.07 * (drop + hit1 + hit2 + finalHit) + 0.08 * seg(t, TL.RISE, TL.CLIMAX) + 0.04 * bassE * seg(t, 8, 9)
    );
    bloomPass(bloomK * (1 - white * 0.6));
    ctx.globalCompositeOperation = "lighter";

    /* ---------------- vignette (fades out during the flash), grain, letterbox, HUD ---------------- */
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1 - white;
    if (vignette) ctx.drawImage(vignette, 0, 0, W, H);
    ctx.globalAlpha = 1;

    if (white > 0.005) {
      ctx.globalCompositeOperation = "lighter";
      glow(CX, CY, Math.max(W, H) * (0.2 + 0.55 * white), white * 0.7, glowWhite);
      ctx.globalAlpha = Math.min(1, white * white);
      const wk = Math.pow(white, 0.8);
      ctx.fillStyle = `rgb(${Math.round(lerp(70, 236, wk))},${Math.round(lerp(150, 247, wk))},255)`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }

    // Film grain / dither.
    if (noisePattern) {
      const fi = Math.floor(t * 61);
      ctx.save();
      ctx.translate(-((fi * 97) % 192), -((fi * 53) % 192));
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.022 * (1 - white);
      ctx.fillStyle = noisePattern;
      ctx.fillRect(0, 0, W + 192, H + 192);
      ctx.restore();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }

    const bar = H * 0.075 * easeOut(seg(t, 0.35, 1.2)) * (1 - easeOut(seg(t, TL.DROP - 0.05, TL.DROP + 0.45)));
    if (bar > 0.5) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, bar);
      ctx.fillRect(0, H - bar, W, bar);
    }

    // HUD
    const hudA = seg(t, 0.5, 1.1) * (1 - seg(t, 34.2, 34.95));
    if (hudA > 0.01) {
      const u = Math.max(0.6, S);
      // frame corners
      const m = 34 * u;
      const lockK = 0.5 + 0.5 * seg(t, TL.DROP, TL.DROP + 0.4);
      ctx.strokeStyle = `rgba(120,200,255,${0.5 * hudA * lockK})`;
      ctx.lineWidth = Math.max(1, 1.3 * u);
      const cl = 26 * u;
      const inset = m + (1 - easeOut(seg(t, 0.5, 1.5))) * 40 * u + (1 - lockK) * 10 * u;
      for (const [x, y, dx, dy] of [
        [inset, inset, 1, 1],
        [W - inset, inset, -1, 1],
        [inset, H - inset, 1, -1],
        [W - inset, H - inset, -1, -1],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(x, y + dy * cl);
        ctx.lineTo(x, y);
        ctx.lineTo(x + dx * cl, y);
        ctx.stroke();
      }

      ctx.textBaseline = "alphabetic";
      ctx.font = `600 ${Math.round(12 * u)}px Inter, 'Segoe UI', sans-serif`;

      // phase label
      let label = PHASES[0].label;
      let labelStart = PHASES[0].t;
      for (const ph of PHASES) {
        if (t >= ph.t) {
          label = ph.label;
          labelStart = ph.t;
        }
      }
      if (t >= PHASES[0].t) {
        const age = t - labelStart;
        const reveal = clamp01(age / 0.45);
        const chars = Math.ceil(label.length * reveal);
        ctx.fillStyle = `rgba(150,215,255,${0.85 * hudA * (0.7 + 0.3 * reveal)})`;
        spaced(label.slice(0, chars), W / 2, H - H * 0.095 - (bar > 0.5 ? bar * 0.5 : 0), 5.5 * u);
      }
      // module tag
      let mod = "";
      let modT = 0;
      for (const mo of MODULES) {
        if (t >= mo.t && t < TL.CHARGE) {
          mod = mo.label;
          modT = mo.t;
        }
      }
      if (mod) {
        const age = t - modT;
        ctx.font = `500 ${Math.round(10 * u)}px Inter, 'Segoe UI', sans-serif`;
        ctx.fillStyle = `rgba(120,190,245,${0.7 * hudA * easeOut(seg(age, 0, 0.3)) * (1 - seg(age, 1.5, 1.9))})`;
        spaced(mod, W / 2, H - H * 0.095 + 22 * u, 4 * u);
      }
      // sync readout
      ctx.font = `600 ${Math.round(11 * u)}px Inter, 'Segoe UI', sans-serif`;
      ctx.fillStyle = `rgba(130,200,255,${0.7 * hudA})`;
      spaced("CORE SYNC", W - inset - 6 * u, inset + 22 * u, 3.5 * u, "right");
      ctx.font = `700 ${Math.round(22 * u)}px Inter, 'Segoe UI', sans-serif`;
      ctx.fillStyle = `rgba(200,236,255,${0.9 * hudA})`;
      spaced(`${syncPercent(t)}%`, W - inset - 6 * u, inset + 48 * u, 1.5 * u, "right");
      // beat/bar counter
      ctx.font = `500 ${Math.round(10 * u)}px Inter, 'Segoe UI', sans-serif`;
      ctx.fillStyle = `rgba(110,180,235,${0.6 * hudA})`;
      const barNo = bs.idx >= 0 ? Math.floor(bs.idx / 4) + 1 : 0;
      spaced(`VECTOR  ·  ACTIVATION SEQUENCE   ${bs.idx >= 0 ? "BAR " + String(barNo).padStart(2, "0") + " · 125 BPM" : "STANDBY"}`, inset + 6 * u, inset + 22 * u, 3 * u, "left");
    }

    // Autoplay-blocked hint.
    if (opts.waiting) {
      const u = Math.max(0.7, S);
      ctx.font = `600 ${Math.round(12 * u)}px Inter, 'Segoe UI', sans-serif`;
      ctx.fillStyle = `rgba(160,220,255,${0.5 + 0.4 * Math.sin(performance.now() / 380)})`;
      spaced("CLICK ANYWHERE TO ACTIVATE", W / 2, H * 0.58, 6 * u);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  return { resize, draw };
}

/* ------------------------------------------------------------------ */
/* React component                                                     */
/* ------------------------------------------------------------------ */

export type ActivationSceneProps = {
  /** Returns the activation <audio> element (the master clock). */
  getAudio: () => HTMLAudioElement | null;
  /** True while playback is blocked and waiting for a user gesture. */
  isWaitingForGesture: () => boolean;
  /** When false the render loop stops and the last frame is kept. */
  active: boolean;
  /** Fired once, immediately after the single final glare completes at 36.0 s. */
  onFlash: () => void;
  /** Optional: called every frame with the current audio time (seconds). */
  onTime?: (t: number) => void;
};

export default function ActivationScene({
  getAudio,
  isWaitingForGesture,
  active,
  onFlash,
  onTime,
}: ActivationSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getAudioRef = useRef(getAudio);
  const waitingRef = useRef(isWaitingForGesture);
  const activeRef = useRef(active);
  const flashRef = useRef(onFlash);
  const timeRef = useRef(onTime);

  getAudioRef.current = getAudio;
  waitingRef.current = isWaitingForGesture;
  activeRef.current = active;
  flashRef.current = onFlash;
  timeRef.current = onTime;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = createRenderer(canvas);
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      // Cap the backing-store size (~1.6 megapixels) so 1080p / ultrawide /
      // high-DPI screens stay smooth. The scene is soft and glowing, so the
      // slightly lower internal resolution is not noticeable.
      const budget = 1_600_000;
      const ratio = Math.max(
        0.6,
        Math.min(
          window.devicePixelRatio || 1,
          1.5,
          Math.sqrt(budget / Math.max(1, rect.width * rect.height))
        )
      );
      renderer.resize(rect.width, rect.height, ratio);
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    let lastAudioTime = -1;
    let lastWall = performance.now();
    let prevT = 0;
    let flashed = false;

    const loop = () => {
      if (!activeRef.current) return; // keep last frame, stop rendering

      const now = performance.now();
      const audio = getAudioRef.current();
      let t = 0;

      if (audio) {
        const at = audio.currentTime || 0;
        if (at !== lastAudioTime) {
          lastAudioTime = at;
          lastWall = now;
        }
        t = at;
        // currentTime updates in coarse steps; interpolate between updates
        // but always re-anchor to the audio clock (no drift possible).
        if (!audio.paused && !audio.ended) {
          t = at + Math.min((now - lastWall) / 1000, 0.08);
        }
      }

      // Monotonic except for genuine seeks.
      if (t < prevT && prevT - t < 0.25) t = prevT;
      prevT = t;

      timeRef.current?.(t);

      // Hand off BEFORE drawing at/after the endpoint. The previous frame
      // is already an opaque whiteout, so the underlying VECTOR scene can
      // never be rendered again between the glare and the dashboard.
      if (!flashed && t >= ACTIVATION_REVEAL_TIME) {
        flashed = true;
        activeRef.current = false;
        canvas.style.visibility = "hidden";
        flashRef.current();
        return;
      }

      renderer.draw(t, { waiting: waitingRef.current(), reduced });
      raf = window.requestAnimationFrame(loop);
    };

    raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
