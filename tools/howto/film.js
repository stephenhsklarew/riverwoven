/* Films the how-to-play video from the real game, one frame at a time.
 *   node tools/howto/film.js <work folder> [scene ...]
 * then: python3 tools/howto/cut.py <work folder> video/how-to-play.mp4
 * Needs Playwright with Chromium. The game's clock, timers and animations are
 * replaced by one that this script steps, so the film is smooth on any machine. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), work = path.resolve(process.argv[2] || 'howto-work'), only = process.argv.slice(3);
const FPS = 30, W = 1280, H = 800, RATIO = 1280 / 580;
const scenes = require('./scenes.js');

function shim() { // runs before the game: a clock we control, and repeatable luck
  let now = 1000, id = 1, frames = [], timers = [], s = 7; const seen = new WeakMap();
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  performance.now = () => now; Date.now = () => 1.7e12 + now;
  window.requestAnimationFrame = (f) => { frames.push([++id, f]); return id; };
  window.cancelAnimationFrame = (i) => { frames = frames.filter((x) => x[0] !== i); };
  window.setTimeout = (f, ms) => { timers.push([++id, now + (ms || 0), f]); return id; };
  window.clearTimeout = (i) => { timers = timers.filter((x) => x[0] !== i); };
  window.advance = (ms) => {
    now += ms;
    timers.filter((x) => x[1] <= now).forEach((x) => { timers = timers.filter((y) => y !== x); x[2](); });
    const f = frames; frames = []; f.forEach((x) => x[1](now));
    document.getAnimations().forEach((a) => { if (!seen.has(a)) { a.pause(); seen.set(a, now); } a.currentTime = now - seen.get(a); });
    document.querySelectorAll('svg').forEach((v) => { v.pauseAnimations(); v.setCurrentTime(now / 1000); });
  };
}
function tools() { // helpers inside the page
  const c = document.createElement('div'); c.id = 'ptr'; c.innerHTML = '<svg width="34" height="40" viewBox="0 0 17 20"><path d="M1 1v15l4-3.6L7.6 19l2.8-1.2L7.8 11.6H13z" fill="#fff" stroke="#0b1410" stroke-width="1.3"/></svg><i></i>';
  document.body.appendChild(c);
  const st = document.createElement('style'); st.textContent = '#ptr{position:fixed;left:0;top:0;z-index:999;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}#ptr i{position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;border:4px solid #d8b24a;opacity:0}*{scroll-behavior:auto!important}'; document.head.appendChild(st);
  window.D = window.simRiverDebug; window.G = D.G; G.coach = 0;
  window.rect = (sel) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
  window.press = (sel) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: e.matches('g') ? 0 : 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); };
  window.go = (id) => press('g.node[data-node="' + id + '"]');
  window.years = (n) => { for (let i = 0; i < n * 4; i++) D.tick(); };
  window.buy = (node, type, dam) => { const r = SimRiver.act(G.st, SimRiverKlamath, { type, node, dam, timing: 'winter' }); return r.ok; };
  window.calls = []; window.T = 0; ['river', 'work', 'endWork', 'result', 'event'].forEach((k) => { D.sound[k] = function () { calls.push([T, k, [].slice.call(arguments)]); }; });
  document.querySelectorAll('.toast').forEach((x) => x.remove());
}
const ease = (k) => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
function frameFor(r, pad) { // the widest view of a target that has the film's shape and stays on the page
  let w = Math.max(r[2] + pad * 2, (r[3] + pad * 2) * RATIO); w = Math.min(w, W, H * RATIO); const h = w / RATIO;
  return [Math.max(0, Math.min(W - w, r[0] + r[2] / 2 - w / 2)), Math.max(0, Math.min(H - h, r[1] + r[3] / 2 - h / 2)), w, h];
}
async function film(browser, s) {
  const dir = path.join(work, s.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const c = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 }), p = await c.newPage(); p.on('pageerror', (e) => { console.error(s.id, e.message); process.exitCode = 1; });
  await p.addInitScript(shim); await p.goto('file://' + path.join(root, 'index.html')); await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => { document.querySelector('.btns [data-close]').click(); }); await p.evaluate(tools);
  if (s.setup) await p.evaluate(typeof s.setup === 'string' ? s.setup : '(' + s.setup + ')()');
  await p.evaluate(() => { document.activeElement.blur(); for (let i = 0; i < 60; i++) advance(33); calls.length = 0; });
  const target = async (t) => t === 'page' ? [0, 0, W, W / RATIO] : frameFor(await p.evaluate((q) => rect(q), t), 14);
  const plan = s.steps.slice(), n = Math.round(s.secs * FPS); let cam = await target(s.from || 'page'), a = cam, b = cam, ct = -9, cd = 1, ptr = s.ptr || [900, 700], pa = ptr, pb = ptr, pt = -9, click = -9;
  const shots = []; const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const t = i / FPS;
    while (plan.length && plan[0][0] <= t + 1e-6) {
      const [, what, arg, len] = plan.shift();
      if (what === 'look') { a = cam; b = await target(arg); ct = t; cd = len || 0.9; }
      if (what === 'point') { pa = ptr; const r = await p.evaluate((q) => rect(q), arg); pb = [r[0] + r[2] * 0.55, r[1] + r[3] * 0.55]; pt = t; }
      if (what === 'press') { click = t; await p.evaluate((x) => { T = x[1]; press(x[0]); }, [arg, t]); }
      if (what === 'run') await p.evaluate(([f, x]) => { T = x; (0, eval)('(' + f + ')()'); }, [arg.toString(), t]);
    }
    cam = mix(a, b, ease((t - ct) / cd)); ptr = mix(pa, pb, ease((t - pt) / 0.7));
    await p.evaluate(([x, y, k, tt, show]) => { T = tt; const e = document.getElementById('ptr'); e.style.display = show ? '' : 'none'; e.style.transform = 'translate(' + x + 'px,' + y + 'px)'; const o = e.lastChild; o.style.opacity = k >= 0 && k < 1 ? 1 - k : 0; o.style.transform = 'scale(' + (0.4 + k) + ')'; advance(1000 / 30); }, [ptr[0], ptr[1], (t - click) / 0.5, t, s.pointer !== false]);
    await p.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92, clip: { x: cam[0], y: cam[1], width: cam[2], height: cam[3] } });
  }
  fs.writeFileSync(path.join(dir, 'sound.json'), JSON.stringify(await p.evaluate(() => calls)));
  console.log(s.id, n, 'frames', ((Date.now() - t0) / n).toFixed(0), 'ms each'); await c.close();
}
/* The game's own sounds, played at the moments they happened in the film. */
async function sound(browser) {
  let at = 0; const ev = []; scenes.forEach((s) => { JSON.parse(fs.readFileSync(path.join(work, s.id, 'sound.json'))).forEach((c) => ev.push([c[0] + at, c[1], c[2]])); at += s.secs; });
  const p = await browser.newPage(); await p.goto('about:blank');
  await p.evaluate((len) => { const O = window.OfflineAudioContext; window.AudioContext = function () { const c = new O(2, len * 44100, 44100); c.resume0 = c.resume.bind(c); c.resume = () => Promise.resolve(); window.off = c; return c; }; }, at);
  await p.addScriptTag({ path: path.join(root, 'js', 'sound.js') });
  const b64 = await p.evaluate(async (ev) => {
    const N = RiverWovenSound.create(); N.wake(); const q = 128 / 44100, by = new Map();
    ev.forEach((e) => { const k = Math.max(1, Math.round(e[0] / q)); by.set(k, (by.get(k) || []).concat([e])); });
    by.forEach((list, k) => off.suspend(k * q).then(() => { list.forEach((e) => N[e[1]].apply(null, e[2])); off.resume0(); }));
    const buf = await off.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), out = new Int16Array(L.length * 2);
    for (let i = 0; i < L.length; i++) { out[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    let s = ''; const u = new Uint8Array(out.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s);
  }, ev);
  fs.writeFileSync(path.join(work, 'sound.raw'), Buffer.from(b64, 'base64')); console.log('sound', at, 's'); await p.close();
}
(async () => {
  fs.mkdirSync(work, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  if (only[0] === 'sound') await sound(b); else for (const s of scenes.filter((x) => !only.length || only.includes(x.id))) await film(b, s);
  await b.close();
})();
