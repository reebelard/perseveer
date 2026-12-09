/**
 * Shared rendering for every 3D scene: clean edges, steady frame rate.
 *
 * - Edges: the scene renders into a 4x multisampled target (WebGL2), so the post chain keeps the
 *   antialiasing that a plain EffectComposer throws away. Alpha-cut cards (feathers) use alpha to
 *   coverage. Textures get anisotropic filtering. Without WebGL2 an FXAA pass is used instead.
 * - Sharpness: render resolution follows the screen's pixel density, up to 2x.
 * - Steadiness: a governor watches real frame times and steps the resolution down (or back up)
 *   so the frame rate holds at the display's refresh. Shaders and textures are prepared before a
 *   scene is shown, so nothing compiles mid-animation.
 * - Optional motion blur on camera moves only (the UI is HTML on top, so text is never blurred).
 */
import './compat';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import * as PassMod from 'three/examples/jsm/postprocessing/Pass.js';
const { Pass } = PassMod;
type Pass = PassMod.Pass;
// FullScreenQuad is exported by r128's Pass.js; its type declaration nests it, so reach it directly
const FullScreenQuad = (PassMod as unknown as { FullScreenQuad: new (m: THREE.Material) => { material: THREE.Material; render(r: THREE.WebGLRenderer): void; dispose(): void } }).FullScreenQuad;
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GammaCorrectionShader } from 'three/examples/jsm/shaders/GammaCorrectionShader.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;

export type Preset = 'ultra' | 'high' | 'balanced' | 'battery';
/** What each quality preset allows. The governor then moves resolution within it to hold the frame rate. */
export const PRESETS: Record<Preset, { dpr: number; msaa: number; shadow: number; particles: number; fps: number; label: string }> = {
  ultra: { dpr: 2, msaa: 4, shadow: 2048, particles: 1, fps: 0, label: 'Ultra' },
  high: { dpr: 1.5, msaa: 4, shadow: 1024, particles: 1, fps: 0, label: 'High' },
  balanced: { dpr: 1.25, msaa: 2, shadow: 1024, particles: 0.7, fps: 0, label: 'Balanced' },
  battery: { dpr: 1, msaa: 0, shadow: 512, particles: 0.5, fps: 30, label: 'Battery' }
};
/** The device's own pick: a phone starts balanced, a laptop high (ultra on dense, large screens). */
export function autoPreset(): Preset {
  if (isPhone()) return 'balanced';
  return devicePixelRatio >= 1.5 && screen.width * devicePixelRatio >= 2500 ? 'ultra' : 'high';
}
/** Settings shared by every scene; the app sets them from the user's settings. */
export const renderPrefs = { motionBlur: !isPhone(), reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, preset: autoPreset() as Preset, shake: 0.35, hand: 0.5 };

class MSAARenderPass extends Pass {
  rt: THREE.WebGLRenderTarget; quad = new FullScreenQuad(new THREE.ShaderMaterial(CopyShader));
  constructor(public scene: THREE.Scene, public cam: THREE.Camera, samples: number) {
    super();
    // 8-bit, as on r128: the scenes and their bloom were tuned on it
    this.rt = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, samples }); this.needsSwap = false;
  }
  setSize(w: number, h: number) { this.rt.setSize(w, h); }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    void write;
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    (this.quad.material as THREE.ShaderMaterial).uniforms.tDiffuse.value = this.rt.texture;
    r.setRenderTarget(this.renderToScreen ? null : read); this.quad.render(r);
  }
  dispose() { this.rt.dispose(); this.quad.dispose(); }
}

