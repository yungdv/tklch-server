(function () {
  'use strict';

  if (window.tklchGoal) return;
  const counter = 111629696;
  const goals = new Set([
    'telegram_click', 'discord_click', 'twitch_click', 'gallery_view',
    'gallery_fullscreen', 'polaroid_flip', 'rules_view', 'appeal_view',
    'application_start', 'application_success', 'modpack_download'
  ]);
  const sent = new Set();
  window.tklchGoal = (name, once = false) => {
    if (!goals.has(name) || (once && sent.has(name)) || typeof window.ym !== 'function') return;
    try {
      window.ym(counter, 'reachGoal', name);
      if (once) sent.add(name);
    } catch {}
  };

  if (location.hostname === 'site.tklch.xyz' && !window.ym) {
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
    tag.addEventListener('error', () => { delete window.ym; }, { once: true });
    document.head.append(tag);
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || link.closest('[hidden], [inert], [aria-disabled="true"]') || !link.getClientRects().length) return;
    if (link.hasAttribute('data-modpack-download')) return window.tklchGoal('modpack_download');
    const host = link.hostname;
    if (host === 't.me') window.tklchGoal('telegram_click');
    if (host === 'discord.gg' || host === 'discord.com') window.tklchGoal('discord_click');
    if (host === 'twitch.tv' || host === 'www.twitch.tv') window.tklchGoal('twitch_click');
  }, { capture: true });

  if (location.pathname.endsWith('/rules.html')) window.tklchGoal('rules_view', true);
  if (location.pathname.endsWith('/appeal.html')) window.tklchGoal('appeal_view', true);
  const gallery = document.querySelector('.gallery__head');
  if (gallery && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < .5) return;
      window.tklchGoal('gallery_view', true);
      observer.disconnect();
    }, { threshold: .5 });
    observer.observe(gallery);
  }
})();
