// Shared loader: exclude owner browsers, local previews and automated checks before GA loads.
(function () {
  'use strict';
  var id = 'G-2ETD48KMJE';
  var key = 'edward-analytics-excluded';
  var choice = new URLSearchParams(location.search).get('analytics');
  var excluded = choice === 'off';
  try {
    if (choice === 'off') localStorage.setItem(key, '1');
    if (choice === 'on') localStorage.removeItem(key);
    excluded = excluded || localStorage.getItem(key) === '1';
  } catch (_) { /* URL opt-out still works when storage is unavailable. */ }
  var production = location.hostname === 'edwardsuarez.com' || location.hostname === 'www.edwardsuarez.com';
  var automated = navigator.webdriver || /HeadlessChrome|Playwright|Puppeteer/i.test(navigator.userAgent);
  window['ga-disable-' + id] = excluded || !production || !!automated;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  if (window['ga-disable-' + id]) return;
  window.gtag('js', new Date());
  window.gtag('config', id);
  var script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.appendChild(script);
}());
