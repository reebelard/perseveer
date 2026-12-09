/**
 * Character select: one continuous dark stage, six characters, one camera on a rail.
 * Arriving at a character: key light swings on, rim light lands last, the character lifts its head.
 * Dark pillars between stations wipe across the frame as the camera passes.
 * Hold to choose (3 s): camera pushes in, light and particles build, a riser climbs. Release early and it falls back.
 */
import '../world/compat';
import * as THREE from 'three';
import { reduced } from '../motion';
import { Handheld } from '../world/handheld';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { createPipeline, renderPrefs, PRESETS } from '../world/render';
import { buildEnv, type Env } from '../world/envs';
import { loadCharacter, L, type Character, type CharacterId } from '../world/characters';

export interface Station { id: CharacterId; colour: string; note: number; motion: [number, number, number] /* vy, drift, size */ }
const SP = 4.4;

export function createSelect(canvas: HTMLCanvasElement, stations: Station[], start = 0) {
  const reduce = reduced();
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = L(0x050504); scene.fog = new THREE.FogExp2(L(0x050504).getHex(), 0.07);
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  const fade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, k: { value: 0 }, flash: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform float k;uniform vec3 flash;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);float v=1.-smoothstep(.35,1.05,length(vUv-.5)*1.25);gl_FragColor=vec4((c.rgb*v+flash)*k,1.);}' });
  const pipe = createPipeline(R, scene, cam, { bloom: [0.6, 0.5, 0.62], extra: [fade] }), bloom = pipe.bloom;
  const pxU = { value: pipe.pixelRatio };
  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; pipe.resize(w, h); cam.aspect = w / h; cam.fov = w < h ? 52 : 34; cam.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  scene.add(new THREE.HemisphereLight(L(0x2a2622), L(0x050404), 0.25));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), new THREE.MeshStandardMaterial({ color: L(0x0e0d0c), roughness: 0.82, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // pillars between stations, close to the camera: they pass in front during a move
  const pillarMat = new THREE.MeshStandardMaterial({ color: L(0x060505), roughness: 0.9 });
  for (let i = -1; i < stations.length; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 9, 0.55), pillarMat); p.position.set(i * SP + SP / 2, 4.5, 2.4); scene.add(p);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), pillarMat); back.position.set(i * SP + SP / 2, 4.5, -3.2); scene.add(back);
  }

  type St = { def: Station; x: number; env: Env | null; fogCol: THREE.Color; ch: Character | null; key: THREE.SpotLight; rim: THREE.SpotLight; fill: THREE.PointLight; ring: THREE.Mesh; pts: THREE.ShaderMaterial; k: number; r: number };
  const S: St[] = stations.map((def, i) => {
    const x = i * SP, col = L(def.colour);
    const key = new THREE.SpotLight(L(0xffe6cc).lerp(col, 0.25), 0, 14, 0.36, 0.6, 1.4); key.position.set(x - 2.2, 4.6, 3.4); key.castShadow = true; key.shadow.mapSize.set(PRESETS[renderPrefs.preset].shadow, PRESETS[renderPrefs.preset].shadow); key.shadow.bias = -0.0005;
    const rim = new THREE.SpotLight(col, 0, 12, 0.5, 0.5, 1.2); rim.position.set(x + 1.3, 3.8, -2.8);
    const tgt = new THREE.Object3D(); tgt.position.set(x, 1.2, 0); scene.add(tgt, key, rim); key.target = tgt; rim.target = tgt;
    const fill = new THREE.PointLight(col, 0, 6, 2); fill.position.set(x + 1.6, 0.6, 1.6); scene.add(fill);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.82, 96), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.01, 0); scene.add(ring);
    // particles: [vy, drift, size]
    const n = 260, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), a = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) { p[j * 3] = x + (Math.random() - 0.5) * 4.2; p[j * 3 + 1] = Math.random() * 6; p[j * 3 + 2] = (Math.random() - 0.5) * 3.4; a[j * 3] = 0.5 + Math.random(); a[j * 3 + 1] = Math.random() * 6.28; a[j * 3 + 2] = 0.5 + Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aux', new THREE.BufferAttribute(a, 3));
    const [vy, drift, size] = def.motion;
    const pts = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, b: { value: 0 }, col: { value: col.clone().lerp(L(0xffffff), 0.25) }, px: pxU },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aux;uniform float t;uniform float px;varying float f;void main(){vec3 q=position;q.y=mod(q.y+t*${vy.toFixed(2)}*aux.x,6.);q.x+=sin(t*.6+aux.y+q.y)*${drift.toFixed(2)};f=smoothstep(0.,.6,q.y)*(1.-smoothstep(4.5,6.,q.y));vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=aux.z*px*${size.toFixed(1)}/-mv.z;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: 'uniform vec3 col;uniform float b;varying float f;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(col*(1.+b),a*f*b);}' });
    const P = new THREE.Points(g, pts); P.frustumCulled = false; scene.add(P);
    // each character stands in a small set from its own world (the phoenix keeps the dark stage of ash)
    const env = def.id === 'phoenix' ? null : buildEnv(def.id, true);
    if (env) { env.group.position.set(x, 0.006 + (i % 2) * 0.004, -0.4); env.group.scale.set(0.5, 1, 0.75); env.group.visible = false; scene.add(env.group); }
    const fogCol = env ? env.palette.fog.clone().multiplyScalar(0.55) : L(0x0a0605);
    return { def, x, env, fogCol, ch: null, key, rim, fill, ring, pts, k: 0, r: 0 };
  });
  let disposed = false;
  const fogNow = new THREE.Color();
  let loadedN = 0; const onLoad: ((n: number) => void)[] = [];
  const order = S.map((_, i) => i).sort((a, b) => Math.abs(a - start) - Math.abs(b - start));
  // nearest characters first, two at a time
  const queue = [...order];
  const worker = async () => {
    while (queue.length) {
      const i = queue.shift()!;
      try {
        const ch = await loadCharacter(S[i].def.id);
        if (disposed) { ch.dispose(); return; }
        ch.root.scale.setScalar(1.22); ch.root.position.set(S[i].x, 0, 0); scene.add(ch.root); S[i].ch = ch;
        try { pipe.prepare(); } catch (e) { console.warn('prepare', e); } // compile and upload now, not when the camera first reaches it
      } catch { /* a missing model leaves an empty, lit station */ }
      loadedN++; onLoad.forEach((f) => f(loadedN));
    }
  };
  void worker(); void worker();

  /* ---------- sound: a pad per station crossfaded by camera position; riser on hold; impact on choose ---------- */
  let ac: AudioContext | null = null, master: GainNode | null = null;
  const pads: { g: GainNode }[] = []; let riser: { o: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
  function audio() {
    if (ac) { if (ac.state === 'suspended') void ac.resume(); return; }
    ac = new AudioContext(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    master.gain.setTargetAtTime(0.32, ac.currentTime, 1.2);
    const verb = ac.createConvolver(); const len = ac.sampleRate * 3, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.5; verb.connect(wet).connect(master);
    S.forEach((s) => {
      const g = ac!.createGain(); g.gain.value = 0; const lp = ac!.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.8;
      [1, 1.5, 2.003].forEach((m, k) => { const o = ac!.createOscillator(); o.type = k ? 'triangle' : 'sawtooth'; o.frequency.value = s.def.note * m; o.detune.value = (k - 1) * 7; const og = ac!.createGain(); og.gain.value = k ? 0.12 : 0.08; o.connect(og).connect(lp); o.start(); });
      const lfo = ac!.createOscillator(); lfo.frequency.value = 0.08 + Math.random() * 0.05; const lg = ac!.createGain(); lg.gain.value = 180; lfo.connect(lg).connect(lp.frequency); lfo.start();
      lp.connect(g); g.connect(master!); g.connect(verb); pads.push({ g });
    });
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 110; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6; f.frequency.value = 300;
    const g = ac.createGain(); g.gain.value = 0; o.connect(f).connect(g); g.connect(master); g.connect(verb); o.start(); riser = { o, g, f };
  }
  function impact() {
    if (!ac || !master) return; const t = ac.currentTime;
    const o = ac.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(38, t + 1.2);
    const g = ac.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.8); o.connect(g).connect(master); o.start(t); o.stop(t + 2);
    const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const ns = ac.createBufferSource(); ns.buffer = nb; const nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 2400; const ng = ac.createGain(); ng.gain.value = 0.35;
    ns.connect(nf).connect(ng).connect(master); ns.start(t);
  }

  /* ---------- camera rail and state ---------- */
  let index = start, camX = S[start].x, vel = 0, hold = 0, holdV = 0, chosen = -1, chosenT = 0, intro = reduce ? 1 : 0, time = 0, raf = 0, last = performance.now();
  const arrive: ((i: number) => void)[] = [];
  function goTo(i: number) { const n = Math.max(0, Math.min(S.length - 1, i)); if (n === index || chosen >= 0) return; index = n; hold = 0; arrive.forEach((f) => f(n)); audio(); }
  const look = new THREE.Vector3();
  const hand = new Handheld(2), handOff = new THREE.Vector3();
  function frame(now: number) {
    if (!pipe.shouldRender(now)) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt;
    intro = Math.min(1, intro + dt / 2.6);
    const tx = S[index].x, k = 46, c = 2 * Math.sqrt(k);
    if (reduce) { camX = tx; vel = 0; } else { const n = Math.ceil(dt / 0.008), h = dt / n; for (let j = 0; j < n; j++) { vel += (k * (tx - camX) - c * vel) * h; camX += vel * h; } }
    holdV += ((chosen >= 0 ? 1 : hold) - holdV) * Math.min(1, dt * (hold > holdV ? 6 : 3));
    if (chosen >= 0) chosenT = Math.min(1, chosenT + dt / 1.6);
    const ie = 1 - Math.pow(1 - intro, 3);
    S.forEach((s, i) => {
      const near = 1 - Math.min(1, Math.abs(camX - s.x) / (SP * 0.5));
      const want = i === index && near > 0.55 ? 1 : 0;
      s.k += (want - s.k) * Math.min(1, dt * (want ? 2.6 : 3.4));
      const rimWant = want && s.k > 0.55 ? 1 : 0;
      s.r += (rimWant - s.r) * Math.min(1, dt * (rimWant ? 1.8 : 3.4));
      const h = i === index ? holdV : 0, ch = i === chosen ? chosenT : 0;
      // only stations near the camera redraw their shadow map; far ones are dark anyway
      s.key.shadow.autoUpdate = Math.abs(s.x - camX) < SP * 1.35 && s.k > 0.002;
      s.key.intensity = 7.5 * s.k * (1 + h * 0.8 + ch * 0.6) * ie; s.rim.intensity = 10 * s.r * (1 + h * 0.6 + ch) * ie; s.fill.intensity = 0.9 * s.k * ie;
      (s.ring.material as THREE.MeshBasicMaterial).opacity = (0.08 * s.k + 0.5 * h + 0.6 * ch * (1 - ch)) * ie;
      if (ch) s.ring.scale.setScalar(1 + ch * 6);
      (s.pts as THREE.ShaderMaterial).visible = Math.abs(s.x - camX) < SP * 1.35;
      s.pts.uniforms.t.value = time * (1 + h * 2.2 + ch * 3); s.pts.uniforms.b.value = (0.12 + 0.55 * s.k + 0.9 * h + 1.4 * ch) * ie;
      const visible = Math.abs(s.x - camX) < SP * 1.35;
      if (s.env) { s.env.group.visible = Math.abs(s.x - camX) < SP * 0.95; if (s.env.group.visible) s.env.update(time, { B: 0, M: 0, H: 0, beat: 0, day: s.k }); }
      if (s.ch) s.ch.root.visible = visible;
      if (s.ch && visible) {
        s.ch.pose({ time: time + i * 1.7, dark: 1 - s.k, rise: h, open: ch, headUp: s.k * 0.85 + h * 0.15, wings: s.def.id === 'phoenix' ? 0.08 * s.k + 0.35 * h + ch : 0, reduce });
        s.ch.glow(s.k * 0.6 + h * 1.4 + ch * 3);
        s.ch.root.rotation.y = (i === index ? -0.25 + 0.25 * Math.max(h, ch) : 0.2 * Math.sign(s.x - camX));
      }
      if (pads[i] && ac) pads[i].g.gain.setTargetAtTime(0.5 * Math.pow(near, 2) * (1 + h), ac.currentTime, 0.15);
    });
    if (riser && ac) { riser.g.gain.setTargetAtTime(0.16 * hold, ac.currentTime, 0.08); riser.o.frequency.setTargetAtTime(110 * Math.pow(2, hold * 2), ac.currentTime, 0.1); riser.f.frequency.setTargetAtTime(300 + 2400 * hold, ac.currentTime, 0.1); }
    // camera: establishing wide on open, then the rail; push in on hold; settle on the chosen
    const push = Math.max(holdV, chosenT * 0.8), pe = push * push * (3 - 2 * push);
    const zBase = 5.6 + (1 - ie) * 4.5, yBase = 1.5 + (1 - ie) * 1.6;
    // the air changes colour with the world the camera is passing through
    { const f = camX / SP, i0 = Math.max(0, Math.min(S.length - 1, Math.floor(f))), i1 = Math.min(S.length - 1, i0 + 1), w = Math.min(1, Math.max(0, f - i0));
      fogNow.copy(S[i0].fogCol).lerp(S[i1].fogCol, w).multiplyScalar(ie); (scene.fog as THREE.FogExp2).color.copy(fogNow); (scene.background as THREE.Color).copy(fogNow); }
    hand.step(dt, time, reduce ? 0 : 0.07 * renderPrefs.hand, handOff, 0.5);
    cam.position.set(camX + handOff.x, yBase + pe * 0.12 + handOff.y, zBase - pe * 2.6 + handOff.z * 0.5);
    look.set(camX + vel * 0.04, 1.22 + pe * 0.48, 0); cam.lookAt(look); if (hand.roll) cam.rotateZ(hand.roll * Math.PI / 180);
    cam.fov = (cam.aspect < 1 ? 52 : 34) - pe * 4; cam.updateProjectionMatrix();
    bloom.strength = 0.55 + push * 0.5 + chosenT * 0.6;
    fade.uniforms.k.value = ie;
    const fl = chosen >= 0 ? Math.max(0, 1 - Math.abs(chosenT - 0.18) / 0.18) * 0.22 : 0;
    const fc = L(S[index].def.colour); fade.uniforms.flash.value.set(fc.r * fl, fc.g * fl, fc.b * fl);
    pxU.value = pipe.pixelRatio; pipe.render(now, look); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    get index() { return index; },
    isLoaded(i: number) { return !!S[i]?.ch; },
    next() { goTo(index + 1); }, prev() { goTo(index - 1); }, goTo,
    setHold(h: number) { if (chosen < 0) { hold = h; if (h > 0) audio(); } },
    choose() { if (chosen >= 0) return; chosen = index; hold = 1; audio(); impact(); },
    onArrive(f: (i: number) => void) { arrive.push(f); },
    onLoad(f: (n: number) => void) { onLoad.push(f); f(loadedN); },
    unlockAudio: audio,
    dispose() {
      disposed = true; cancelAnimationFrame(raf); removeEventListener('resize', resize);
      if (ac && master) { master.gain.setTargetAtTime(0, ac.currentTime, 0.3); const a = ac; setTimeout(() => a.close(), 1500); }
      S.forEach((s) => { s.ch?.dispose(); s.env?.dispose(); }); pipe.dispose(); R.dispose(); R.forceContextLoss();
    }
  };
}
export type Select = ReturnType<typeof createSelect>;
