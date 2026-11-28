(function () {
  'use strict';

  if (window.tklchGoal) return;
  const counter = 111629696;
  const consentKey = 'tklch.analytics-consent';
  const consentVersion = 1;
  const privacyURL = new URL('../privacy.html', document.currentScript.src);
  let active = false;
  let attempted = false;
  let returnFocus;
  let observer;
  function readConsent() {
    try {
      const saved = JSON.parse(localStorage.getItem(consentKey));
      if (saved?.version === consentVersion && typeof saved.accepted === 'boolean') return saved.accepted;
    } catch {}
    return null;
  }
  const goals = new Set([
    'telegram_click', 'discord_click', 'twitch_click', 'gallery_view',
    'gallery_fullscreen', 'polaroid_flip', 'rules_view', 'appeal_view',
    'application_start', 'application_success', 'modpack_download', 'author_contact_click'
  ]);
  const sent = new Set();
  window.tklchGoal = (name, once = false) => {
    if (!active || !goals.has(name) || (once && sent.has(name)) || typeof window.ym !== 'function') return;
    try {
      window.ym(counter, 'reachGoal', name);
      if (once) sent.add(name);
    } catch {}
  };

  function startAnalytics() {
    if (attempted || location.hostname !== 'site.tklch.xyz') return;
    attempted = active = true;
    window.ym = function () { (window.ym.a ||= []).push(arguments); };
    window.ym.l = Date.now();
    window.ym(counter, 'init', {
      defer: true, webvisor: false, clickmap: false, trackLinks: false, ecommerce: false
    });
    const page = location.pathname.replace(/\/index\.html$/, '/');
    window.ym(counter, 'hit', new URL(page, location.origin).href, { referer: '' });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
    tag.addEventListener('error', () => { active = false; delete window.ym; }, { once: true });
    document.head.append(tag);

    if (location.pathname.endsWith('/rules.html')) window.tklchGoal('rules_view', true);
    if (location.pathname.endsWith('/appeal.html')) window.tklchGoal('appeal_view', true);
    const gallery = document.querySelector('.gallery__head');
    if (gallery && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < .5) return;
        window.tklchGoal('gallery_view', true);
        observer.disconnect();
      }, { threshold: .5 });
      observer.observe(gallery);
    }
  }

  function clearAnalyticsData() {
    const cookies = document.cookie.split(';').map(cookie => cookie.trim().split('=')[0]);
    const domains = ['', location.hostname];
    if (location.hostname === 'site.tklch.xyz') domains.push('tklch.xyz');
    for (const name of cookies.filter(name => /^_ym_(?:uid|d|isad|fa|ucs|metrika_enabled|hostIndex|visorc(?:_\d+)?)$/.test(name))) {
      for (const domain of domains) {
        document.cookie = name + '=; Max-Age=0; Path=/' + (domain ? '; Domain=' + domain : '');
      }
    }
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        const storage = window[storageName];
        for (const key of Object.keys(storage)) {
          if (key.startsWith('_ym_') || key.startsWith('_ym' + counter + '_')) storage.removeItem(key);
        }
      } catch {}
    }
  }

  function make(tag, className, label) {
    const el = document.createElement(tag);
    el.className = className;
    if (label) el.textContent = label;
    return el;
  }

  const panel = make('section', 'cookie-notice');
  panel.id = 'cookieNotice';
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'cookieNoticeTitle');
  const heading = make('h2', 'cookie-notice__title', 'Использование cookies');
  heading.id = 'cookieNoticeTitle';
  heading.tabIndex = -1;
  const icon = make('span', 'cookie-notice__icon');
  icon.setAttribute('aria-hidden', 'true');
  heading.prepend(icon);
  const description = make('p', 'cookie-notice__description',
    'Мы используем cookies для анализа посещаемости и улучшения сайта. Вы можете принять или отклонить аналитические cookies.');
  const privacy = make('a', 'cookie-notice__privacy', 'Политика конфиденциальности');
  privacy.href = privacyURL.href;
  const actions = make('div', 'cookie-notice__actions');
  const reject = make('button', 'cookie-notice__choice', 'Отклонить');
  const accept = make('button', 'cookie-notice__choice cookie-notice__choice--primary', 'Принять');
  reject.type = accept.type = 'button';
  actions.append(reject, accept);
  panel.append(heading, description, privacy, actions);
  document.body.append(panel);

  function rejectAnalytics() {
    active = false;
    observer?.disconnect();
    if (attempted) {
      try {
        if (Array.isArray(window.ym?.a)) window.ym.a.length = 0;
        else window.ym?.(counter, 'destruct');
      } catch {}
    }
    clearAnalyticsData();
    if (attempted) location.reload();
  }

  function choose(accepted) {
    try { localStorage.setItem(consentKey, JSON.stringify({ version: consentVersion, accepted })); } catch {}
    panel.hidden = true;
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
    if (accepted) startAnalytics();
    else rejectAnalytics();
  }
  reject.addEventListener('click', () => choose(false));
  accept.addEventListener('click', () => choose(true));
  document.querySelectorAll('[data-cookie-settings]').forEach(button => {
    button.hidden = false;
    button.addEventListener('click', () => {
      returnFocus = button;
      panel.hidden = false;
      heading.focus({ preventScroll: true });
    });
  });
  window.addEventListener('storage', event => {
    if (event.key !== consentKey && event.key !== null) return;
    const consent = readConsent();
    panel.hidden = consent !== null;
    if (consent === true) startAnalytics();
    else rejectAnalytics();
  });

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || link.closest('[hidden], [inert], [aria-disabled="true"]') || !link.getClientRects().length) return;
    if (link.hasAttribute('data-modpack-download')) return window.tklchGoal('modpack_download');
    if (link.hasAttribute('data-author-contact')) return window.tklchGoal('author_contact_click');
    const host = link.hostname;
    if (host === 't.me') window.tklchGoal('telegram_click');
    if (host === 'discord.gg' || host === 'discord.com') window.tklchGoal('discord_click');
    if (host === 'twitch.tv' || host === 'www.twitch.tv') window.tklchGoal('twitch_click');
  }, { capture: true });

  const consent = readConsent();
  panel.hidden = consent !== null;
  if (consent === true) startAnalytics();
  else if (consent === false) clearAnalyticsData();
})();
