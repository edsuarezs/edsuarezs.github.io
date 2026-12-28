"use strict";
const menu = document.querySelector('.menu-toggle');
const links = document.getElementById('navlinks');
if (menu && links) {
  const closeMenu = () => {
    menu.setAttribute('aria-expanded', 'false');
    links.classList.remove('open');
  };
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open));
    links.classList.toggle('open', open);
  });
  links.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && links.classList.contains('open')) {
      closeMenu();
      menu.focus();
    }
  });
}

// Analytics: track the actions that signal recruiter interest (GA4).
const track = (name, params) => {
  if (typeof window.gtag === 'function') window.gtag('event', name, params);
};
const classify = href => {
  if (/\.pdf($|\?)/i.test(href)) return 'resume_open';
  if (href.startsWith('mailto:')) return 'contact_email';
  if (href.includes('linkedin.com')) return 'linkedin_click';
  if (href.includes('github.com')) return 'github_click';
  if (/^https:\/\/(www\.)?credly\.com\//.test(href) || /^https:\/\/badges\.peoplecert\.org\//.test(href)) return 'credential_click';
  if (/portfolio-\d\.html/.test(href)) return 'case_study_open';
  if (/^https?:/.test(href) && !href.includes(location.hostname)) return 'outbound_click';
  return null;
};
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a) return;
  const name = classify(a.getAttribute('href'));
  if (name) track(name, { link_url: a.href, link_text: a.textContent.trim().slice(0, 80), page_path: location.pathname });
});

// Copy email: mailto links fail silently on devices without a mail client.
const copyText = document.documentElement.lang === 'es'
  ? { copy: 'Copiar', copied: 'Copiado ✓', ok: 'Correo copiado al portapapeles', fail: 'No se pudo copiar: selecciona la dirección' }
  : { copy: 'Copy', copied: 'Copied ✓', ok: 'Email address copied to clipboard', fail: 'Could not copy — please select the address' };
document.querySelectorAll('.copy-email').forEach(btn => {
  const status = btn.nextElementSibling;
  const label = btn.querySelector('.copy-label');
  btn.addEventListener('click', async () => {
    const email = btn.dataset.email;
    let ok = false;
    try { await navigator.clipboard.writeText(email); ok = true; } catch (_) {
      const t = document.createElement('textarea');
      t.value = email; t.setAttribute('readonly', ''); t.style.position = 'absolute'; t.style.left = '-9999px';
      document.body.appendChild(t); t.select();
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      t.remove();
    }
    if (label) label.textContent = ok ? copyText.copied : copyText.copy;
    if (status) status.textContent = ok ? copyText.ok : copyText.fail;
    if (ok) track('contact_email_copy', { page_path: location.pathname });
    setTimeout(() => { if (label) label.textContent = copyText.copy; if (status) status.textContent = ''; }, 2500);
  });
});

// Header steps aside while reading down and returns on the way up.
const header = document.querySelector('header');
if (header) {
  let lastY = scrollY;
  const onScroll = () => {
    const y = scrollY;
    header.classList.toggle('solid', y > 40);
    if (Math.abs(y - lastY) < 6) return;
    header.classList.toggle('away', y > lastY && y > innerHeight * .5 && !(links && links.classList.contains('open')));
    lastY = y;
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// One-time scroll cues. Without JS, or with reduced motion, everything is simply visible.
const cues = document.querySelectorAll('.reveal, .shot, .cue');
if (cues.length && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('motion');
  const cueObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    // Also reveal anything already scrolled past (anchor jumps, restored scroll).
    if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
    (cueTargets.get(entry.target) || []).forEach(cue => cue.classList.add('in'));
    cueObserver.unobserve(entry.target);
  }), { rootMargin: '0px 0px -18% 0px' });
  // A headline clips itself while hidden, so its parent is watched instead.
  const cueTargets = new Map();
  cues.forEach(cue => {
    const target = cue.classList.contains('reveal') ? cue.parentElement : cue;
    cueTargets.set(target, [...(cueTargets.get(target) || []), cue]);
  });
  cueTargets.forEach((_, target) => cueObserver.observe(target));
}

// Switching language keeps the reader in the same section.
document.querySelectorAll('.lang').forEach(a => a.addEventListener('click', () => {
  const current = [...document.querySelectorAll('main section[id]')].filter(s => s.getBoundingClientRect().top < innerHeight / 2).pop();
  a.hash = current && current.id !== 'top' ? current.id : '';
}));
