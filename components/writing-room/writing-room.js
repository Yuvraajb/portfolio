// writing-room.js: a low-poly 90s bedroom with a computer that types.
// Needs three (tested with 0.186.1). Everything is drawn in code: no model or image files.
//
//   import { createWritingRoom } from './writing-room.js';
//   const room = createWritingRoom(element, { onOpen: () => location.href = '/writings' });
//
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ---------- What the computer types. Pass your own as options.drafts ---------- */
const DRAFTS = [
  { file: 'ABOUT.TXT', text: "hi, i'm yuvraaj.\n\ni like figuring things out, making them real, and getting better at both." },
  { file: 'NOW.TXT', text: 'from kolkata.\ncs and math at santa clara university, class of 2027.' },
  { file: 'BUILT.TXT', text: 'mission artemis: a moon mission simulator. won the swift student challenge 2026.' },
];

const C = {
  wall: 0xe9bd62, dado: 0x2f7d74, trim: 0xf4e3bd, teak: 0x9a5a2e, teakDark: 0x6d3b20, teakLight: 0xc48748,
  beige: 0xe6dcc3, beigeDark: 0xc9bc9c, key: 0xf3ecd9, ink: 0x23262e, green: 0x1f6b54, greenLight: 0x2f8a6a,
  red: 0xa8321f, blue: 0x1f4a9c, garnet: 0x9c1f3f, yellow: 0xf4b41a, paper: 0xfbf4e2, orange: 0xe0702a, steel: 0x9aa3ad, leaf: 0x3f8f4a,
};

/* ================================================================== */
/*  Pixel screen                                                       */
/* ================================================================== */
// Classic 5x7 pixel font, printable ASCII, five column bytes per glyph.
const FONT = '000000000000005f00000007000700147f147f14242a7f2a12231308646236495522500005030000001c2241000041221c0014083e081408083e080800503000000808080808006060000020100804023e5149453e00427f400042615149462141454b311814127f1027454545393c4a49493001710905033649494936064949291e003636000000563600000814224100141414141400412214080201510906324979413e7e1111117e7f494949363e414141227f4141221c7f494949417f090909013e4149497a7f0808087f00417f41002040413f017f081422417f404040407f020c027f7f0408107f3e4141413e7f090909063e4151215e7f09192946464949493101017f01013f4040403f1f2040201f3f4038403f631408146307087008076151494543007f41410002040810200041417f00040201020440404040400001020400205454547878484444383844444438443844487f3854545418087e0901020c5252523e7f080404780044 7d40002040443d007f1028440000417f40007c041804787c0804047838444444387c14141408081414187c7c080404084854545420043f4440203c4040207c1c2040201c3c4030403c44281028440c5050503c4464544c44000836410000007f000000413608000201020402'.replace(/ /g, '');
const SW = 320, SH = 240;

function createScreen(drafts) {
  const lo = document.createElement('canvas'); lo.width = SW; lo.height = SH;
  const g = lo.getContext('2d');
  const hi = document.createElement('canvas'); hi.width = SW * 3; hi.height = SH * 3;
  const h = hi.getContext('2d'); h.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(hi);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;

  const rect = (x, y, w, hh, c) => { g.fillStyle = c; g.fillRect(x, y, w, hh); };
  const text = (s, x, y, c, k = 1) => {
    g.fillStyle = c;
    for (const ch of s) {
      const i = (ch.charCodeAt(0) - 32) * 10;
      if (i >= 0 && i < FONT.length) for (let a = 0; a < 5; a++) {
        const bits = parseInt(FONT.substr(i + a * 2, 2), 16);
        for (let b = 0; b < 8; b++) if (bits >> b & 1) g.fillRect(x + a * k, y + b * k, k, k);
      }
      x += 6 * k;
    }
  };
  const bevel = (x, y, w, hh, up = true) => {
    rect(x, y, w, hh, '#c3c3c3');
    const a = up ? '#fff' : '#6c6c6c', b = up ? '#5a5a5a' : '#fff';
    rect(x, y, w, 1, a); rect(x, y, 1, hh, a); rect(x, y + hh - 1, w, 1, b); rect(x + w - 1, y, 1, hh, b);
  };
  const wrap = (s, n) => s.split('\n').flatMap(p => {
    const out = ['']; 
    for (const w of p.split(' ')) {
      const l = out[out.length - 1];
      if (l && (l + ' ' + w).length > n) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w;
    }
    return out;
  });

  // Turn a string into timed keystrokes, with the odd typo that gets fixed.
  const strokes = (s, typos) => {
    const out = []; let seed = s.length * 7 + 3;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let cur = '';
    for (const ch of s) {
      if (typos && /[a-z]/.test(ch) && rnd() < .035) {
        const wrong = String.fromCharCode(97 + Math.floor(rnd() * 26));
        out.push([.09, cur + wrong, wrong], [.28, cur, '\b']);
      }
      cur += ch;
      out.push([ch === '\n' ? .34 : /[.,:]/.test(ch) ? .3 : ch === ' ' ? .11 : .05 + rnd() * .08, cur, ch]);
    }
    return out;
  };

  const stars = Array.from({ length: 90 }, (_, i) => [((i * 73) % 97) / 48.5 - 1, ((i * 41) % 89) / 44.5 - 1, ((i * 29) % 83) / 83]);
  let di = 0, phase = 'dos', t = 0, ti = 0, idx = 0, seq, shown = '', cb = null, clock = 0;
  const enter = p => {
    phase = p; t = 0; idx = 0; ti = .5; if (p === 'dos' || p === 'edit') shown = '';
    if (p === 'dos') seq = strokes('write ' + drafts[di].file.toLowerCase(), false);
    if (p === 'edit') seq = strokes(drafts[di].text, true);
  };
  enter('dos');

  function editor(sc) {
    rect(0, 0, SW, SH, '#0b7d7d');
    bevel(4, 4, 312, 232);
    rect(7, 7, 306, 15, '#10157e'); text('Writer - ' + drafts[di].file, 12, 11, '#fff');
    [['_', 272], ['o', 286], ['x', 300]].forEach(([s, x]) => { bevel(x, 9, 11, 11); text(s, x + 3, s === '_' ? 9 : 10, '#000'); });
    ['File', 'Edit', 'Format', 'Help'].reduce((x, s) => { text(s, x, 27, '#111'); rect(x, 35, 5, 1, '#111'); return x + s.length * 6 + 14; }, 13);
    bevel(8, 40, 304, 178, false); rect(9, 41, 302, 176, '#fffdf4');
    const lines = wrap(shown, 23), top = Math.max(0, lines.length - 8);
    lines.slice(top).forEach((l, i) => text(l, 17, 50 + i * 20, '#16181f', 2));
    const last = lines.length - 1;
    if (sc || Math.floor(clock * 2.2) % 2 === 0) rect(17 + lines[last].length * 12, 49 + (last - top) * 20, 3, 16, '#10157e');
    const words = shown.split(/\s+/).filter(Boolean).length;
    text(`Ln ${last + 1}  ${words} words`, 13, 224, '#222'); text('INS', 286, 224, '#222');
  }
  function saving() {
    editor(true);
    rect(52, 77, 224, 100, 'rgba(0,0,0,.35)'); bevel(46, 70, 224, 100);
    rect(49, 73, 218, 14, '#10157e'); text('Saving...', 54, 77, '#fff');
    // pages fly from the folder to the disk
    rect(64, 104, 34, 22, '#e2b53a'); rect(64, 100, 14, 4, '#e2b53a'); rect(64, 108, 34, 18, '#f6d365');
    rect(216, 98, 30, 30, '#273a86'); rect(222, 98, 18, 10, '#d5dbe6'); rect(233, 99, 4, 8, '#273a86'); rect(221, 113, 20, 15, '#fff'); rect(224, 117, 14, 1, '#889'); rect(224, 121, 14, 1, '#889');
    for (let i = 0; i < 3; i++) {
      const k = (t * .8 + i / 3) % 1, x = 96 + k * 112, y = 106 - Math.sin(k * Math.PI) * 14;
      rect(x | 0, y | 0, 12, 15, '#fff'); rect((x | 0) + 2, (y | 0) + 3, 8, 1, '#667'); rect((x | 0) + 2, (y | 0) + 6, 8, 1, '#667'); rect((x | 0) + 2, (y | 0) + 9, 5, 1, '#667');
    }
    bevel(58, 144, 200, 14, false);
    for (let i = 0; i < Math.floor(Math.min(1, t / 2.6) * 19); i++) rect(61 + i * 10, 147, 8, 8, '#10157e');
  }
  function saver() {
    rect(0, 0, SW, SH, '#03040c');
    for (const s of stars) {
      const z = (s[2] - t * .28 % 1 + 1) % 1 + .04, x = SW / 2 + s[0] * 60 / z, y = SH / 2 + s[1] * 45 / z, r = z < .3 ? 3 : z < .6 ? 2 : 1;
      if (x > 0 && x < SW && y > 0 && y < SH) rect(x | 0, y | 0, r, r, z < .5 ? '#fff' : '#8b96c9');
    }
    const s = 'keep writing', bx = Math.abs((t * 46 + 40) % (2 * (SW - 150)) - (SW - 150)), by = Math.abs((t * 34 + 90) % (2 * (SH - 24)) - (SH - 24));
    text(s, bx | 0, by | 0, ['#ffcf4a', '#ff7a5c', '#5fe0c0'][Math.floor(t / 1.6) % 3], 2);
  }
  function dos() {
    rect(0, 0, SW, SH, '#07090b');
    text('READY.  640K OK', 14, 16, '#7f8a86', 2);
    text('C:\\>cd about', 14, 58, '#d9e2dd', 2);
    const pr = 'C:\\ABOUT>', full = pr + shown;
    for (let i = 0; i * 24 < full.length + 1; i++) text(full.slice(i * 24, i * 24 + 24), 14, 84 + i * 22, '#d9e2dd', 2);
    if (Math.floor(clock * 2.5) % 2 === 0) rect(14 + full.length % 24 * 12, 84 + Math.floor(full.length / 24) * 22 + 12, 10, 3, '#d9e2dd');
  }
  function paint() {
    ({ dos, edit: () => editor(ti < .4 && idx > 0), save: saving, saver })[phase]();
    h.drawImage(lo, 0, 0, hi.width, hi.height);
    h.fillStyle = 'rgba(0,0,0,.13)';
    for (let y = 2; y < hi.height; y += 3) h.fillRect(0, y, hi.width, 1);
    const roll = (clock * 70) % (hi.height + 200) - 200, gr = h.createLinearGradient(0, roll, 0, roll + 200);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    h.fillStyle = gr; h.fillRect(0, roll, hi.width, 200);
    const v = h.createRadialGradient(480, 360, 260, 480, 360, 620); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.24)');
    h.fillStyle = v; h.fillRect(0, 0, hi.width, hi.height);
    tex.needsUpdate = true;
  }
  return {
    tex, paint,
    onKey: f => cb = f,
    still() { enter('edit'); shown = drafts[0].text; idx = 1e9; ti = 1; paint(); },
    tint: () => ({ dos: 0x9fb8b0, edit: 0xbfe6e0, save: 0xbfe6e0, saver: 0x6674c8 })[phase],
    step(dt) {
      t += dt; clock += dt;
      if (phase === 'dos' || phase === 'edit') {
        ti -= dt;
        while (ti <= 0 && idx < seq.length) { const k = seq[idx++]; shown = k[1]; ti += k[0]; cb && cb(k[2]); if (idx === seq.length) ti = phase === 'dos' ? .7 : 2.6; }
        if (idx >= seq.length && ti <= 0) enter(phase === 'dos' ? 'edit' : 'save');
      } else if (phase === 'save' && t > 3.2) enter('saver');
      else if (phase === 'saver' && t > 6) { di = (di + 1) % drafts.length; enter('dos'); }
    },
  };
}

