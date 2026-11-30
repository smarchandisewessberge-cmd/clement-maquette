/* Imprimerie Clément — interactions globales
   Lenis (défilement), GSAP/ScrollTrigger (scènes), IntersectionObserver (apparitions). */
(() => {
  'use strict';
  const doc = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const isDesk = () => innerWidth > 860;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) {} },
  };

  /* ---------- Transition de page (sortie de l'écran de chargement) ---------- */
  const pt = $('.pt');
  const reveal = () => {
    if (!doc.classList.contains('pt-enter')) return;
    store.del('pt');
    requestAnimationFrame(() => {
      pt.classList.add('is-leaving');
      doc.classList.remove('pt-enter');
      setTimeout(() => pt.classList.remove('is-leaving'), 950);
    });
  };
  addEventListener('pageshow', (e) => {
    if (e.persisted) { pt.classList.remove('is-entering', 'is-leaving'); doc.classList.remove('pt-enter'); }
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/(\.html|\/)$/.test(url.pathname)) return;
    if (url.pathname === location.pathname && url.hash) return; // ancre interne
    e.preventDefault();
    if (reduce) { location.href = url.href; return; }
    const label = a.textContent.trim().replace(/^\d+/, '').trim();
    const l = $('[data-pt-label]', pt); if (l && label) l.textContent = label.slice(0, 40);
    store.set('pt', '1');
    pt.classList.add('is-entering');
    setTimeout(() => { location.href = url.href; }, 720);
  });

  /* ---------- Découpage en mots ---------- */
  $$('[data-split]').forEach((el) => {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(' '); return; }
            const w = document.createElement('span'); w.className = 'w';
            const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
            w.append(inner); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      });
    };
    walk(el);
  });

  /* ---------- Manifeste : un span par mot ---------- */
  $$('[data-manifesto]').forEach((el) => {
    el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="hl">${w}</span>`).join(' ');
  });

  /* ---------- Apparitions ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      io.unobserve(en.target);
      const t = en.target; setTimeout(() => t.style.setProperty('--d', '0ms'), 1500);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  $$('[data-reveal], [data-split], .tl__item, [data-odo]').forEach((el) => io.observe(el));

  /* ---------- Odomètres ---------- */
  $$('[data-odo]').forEach((el) => {
    const target = el.dataset.odo;
    el.textContent = '';
    el.classList.add('odo');
    el.setAttribute('aria-label', target);
    [...target].forEach((ch, idx) => {
      const col = document.createElement('span');
      col.className = 'odo__col'; col.style.setProperty('--i', idx);
      col.setAttribute('aria-hidden', 'true');
      if (/\d/.test(ch)) {
        for (let r = 0; r < 2; r++) for (let d = 0; d <= 9; d++) { const s = document.createElement('span'); s.textContent = d; col.append(s); }
        col.dataset.to = 10 + Number(ch);
      } else { const s = document.createElement('span'); s.textContent = ch; col.append(s); col.dataset.to = 0; }
      el.append(col);
    });
    const go = () => $$('.odo__col', el).forEach((c) => { c.style.transform = `translateY(-${c.dataset.to}em)`; });
    if (reduce) go();
    else new IntersectionObserver((en, o) => { if (en[0].isIntersecting) { go(); o.disconnect(); } }, { threshold: .4 }).observe(el);
  });

  /* ---------- Trames de demi-teintes (visuels de services) ---------- */
  const INK = { c: [0, 160, 223], m: [229, 0, 126], y: [255, 214, 0], k: [18, 17, 16], r: [190, 20, 34], g: [46, 69, 54] };
  $$('[data-halftone]').forEach((cv) => {
    const ctx = cv.getContext('2d');
    const inks = cv.dataset.halftone.split(',');
    const mode = cv.dataset.shape || 'wave';
    let t = reduce ? 1 : 0, raf = 0, start = 0;
    const draw = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w) return;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'multiply';
      inks.forEach((ink, n) => {
        const cell = 11, ang = [15, 75, 0, 45][n % 4] * Math.PI / 180;
        const [r, g, b] = INK[ink]; ctx.fillStyle = `rgb(${r},${g},${b})`;
        const cos = Math.cos(ang), sin = Math.sin(ang), R = Math.hypot(w, h);
        for (let i = -R; i < R; i += cell) for (let j = -R; j < R; j += cell) {
          const x = w / 2 + i * cos - j * sin, y = h / 2 + i * sin + j * cos;
          if (x < -cell || y < -cell || x > w + cell || y > h + cell) continue;
          const u = x / w, v = y / h;
          let d;
          if (mode === 'sun') d = Math.max(0, 1 - Math.hypot(u - .7, (v - .5) * h / w * 1.3) * 2.2) + (n ? 0 : .15 * (1 - v));
          else if (mode === 'ridge') { const ridge = .45 + .12 * Math.sin(u * 7 + n * 2) + .05 * Math.sin(u * 19 + n); d = v > ridge ? .35 + .35 * (v - ridge) / (1 - ridge) + n * .1 : .06; }
          else if (mode === 'diag') d = Math.max(0, Math.min(1, (u + v) * .6 - .1 + n * .08));
          else d = .5 + .45 * Math.sin(u * 6 + v * 3 + n * 1.3) * Math.cos(v * 4 - n);
          d = Math.max(0, Math.min(1, d)) * (n ? .75 : 1);
          const rad = Math.sqrt(d) * cell * .55 * Math.min(1, Math.max(0, t * 1.4 - u * .4));
          if (rad < .3) continue;
          ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
        }
      });
    };
    const anim = (ts) => { if (!start) start = ts; t = Math.min(1, (ts - start) / 1600); draw(); if (t < 1) raf = requestAnimationFrame(anim); };
    new IntersectionObserver((en, o) => {
      if (!en[0].isIntersecting) return; o.disconnect();
      if (reduce) draw(); else raf = requestAnimationFrame(anim);
    }, { threshold: .3 }).observe(cv);
    addEventListener('resize', () => { if (t >= 1) draw(); });
  });

  /* ---------- Vidéo (façade légère, YouTube chargé au clic) ---------- */
  $$('[data-video]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${btn.dataset.video}?autoplay=1&rel=0`;
      f.title = btn.getAttribute('aria-label') || 'Vidéo';
      f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
      btn.replaceWith(f);
    });
  });

  /* ---------- Index collant (savoir-faire) ---------- */
  const idx = $$('.sf-index a');
  if (idx.length) {
    const map = new Map(idx.map((a) => [a.getAttribute('href').slice(1), a]));
    const sio = new IntersectionObserver((en) => en.forEach((e) => {
      if (e.isIntersecting) { idx.forEach((a) => a.classList.remove('is-active')); map.get(e.target.id)?.classList.add('is-active'); }
    }), { rootMargin: '-35% 0px -60% 0px' });
    $$('.svc').forEach((s) => sio.observe(s));
  }

  /* ---------- Menu ---------- */
  const burger = $('.burger'), menu = $('#menu');
  let lenis = null;
  const setMenu = (open) => {
    doc.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    if (open) { menu.hidden = false; lenis?.stop(); document.body.style.overflow = 'hidden'; }
    else { lenis?.start(); document.body.style.overflow = ''; setTimeout(() => { if (!doc.classList.contains('menu-open')) menu.hidden = true; }, 800); }
  };
  burger?.addEventListener('click', () => setMenu(!doc.classList.contains('menu-open')));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && doc.classList.contains('menu-open')) { setMenu(false); burger.focus(); } });

  /* ---------- En-tête ---------- */
  const hd = $('[data-hd]');
  let lastY = 0;
  const onScroll = (y) => {
    hd.classList.toggle('is-scrolled', y > 20);
    if (!doc.classList.contains('menu-open')) hd.classList.toggle('is-hidden', y > 400 && y > lastY + 2);
    if (y < lastY - 2) hd.classList.remove('is-hidden');
    lastY = y;
  };

  /* ---------- Curseur ---------- */
  if (fine && !reduce) {
    doc.classList.add('has-cursor');
    const cur = $('.cursor'), lab = $('.cursor__label');
    let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
    addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
    const tick = () => { cx += (x - cx) * .22; cy += (y - cy) * .22; cur.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(tick); };
    tick();
    document.addEventListener('pointerover', (e) => {
      const t = e.target.closest('a, button, input, select, textarea, label, [data-cursor]');
      const labelEl = e.target.closest('[data-cursor]');
      cur.classList.toggle('is-hover', !!t && !labelEl);
      cur.classList.toggle('has-label', !!labelEl);
      if (labelEl) lab.textContent = labelEl.dataset.cursor;
      cur.classList.toggle('on-dark', !!e.target.closest('.dark, .process, .ft, .menu, .eco, .eco-hero, .cta'));
    });
  }

  /* ---------- Boutons magnétiques & cartes inclinables ---------- */
  if (fine && !reduce) {
    $$('.magnet').forEach((m) => {
      m.addEventListener('pointermove', (e) => {
        const r = m.getBoundingClientRect();
        m.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .3}px, ${(e.clientY - r.top - r.height / 2) * .3}px)`;
      });
      m.addEventListener('pointerleave', () => { m.style.transition = 'transform .7s cubic-bezier(.2,.7,.1,1)'; m.style.transform = ''; setTimeout(() => (m.style.transition = ''), 700); });
    });
    $$('.shot').forEach((s) => {
      const c = $('.shot__card', s);
      s.addEventListener('pointermove', (e) => {
        const r = s.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        c.style.transform = `rotateY(${(px - .5) * 14}deg) rotateX(${(.5 - py) * 14}deg) translateZ(10px)`;
        c.style.setProperty('--gx', px * 100 + '%'); c.style.setProperty('--gy', py * 100 + '%');
      });
      s.addEventListener('pointerleave', () => { c.style.transform = ''; });
    });
  }

  /* ---------- Défilement fluide + scènes GSAP (après chargement des librairies) ---------- */
  addEventListener('DOMContentLoaded', () => {
    reveal();
    const hasGsap = window.gsap && window.ScrollTrigger;
    if (window.Lenis && !reduce) {
      lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 1 });
      window.__lenis = lenis;
      lenis.on('scroll', ({ scroll }) => { onScroll(scroll); hasGsap && ScrollTrigger.update(); });
      if (hasGsap) { gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
      else { const r = (t) => { lenis.raf(t); requestAnimationFrame(r); }; requestAnimationFrame(r); }
      $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
        const id = a.getAttribute('href'); const t = id.length > 1 && $(id);
        if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: -90 }); }
      }));
    } else addEventListener('scroll', () => onScroll(scrollY), { passive: true });
    $$('[data-top]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); lenis ? lenis.scrollTo(0) : scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); }));

    if (!hasGsap || reduce) {
      $$('.manifesto__txt .hl').forEach((w) => w.classList.add('is-lit'));
      return;
    }
    gsap.registerPlugin(ScrollTrigger);

    // Parallaxe des images
    $$('.frame img').forEach((img) => {
      gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    $$('[data-speed]').forEach((el) => {
      gsap.to(el, { y: () => (1 - parseFloat(el.dataset.speed)) * 200, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    // Manifeste : les mots s'encrent au fil du défilement
    const words = $$('.manifesto__txt .hl');
    if (words.length) {
      ScrollTrigger.create({
        trigger: '.manifesto__txt', start: 'top 80%', end: 'bottom 45%', scrub: true,
        onUpdate: (s) => { const n = Math.round(s.progress * words.length); words.forEach((w, i) => w.classList.toggle('is-lit', i < n)); },
      });
    }

    // Frise : la ligne se trace
    const tline = $('.tl-line');
    if (tline) gsap.fromTo(tline, { '--p': 0 }, { '--p': 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 75%', end: 'bottom 55%', scrub: true } });

    // Parcours de production : défilement horizontal épinglé
    const mm = gsap.matchMedia();
    mm.add('(min-width: 861px)', () => {
      const track = $('.process__track');
      if (!track) return;
      const dist = () => track.scrollWidth - innerWidth + 40;
      const tw = gsap.to(track, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: {
          trigger: '.process', start: 'top top', end: () => '+=' + dist(), pin: '.process__pin', scrub: 1, invalidateOnRefresh: true,
          onUpdate: (s) => {
            $('.process__bar')?.style.setProperty('--p', s.progress.toFixed(3));
            $$('.roller').forEach((r, i) => r.style.setProperty('--rot', (s.progress * 720 * (i ? -1 : 1)) + 'deg'));
          },
        },
      });
      return () => tw.kill();
    });

    // Mot géant du pied de page
    const word = $('.ft__word');
    if (word) gsap.fromTo(word, { yPercent: 30, letterSpacing: '0em' }, { yPercent: 0, letterSpacing: '-0.05em', ease: 'none', scrollTrigger: { trigger: word, start: 'top bottom', end: 'bottom bottom', scrub: true } });

    addEventListener('load', () => ScrollTrigger.refresh());
  });
})();
