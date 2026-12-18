// AI workflow directory: hub filters and the "email me this one-pager" box. The pages work without it.
(() => {
  const cards = [...document.querySelectorAll('.dir-browse .dir-card')];
  if (cards.length) {
    const state = { ind: 'all', kind: 'all' };
    const count = document.querySelector('[data-dir-count]'), empty = document.querySelector('[data-dir-empty]');
    const apply = () => {
      let shown = 0;
      for (const c of cards) {
        const ok = (state.ind === 'all' || c.dataset.ind.split(' ').includes(state.ind)) && (state.kind === 'all' || c.dataset.kind === state.kind);
        c.hidden = !ok; if (ok) shown++;
      }
      count.textContent = shown + (shown === 1 ? ' one-pager' : ' one-pagers');
      empty.hidden = shown > 0;
    };
    for (const [attr, key] of [['data-filter-ind', 'ind'], ['data-filter-kind', 'kind']]) {
      const buttons = [...document.querySelectorAll(`[${attr}]`)];
      for (const b of buttons) b.addEventListener('click', () => {
        state[key] = b.getAttribute(attr);
        for (const o of buttons) o.setAttribute('aria-pressed', String(o === b));
        apply();
      });
    }
  }
  const form = document.querySelector('[data-dir-email]');
  if (!form) return;
  const status = form.querySelector('[data-dir-status]'), button = form.querySelector('button');
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const email = form.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status.textContent = 'Please enter a valid email address.'; form.email.focus(); return; }
    button.disabled = true; status.textContent = 'Sending…';
    try {
      const r = await fetch('/api/directory-email', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: crypto.randomUUID(), email, slug: form.dataset.slug, marketing: form.marketing.checked, 'bot-field': form['bot-field'].value }) });
      const data = await r.json().catch(() => ({}));
      status.textContent = data.message || (r.ok ? 'Sent. Check your inbox.' : 'That did not go through. Please try again.');
      if (r.ok) form.email.value = '';
    } catch { status.textContent = 'That did not go through. Check your connection and try again.'; }
    button.disabled = false;
  });
})();
