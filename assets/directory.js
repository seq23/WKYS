// AI workflow directory: hub filters (type, industry, search words) and the "email me this one-pager" box. The pages work without it.
(() => {
  const cards = [...document.querySelectorAll('.dir-browse .dir-card')];
  if (cards.length) {
    const state = { ind: 'all', kind: 'all', text: '' };
    const empty = document.querySelector('[data-dir-empty]');
    const apply = () => {
      let shown = 0;
      for (const c of cards) {
        const ok = (state.ind === 'all' || c.dataset.ind.split(' ').includes(state.ind)) && (state.kind === 'all' || c.dataset.kind === state.kind) &&
          (!state.text || state.text.split(/\s+/).every(w => c.dataset.text.includes(w)));
        c.hidden = !ok; if (ok) shown++;
      }
      empty.hidden = shown > 0;
    };
    const types = [...document.querySelectorAll('[data-filter-kind]')];
    for (const b of types) b.addEventListener('click', () => {
      state.kind = b.dataset.filterKind;
      for (const o of types) o.setAttribute('aria-pressed', String(o === b));
      apply();
    });
    const select = document.querySelector('[data-filter-ind]');
    select.addEventListener('change', () => { state.ind = select.value; apply(); });
    const text = document.querySelector('[data-filter-text]');
    text.addEventListener('input', () => { state.text = text.value.trim().toLowerCase(); apply(); });
  }
  // Share: the phone's own share sheet where it exists, else copy the link.
  for (const b of document.querySelectorAll('[data-dir-share]')) b.addEventListener('click', async () => {
    const data = { title: document.title, url: location.href.split('#')[0] };
    if (navigator.share) { try { await navigator.share(data); } catch {} return; }
    try { await navigator.clipboard.writeText(data.url); b.textContent = 'Link copied'; } catch { b.textContent = 'Copy failed: use the address bar'; }
  });
  // "Suggest a workflow" on the hub. Thanks is shown only when the server says it saved the words; on any other
  // answer they stay in the box.
  const suggest = document.querySelector('[data-dir-suggest]');
  if (suggest) {
    const out = suggest.querySelector('[data-suggest-status]'), send = suggest.querySelector('button');
    const lost = 'We could not confirm that was saved. Please try again, or email hello@wekeepyouspry.com.';
    let id = '';
    send.disabled = false;
    suggest.addEventListener('input', () => { id = ''; });
    suggest.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (send.disabled) return;
      const text = suggest.suggestion.value.trim(), email = suggest.email.value.trim();
      if (text.length < 3) { out.textContent = 'Please tell us the task, in a few words.'; suggest.suggestion.focus(); return; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { out.textContent = 'That email address does not look right. Fix it, or leave it empty.'; suggest.email.focus(); return; }
      send.disabled = true; out.textContent = 'Sending…';
      // The same words sent again after a lost answer keep the same id, so they are stored once.
      id = id || crypto.randomUUID();
      try {
        const r = await fetch('/api/directory-suggest', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, suggestion: text, email, 'bot-field': suggest['bot-field'].value }) });
        const data = await r.json().catch(() => ({}));
        const saved = r.ok && data.ok === true;
        out.textContent = saved ? data.message : (data.ok === false && data.message) || lost;
        if (saved) { suggest.reset(); id = ''; }
      } catch { out.textContent = lost; }
      send.disabled = false;
    });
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