/* ================================================================== */
/*  Painted textures                                                   */
/* ================================================================== */
const hex = n => '#' + n.toString(16).padStart(6, '0');
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const T = {
  wood: (base, dark, seed) => canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const y = r() * h, a = 3 + r() * 9, p = r() * 6;
      g.strokeStyle = dark; g.globalAlpha = .08 + r() * .22; g.lineWidth = 1 + r() * 3; g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 90 + p) * a); g.stroke();
    }
    for (let i = 0; i < 3; i++) { const x = r() * w, y = r() * h; for (let k = 1; k < 6; k++) { g.globalAlpha = .2; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, k * 9, k * 4, 0, 0, 7); g.stroke(); } }
  }),
  plaster: () => { const t = canvasTex(512, 512, (g, w, h) => {
    const r = rng(9); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, s = 10 + r() * 46; g.fillStyle = r() < .5 ? '#d9b98c' : '#fffbe8'; g.globalAlpha = .06; g.beginPath(); g.ellipse(x, y, s, s * (.3 + r() * .5), r() * 3, 0, 7); g.fill(); }
  }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.22, .22); return t; },
  floor: feet => canvasTex(1024, 1024, (g, w) => {
    const r = rng(5), S = w / 7.6, m = v => (v + 3.8) * S;
    g.fillStyle = '#a93a24'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 420; i++) { g.fillStyle = r() < .5 ? '#c4502f' : '#82240f'; g.globalAlpha = .05; g.beginPath(); g.ellipse(r() * w, r() * w, 20 + r() * 70, 10 + r() * 40, r() * 3, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.lineWidth = .16 * S; g.strokeStyle = '#1f1a1a'; g.strokeRect(m(-3.25), m(-3.25), 6.5 * S, 6.5 * S);
    g.lineWidth = .03 * S; g.strokeStyle = '#e9c98a'; g.strokeRect(m(-3.1), m(-3.1), 6.2 * S, 6.2 * S);
    g.strokeStyle = '#5d1a0c'; g.globalAlpha = .55; g.lineWidth = 2; for (const k of [-1.05, 1.05]) { g.beginPath(); g.moveTo(m(k), m(-3.1)); g.lineTo(m(k), m(3.1)); g.moveTo(m(-3.1), m(k)); g.lineTo(m(3.1), m(k)); g.stroke(); }
    // soft contact shadows, painted with an off-canvas shape so only its shadow lands here
    g.globalAlpha = 1; g.fillStyle = '#000'; g.shadowOffsetX = 4000;
    for (const [x, z, fw, fd, rot = 0, a = .55, b = .3] of feet) {
      g.save(); g.shadowColor = `rgba(38,6,2,${a})`; g.shadowBlur = b * S; g.translate(m(x) - 4000, m(z)); g.rotate(-rot); g.fillRect(-fw / 2 * S, -fd / 2 * S, fw * S, fd * S); g.restore();
    }
  }),
  fade: () => canvasTex(8, 256, (g, w, h) => { const l = g.createLinearGradient(0, h, 0, 0); l.addColorStop(0, 'rgba(60,20,4,.55)'); l.addColorStop(.35, 'rgba(60,20,4,.14)'); l.addColorStop(1, 'rgba(60,20,4,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }),
  // Outside the window: a dark sky and stars.
  view: () => canvasTex(768, 896, (g, w, h) => {
    const r = rng(42); g.fillStyle = '#05060f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const b = r(); g.globalAlpha = .35 + r() * .65; g.fillStyle = i % 4 ? '#fff' : '#cfe0ff'; g.beginPath(); g.arc(r() * w, r() * h, b > .95 ? 4 : b > .75 ? 2.8 : 1.7, 0, 7); g.fill(); }
  }),
  artemis: () => canvasTex(512, 736, (g, w, h) => {
    g.fillStyle = '#0f2347'; g.fillRect(0, 0, w, h); const r = rng(77);
    g.fillStyle = '#fff'; for (let i = 0; i < 110; i++) { g.globalAlpha = .3 + r() * .7; g.fillRect(r() * w, r() * h, 3, 3); } g.globalAlpha = 1;
    g.fillStyle = '#e9dcc0'; g.beginPath(); g.arc(345, 215, 128, 0, 7); g.fill();
    g.fillStyle = '#c9b896'; for (const [x, y, s] of [[300, 170, 30], [385, 250, 40], [320, 280, 20], [400, 150, 18], [270, 230, 14]]) { g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
    g.fillStyle = '#2f78b8'; g.beginPath(); g.arc(60, 640, 190, 0, 7); g.fill(); g.fillStyle = '#5fae7a'; g.beginPath(); g.ellipse(60, 560, 70, 34, .5, 0, 7); g.ellipse(150, 620, 34, 54, .2, 0, 7); g.fill();
    g.strokeStyle = '#ff8a3c'; g.lineWidth = 8; g.setLineDash([22, 14]); g.beginPath(); g.moveTo(150, 480); g.bezierCurveTo(60, 260, 260, 20, 440, 70); g.bezierCurveTo(560, 180, 460, 420, 250, 520); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(128, 330); g.rotate(.32); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -48); g.quadraticCurveTo(26, -10, 22, 30); g.lineTo(-22, 30); g.quadraticCurveTo(-26, -10, 0, -48); g.fill(); g.fillStyle = '#ff8a3c'; g.fillRect(-14, 30, 28, 14); g.fillStyle = '#0f2347'; g.beginPath(); g.arc(0, -6, 8, 0, 7); g.fill(); g.restore();
    g.fillStyle = '#ffd76a'; g.textAlign = 'right'; g.font = '900 58px Arial Black, Arial, sans-serif'; g.fillText('MISSION', w - 28, 640, 260); g.fillText('ARTEMIS', w - 28, 700, 260);
  }),
  candles: () => canvasTex(384, 288, (g, w, h) => {
    g.fillStyle = '#101820'; g.fillRect(0, 0, w, h); g.strokeStyle = '#26343f'; g.lineWidth = 2; for (let y = 40; y < h; y += 44) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const r = rng(31); let p = 200, avg = []; for (let x = 18; x < w - 10; x += 20) { const o = p; p = Math.max(40, Math.min(240, p - 6 + (r() - .5) * 46)); g.fillStyle = g.strokeStyle = p < o ? '#4fd19a' : '#ff6b5a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, Math.min(o, p) - 12); g.lineTo(x, Math.max(o, p) + 12); g.stroke(); g.fillRect(x - 6, Math.min(o, p), 12, Math.max(5, Math.abs(p - o))); avg.push([x, (o + p) / 2 + 12]); }
    g.strokeStyle = '#ffcf4a'; g.lineWidth = 4; g.beginPath(); avg.forEach(a => g.lineTo(...a)); g.stroke();
  }),
  // The board from the film: all ten series-reduced trees with ten nodes.
  board: () => canvasTex(1024, 704, (g, w, h) => {
    g.fillStyle = '#1f4a3d'; g.fillRect(0, 0, w, h); const r = rng(3);
    for (let i = 0; i < 60; i++) { g.fillStyle = '#dff0e4'; g.globalAlpha = .025; g.beginPath(); g.ellipse(r() * w, r() * h, 60 + r() * 130, 14 + r() * 26, -.4, 0, 7); g.fill(); } g.globalAlpha = .94;
    g.strokeStyle = g.fillStyle = '#f4f3e6'; g.lineCap = 'round';
    const P = (n, d = 44) => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * d, 0]);
    const trees = [[9], [2, 6], [3, 5], [4, 4], [2, 3, 2], [2, 1, 4], [3, 1, 3], [2, 2, 3], [2, 1, 1, 2], 'Y'];
    trees.forEach((t, i) => {
      const cx = 112 + (i % 5) * 200, cy = 220 + (i / 5 | 0) * 222, L = 36;
      const pos = t === 'Y' ? [[0, 0], [0, -46], [-42, 28], [42, 28]] : P(t.length), leaves = t === 'Y' ? [0, 2, 2, 2] : t;
      const line = (a, b) => { g.lineWidth = 4; g.beginPath(); g.moveTo(cx + a[0], cy + a[1]); g.lineTo(cx + b[0], cy + b[1]); g.stroke(); };
      const dot = a => { g.beginPath(); g.arc(cx + a[0], cy + a[1], 7.5, 0, 7); g.fill(); };
      pos.forEach((p, k) => {
        dot(p); if (t === 'Y' ? k : k) line(p, t === 'Y' ? pos[0] : pos[k - 1]);
        const n = leaves[k], end = pos.length > 1 && (t === 'Y' ? k > 0 : k === 0 || k === pos.length - 1);
        const out = t === 'Y' ? Math.atan2(p[1], p[0]) : k === 0 ? Math.PI : 0;
        for (let q = 0; q < n; q++) {
          const a = pos.length === 1 ? q / n * 6.283 : end ? out + (n === 1 ? 0 : (q / (n - 1) - .5) * Math.min(3.9, n * .75)) : (q % 2 ? 1 : -1) * Math.PI / 2;
          const e = [p[0] + Math.cos(a) * L, p[1] + Math.sin(a) * L]; line(p, e); dot(e);
        }
      });
    });
    g.font = 'italic 46px "Chalkboard SE","Comic Sans MS","Segoe Print",cursive'; g.fillText('draw all the trees, n = 10', 60, 82);
    g.strokeStyle = '#ffd76a'; g.lineWidth = 5; g.beginPath(); g.moveTo(60, 104); g.quadraticCurveTo(330, 92, 600, 106); g.stroke();
    g.fillStyle = '#ffb3a0'; g.font = '40px "Chalkboard SE","Comic Sans MS","Segoe Print",cursive'; g.fillText('found 10 of 10', 700, 660);
  }),
  kantha: () => canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = '#23598c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b8322a'; g.fillRect(0, 0, w, 54); g.fillRect(0, h - 54, w, 54); g.fillRect(0, 0, 54, h); g.fillRect(w - 54, 0, 54, h);
    g.lineWidth = 3; g.setLineDash([11, 9]); g.strokeStyle = 'rgba(255,240,210,.5)'; for (let y = 72; y < h - 60; y += 17) { g.lineDashOffset = y % 20; g.beginPath(); g.moveTo(64, y); g.lineTo(w - 64, y); g.stroke(); }
    const flower = (x, y, s, c) => { g.setLineDash([]); g.fillStyle = c; for (let i = 0; i < 8; i++) { g.save(); g.translate(x, y); g.rotate(i * Math.PI / 4); g.beginPath(); g.ellipse(0, -s, s * .36, s * .7, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(x, y, s * .42, 0, 7); g.fill(); };
    flower(w / 2, h / 2, 78, '#fff0d2'); for (const [x, y] of [[210, 180], [814, 180], [210, 460], [814, 460]]) flower(x, y, 42, '#f0a04a');
    g.fillStyle = '#ffe9bd'; for (let x = 28; x < w; x += 44) for (const y of [27, h - 27]) { g.beginPath(); g.moveTo(x - 13, y); g.lineTo(x, y - 13); g.lineTo(x + 13, y); g.lineTo(x, y + 13); g.fill(); }
  }),
  rug: () => canvasTex(512, 512, (g, w) => {
    const c = w / 2, ring = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); };
    ring(256, '#f1dfb6'); ring(238, '#17605a'); ring(196, '#f1dfb6'); ring(186, '#e08a34'); ring(150, '#f1dfb6'); ring(140, '#17605a'); ring(70, '#e08a34'); ring(48, '#f1dfb6');
    g.fillStyle = '#f1dfb6'; for (let i = 0; i < 24; i++) { g.save(); g.translate(c, c); g.rotate(i * Math.PI / 12); g.beginPath(); g.moveTo(-14, -204); g.lineTo(0, -231); g.lineTo(14, -204); g.fill(); if (i % 2) { g.beginPath(); g.ellipse(0, -105, 12, 26, 0, 0, 7); g.fill(); } g.restore(); }
    g.strokeStyle = 'rgba(0,0,0,.09)'; g.lineWidth = 2; for (let r = 6; r < 256; r += 6) { g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); }
  }),
  jersey: () => canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#1d459b' : '#a01f42'; g.fillRect(i * w / 9, 0, w / 9 + 1, h); }
    g.fillStyle = '#ffce3a'; g.textAlign = 'center'; g.font = '900 230px Arial Black, Arial, sans-serif'; g.fillText('10', w / 2, 372, 250);
  }),
  page: (seed, title) => canvasTex(192, 256, (g, w, h) => {
    const r = rng(seed); g.fillStyle = '#fdf6e4'; g.fillRect(0, 0, w, h); g.fillStyle = '#33343c'; if (title) g.fillRect(22, 24, 96, 11);
    for (let y = title ? 54 : 26; y < h - 22; y += 14) { let x = 22; const end = r() < .2 ? 90 : 170; while (x < end) { const l = 8 + r() * 24; g.globalAlpha = .72; g.fillRect(x, y, Math.min(l, 172 - x), 4); x += l + 6; } }
    g.globalAlpha = .9; g.strokeStyle = '#d2382c'; g.lineWidth = 4; g.beginPath(); g.ellipse(90, 110, 50, 13, -.05, 0, 7); g.moveTo(30, 166); g.lineTo(150, 162); g.stroke();
  }),
  spine: (s, bg, fg) => canvasTex(64, 256, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.fillRect(0, 18, w, 6); g.fillRect(0, h - 24, w, 6); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 36px Arial, sans-serif'; g.fillText(s, 0, 2, 190); }),
  puff: () => canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }),
};