/* camera motion blur: reprojects each pixel through the previous frame's camera at the focus depth */
const BlurShader = {
  uniforms: { tDiffuse: { value: null }, invVP: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() }, zNdc: { value: 0.9 }, amt: { value: 0.5 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform mat4 invVP;uniform mat4 prevVP;uniform float zNdc;uniform float amt;varying vec2 vUv;
    void main(){vec4 w=invVP*vec4(vUv*2.-1.,zNdc,1.);w/=w.w;vec4 p=prevVP*w;vec2 pv=p.xy/p.w*.5+.5;vec2 v=(vUv-pv)*amt;
    float l=length(v);if(l>.035)v*=.035/l;vec4 c=vec4(0.);for(int i=0;i<8;i++){c+=texture2D(tDiffuse,vUv+v*(float(i)/7.-.5));}gl_FragColor=c/8.;}`
};

/** Rolling frame stats for the performance overlay (shared by whichever scene is drawing). */
export const frameStats = {
  times: [] as number[], last: 0,
  push(now: number) { if (this.last) { this.times.push(now - this.last); if (this.times.length > 120) this.times.shift(); } this.last = now; },
  read() { const t = [...this.times].sort((a, b) => a - b); if (!t.length) return null; const avg = this.times.reduce((a, b) => a + b, 0) / this.times.length; return { fps: 1000 / avg, avg, p95: t[Math.floor(t.length * 0.95)], worst: t[t.length - 1] }; }
};

export interface PipelineOptions { bloom: [number, number, number]; extra?: Pass[] }

export function createPipeline(R: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, opts: PipelineOptions) {
  const gl2 = R.capabilities.isWebGL2;
  const P = PRESETS[renderPrefs.preset];
  const aniso = Math.min(8, R.capabilities.getMaxAnisotropy());
  const prepped = new WeakSet<THREE.Texture>();
  R.outputColorSpace = THREE.LinearSRGBColorSpace; // the chain ends in its own gamma pass, as on r128
  const composer = new EffectComposer(R, new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType }));
  const base = new MSAARenderPass(scene, cam, gl2 ? P.msaa : 0);
  composer.addPass(base);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), ...opts.bloom); composer.addPass(bloom);
  opts.extra?.forEach((p) => composer.addPass(p));
  const blur = new ShaderPass(BlurShader); blur.enabled = false; composer.addPass(blur);
  composer.addPass(new ShaderPass(GammaCorrectionShader));
  const fxaa = gl2 && P.msaa ? null : new ShaderPass(FXAAShader); if (fxaa) composer.addPass(fxaa);

  /* resolution tiers, highest first; the governor moves between them */
  const top = Math.min(devicePixelRatio || 1, P.dpr);
  const tiers = [top, 1.5, 1.25, 1, 0.85].filter((t, i, a) => t <= top && a.indexOf(t) === i);
  let tier = isPhone() ? Math.max(0, tiers.findIndex((t) => t <= 1.5)) : 0;
  let w = 1, h = 1;
  function apply() {
    const pr = tiers[tier]; R.setPixelRatio(pr); R.setSize(w, h, false);
    composer.setPixelRatio(pr); composer.setSize(w, h);
    bloom.resolution.set(w * pr / 2, h * pr / 2);
    if (fxaa) fxaa.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
  }
  function resize(cw: number, ch: number) { w = Math.max(1, cw); h = Math.max(1, ch); apply(); }

  /* governor: average frame time per window against the display's own interval */
  let refresh = 1000 / 60, win: number[] = [], lastT = 0, holdUntil = 0, ceiling = 0, droppedAt = -1e9;
  function govern(now: number) {
    if (lastT) win.push(now - lastT); lastT = now;
    if (win.length < 60) return;
    const s = [...win].sort((a, b) => a - b); win = [];
    const med = s[s.length >> 1], p90 = s[Math.floor(s.length * 0.9)];
    refresh = Math.min(refresh, Math.max(4, s[Math.floor(s.length * 0.1)]));  // fastest steady interval = the display
    if (now < holdUntil) return;
    if ((med > refresh * 1.18 || p90 > refresh * 1.6) && tier < tiers.length - 1) {
      tier++; apply(); holdUntil = now + 2500; droppedAt = now;
    } else if (med < refresh * 1.04 && p90 < refresh * 1.2 && tier > ceiling) {
      if (now - droppedAt < 12000) { ceiling = tier; return; } // it just struggled at the tier above: stay here
      tier--; apply(); holdUntil = now + 4000;
    }
  }

  let lastDraw = 0;
  const stats = frameStats;

  /* motion blur bookkeeping */
  const vp = new THREE.Matrix4(), prevVP = new THREE.Matrix4(), _v = new THREE.Vector3(), _p = new THREE.Vector3();
  let havePrev = false;
  function updateBlur(focus: THREE.Vector3) {
    cam.updateMatrixWorld(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const on = renderPrefs.motionBlur && !renderPrefs.reduce && havePrev;
    if (on) {
      _v.copy(focus).applyMatrix4(vp); const z = _v.z;
      // how far the focus point and a screen corner moved since last frame
      _p.copy(focus).applyMatrix4(prevVP); let m = Math.hypot(_v.x - _p.x, _v.y - _p.y);
      const inv = blur.uniforms.invVP.value as THREE.Matrix4; inv.copy(vp).invert();
      _p.set(0.9, 0.9, z).applyMatrix4(inv).applyMatrix4(prevVP); m = Math.max(m, Math.hypot(0.9 - _p.x, 0.9 - _p.y));
      blur.enabled = m > 0.0012; // still camera: the pass costs nothing
      blur.uniforms.zNdc.value = z; (blur.uniforms.prevVP.value as THREE.Matrix4).copy(prevVP);
    } else blur.enabled = false;
    prevVP.copy(vp); havePrev = true;
  }

  return {
    composer, bloom, resize,
    get pixelRatio() { return tiers[tier]; },
    /** Prepare everything the GPU needs before the scene is shown. */
    prepare() {
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material; if (!m) return;
        (Array.isArray(m) ? m : [m]).forEach((mat) => {
          const sm = mat as THREE.MeshStandardMaterial;
          if (sm.alphaTest > 0 && gl2) sm.alphaToCoverage = true;
          for (const k of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'] as const) {
            const t = sm[k] as THREE.Texture | null | undefined;
            if (t && !prepped.has(t)) { prepped.add(t); t.anisotropy = aniso; t.needsUpdate = true; R.initTexture(t); }
          }
        });
      });
      R.compile(scene, cam);
    },
    /** false when this frame should be skipped (the battery preset holds 30 fps) */
    shouldRender(now: number) { if (!P.fps) return true; if (now - lastDraw < 1000 / P.fps - 4) return false; lastDraw = now; return true; },
    render(now: number, focus: THREE.Vector3) { govern(now); updateBlur(focus); composer.render(); stats.push(now); },
    preset: P,
    dispose() { base.dispose(); composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); }
  };
}
export type Pipeline = ReturnType<typeof createPipeline>;
