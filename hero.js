/* « La Feuille » — scène WebGL de l'accueil.
   Une feuille A4 flotte, réagit à la souris, et s'imprime en quadrichromie :
   chaque plaque (Cyan, Magenta, Jaune, Noir) passe tour à tour, en trame de demi-teintes,
   pour révéler un paysage des Cévennes au soleil rouge Clément. */
(() => {
'use strict';
// Import dynamique : fonctionne aussi quand on ouvre le site directement depuis le disque.
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
let THREE;

const host = document.querySelector('.hero__gl');
const hero = document.querySelector('.hero');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hudTxt = document.querySelector('[data-plate]');
const hudPlates = [...document.querySelectorAll('.hero__plates i')];

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

if (host && webglOK()) init().catch(() => hero.classList.add('no-webgl'));
else hero?.classList.add('no-webgl');

async function init() {
  THREE = await import(THREE_URL);
  const mobile = innerWidth < 860;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, host.clientWidth / host.clientHeight, 0.1, 50);
  camera.position.set(0, 0, 7.5);

  /* Texture des repères (traits de coupe, cibles, texte) dessinée en 2D :
     canal R = repères (toujours visibles), canal G = texte (imprimé avec la plaque noire). */
  try { await Promise.all([document.fonts.load('300 120px Fraunces'), document.fonts.load('italic 300 120px Fraunces'), document.fonts.load('400 30px "JetBrains Mono"')]); } catch (e) {}
  const W = 1024, H = 1448;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  // repères (rouge)
  g.strokeStyle = '#f00'; g.lineWidth = 2.2;
  const m = 46, L = 34;
  [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, sx, sy]) => {
    g.beginPath(); g.moveTo(x - sx * L, y); g.lineTo(x - sx * 6, y); g.moveTo(x, y - sy * L); g.lineTo(x, y - sy * 6); g.stroke();
  });
  const target = (x, y) => { g.beginPath(); g.arc(x, y, 13, 0, 6.283); g.moveTo(x - 22, y); g.lineTo(x + 22, y); g.moveTo(x, y - 22); g.lineTo(x, y + 22); g.stroke(); };
  target(W / 2, 22); target(22, H * 0.4); target(W - 22, H * 0.4);
  // texte (vert)
  g.fillStyle = '#0f0';
  g.font = 'italic 300 118px Fraunces, Georgia, serif';
  g.fillText('Cévennes', 82, H * 0.775);
  g.font = '400 25px "JetBrains Mono", monospace';
  g.fillText('IMPRIMERIE CLÉMENT — AVÈZE, GARD', 86, H * 0.815);
  g.fillText('BON À TIRER · QUADRICHROMIE · 1963', 86, H * 0.84);
  g.font = '400 19px "JetBrains Mono", monospace';
  g.fillText('C  M  J  N', W - 230, H * 0.84);
  const marks = new THREE.CanvasTexture(cv);
  marks.anisotropy = 4;

  const uniforms = {
    uTime: { value: 0 }, uProg: { value: reduce ? 4 : 0 }, uMouse: { value: new THREE.Vector2(.5, .5) },
    uHover: { value: 0 }, uBend: { value: 0 }, uMarks: { value: marks },
  };

  const geo = new THREE.PlaneGeometry(2.1, 2.97, mobile ? 40 : 90, mobile ? 56 : 128);
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: false,
    vertexShader: /* glsl */`
      uniform float uTime, uHover, uBend; uniform vec2 uMouse;
      varying vec2 vUv; varying vec3 vPos;
      void main() {
        vUv = uv; vec3 p = position;
        float w = sin(p.y * 1.3 + uTime * .7) * .05 + sin(p.x * 1.7 + uTime * .5 + p.y * .6) * .035;
        float d = distance(uv, uMouse);
        float bump = uHover * exp(-d * d * 14.) * .22;
        float corner = smoothstep(.72, 1., (uv.x + uv.y) * .5);
        p.z += w + bump + uBend * pow(uv.x - .5, 2.) * 2.2 + corner * corner * (.32 + .06 * sin(uTime * .9));
        p.x -= corner * corner * .05;
        vPos = p;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform float uProg, uTime; uniform sampler2D uMarks;
      varying vec2 vUv; varying vec3 vPos;
      const float ASP = 1.4142;

      // Densités C, M, J, N du « document » en un point de la feuille
      vec4 dens(vec2 u) {
        vec4 d = vec4(0.);
        // gamme de contrôle en pied de feuille
        if (u.y > .085 && u.y < .118 && u.x > .08 && u.x < .92) {
          float k = floor((u.x - .08) / .84 * 12.);
          if (k < 1.) d = vec4(1,0,0,0); else if (k < 2.) d = vec4(0,1,0,0); else if (k < 3.) d = vec4(0,0,1,0); else if (k < 4.) d = vec4(0,0,0,1);
          else if (k < 5.) d = vec4(.5,0,0,0); else if (k < 6.) d = vec4(0,.5,0,0); else if (k < 7.) d = vec4(0,0,.5,0); else if (k < 8.) d = vec4(0,0,0,.5);
          else if (k < 9.) d = vec4(1,1,0,0); else if (k < 10.) d = vec4(0,1,1,0); else if (k < 11.) d = vec4(1,0,1,0); else d = vec4(0,0,0,.25);
          return d;
        }
        if (u.x < .08 || u.x > .92 || u.y < .30 || u.y > .92) return d;
        vec2 q = (u - vec2(.08, .30)) / vec2(.84, .62);
        // ciel d'aube
        d = vec4(.04 + .22 * q.y, .26 * (1. - q.y), .5 * (1. - q.y) * (1. - q.y) + .04, 0.);
        // soleil rouge Clément
        if (length(q - vec2(.66, .50)) < .14) d = vec4(0., .95, .88, 0.);
        // crêtes des Cévennes, de la plus lointaine à la plus proche
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float h = .56 - fi * .12 + .07 * sin(q.x * (3. + fi) * 3.1 + fi * 1.7) + .035 * sin(q.x * (9. + fi * 2.) + fi * 4.) + .015 * sin(q.x * 23. + fi);
          if (q.y < h) d = vec4(.28 + .15 * fi, .06 + .05 * fi, .2 + .06 * fi, .04 + .21 * fi);
        }
        return clamp(d, 0., 1.);
      }

      mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

      float dotCov(vec2 u, float ang, int ch) {
        float freq = 78.;
        mat2 R = rot(ang);
        vec2 p = R * vec2(u.x, u.y * ASP) * freq;
        vec2 cell = floor(p) + .5;
        vec2 cu = (cell / freq) * R; // rotation inverse
        cu.y /= ASP;
        vec4 dd = dens(cu);
        float v = ch == 0 ? dd.x : ch == 1 ? dd.y : ch == 2 ? dd.z : dd.w;
        float r = sqrt(v) * .74;
        float dist = length(fract(p) - .5);
        float aa = length(fwidth(p)) * .55;
        return (1. - smoothstep(r - aa, r + aa, dist)) * smoothstep(.015, .06, v);
      }

      float wipe(float k, vec2 u) {
        float r = clamp(uProg - k, 0., 1.);
        return smoothstep(0., .1, r * 1.2 - u.x * 1.0 - (1. - u.y) * .08);
      }

      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

      void main() {
        vec2 u = vUv;
        vec3 col = vec3(.972, .962, .935);
        col -= hash(floor(u * 900.)) * .018; // fibres du papier
        if (gl_FrontFacing) {
          float c = dotCov(u, radians(15.), 0) * wipe(0., u);
          float m = dotCov(u, radians(75.), 1) * wipe(1., u);
          float y = dotCov(u, radians(0.), 2) * wipe(2., u);
          float k = dotCov(u, radians(45.), 3) * wipe(3., u);
          col *= mix(vec3(1.), vec3(0., .63, .87), c * .92);
          col *= mix(vec3(1.), vec3(.9, 0., .49), m * .92);
          col *= mix(vec3(1.), vec3(1., .9, 0.), y * .95);
          col *= mix(vec3(1.), vec3(.08, .075, .07), k);
          vec4 mk = texture2D(uMarks, u);
          col = mix(col, vec3(.07), mk.r * .9);
          col = mix(col, vec3(.07), mk.g * wipe(3., u));
        } else {
          col *= .9;
        }
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        if (n.z < 0.) n = -n;
        float l = dot(n, normalize(vec3(-.45, .55, 1.)));
        col *= .8 + .24 * l;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  // Assure la conversion sRGB du ShaderMaterial
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace(/}\s*$/, '#include <colorspace_fragment>\n}'); };

  const sheet = new THREE.Mesh(geo, mat);

  // Ombre portée douce
  const sh = document.createElement('canvas'); sh.width = sh.height = 128;
  const sg = sh.getContext('2d'); const grd = sg.createRadialGradient(64, 64, 10, 64, 64, 64);
  grd.addColorStop(0, 'rgba(40,30,20,.55)'); grd.addColorStop(1, 'rgba(40,30,20,0)');
  sg.fillStyle = grd; sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  shadow.position.set(.35, -.45, -.9);

  const group = new THREE.Group();
  group.add(shadow, sheet);
  scene.add(group);

  /* Mise en page responsive de la feuille */
  const base = { x: 0, y: 0, s: 1 };
  const layout = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    const vh = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const vw = vh * camera.aspect;
    if (camera.aspect > 1.05) { base.s = Math.min(1, vh * .74 / 2.97); base.x = vw * .24; base.y = vh * .04; }
    else { base.s = Math.min(vw * .5 / 2.1, vh * .29 / 2.97); base.x = vw * .16; base.y = vh * .29; }
  };
  layout();
  addEventListener('resize', layout);

  /* Interaction */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  let hoverT = 0;
  addEventListener('pointermove', (e) => {
    mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = -(e.clientY / innerHeight) * 2 + 1;
    const r = host.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(sheet)[0];
    if (hit) { uniforms.uMouse.value.lerp(hit.uv, .35); hoverT = 1; } else hoverT = 0;
  }, { passive: true });

  /* Progression d'impression + HUD */
  const names = ['Cyan', 'Magenta', 'Jaune', 'Noir'];
  let printStart = performance.now() + 500;
  const setHud = (p) => {
    const k = Math.min(3, Math.floor(p));
    hudPlates.forEach((el, i) => el.classList.toggle('on', p > i + .05));
    if (hudTxt) hudTxt.textContent = p >= 4 ? 'Bon à tirer ✓' : `Plaque ${k + 1}/4 — ${names[k]}`;
  };
  if (reduce) setHud(4);
  host.addEventListener('click', () => { if (uniforms.uProg.value >= 4) printStart = performance.now(); });

  /* Boucle — en pause hors écran */
  let visible = true, raf = 0;
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible && !raf) loop(); }).observe(hero);
  const clock = new THREE.Clock();
  function loop() {
    raf = 0;
    if (!visible || document.hidden) return;
    const t = clock.getElapsedTime();
    const sp = Math.min(1, Math.max(0, scrollY / (hero.offsetHeight * .9)));
    if (!reduce) {
      uniforms.uTime.value = t;
      const p = Math.min(4, Math.max(0, (performance.now() - printStart) / 900));
      if (Math.abs(p - uniforms.uProg.value) > .001) { uniforms.uProg.value = p; setHud(p); }
    }
    mouse.x += (mouse.tx - mouse.x) * .05; mouse.y += (mouse.ty - mouse.y) * .05;
    uniforms.uHover.value += (hoverT - uniforms.uHover.value) * .08;
    uniforms.uBend.value = sp * .9;
    group.position.set(base.x - sp * .4, base.y + sp * 1.4 + (reduce ? 0 : Math.sin(t * .6) * .05), 0);
    group.scale.setScalar(base.s * (1 - sp * .15));
    group.rotation.set(.12 + mouse.y * -.16 + sp * .7, -.38 + mouse.x * .3 - sp * .3, .07 + (reduce ? 0 : Math.sin(t * .4) * .015));
    renderer.render(scene, camera);
    if (!reduce) raf = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !raf) loop(); });
  if (reduce) addEventListener('scroll', () => requestAnimationFrame(loop), { passive: true });
  loop();
  requestAnimationFrame(() => host.classList.add('is-ready'));
}
})();
