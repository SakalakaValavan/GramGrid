/* GramGrid top navigation: hover/click dropdowns with one morphing background,
   a sliding pill that follows the pointer, the "Run a day" popover, the phone menu
   and the glass header that turns solid once you scroll. UI only, no sim logic. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const links = $('#side'), bg = $('.dd-bg'), nav = $('#nav');
  if (!links || !bg || !nav) return;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const mobile = () => innerWidth <= 1020;
  const menus = $$('.nav-links .dd');
  const run = $('.run-dd'), runBtn = $('#run-open'), runPanel = $('#run-panel');
  let current = null, closeT = 0;

  function placeBg(panel) {
    const lr = links.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    const first = !bg.classList.contains('show');
    bg.classList.toggle('first', first);
    bg.style.width = pr.width + 'px'; bg.style.height = pr.height + 'px';
    bg.style.transform = `translate(${pr.left - lr.left}px, ${pr.top - lr.top}px)`;
    if (first) { void bg.offsetWidth; requestAnimationFrame(() => bg.classList.remove('first')); }
    bg.classList.add('show');
  }
  function open(dd) {
    clearTimeout(closeT);
    if (current === dd) return;
    if (current) shut(current, true);
    setRun(false);
    current = dd;
    const btn = $('.dd-btn', dd), panel = $('.dd-panel', dd);
    btn.setAttribute('aria-expanded', 'true');
    panel.classList.add('open');
    if (!mobile()) placeBg(panel);
  }
  function shut(dd, swapping) {
    if (!dd) return;
    $('.dd-btn', dd).setAttribute('aria-expanded', 'false');
    $('.dd-panel', dd).classList.remove('open');
    if (current === dd) current = null;
    if (!swapping) bg.classList.remove('show');
  }
  function closeAll() { clearTimeout(closeT); if (current) shut(current); bg.classList.remove('show'); setRun(false); }
  function setRun(on) {
    if (!run) return;
    runBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    runPanel.classList.toggle('open', on);
  }

  menus.forEach(dd => {
    const btn = $('.dd-btn', dd);
    btn.addEventListener('click', e => { e.stopPropagation(); current === dd ? shut(dd) : open(dd); });
    dd.addEventListener('pointerenter', () => { if (fine.matches && !mobile()) open(dd); });
    dd.addEventListener('pointerleave', () => { if (fine.matches && !mobile()) closeT = setTimeout(() => shut(dd), 180); });
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); open(dd); const f = $('.dd-panel a', dd); if (f) setTimeout(() => f.focus(), 30); }
    });
    $('.dd-panel', dd).addEventListener('keydown', e => {
      const items = $$('.dd-panel a', dd), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Escape') { shut(dd); btn.focus(); }
    });
  });
  // keep the shared background over the panel while the pointer crosses the gap
  bg.addEventListener('pointerenter', () => clearTimeout(closeT));

  // radial glow follows the pointer inside each menu item
  $$('.dd-item').forEach(a => a.addEventListener('pointermove', e => {
    const r = a.getBoundingClientRect(); a.style.setProperty('--mx', (e.clientX - r.left) + 'px');
  }));

  // the pill follows whatever top link you hover, then slides back to the active page
  const nav2 = window.GGNav || { moveIndicator() {} };
  $$('.nav-links > .top-link, .nav-links > .dd > .dd-btn').forEach(t => {
    t.addEventListener('pointerenter', () => { if (fine.matches && !mobile()) { links.style.setProperty('--dot', 0); nav2.moveIndicator(t); } });
  });
  links.addEventListener('pointerleave', () => { links.style.setProperty('--dot', 1); nav2.moveIndicator(); });

  if (run) {
    runBtn.addEventListener('click', e => { e.stopPropagation(); const on = !runPanel.classList.contains('open'); if (current) shut(current); setRun(on); if (on) setTimeout(() => { const d = $('#d-start'); if (d && !mobile()) d.focus(); }, 60); });
    runPanel.addEventListener('click', e => e.stopPropagation());
    $('#btn-run').addEventListener('click', () => setTimeout(() => setRun(false), 250));
  }

  document.addEventListener('click', e => {
    if (current && !current.contains(e.target)) shut(current);
    if (run && !run.contains(e.target) && !e.target.closest('#drawer, .toast')) setRun(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeAll(); nav2.setSide(false); } });
  document.addEventListener('gg:closemenus', closeAll);

  // any link inside the menu closes it (phone menu included)
  $$('.nav-links a').forEach(a => a.addEventListener('click', () => { closeAll(); nav2.setSide(false); }));
  const tog = $('.nav-toggle');
  if (tog) tog.addEventListener('click', e => {
    e.stopPropagation(); const on = !links.classList.contains('open'); nav2.setSide(on);
    tog.innerHTML = `<svg><use href="#${on ? 'i-x' : 'i-menu'}"/></svg>`;
  });
  new MutationObserver(() => { if (!links.classList.contains('open') && tog) tog.innerHTML = '<svg><use href="#i-menu"/></svg>'; })
    .observe(links, { attributes: true, attributeFilter: ['class'] });

  // glass over the hero, solid once you scroll
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  addEventListener('resize', () => { if (current && !mobile()) placeBg($('.dd-panel', current)); if (!mobile()) nav2.setSide(false); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => nav2.moveIndicator());
})();