/* ================================================================== */
/*  The room                                                           */
/* ================================================================== */
export function createWritingRoom(host, options = {}) {
  const opt = { drafts: DRAFTS, night: false, zoomOnClick: true, onOpen: null, floatingPages: true, maxPixelRatio: 2, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  const cv = renderer.domElement; cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab';
  host.appendChild(cv);

  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), envScene = new RoomEnvironment();
  const envRT = pm.fromScene(envScene, .04); scene.environment = envRT.texture; pm.dispose();
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 120);

  /* --- materials: plain colours live in the vertices, so each finish is one draw call --- */
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...o });
  const M = { matte: std({ roughness: .86 }), gloss: std({ roughness: .32 }), metal: std({ roughness: .3, metalness: .85 }) };
  const texMat = (map, o = {}) => std({ map, roughness: .85, ...o });
  M.wood = texMat(T.wood('#a9672f', '#4c220c', 11), { roughness: .55 }); M.woodDark = texMat(T.wood('#74401f', '#2c1206', 23), { roughness: .5 }); M.woodLight = texMat(T.wood('#d19a58', '#7a451c', 41), { roughness: .6 });
  const plaster = texMat(T.plaster(), { roughness: .95 });

  const room = new THREE.Group(), live = new THREE.Group(); scene.add(room, live);
  const paint = (geo, c) => { const k = new THREE.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const add = (p, geo, mat, c = 0xffffff, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(paint(geo, c), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = shadow; m.receiveShadow = true; p.add(m); return m;
  };
  const rb = (w, h, d, r = .04, s = 1) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const box = (p, w, h, d, c, x, y, z, o = {}) => add(p, rb(w, h, d, o.r ?? .035, o.s ?? 2), o.m || M.matte, o.m && o.m.map ? (o.tint ?? 0xffffff) : c, x, y, z, o.rx, o.ry, o.rz);
  const cyl = (p, a, b, h, n, c, x, y, z, o = {}) => add(p, new THREE.CylinderGeometry(a, b, h, n), o.m || M.matte, c, x, y, z, o.rx, o.ry, o.rz);
  const ball = (p, r, d, c, x, y, z, o = {}) => add(p, new THREE.IcosahedronGeometry(r, d), o.m || M.matte, c, x, y, z, o.rx, o.ry, o.rz);
  const pic = (p, w, h, map, x, y, z, ry = 0, o = {}) => add(p, new THREE.PlaneGeometry(w, h), texMat(map, o), 0xffffff, x, y, z, 0, ry, 0, false);
  const grp = (p, x = 0, y = 0, z = 0, ry = 0, s = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); p.add(g); return g; };
  const shape = (pts) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? (p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p)); return s; };
  const ext = (s, depth, bevel = .02, seg = 5) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: seg });
  const tube = (p, pts, r, c, m = M.matte, n = 20) => add(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a))), n, r, 5), m, c);
  const R = rng(20), pick = a => a[Math.floor(R() * a.length)];
  const H = 4.7, W = 3.6, LW = -W, L90 = Math.PI / 2;

  /* --- shell --- */
  const feet = [
    [-2.6, -1.4, 2, 4.2, 0, .5, .5], [-3.15, 2.0, 1, 1.9, 0, .7, .3], [1.45, -2.35, 4.1, 2.3, 0, .75, .4], [-.95, .45, 1.1, 1.1, .5, .5, .35], [-1.75, 1.2, .5, .5, 0, .6, .2],
    [2.55, 1.75, .9, .4, .5, .7, .14], [3.0, -.55, .5, .6, .2, .6, .14], [1.95, -.2, .4, .4, 0, .7, .14], [2.75, 2.85, .6, .8, .4, .7, .14], [-1.1, 2.85, .8, .6, .3, .7, .14], [-3.1, 3.25, .4, .3, 0, .6, .14], [-3.5, 0, .3, 7.4, 0, .55, .5], [0, -3.5, 7.4, .3, 0, .55, .5],
  ];
  box(room, 7.9, .3, 7.9, 0, 0, -.16, 0, { m: M.woodDark, r: .06 });
  box(room, 7.5, .5, 7.5, C.dado, 0, -.52, 0, { r: .08 }); box(room, 7.7, .1, 7.7, C.teakLight, 0, -.76, 0);
  const fl = add(room, new THREE.PlaneGeometry(7.6, 7.6), std({ map: T.floor(feet), roughness: .38 }), 0xffffff, 0, .002, 0, -L90, 0, 0, false); fl.receiveShadow = true;
  // left wall (x = -W) and right wall (z = -W) with a window cut out
  const WX0 = .3, WX1 = 1.8, WY0 = 1.95, WY1 = 3.9;
  const lw = ext(shape([[-W - .2, 0], [W, 0], [W, H], [-W - .2, H]]), .2, 0); add(room, lw, plaster, C.wall, LW - .2, 0, 0, 0, L90, 0).scale.x = -1;
  const s = shape([[-W, 0], [W, 0], [W, H], [-W, H]]), hole = new THREE.Path(); hole.moveTo(WX0, WY0); hole.lineTo(WX0, WY1); hole.lineTo(WX1, WY1); hole.lineTo(WX1, WY0); s.holes.push(hole);
  add(room, ext(s, .2, 0), plaster, C.wall, 0, 0, -W - .2);
  box(room, .05, 1.25, 7.15, C.dado, LW + .02, .63, 0, { r: .01 }); box(room, 7.15, 1.25, .05, C.dado, 0, .63, -W + .02, { r: .01 });
  for (const [y, h2, d, c] of [[1.29, .09, .12, C.trim], [.11, .22, .1, 0x1c1a1c]]) { box(room, d, h2, 7.2, c, LW + d / 2, y, 0, { r: .02 }); box(room, 7.2, h2, d, c, 0, y, -W + d / 2, { r: .02 }); }
  // roof beams
  box(room, .5, .36, 7.75, 0, LW - .02, H + .12, .05, { m: M.woodDark, r: .06 }); box(room, 7.75, .36, .5, 0, .05, H + .12, -W - .02, { m: M.woodDark, r: .06 });
  box(room, .26, .1, 7.3, C.trim, LW + .06, H - .1, 0); box(room, 7.3, .1, .26, C.trim, 0, H - .1, -W + .06);
  for (const [x, z] of [[LW - .1, W + .02], [W + .02, -W - .1]]) box(room, x < 0 ? .3 : .16, H, x < 0 ? .16 : .3, 0, x, H / 2, z, { m: M.wood, r: .03 });
  // painted shade where the walls meet the floor and each other
  const fadeM = new THREE.MeshBasicMaterial({ map: T.fade(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const fade = (w, h, x, y, z, ry, rz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fadeM); m.position.set(x, y, z); m.rotation.set(0, ry, rz, 'YXZ'); m.renderOrder = 1; live.add(m); };
  fade(3.4, 1.7, LW + .85, 3.0, -W + .012, 0, -L90); fade(3.4, 1.7, LW + .012, 3.0, -W + .85, L90, L90);

  /* --- window, shutters, view --- */
  const view = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.7), new THREE.MeshBasicMaterial({ map: T.view(), toneMapped: false })); view.position.set(.86, 2.72, -W - .34); live.add(view);
  const skyM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false }), SR = rng(88);
  const twinkles = Array.from({ length: 16 }, (_, i) => { const st = shape([[0, 1], [.16, .16], [1, 0], [.16, -.16], [0, -1], [-.16, -.16], [-1, 0], [-.16, .16]]), m = new THREE.Mesh(new THREE.ShapeGeometry(st), skyM); m.position.set(-.05 + SR() * 1.6, 2.1 + SR() * 1.7, -W - .32); m.userData.s = .022 + SR() * .03; live.add(m); return m; });
  const wc = (WX0 + WX1) / 2, wh = (WY0 + WY1) / 2;
  for (const x of [WX0, WX1]) box(room, .12, WY1 - WY0 + .2, .34, C.trim, x, wh, -W - .06, { r: .02 });
  box(room, 1.75, .13, .34, C.trim, wc, WY1 + .04, -W - .06); box(room, 1.95, .12, .5, C.trim, wc, WY0 - .04, -W + .06); box(room, 1.95, .1, .4, C.greenLight, wc, WY1 + .18, -W);
  for (let i = 1; i < 6; i++) cyl(room, .018, .018, 1.95, 6, 0x24342f, WX0 + i * .25, wh, -W - .1, { m: M.metal }); box(room, 1.5, .035, .035, 0x24342f, wc, 3.25, -W - .1, { m: M.metal });
  const leaf = (x, dir, ang) => {
    const g = grp(room, x, wh, -W + .13, ang), w = .7, h2 = 1.95, cx = dir * w / 2;
    for (const k of [.05, w - .05]) box(g, .1, h2, .07, C.green, dir * k, 0, 0, { r: .015 });
    for (const y of [-h2 / 2 + .06, 0, h2 / 2 - .06]) box(g, w, .12, .07, C.green, cx, y, 0, { r: .015 });
    for (let i = 0; i < 18; i++) if (i !== 9) box(g, w - .16, .085, .02, C.greenLight, cx, -h2 / 2 + .17 + i * .094, 0, { rx: -.7, r: .008, s: 1 });
    ball(g, .035, 1, C.yellow, dir * (w - .06), -.12, .06, { m: M.metal });
  };
  leaf(WX0 - .04, -1, .42); leaf(WX1 + .04, 1, -.42);
  // tulsi on the sill
  const plant = (p, x, y, z, k, pot, n, seed) => { const g = grp(p, x, y, z, 0, k), r = rng(seed); cyl(g, .2, .14, .3, 8, pot, 0, .15, 0); cyl(g, .225, .225, .07, 8, pot, 0, .3, 0); cyl(g, .18, .18, .02, 8, 0x3a2116, 0, .335, 0); for (let i = 0; i < n; i++) { const a = i * 2.4, t = .15 + r() * .75, l = .3 + r() * .3; const lf = add(g, new THREE.OctahedronGeometry(1), M.matte, pick([C.leaf, 0x2f7a3f, 0x6fae4d]), Math.cos(a) * t * .32, .42 + l * .7, Math.sin(a) * t * .32, 0, -a, -t); lf.scale.set(.05, .19, .1); cyl(g, .008, .012, l, 4, 0x4c6b2c, Math.cos(a) * t * .16, .34 + l / 2, Math.sin(a) * t * .16, { rz: -t * .4 }); } return g; };
  plant(room, WX1 - .28, WY0 + .02, -W + .1, .62, 0xc2552d, 16, 4);

  /* --- chalkboard, guitar --- */
  const cb = grp(room, -1.98, 3.02, -W + .06); box(cb, 2.2, 1.56, .08, 0, 0, 0, 0, { m: M.wood }); pic(cb, 2.02, 1.38, T.board(), 0, 0, .045, 0, { roughness: 1 });
  box(cb, 1.9, .05, .16, 0, 0, -.78, .1, { m: M.woodLight }); [[-.6, 0xffffff], [-.4, 0xffd76a], [-.24, 0xffb3a0]].forEach(([x, c]) => cyl(cb, .018, .018, .14, 6, c, x, -.735, .12, { rz: L90, ry: .3 })); box(cb, .26, .08, .1, 0x4b3a30, .5, -.72, .11); 
  const gt = grp(room, 3.05, 2.45, -W + .12); gt.rotation.z = -.05;
  const bodyS = new THREE.Shape(); bodyS.moveTo(0, -.62); bodyS.bezierCurveTo(.62, -.64, .52, -.1, .27, .02); bodyS.bezierCurveTo(.25, .1, .4, .2, .33, .36); bodyS.bezierCurveTo(.26, .52, .1, .48, 0, .48); bodyS.bezierCurveTo(-.1, .48, -.26, .52, -.33, .36); bodyS.bezierCurveTo(-.4, .2, -.25, .1, -.27, .02); bodyS.bezierCurveTo(-.52, -.1, -.62, -.64, 0, -.62);
  add(gt, ext(bodyS, .16, .025, 7), M.gloss, 0xd9822b); const face = ext(bodyS, .01, 0, 7); face.scale(.93, .93, 1); add(gt, face, M.gloss, 0xf0b45c, 0, -.005, .182);
  cyl(gt, .135, .135, .012, 16, 0x5c2a12, 0, .1, .197, { rx: L90 }); cyl(gt, .11, .11, .014, 16, 0x1c0d06, 0, .1, .2, { rx: L90 }); box(gt, .34, .05, .04, 0x3b1c0e, 0, -.3, .2); box(gt, .1, 1.05, .05, 0x3b1c0e, 0, .85, .2, { r: .01 });
  for (let i = 0; i < 9; i++) box(gt, .1, .01, .01, 0xd8d2c0, 0, .5 + i * .095, .23, { m: M.metal, r: .002, s: 1 }); box(gt, .17, .3, .05, 0x5c2a12, 0, 1.5, .19); for (const x of [-.11, .11]) for (let i = 0; i < 3; i++) ball(gt, .025, 0, 0xe8e2d0, x, 1.42 + i * .08, .2, { m: M.metal }); for (let i = 0; i < 6; i++) box(gt, .004, 1.72, .004, 0xf5efe0, -.035 + i * .014, .55, .235, { r: .001, s: 1 });

  /* --- desk --- */
  const DY = 1.5; const dk = grp(room, 0, 0, 0);
  box(dk, 1.95, .13, 4.15, 0, -2.6, DY - .065, -1.42, { m: M.wood, r: .05 }); box(dk, 1.8, .1, 4.0, 0, -2.6, DY - .18, -1.42, { m: M.woodDark });
  for (const [x, z] of [[-1.76, .5], [-3.42, .5], [-1.76, -3.3], [-3.42, -3.3]]) add(dk, new THREE.CylinderGeometry(.09, .055, 1.35, 6), M.woodDark, 0xffffff, x, .68, z);
  box(dk, 1.6, 1.12, .95, 0, -2.62, .74, -.1, { m: M.wood }); for (let i = 0; i < 3; i++) { box(dk, .05, .3, .84, 0, -1.8, 1.1 - i * .36, -.1, { m: M.woodLight }); ball(dk, .045, 1, C.yellow, -1.745, 1.1 - i * .36, -.1, { m: M.metal }); }

  /* --- PC --- */
  const pc = grp(room, -2.8, DY, -2.98, L90 - .06); box(pc, .64, 1.42, 1.25, C.beige, 0, .73, 0, { m: M.gloss, r: .05 }); box(pc, .58, 1.34, .05, C.key, 0, .73, .63, { m: M.gloss });
  for (let i = 0; i < 2; i++) { box(pc, .48, .15, .03, C.beigeDark, 0, 1.24 - i * .18, .66, { r: .012 }); box(pc, .4, .02, .02, 0x6b6250, 0, 1.25 - i * .18, .68, { r: .004 }); box(pc, .06, .025, .02, C.ink, .17, 1.205 - i * .18, .68, { r: .004 }); }
  box(pc, .36, .1, .03, C.beigeDark, -.04, .89, .66, { r: .01 }); box(pc, .3, .02, .02, C.ink, -.04, .9, .68, { r: .003 }); cyl(pc, .05, .05, .04, 10, C.greenLight, .18, .66, .665, { rx: L90 }); for (let i = 0; i < 6; i++) box(pc, .44, .022, .02, 0x9d9276, 0, .2 + i * .055, .66, { r: .004, s: 1 });
  box(pc, .2, .07, .012, C.blue, -.14, .66, .66, { r: .002 }); box(pc, .3, .035, .32, C.ink, .06, 1.455, .1, { ry: .3 }); box(pc, .3, .035, .32, C.garnet, .03, 1.49, .08, { ry: -.1 });
  const leds = [0, 1].map(i => { const m = new THREE.Mesh(new THREE.BoxGeometry(.035, .02, .02), new THREE.MeshBasicMaterial({ color: i ? 0xffa630 : 0x6dff9a, toneMapped: false })); m.position.set(-.06 + i * .08, .56, .665); pc.add(m); m.userData.live = true; return m; });
  // monitor. Local +z is the glass.
  const MR = L90 - .3, mon = grp(room, -2.78, DY, -1.62, MR);
  cyl(mon, .42, .5, .08, 12, C.beigeDark, 0, .05, -.08, { m: M.gloss }); cyl(mon, .2, .3, .14, 10, C.beige, 0, .14, -.08, { m: M.gloss });
  box(mon, 1.5, 1.26, .42, C.beige, 0, .84, .2, { m: M.gloss, r: .09, s: 3 });
  const tail = rb(1.28, 1.06, .8, .1, 2), tp = tail.attributes.position; for (let i = 0; i < tp.count; i++) if (tp.getZ(i) < 0) tp.setXY(i, tp.getX(i) * .72, tp.getY(i) * .72); tail.computeVertexNormals(); add(mon, tail, M.gloss, C.beigeDark, 0, .84, -.32);
  const fr = shape([[-.66, -.5], [.66, -.5], [.66, .56], [-.66, .56]]), fh = new THREE.Path(); fh.moveTo(-.55, -.37); fh.lineTo(-.55, .46); fh.lineTo(.55, .46); fh.lineTo(.55, -.37); fr.holes.push(fh); add(mon, ext(fr, .05, .02), M.gloss, C.key, 0, .84, .41);
  box(mon, 1.14, .87, .03, 0x15171a, 0, .885, .405, { r: .01 }); 
  for (let i = 0; i < 4; i++) cyl(mon, .022, .022, .03, 8, C.beigeDark, .16 + i * .075, .395, .49, { rx: L90 }); box(mon, .1, .05, .03, C.beigeDark, .56, .395, .48, { r: .01 }); box(mon, .22, .045, .012, C.ink, -.48, .395, .485, { r: .003 });
  for (let i = 0; i < 7; i++) box(mon, .8, .02, .04, 0x9d9276, 0, 1.47 - i * .001, .12 - i * .045, { r: .004, s: 1 });
  const screen = createScreen(opt.drafts);
  const sg = new THREE.PlaneGeometry(1.1, .83, 16, 12), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i) / .55, y = sp.getY(i) / .415; sp.setZ(i, .035 * (1 - (x * x + y * y) / 2)); }
  const glass = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false })); glass.position.set(0, .885, .428); glass.userData.live = true; mon.add(glass);
  // speakers
  for (const [x, z] of [[-3.05, -.62], [-3.2, -2.42]]) { const g = grp(room, x, DY, z, L90 - .3); box(g, .3, .52, .3, C.beige, 0, .27, 0, { m: M.gloss }); cyl(g, .1, .1, .03, 12, 0x4a463d, 0, .32, .15, { rx: L90 }); cyl(g, .045, .06, .03, 10, 0x1f1d1a, 0, .32, .165, { rx: L90 }); cyl(g, .035, .035, .03, 8, 0x4a463d, 0, .14, .15, { rx: L90 }); }

  // keyboard: every key is real and moves when the screen types
  const kb = grp(room, -1.98, DY + .02, -1.42, L90 - .12); box(kb, 1.36, .08, .5, C.beige, 0, .045, 0, { m: M.gloss, r: .03, rx: .07 });
  const ROWS = ['`1234567890-=\b', '\tqwertyuiop[]\\', "^asdfghjkl;'\n", '#zxcvbnm,./#'], keyAt = {}, kpos = [];
  ROWS.forEach((r, j) => { const w = 1.24 / r.length; [...r].forEach((k, i) => { keyAt[k] = kpos.length; kpos.push([-.62 + w * (i + .5), -.1 + j * .085, w - .014, /[\b\t\n^#\\]/.test(k) || (j === 0 && i === 0)]); }); });
  for (let i = 0; i < 12; i++) kpos.push([-.57 + i * .1 + (i / 4 | 0) * .012, -.195, .078, i % 8 > 3]);
  keyAt[' '] = kpos.length; kpos.push([0, .24, .56, 0]); [-.5, -.36, .36, .5].forEach(x => kpos.push([x, .24, .12, 1]));
  const keys = new THREE.InstancedMesh(paint(rb(1, 1, 1, .12, 1), 0xffffff), new THREE.MeshStandardMaterial({ roughness: .6, flatShading: true, vertexColors: true }), kpos.length); keys.userData.live = true; keys.rotation.x = .07; keys.receiveShadow = true; kb.add(keys);
  const km = new THREE.Matrix4(), kq = new THREE.Quaternion(), press = new Float32Array(kpos.length);
  const setKey = i => { const k = kpos[i]; km.compose(new THREE.Vector3(k[0], .1 - press[i] * .032, k[1]), kq, new THREE.Vector3(k[2], .05, .07)); keys.setMatrixAt(i, km); };
  kpos.forEach((k, i) => { setKey(i); keys.setColorAt(i, new THREE.Color(k[3] ? 0xb9ad8f : C.key)); });
  screen.onKey(ch => { const i = keyAt[ch.toLowerCase()]; if (i !== undefined) press[i] = 1; });
  box(room, .5, .02, .62, C.dado, -1.98, DY + .012, -2.42, { r: .008 }); const ms = grp(room, -2.0, DY + .02, -2.4, L90 - .2); box(ms, .19, .11, .28, C.beige, 0, .055, 0, { m: M.gloss, r: .05 }); box(ms, .008, .02, .12, 0x7d735c, 0, .108, .0, { r: .002, rx: 0 });
  tube(room, [[-2.12, DY + .05, -2.42], [-2.4, DY + .02, -2.5], [-2.55, DY + .02, -2.36], [-2.75, DY + .02, -2.44]], .012, C.beigeDark);

  /* --- on the desk: lamp, chai, notebook, manuscript, floppies --- */
  const lp = grp(room, -3.0, DY, .28); cyl(lp, .24, .27, .07, 12, C.red, 0, .035, 0, { m: M.gloss }); cyl(lp, .025, .025, .62, 6, C.yellow, -.07, .36, 0, { m: M.metal, rz: .24 }); ball(lp, .05, 1, C.red, -.145, .67, 0, { m: M.gloss }); cyl(lp, .025, .025, .62, 6, C.yellow, .08, .86, 0, { m: M.metal, rz: -.86 });
  const sh = grp(lp, .34, 1.02, 0); sh.rotation.z = .62; add(sh, new THREE.CylinderGeometry(.09, .27, .32, 10, 1, true), M.gloss, C.red); M.lampIn = std({ side: THREE.BackSide, roughness: .5, emissive: 0xffb45a, emissiveIntensity: .6 }); add(sh, new THREE.CylinderGeometry(.085, .265, .315, 10, 1, true), M.lampIn, 0xfff0cc); cyl(sh, .09, .09, .05, 10, C.red, 0, .17, 0, { m: M.gloss });
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xffe6ae, toneMapped: false }); const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(.085, 1), bulbM); bulb.position.y = -.06; bulb.userData.live = true; sh.add(bulb);
  const chai = grp(room, -1.86, DY, -.42); cyl(chai, .115, .075, .2, 9, 0xb85a30, 0, .1, 0); cyl(chai, .122, .115, .03, 9, 0xcf6f40, 0, .2, 0); cyl(chai, .1, .1, .01, 9, 0xb67a42, 0, .213, 0, { m: M.gloss });
  const nb = grp(room, -2.12, DY + .01, .16, L90 + .25); box(nb, .86, .035, .6, C.garnet, 0, .018, 0, { r: .012 }); for (const x of [-1, 1]) { const p = box(nb, .4, .05, .55, C.paper, x * .205, .055, 0, { r: .015, rz: x * -.05 }); } for (const x of [-1, 1]) { const m = pic(nb, .35, .48, T.page(50 + x, x < 0), x * .205, .0835, 0); m.rotation.set(-L90, x * -.05, 0); }
  cyl(nb, .015, .015, .4, 6, C.blue, .3, .11, .05, { rx: L90, rz: .5, m: M.gloss }); 
  for (let i = 0; i < 6; i++) box(room, .42, .018, .56, i % 2 ? C.paper : 0xeee2c6, -2.72, DY + .012 + i * .019, -.28 + (i % 3) * .012, { ry: L90 + .1 + (R() - .5) * .16, r: .004, s: 1 }); { const m = pic(room, .4, .54, T.page(8, true), -2.72, DY + .125, -.27); m.rotation.set(-L90, 0, L90 + .1); } ball(room, .1, 0, 0x7c8791, -2.8, DY + .19, -.36, { m: M.gloss });
  const floppy = (p, x, y, z, ry, c, rx = 0) => { const g = grp(p, x, y, z, ry); g.rotation.x = rx; box(g, .3, .025, .31, c, 0, .014, 0, { r: .01, s: 1 }); box(g, .16, .012, .1, C.steel, 0, .026, -.1, { m: M.metal, r: .003, s: 1 }); box(g, .035, .014, .07, c, .04, .028, -.1, { r: .003, s: 1 }); box(g, .22, .01, .14, C.paper, 0, .025, .07, { r: .003, s: 1 }); box(g, .16, .012, .012, c, 0, .026, .05, { r: .002, s: 1 }); box(g, .12, .012, .012, c, -.02, .026, .09, { r: .002, s: 1 }); };
  floppy(room, -1.92, DY, -2.98, .3, C.blue); floppy(room, -1.95, DY + .028, -3.0, -.25, C.red); floppy(room, -2.0, DY + .056, -2.97, .9, C.ink);
  // pencils
  const pt = grp(room, -3.25, DY, -.28); cyl(pt, .11, .1, .27, 8, C.blue, 0, .135, 0, { m: M.gloss }); [[C.yellow, .1, .2], [C.red, -.16, .05], [C.greenLight, .05, -.2], [C.orange, -.08, .2]].forEach(([c, a, b], i) => { cyl(pt, .014, .014, .4, 6, c, a * .3, .34, b * .3, { rx: b, rz: -a }); add(pt, new THREE.ConeGeometry(.014, .05, 6), M.matte, 0xf0cf9b, a * .3 + a * .22, .56, b * .3 + b * .22, b, 0, -a); });

  /* --- shelf over the desk --- */
  const SY = 3.36, SX = LW + .32; box(room, .62, .08, 2.75, 0, SX, SY, -1.02, { m: M.woodLight }); for (const z of [-2.1, .05]) box(room, .36, .3, .06, 0, SX - .1, SY - .17, z, { m: M.woodDark });
  // orange-core moon rocket on a stand
  const rk = grp(room, SX + .02, SY + .04, -1.98, .5, 1); cyl(rk, .2, .23, .07, 8, 0x3a3f49, 0, .035, 0); cyl(rk, .085, .085, .6, 10, C.orange, 0, .42, 0); cyl(rk, .06, .085, .09, 10, 0xffffff, 0, .765, 0); cyl(rk, .06, .06, .1, 10, 0xffffff, 0, .855, 0); add(rk, new THREE.ConeGeometry(.06, .1, 10), M.matte, 0xffffff, 0, .955, 0); cyl(rk, .008, .008, .14, 4, C.red, 0, 1.06, 0);
  for (const x of [-.13, .13]) { cyl(rk, .042, .042, .5, 8, 0xffffff, x, .36, 0); add(rk, new THREE.ConeGeometry(.042, .11, 8), M.matte, 0xffffff, x, .665, 0); cyl(rk, .043, .043, .04, 8, C.ink, x, .5, 0); cyl(rk, .03, .05, .06, 8, C.ink, x, .1, 0); } for (const x of [-.04, .04]) cyl(rk, .02, .036, .06, 6, C.steel, x, .1, 0, { m: M.metal });
  // Kolkata taxi
  const tx = grp(room, SX + .04, SY + .04, -1.3, L90 - .45, .95); box(tx, .62, .15, .3, C.yellow, 0, .14, 0, { m: M.gloss, r: .055 }); box(tx, .2, .06, .27, C.yellow, .2, .22, 0, { m: M.gloss, r: .03 }); const cab = rb(.33, .15, .27, .05, 2), cp = cab.attributes.position; for (let i = 0; i < cp.count; i++) if (cp.getY(i) > 0) cp.setX(i, cp.getX(i) * .72); cab.computeVertexNormals(); add(tx, cab, M.gloss, C.yellow, -.03, .275, 0);
  box(tx, .2, .075, .28, 0x23303c, -.03, .275, 0, { m: M.gloss, r: .01 }); box(tx, .29, .07, .2, 0x23303c, -.03, .27, 0, { m: M.gloss, r: .01 }); box(tx, .63, .03, .305, C.blue, 0, .145, 0, { r: .005 }); box(tx, .1, .045, .06, C.paper, -.03, .37, 0, { r: .01 }); for (const x of [-.18, .19]) for (const z of [-.14, .14]) { cyl(tx, .07, .07, .05, 10, 0x1b1b1d, x, .07, z, { rx: L90 }); cyl(tx, .032, .032, .056, 8, 0xd8dce0, x, .07, z, { rx: L90, m: M.metal }); } for (const z of [-.1, .1]) ball(tx, .026, 1, 0xfff6d8, .31, .17, z, { m: M.gloss }); box(tx, .03, .03, .3, 0xd8dce0, .315, .085, 0, { m: M.metal, r: .008 }); box(tx, .03, .03, .3, 0xd8dce0, -.315, .085, 0, { m: M.metal, r: .008 });
  const trophy = (p, x, y, z, k) => { const g = grp(p, x, y, z, .6, k); box(g, .22, .12, .22, 0x2b1a14, 0, .06, 0); box(g, .13, .05, .01, C.yellow, 0, .06, .112, { m: M.metal, r: .002 }); cyl(g, .025, .06, .14, 8, 0xf2bd3a, 0, .19, 0, { m: M.metal }); cyl(g, .15, .06, .22, 10, 0xf2bd3a, 0, .36, 0, { m: M.metal }); cyl(g, .162, .162, .025, 10, 0xffd968, 0, .475, 0, { m: M.metal }); for (const q of [-1, 1]) add(g, new THREE.TorusGeometry(.075, .015, 5, 10), M.metal, 0xf2bd3a, q * .15, .38, 0); };
  trophy(room, SX, SY + .04, -.76, 1); trophy(room, SX + .08, SY + .04, -.42, .7);
  // books
  const COL = [0x1f4a9c, 0xa8321f, 0x1f6b54, 0xe0a02a, 0x5d3a73, 0xf0e2c0, 0x2a2e3a, 0xd0632b, 0x3c8c95];
  const row = (p, x, y, z0, z1, d, hmax, named = []) => { let z = z0, i = 0; while (z < z1 - .05) { const w = Math.min(.07 + R() * .09, z1 - z), hh = hmax * (.72 + R() * .28), nm = named[i++]; const lean = !nm && R() < .08 ? .1 : 0;
      if (nm) { const bw = .13; if (z + bw > z1) break; box(p, d, hmax * .95, bw - .008, nm[1], x, y + hmax * .475, z + bw / 2, { r: .012, s: 1 }); pic(p, bw - .02, hmax * .9, T.spine(nm[0], hex(nm[1]), nm[2] || '#ffe9b8'), x + d / 2 + .003, y + hmax * .475, z + bw / 2, L90); z += bw; continue; }
      const c = pick(COL); box(p, d * (.86 + R() * .12), hh, w - .008, c, x, y + hh / 2, z + w / 2, { r: .01, s: 1, rx: lean }); if (R() < .6) box(p, d * .9, .02, w - .004, 0xf3d58a, x + .02, y + hh * .78, z + w / 2, { r: .002, s: 1 }); z += w; } };
  row(room, SX, SY + .04, -.18, .3, .4, .5);

  /* --- wall: poster, pinned pages --- */
  const frame = (p, w, h2, map, x, y, z, ry, m = M.woodDark) => { const g = grp(p, x, y, z, ry); box(g, w + .12, h2 + .12, .06, 0, 0, 0, 0, { m }); pic(g, w, h2, map, 0, 0, .034); return g; };
  pic(room, .86, 1.24, T.artemis(), LW + .015, 3.72, -3.02, L90); for (const [y, z] of [[4.3, -3.4], [4.3, -2.64]]) ball(room, .03, 0, C.red, LW + .03, y, z);
  frame(room, .78, .58, T.candles(), LW + .04, 2.86, .18, L90, M.woodLight);
  [[-.62, 2.82, .06, 21], [-.6, 2.16, -.05, 22], [.6, 2.24, .05, 23], [.86, 2.95, -.07, 24]].forEach(([z, y, r, sd], i) => { const m = pic(room, .4, .53, T.page(sd, i % 2 === 0), LW + .02 + i * .002, y, z, L90); m.rotation.set(0, L90, r, 'YXZ'); ball(room, .028, 0, pick([C.red, C.blue, C.yellow]), LW + .04, y + .22, z); });
  [[.92, 2.42, 0xffe26a], [1.0, 2.2, 0xff9d8a], [-.98, 3.08, 0x9fe0c8]].forEach(([z, y, c], i) => box(room, .008, .19, .19, c, LW + .01, y, z, { r: .003, s: 1, rx: .1 - i * .1 }));

  /* --- bookcase --- */
  const BZ = 2.02, bx = LW + .5, bc = grp(room, 0, 0, 0), BH = 2.3;
  for (const z of [1.14, 2.9]) box(bc, .94, BH, .08, 0, bx, BH / 2, z, { m: M.wood }); box(bc, .05, BH, 1.75, 0, LW + .07, BH / 2, BZ, { m: M.woodDark }); for (const y of [.1, .78, 1.5, BH]) box(bc, y === BH ? 1.04 : .92, .08, y === BH ? 1.94 : 1.72, 0, bx, y, BZ, { m: y === BH ? M.woodLight : M.wood });
  row(bc, bx + .06, 1.54, 1.2, 2.36, .62, .62, [['AUTOMATA', 0x1f4a9c], ['ETHICS', 0xa8321f], ['LINEAR ALGEBRA', 0x1f6b54], null, ['ALGORITHMS', 0x2a2e3a], null, ['C++', 0xe0a02a, '#2a1a08']].map(x => x || undefined));
  row(bc, bx + .06, .82, 1.78, 2.84, .62, .58, [undefined, ['MARKETS', 0x5d3a73], undefined, ['SWIFT', 0xd0632b], undefined, ['COLONIAL AMERICA', 0x6d3b20]]);
  for (let i = 0; i < 4; i++) { box(bc, .6, .1, .44, pick(COL), bx + .05, .87 + i * .105, 1.47, { ry: (R() - .5) * .25, r: .015 }); box(bc, .57, .07, .42, C.paper, bx + .075, .87 + i * .105, 1.47, { r: .005, s: 1 }); }
  // camera and globe in the gap, drawers below
  const gl = grp(bc, bx + .12, 1.54, 2.62, .4); cyl(gl, .12, .15, .05, 10, C.teakDark, 0, .03, 0); cyl(gl, .015, .015, .1, 5, C.yellow, 0, .1, 0, { m: M.metal }); ball(gl, .17, 2, 0x2f78b8, 0, .32, 0, { m: M.gloss }); [[.1, .4, .1], [-.04, .27, .15], [.14, .25, -.02], [0, .46, .05]].forEach(([x, y, z], i) => ball(gl, .07 - i * .008, 0, 0x5fae5a, x, y, z)); add(gl, new THREE.TorusGeometry(.205, .012, 5, 16, 4), M.metal, C.yellow, 0, .32, 0, 0, 0, -1.8);
  for (const z of [1.6, 2.44]) { box(bc, .08, .56, .8, 0, bx + .43, .44, z, { m: M.woodLight }); ball(bc, .045, 1, C.yellow, bx + .5, .44, z, { m: M.metal }); }
  // radio and table fan on top
  const rd = grp(room, bx + .08, BH + .04, 2.44, L90 - .25); box(rd, .86, .46, .28, 0xc6402b, 0, .24, 0, { m: M.gloss, r: .05 }); box(rd, .78, .36, .03, 0xf0e2c0, 0, .23, .14); cyl(rd, .14, .14, .03, 12, 0x3a3630, -.22, .23, .155, { rx: L90 }); cyl(rd, .06, .08, .03, 10, 0x777065, -.22, .23, .17, { rx: L90 }); box(rd, .36, .1, .02, 0x1e3b36, .16, .32, .16, { m: M.gloss, r: .005 }); box(rd, .01, .09, .02, C.red, .2, .32, .168, { r: .001, s: 1 }); for (const x of [.04, .16, .28]) cyl(rd, .038, .038, .05, 8, 0x3a3630, x, .16, .165, { rx: L90 }); cyl(rd, .008, .008, .75, 5, C.steel, .3, .78, -.08, { m: M.metal, rz: -.35 }); tube(rd, [[-.34, .44, 0], [-.3, .58, 0], [.3, .58, 0], [.34, .44, 0]], .018, 0x3a3630);
  const fn = grp(room, bx + .05, BH + .04, 1.5, L90 - .55); cyl(fn, .19, .22, .07, 10, C.greenLight, 0, .035, 0, { m: M.gloss }); cyl(fn, .035, .045, .34, 8, C.greenLight, 0, .2, 0, { m: M.gloss }); cyl(fn, .1, .08, .22, 10, C.greenLight, 0, .52, -.08, { rx: L90, m: M.gloss }); for (const r2 of [.12, .21, .31]) add(fn, new THREE.TorusGeometry(r2, r2 > .3 ? .014 : .006, 4, 18), M.metal, 0xd9dfe2, 0, .52, .1); for (let i = 0; i < 10; i++) box(fn, .006, .31, .006, 0xd9dfe2, Math.sin(i * .628) * .155, .52 + Math.cos(i * .628) * .155, .11, { rz: -i * .628, m: M.metal, r: .001, s: 1 });
  const blades = grp(fn, 0, .52, .05); blades.userData.live = true; for (let i = 0; i < 4; i++) { const b = add(blades, rb(.13, .24, .012, .005, 1), M.gloss, 0xf2ead2, Math.sin(i * L90) * .15, Math.cos(i * L90) * .15, 0, 0, .45, -i * L90, false); } cyl(blades, .045, .045, .05, 8, C.yellow, 0, 0, 0, { rx: L90, m: M.metal }).castShadow = false;
  // striped shirt on a hanger
  const jy = grp(room, LW + .05, 3.62, 2.02, L90); const js = shape([[-.36, -.58], [.36, -.58], [.36, .18], [.55, .02], [.68, .24], [.36, .56], [.14, .58], [0, .46, -.14, .58], [-.36, .56], [-.68, .24], [-.55, .02], [-.36, .18]]); const jg = ext(js, .05, .02), jp = jg.attributes.position, ju = jg.attributes.uv; for (let i = 0; i < jp.count; i++) ju.setXY(i, (jp.getX(i) + .62) / 1.24, (jp.getY(i) + .62) / 1.24); add(jy, jg, texMat(T.jersey()), 0xffffff); tube(jy, [[-.34, .52, .03], [0, .68, .03], [.34, .52, .03]], .016, C.teakLight, M.matte, 8); tube(jy, [[0, .68, .03], [0, .76, .03], [.05, .8, .03], [.06, .74, .03]], .01, C.steel, M.metal, 10); for (const x of [-1, 1]) box(jy, .24, .05, .09, C.yellow, x * .615, .13, .025, { rz: x * 1.02, r: .01 });

  /* --- bed --- */
  const bd = grp(room, 1.45, 0, -2.38); box(bd, 3.9, .24, 2.1, 0, 0, .42, 0, { m: M.wood }); for (const x of [-1.86, 1.86]) for (const z of [-.98, .98]) box(bd, .15, x < 0 ? 1.65 : 1.0, .15, 0, x, x < 0 ? .82 : .5, z, { m: M.woodDark }); for (const [x, h2] of [[-1.86, 1.35], [1.86, .72]]) { box(bd, .1, .12, 2.0, 0, x, h2 + .16, 0, { m: M.woodDark }); for (let i = 0; i < 7; i++) cyl(bd, .032, .032, h2 - .4, 6, 0xffffff, x, .4 + h2 / 2 - .06, -.78 + i * .26, { m: M.wood }); }
  for (const x of [-1.86, 1.86]) for (const z of [-.98, .98]) ball(bd, .1, 1, C.yellow, x, x < 0 ? 1.7 : 1.05, z, { m: M.metal });
  box(bd, 3.62, .36, 1.98, C.paper, 0, .7, 0, { r: .1, s: 3 });
  // blanket: a soft grid that sags over the front edge
  const bl = new THREE.PlaneGeometry(2.5, 2.6, 26, 26), bp = bl.attributes.position, rn = rng(6), bump = Array.from({ length: 9 }, () => [rn() * 2.5 - 1.25, rn() * 1.9 - 1, .2 + rn() * .25, .03 + rn() * .07]);
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), v = bp.getY(i); let z = -v + .22, y = .92; bump.forEach(b => y += b[3] * Math.exp(-((x - b[0]) ** 2 + (z - b[1]) ** 2) / b[2] ** 2 * 1.3)); if (x < -1.1) y += .05; if (z > 1.0) { const o = z - 1.0; y -= Math.max(0, o * 1.05) + (y - .92); z = 1.05 + Math.sin(x * 7) * .035 * o * 3; } bp.setXYZ(i, x + (z > 1 ? Math.sin(i) * .012 : 0), y, Math.max(z, -.98)); } bl.computeVertexNormals();
  add(bd, bl, texMat(T.kantha(), { side: THREE.DoubleSide, roughness: 1 }), 0xffffff, .54, 0, 0);
  for (const [x, z, c, ry] of [[-1.45, -.46, 0xf7ecd2, .06], [-1.42, .48, 0xf0a04a, -.1]]) { const p = new THREE.SphereGeometry(1, 10, 7), q = p.attributes.position; for (let i = 0; i < q.count; i++) { const f = a => Math.sign(a) * Math.pow(Math.abs(a), .55); q.setXYZ(i, f(q.getX(i)) * .3, q.getY(i) * .16, f(q.getZ(i)) * .42); } p.computeVertexNormals(); add(bd, p, M.matte, c, x, 1.02, z, 0, ry, .22); }
  // open book and handheld on the blanket
  const ob = grp(bd, -.25, 1.0, .42, .5); for (const x of [-1, 1]) { box(ob, .3, .05, .42, C.paper, x * .15, .03, 0, { rz: x * .12, r: .01 }); } box(ob, .62, .02, .45, C.greenLight, 0, -.01, 0, { r: .005 });
  const hh = grp(bd, .72, 1.02, .5, -.5); box(hh, .56, .06, .27, C.ink, 0, .02, 0, { r: .03 }); box(hh, .32, .012, .21, 0x7fd0c4, 0, .052, 0, { m: M.gloss, r: .004 }); box(hh, .1, .064, .27, 0x2fb5c0, -.235, .02, 0, { r: .03 }); box(hh, .1, .064, .27, 0xf0533f, .235, .02, 0, { r: .03 }); for (const x of [-.235, .235]) cyl(hh, .022, .022, .03, 8, C.ink, x, .06, x < 0 ? -.05 : .04);

  /* --- chair --- */
  const ch = grp(room, -.92, 0, .5, -L90 + .75), chx = M.woodDark; box(ch, .92, .1, .88, 0, 0, .92, 0, { m: M.wood }); box(ch, .8, .12, .76, C.garnet, 0, 1.0, .01, { r: .05, s: 3 });
  for (const [x, z] of [[-.38, .36], [.38, .36]]) cyl(ch, .05, .035, .9, 6, 0xffffff, x, .45, z, { m: chx }); for (const x of [-.38, .38]) box(ch, .085, 2.02, .085, 0, x, 1.02, -.4, { m: chx, rx: -.06 }); for (const y of [1.42, 1.65, 1.88]) box(ch, .74, .13, .05, 0, 0, y, -.44, { m: M.wood }); for (const x of [-.38, .38]) box(ch, .045, .045, .7, 0, x, .42, 0, { m: chx }); box(ch, .7, .045, .045, 0, 0, .5, .36, { m: chx });
  // hoodie over the back
  const hd = grp(ch, .06, 1.74, -.45); box(hd, .72, .5, .2, 0x2c6f8e, 0, 0, 0, { r: .08, s: 3 }); box(hd, .6, .5, .07, 0x2c6f8e, .02, -.42, -.09, { r: .03, rz: .04 }); box(hd, .17, .74, .12, 0x24607c, -.4, -.27, -.04, { r: .05, rz: -.08 }); box(hd, .17, .66, .12, 0x24607c, .42, -.24, -.02, { r: .05, rz: .1 });

  /* --- floor things --- */
  add(room, new THREE.CylinderGeometry(1.5, 1.52, .035, 28), M.matte, 0xf1dfb6, .85, .02, 1.0); const rg = add(room, new THREE.CircleGeometry(1.49, 28), texMat(T.rug(), { roughness: 1 }), 0xffffff, .85, .0405, 1.0, -L90, 0, .3, false);
  const crumple = (x, y, z, r2) => { const g = new THREE.IcosahedronGeometry(r2, 1), p = g.attributes.position, m = {}; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(); const f = m[k] ??= .72 + R() * .42; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); add(room, g, M.matte, C.paper, x, y, z, R(), R(), 0); };
  const bn = grp(room, -1.75, 0, 1.2); add(bn, new THREE.CylinderGeometry(.3, .22, .62, 12, 1, true), std({ side: THREE.DoubleSide, roughness: .6 }), 0x3c8c95, 0, .32, 0); add(bn, new THREE.TorusGeometry(.3, .022, 5, 14), M.gloss, 0x2d6f77, 0, .63, 0, L90); cyl(bn, .22, .22, .03, 12, 0x2d6f77, 0, .02, 0);
  [[-1.8, .58, 1.12, .13], [-1.65, .6, 1.3, .12], [-1.78, .66, 1.28, .11], [-1.2, .1, 1.55, .12], [-1.55, .1, 1.78, .1], [-.75, .13, 1.25, .1], [-2.15, .1, 1.72, .11], [.1, .14, 1.75, .11]].forEach(a => crumple(...a));
  // football
  const fb = grp(room, 1.95, .23, -.2); ball(fb, .23, 2, 0xfaf6ec, 0, 0, 0, { m: M.gloss }); const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position, seen = new Set(); for (let i = 0; i < ico.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(ico, i), k = v.toArray().map(a => a.toFixed(2)).join(); if (seen.has(k)) continue; seen.add(k); const m = cyl(fb, .078, .082, .02, 5, 0x1c1d24, v.x * .222, v.y * .222, v.z * .222); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); }
  // cricket bat and ball
  const bt = grp(room, -2.88, .02, 3.16); bt.rotation.set(-.12, .25, .1); box(bt, .3, 1.15, .1, 0xe6c388, 0, .6, 0, { r: .035 }); box(bt, .1, 1.0, .08, 0xd8b06f, 0, .62, .05, { r: .03 }); box(bt, .31, .2, .105, C.blue, 0, .92, 0, { r: .03 }); cyl(bt, .042, .042, .55, 8, C.garnet, 0, 1.42, 0); cyl(bt, .05, .05, .05, 8, C.ink, 0, 1.7, 0); ball(room, .095, 1, 0xb3201f, -2.42, .097, 3.2, { m: M.gloss }); add(room, new THREE.TorusGeometry(.095, .007, 4, 14), M.matte, 0xfaf0d8, -2.42, .097, 3.2, .5, .4);
  // dumbbells
  for (const [x, z, a, y] of [[2.42, 1.68, .5, .14], [2.72, 1.98, .95, .14]]) { const g = grp(room, x, y, z, a); cyl(g, .03, .03, .5, 8, C.steel, 0, 0, 0, { rz: L90, m: M.metal }); for (const k of [-1, 1]) { cyl(g, .14, .14, .09, 6, 0x25272d, k * .19, 0, 0, { rz: L90 }); cyl(g, .115, .115, .07, 6, 0x34373f, k * .265, 0, 0, { rz: L90 }); cyl(g, .05, .05, .02, 8, C.yellow, k * .305, 0, 0, { rz: L90 }); } }
  // running shoes
  for (const [x, z, a] of [[2.85, -.62, .25], [3.17, -.52, .05]]) { const g = grp(room, x, 0, z, a); box(g, .2, .07, .5, 0xffffff, 0, .04, 0, { r: .03 }); box(g, .19, .13, .3, C.orange, 0, .13, -.09, { r: .05 }); box(g, .18, .09, .22, C.orange, 0, .1, .13, { r: .04 }); box(g, .12, .1, .16, 0x26313d, 0, .18, -.12, { r: .03 }); for (let i = 0; i < 3; i++) box(g, .11, .014, .02, 0xffffff, 0, .165 - i * .014, .02 + i * .05, { r: .003, s: 1 }); box(g, .195, .04, .1, 0x2fb5c0, 0, .13, -.02, { r: .01 }); }
  // book stacks
  const stack = (x, z, n, a) => { let y = .004; for (let i = 0; i < n; i++) { const hh2 = .09 + R() * .06, w = .62 - i * .03, r2 = a + (R() - .5) * .5, g = grp(room, x, y, z, r2), c = COL[(i * 4 + n) % 9]; for (const q of [.008, hh2 - .008]) box(g, w, .018, .46, c, 0, q, 0, { r: .004, s: 1 }); box(g, .02, hh2, .46, c, -w / 2, hh2 / 2, 0, { r: .006, s: 1 }); box(g, w - .04, hh2 - .02, .43, C.paper, 0, hh2 / 2, 0, { r: .004, s: 1 }); y += hh2 + .004; } return y; };
  stack(-1.1, 2.85, 3, .3); const sy = stack(2.75, 2.85, 5, .5); { const g = grp(room, 2.75, sy, 2.85, -.3); cyl(g, .12, .1, .2, 10, 0xfbf4e2, 0, .1, 0, { m: M.gloss }); add(g, new THREE.TorusGeometry(.06, .017, 5, 10), M.gloss, 0xfbf4e2, .13, .1, 0); cyl(g, .1, .1, .01, 10, 0x4a2a18, 0, .195, 0); }
  floppy(room, .3, .004, 3.0, .6, C.blue); floppy(room, .72, .004, 3.2, -.4, C.ink); floppy(room, 1.55, .004, 2.95, 1.2, C.red); floppy(room, -.35, .004, 2.6, 2, C.greenLight);
  { const m = pic(room, .42, .56, T.page(91, true), 1.55, .055, 1.5); m.rotation.set(-L90, 0, .7); const k = pic(room, .42, .56, T.page(92), 1.2, .05, 1.75); k.rotation.set(-L90, 0, -.3); cyl(room, .016, .016, .42, 6, C.yellow, 1.75, .066, 1.85, { rx: L90, rz: .9 }); }
  // power strip and cables
  box(room, .16, .09, .8, 0xf3ecd9, -3.3, .05, -1.9, { r: .02 }); for (let i = 0; i < 3; i++) box(room, .1, .1, .12, C.ink, -3.3, .12, -2.12 + i * .22, { r: .02 }); tube(room, [[-3.3, .15, -2.1], [-2.9, .1, -2.3], [-3.1, .7, -2.6], [-3.45, 1.4, -2.7]], .02, C.ink); tube(room, [[-3.3, .15, -1.9], [-2.7, .04, -1.7], [-2.9, .5, -1.4], [-3.45, 1.45, -1.5]], .02, C.ink);

  /* --- string lights --- */
  const fairyM = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false }), fp = [];
  const strand = (a, b, n, sag) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, f = (t * 4) % 1; pts.push([a[0] + (b[0] - a[0]) * t, a[1] - Math.sin(f * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]); } tube(room, pts, .008, 0x2a3b33, M.matte, n * 3); pts.forEach((p, i) => i % 1 === 0 && fp.push([p[0], p[1] - .06, p[2]])); };
  strand([LW + .2, H - .14, 3.45], [LW + .2, H - .14, -3.4], 24, .22); strand([LW + .25, H - .14, -W + .2], [3.45, H - .14, -W + .2], 24, .22);
  const fairy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.045, 0), fairyM, fp.length); fp.forEach((p, i) => { fairy.setMatrixAt(i, km.makeTranslation(...p)); fairy.setColorAt(i, new THREE.Color([0xffe0a0, 0xffb070, 0xfff0c8][i % 3])); }); live.add(fairy);

  /* --- merge everything that never moves --- */
  room.updateMatrixWorld(true); const buckets = new Map(), gone = [];
  const isLive = o => { for (let p = o; p && p !== room; p = p.parent) if (p.userData.live) return true; return false; };
  room.traverse(o => { if (!o.isMesh || isLive(o)) return; let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(o.matrixWorld);
    if (o.matrixWorld.determinant() < 0) for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) { const t = a.array[(i + 1) * a.itemSize + c]; a.array[(i + 1) * a.itemSize + c] = a.array[(i + 2) * a.itemSize + c]; a.array[(i + 2) * a.itemSize + c] = t; }
    const id = o.material.uuid + o.castShadow; if (!buckets.has(id)) buckets.set(id, { m: o.material, s: o.castShadow, g: [] }); buckets.get(id).g.push(g); gone.push(o); });
  gone.forEach(o => { o.removeFromParent(); o.geometry.dispose(); });
  buckets.forEach(b => { const m = new THREE.Mesh(mergeGeometries(b.g), b.m); m.castShadow = b.s; m.receiveShadow = true; b.g.forEach(g => g.dispose()); scene.add(m); });

  /* --- moving bits: steam and drifting pages --- */
  const puffT = T.puff(), steam = Array.from({ length: 5 }, (_, i) => { const s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, transparent: true, depthWrite: false })); s2.userData.o = i / 5; live.add(s2); return s2; });
  const sheets = opt.floatingPages ? Array.from({ length: 6 }, (_, i) => { const g = new THREE.PlaneGeometry(.52, .68, 4, 4), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getY(k) * 4 + i) * .05 + p.getX(k) ** 2 * .3); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: T.page(60 + i, i % 2), side: THREE.DoubleSide, roughness: .9 })); live.add(m); return m; }) : [];
  const SH_POS = [[5.3, .2, -1.3], [4.6, 1.0, 2.2], [1.9, .3, 4.9], [-1.4, 1.5, 4.9], [-4.2, 3.1, 4.4], [4.3, 5.3, -2.9]];

  /* --- light --- */
  const hemi = new THREE.HemisphereLight(0xfff1dc, 0x8a4a3a, 1), key = new THREE.DirectionalLight(0xffe3bd, 1); key.position.set(5.5, 9.5, 7.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 2, far: 26 }); key.shadow.bias = -.0004; key.shadow.normalBias = .025; key.shadow.radius = 5;
  const sun = new THREE.SpotLight(0xa9b4ff, 1, 24, .3, .35, 0); sun.position.set(3.1, 7.7, -11.2); sun.target.position.set(.55, .8, -1.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.near = 4; sun.shadow.bias = -.0005; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
  const lampL = new THREE.PointLight(0xffa24a, 1, 5, 1.7); lampL.position.set(-2.45, DY + .78, .3); const lampW = new THREE.PointLight(0xffb060, 1, 9, 1.4); lampW.position.set(-1.6, 3.9, -1.5);
  const scrL = new THREE.PointLight(0xbfe6e0, 1, 4.5, 1.6); const gn = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), MR), gp = new THREE.Vector3(-2.78, DY + .885, -1.62).addScaledVector(gn, .45); scrL.position.copy(gp).addScaledVector(gn, .5);
  scene.add(hemi, key, sun, sun.target, lampL, lampW, scrL);
  const DAY = { hemi: .75, key: 2.35, sun: 9, lamp: 2.2, wide: 1.2, scr: 1.1, env: .32, view: 1, fairy: .9, lin: .8 }, NIGHT = { hemi: .3, key: .42, sun: 0, lamp: 9, wide: 7.5, scr: 5.5, env: .1, view: .22, fairy: 1.35, lin: 2.4 };
  const kd = new THREE.Color(0xffe3bd), kn = new THREE.Color(0x7f9cff), hd1 = new THREE.Color(0xfff1dc), hn = new THREE.Color(0x6f84d8), vn = new THREE.Color(.92, .94, 1), vd = new THREE.Color(1, 1, 1);
  let nightT = opt.night ? 1 : 0, nightV = nightT;
  const light = v => { const m = k => DAY[k] + (NIGHT[k] - DAY[k]) * v; hemi.intensity = m('hemi'); hemi.color.lerpColors(hd1, hn, v); key.intensity = m('key'); key.color.lerpColors(kd, kn, v); sun.intensity = m('sun'); lampL.intensity = m('lamp'); lampW.intensity = m('wide'); scrL.intensity = m('scr'); scene.environmentIntensity = m('env'); view.material.color.lerpColors(vd, vn, v); fairyM.color.setScalar(m('fairy')); M.lampIn.emissiveIntensity = m('lin'); };
  light(nightV);

  /* --- camera --- */
  const MID = new THREE.Vector3(0, 1.72, 0), YAW0 = Math.PI / 4, PIT0 = .52; let yaw = 0, pit = 0, yawT = 0, pitT = 0, px = 0, py = 0, zoomT = 0, zoomV = 0, aspect = 1;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Vector3(), Q2 = new THREE.Vector3();
  const ease = t => t * t * (3 - 2 * t);
  function place() {
    const y = YAW0 + yaw, p = PIT0 + pit, e = ease(zoomV), f0 = 20, f1 = 34;
    const half = Math.tan(f0 * Math.PI / 360), dist = Math.max(5.5 / half, 5.55 / (half * aspect));
    A.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(dist).add(MID);
    const h1 = Math.tan(f1 * Math.PI / 360), d1 = Math.max(.72 / h1, .86 / (h1 * aspect)); B.copy(gp).addScaledVector(gn, d1); B.y += .16 + py * .05; B.x += px * .05; B.z -= px * .05;
    camera.position.lerpVectors(A, B, e); Q.copy(MID); Q2.copy(gp); camera.fov = f0 + (f1 - f0) * e; camera.lookAt(Q.lerp(Q2, e)); camera.updateProjectionMatrix();
  }
  const resize = () => { const w = host.clientWidth || 1, h2 = host.clientHeight || 1; aspect = w / h2; camera.aspect = aspect; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, opt.maxPixelRatio)); renderer.setSize(w, h2, false); place(); if (!running) draw(); };

  /* --- pointer --- */
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), hitM = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.3)), hitL = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.4, .7)); hitM.position.set(-2.72, DY + .8, -1.6); hitM.rotation.y = MR; hitL.position.set(-2.85, DY + .65, .28); hitM.updateMatrixWorld(); hitL.updateMatrixWorld();
  const over = e => { const r = cv.getBoundingClientRect(); nd.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(nd, camera); const h2 = ray.intersectObjects([hitM, hitL], false)[0]; return h2 ? (h2.object === hitM ? 'screen' : 'lamp') : null; };
  let drag = null; const ev = [];
  const on = (el, n, f, o) => { el.addEventListener(n, f, o); ev.push(() => el.removeEventListener(n, f, o)); };
  on(cv, 'pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: yawT, pit: pitT, moved: false }; });
  on(window, 'pointermove', e => {
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true; if (drag.moved && !zoomT) { yawT = Math.max(-.62, Math.min(.62, drag.yaw - dx * .005)); if (e.pointerType === 'mouse') pitT = Math.max(-.3, Math.min(.4, drag.pit + dy * .004)); cv.style.cursor = 'grabbing'; } kick(); }
    else if (e.target === cv) { const r = cv.getBoundingClientRect(); px = (e.clientX - r.left) / r.width * 2 - 1; py = (e.clientY - r.top) / r.height * 2 - 1; cv.style.cursor = over(e) ? 'pointer' : 'grab'; }
  });
  on(window, 'pointerup', e => { if (!drag) return; const d = drag; drag = null; cv.style.cursor = 'grab'; if (d.moved || e.target !== cv) return; const h2 = over(e);
    if (h2 === 'lamp' && !zoomT) api.setNight(!nightT); else if (h2 === 'screen') { if (opt.zoomOnClick && !zoomT) api.zoomIn(); else opt.onOpen?.(); } else if (zoomT) api.zoomOut(); });
  on(window, 'pointercancel', () => drag = null); on(window, 'keydown', e => { if (e.key === 'Escape' && zoomT) api.zoomOut(); });

  /* --- loop --- */
  let raf = 0, running = false, visible = true, last = 0, time = 0, scrT = 0, dead = false;
  const near = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  function draw() { renderer.render(scene, camera); }
  function update(dt) {
    time += dt; const mv = calm ? 0 : 1; yaw = near(yaw, yawT + (zoomT ? 0 : (px * .05 + Math.sin(time * .25) * .035) * mv), 5, dt); pit = near(pit, pitT + (zoomT ? 0 : py * .025 * mv), 5, dt);
    zoomV = calm ? zoomT : zoomV + Math.sign(zoomT - zoomV) * Math.min(Math.abs(zoomT - zoomV), dt / 1.3); if (nightV !== nightT) { nightV = Math.abs(nightT - nightV) < .004 ? nightT : near(nightV, nightT, 4, dt); light(nightV); }
    if (!calm) { screen.step(dt); scrT += dt; if (scrT > 1 / 24) { scrT = 0; screen.paint(); scrL.color.setHex(screen.tint()); } blades.rotation.z -= dt * 9; leds[1].visible = Math.sin(time * 23) + Math.sin(time * 7.3) > .3; }
    let dirty = false; for (let i = 0; i < press.length; i++) if (press[i] > 0) { setKey(i); press[i] = press[i] < .04 ? 0 : press[i] * Math.exp(-14 * dt); if (!press[i]) setKey(i); dirty = true; } if (dirty) keys.instanceMatrix.needsUpdate = true;
    steam.forEach(s2 => { const k = (s2.userData.o + time * .16) % 1; s2.position.set(-1.86 + Math.sin(k * 6 + s2.userData.o * 9) * .05, DY + .26 + k * .62, -.42); s2.scale.setScalar(.1 + k * .22); s2.material.opacity = Math.sin(k * Math.PI) * .32; });
    sheets.forEach((m, i) => { const p = SH_POS[i], t = time * .5 + i * 1.7; m.position.set(p[0] + Math.sin(t) * .14, p[1] + Math.sin(t * 1.3) * .16, p[2] + Math.cos(t * .8) * .14); m.rotation.set(-.5 + Math.sin(t) * .25, .7 + Math.sin(t * .7) * .35, i * .9 + Math.sin(t * .6) * .3); });
    twinkles.forEach((m, i) => m.scale.setScalar(m.userData.s * (.55 + .45 * Math.sin(time * (1.2 + i % 5 * .35) + i * 2) * mv)));
    place();
  }
  function tick(now) { if (dead || !running) return; const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now; update(dt); draw(); raf = requestAnimationFrame(tick); }
  function kick() { if (dead) return; const want = visible && !document.hidden; if (want && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); } else if (!want && running) { running = false; cancelAnimationFrame(raf); } }
  const ro = new ResizeObserver(resize), io = new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }, { rootMargin: '80px' }); on(document, 'visibilitychange', kick);

  const api = {
    /** Move the camera up to the monitor. */ zoomIn() { zoomT = 1; host.dispatchEvent(new CustomEvent('roomzoom', { detail: true })); kick(); },
    /** Back to the whole room. */ zoomOut() { zoomT = 0; host.dispatchEvent(new CustomEvent('roomzoom', { detail: false })); kick(); },
    /** true = night with the lamp on, false = day. */ setNight(v) { nightT = v ? 1 : 0; host.dispatchEvent(new CustomEvent('roomnight', { detail: !!v })); kick(); },
    get isNight() { return !!nightT; }, get isZoomed() { return !!zoomT; },
    dispose() { dead = true; running = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); ev.forEach(f => f()); const ms2 = new Set(); scene.traverse(o => { o.geometry?.dispose(); if (o.material) ms2.add(o.material); if (o.isInstancedMesh) o.dispose(); }); ms2.forEach(m => { m.map?.dispose(); m.dispose(); }); key.dispose(); sun.dispose(); envRT.dispose(); envScene.dispose(); renderer.dispose(); cv.remove(); },
    /** For tests and stills: advance by dt seconds and draw one frame. */ step(dt) { running = false; cancelAnimationFrame(raf); update(dt); draw(); },
    renderer, camera,
  };
  if (calm) screen.still(); else screen.paint();
  update(.001); renderer.shadowMap.needsUpdate = true; resize(); ro.observe(host); io.observe(host); kick();
  return api;
}
