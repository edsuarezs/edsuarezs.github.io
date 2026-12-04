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
