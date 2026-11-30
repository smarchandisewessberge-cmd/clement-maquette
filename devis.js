/* Formulaire de devis en 3 étapes.
   Sans serveur : la demande est mise en forme puis ouverte dans la messagerie (mailto).
   À brancher plus tard sur un envoi serveur (PHP, Formspree, etc.) : remplacer sendRequest(). */
(() => {
  const form = document.getElementById('devis-form');
  if (!form) return;
  const steps = [...form.querySelectorAll('[data-step]')];
  const bars = [...form.querySelectorAll('.form__steps span')];
  const prev = form.querySelector('[data-prev]');
  const next = form.querySelector('[data-next]');
  const submit = form.querySelector('[data-submit]');
  const err = form.querySelector('.form__err');
  let cur = 1;

  const show = (n) => {
    cur = n;
    steps.forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
    bars.forEach((b, i) => b.classList.toggle('on', i < Math.min(n, 3)));
    prev.hidden = n === 1 || n === 4;
    next.hidden = n >= 3;
    submit.hidden = n !== 3;
    err.textContent = '';
    const target = steps.find((s) => Number(s.dataset.step) === n);
    (target.querySelector('legend') ? target.querySelector('input, select, textarea') : target)?.focus({ preventScroll: true });
    const top = form.getBoundingClientRect().top + scrollY - 110;
    if (scrollY > top) (window.__lenis ? window.__lenis.scrollTo(top) : scrollTo({ top }));
  };

  const valid = () => {
    if (cur === 1 && !form.querySelector('[name="produit"]:checked')) { err.textContent = 'Choisissez au moins un type de produit.'; return false; }
    if (cur === 3) {
      const bad = [...steps[2].querySelectorAll('[required]')].find((i) => !i.checkValidity());
      if (bad) { err.textContent = bad.type === 'email' ? 'Indiquez une adresse e-mail valide.' : 'Indiquez votre nom.'; bad.focus(); return false; }
    }
    return true;
  };

  next.addEventListener('click', () => { if (valid()) show(cur + 1); });
  prev.addEventListener('click', () => show(cur - 1));
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && cur < 3) { e.preventDefault(); next.click(); }
  });

  const sendRequest = (data) => {
    const v = (k) => (data.get(k) || '—').toString().trim() || '—';
    const body = [
      'Bonjour,', '', "Je souhaite recevoir un devis pour l'impression suivante :", '',
      `Produit(s) : ${data.getAll('produit').join(', ') || '—'}`,
      `Quantité : ${v('quantite')}`, `Format : ${v('format')}`, `Date souhaitée : ${v('delai')}`,
      `Fichiers : ${v('fichiers')}`, `Détails : ${v('details')}`, '',
      `${v('nom')}${data.get('societe') ? ' — ' + data.get('societe') : ''}`, `E-mail : ${v('email')}`, `Téléphone : ${v('tel')}`,
    ].join('\n');
    const subject = `Demande de devis — ${data.getAll('produit').join(', ')}`;
    location.href = `mailto:devis@clementimprimeurs.fr?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!valid()) return;
    sendRequest(new FormData(form));
    show(4);
  });
})();
