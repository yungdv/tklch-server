(function () {
  'use strict';

  const project = {
    recruitmentOpen: false,
    servers: { vanilla: 'planned', modded: 'planned' }
  };
  const serverLabels = { planned: 'Планируется', online: 'Открыт', closed: 'Закрыт' };
  document.querySelectorAll('[data-server-state]').forEach(label => {
    const state = project.servers[label.dataset.serverState];
    label.textContent = serverLabels[state] ?? serverLabels.planned;
    label.closest('.server-card').dataset.state = state;
  });
  document.querySelectorAll('[data-recruitment-status]').forEach(label => {
    label.textContent = project.recruitmentOpen ? 'Набор открыт' : 'Набор закрыт';
  });
  document.querySelectorAll('[data-admission-open]').forEach(element => {
    element.hidden = !project.recruitmentOpen;
  });
  document.querySelectorAll('[data-admission-closed]').forEach(element => {
    element.hidden = project.recruitmentOpen;
  });

  const SERVER_IP = 'tklch.xyz';
  const STATUS_HOST = 'tklch.xyz';
  const TWITCH_USER = 'tklch_';
  const WIPE_DATE = '2026-08-13';
  const NAMES_LIMIT = 200;

  const SEND_MODE = 'telegram';
  const WORKER_URL = 'https://frosty-bonus-8a1a.dvtasher1337.workers.dev';

  // Реальный ID сервера Discord из твоей ссылки discord.gg/ajmHTSqC7
  const DISCORD_GUILD_ID = '1283459988966035496';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const mobileMenu = window.matchMedia('(max-width: 760px)');

  function basePath() {
    return location.pathname.replace(/\/index\.html$/, '/');
  }
  if (location.pathname.indexOf('index.html') !== -1) {
    try { history.replaceState(null, '', basePath() + location.search + location.hash); } catch (e) {}
  }

  const nav = document.getElementById('nav');
  if (nav) {
    const updateNavHeight = () => {
      document.documentElement.style.setProperty('--nav-height', nav.getBoundingClientRect().height + 'px');
    };
    updateNavHeight();
    if ('ResizeObserver' in window) new ResizeObserver(updateNavHeight).observe(nav);
    else window.addEventListener('resize', updateNavHeight, { passive: true });
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 30);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  const burger = document.getElementById('burger');
  const navLinks = document.getElementById('navLinks');
  if (burger && navLinks) {
    const setMenuOpen = (open) => {
      navLinks.classList.toggle('open', open);
      navLinks.inert = mobileMenu.matches && !open;
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    };
    setMenuOpen(false);
    burger.addEventListener('click', () => setMenuOpen(!navLinks.classList.contains('open')));
    navLinks.querySelectorAll('a').forEach(a =>
      a.addEventListener('click', () => {
        if (navLinks.classList.contains('open') && a.getAttribute('href').startsWith('#')) burger.focus();
        setMenuOpen(false);
      })
    );
    document.addEventListener('click', e => {
      if (!nav.contains(e.target)) setMenuOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !navLinks.classList.contains('open')) return;
      setMenuOpen(false);
      burger.focus();
    });
    mobileMenu.addEventListener('change', () => setMenuOpen(false));
  }

  const toast = document.getElementById('toast');
  let toastTimeout;
  let copyFeedbackTimeout;
  function showToast(message, visible = true) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('show', visible);
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toast.classList.remove('show');
      toast.textContent = '';
    }, 2200);
  }

  async function copyIP(event) {
    const button = event.currentTarget;
    let copied = false;
    try {
      await navigator.clipboard.writeText(SERVER_IP);
      copied = true;
    } catch {
      const field = document.createElement('textarea');
      field.value = SERVER_IP;
      field.style.cssText = 'position:fixed;opacity:0';
      document.body.append(field);
      field.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        field.remove();
        button.focus({ preventScroll: true });
      }
    }
    if (copied) {
      button.setAttribute('data-copied', '');
      clearTimeout(copyFeedbackTimeout);
      copyFeedbackTimeout = setTimeout(() => button.removeAttribute('data-copied'), 2100);
    }
    showToast(copied ? 'IP скопирован' : 'Не удалось скопировать IP', !copied);
  }

  if (project.servers.vanilla === 'online') document.getElementById('copyBtn')?.addEventListener('click', copyIP);

  function animateNumber(el, to) {
    if (!el) return;
    to = parseInt(to, 10);
    if (isNaN(to) || to < 0) { el.textContent = (isNaN(to) ? '—' : to); return; }
    const from = Math.max(0, parseInt(el.textContent, 10) || 0);
    if (from === to) { el.textContent = to; return; }
    if (el._raf) cancelAnimationFrame(el._raf);
    const dur = 700, start = performance.now();
    (function tick(now) {
      const p = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.max(0, Math.round(from + (to - from) * e));
      if (p < 1) { el._raf = requestAnimationFrame(tick); } else { el._raf = null; }
    })(start);
  }

  const statusDot = document.querySelector('#serverStatus .dot');
  const statusText = document.getElementById('serverStatusText');
  const playerCount = document.getElementById('serverPlayerCount');
  const heroOnline = document.getElementById('heroOnline');
  const heroPlayerCount = document.getElementById('heroPlayerCount');
  const onlineEl = document.getElementById('playersOnline');
  const maxEl = document.getElementById('playersMax');
  const namesEl = document.getElementById('onlineNames');
  let hadSuccess = false;
  let lastRoster = '';

  function fetchWithTimeout(url, ms) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms || 4000);
    return fetch(url, { signal: c.signal }).finally(() => clearTimeout(t));
  }
  async function tryJson(url, ms) {
    const r = await fetchWithTimeout(url, ms || 4000);
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }

  async function getStatus() {
    const target = 'https://api.mcstatus.io/v2/status/java/' + STATUS_HOST;
    try { const d = await tryJson(target, 4000); if (d && d.online) return d; } catch (e) {}
    try { const d = await tryJson('https://api.allorigins.win/raw?url=' + encodeURIComponent(target), 4000); if (d && d.online) return d; } catch (e) {}
    try { const d = await tryJson('https://corsproxy.io/?' + encodeURIComponent(target), 4000); if (d && d.online) return d; } catch (e) {}
    return null;
  }

  function readCount(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }

  function renderPlayers(players, online) {
    const names = Array.isArray(players) ? players
      .map(player => typeof player === 'string' ? player : player?.name_clean || player?.name)
      .filter(name => typeof name === 'string' && /^[a-zA-Z0-9_]{3,16}$/.test(name.trim()))
      .map(name => name.trim())
      .slice(0, NAMES_LIMIT) : [];
    const extra = Math.max(0, online - names.length);
    const roster = JSON.stringify([names, extra]);
    if (roster === lastRoster) return;
    lastRoster = roster;

    const entries = document.createDocumentFragment();
    for (const name of names) {
      const nickname = encodeURIComponent(name);
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'online-names__profile';
      link.href = 'https://namemc.com/profile/' + nickname;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', name + ' · профиль на NameMC');
      const avatar = document.createElement('img');
      avatar.src = 'https://mc-heads.net/avatar/' + nickname + '/18';
      avatar.alt = '';
      avatar.loading = 'lazy';
      avatar.decoding = 'async';
      avatar.addEventListener('error', () => avatar.remove(), { once: true });
      link.append(avatar, name);
      item.append(link);
      entries.append(item);
    }
    if (extra > 0 && names.length) {
      const item = document.createElement('li');
      item.className = 'online-names__more';
      item.textContent = 'и ещё ' + extra + ' в игре';
      entries.append(item);
    }
    namesEl.replaceChildren(entries);
    namesEl.hidden = names.length === 0;
  }

  async function fetchStatus() {
    let d = null;
    try { d = await getStatus(); } catch (e) { d = null; }
    if (d && d.online) {
      hadSuccess = true;
      statusDot.className = 'dot dot--green';
      statusText.hidden = true;
      playerCount.hidden = false;
      const online = readCount(d.players?.online) ?? 0;
      const maximum = readCount(d.players?.max) ?? 0;
      onlineEl.textContent = online;
      maxEl.textContent = maximum;
      if (heroOnline && heroPlayerCount) {
        heroOnline.hidden = maximum <= 0;
        if (maximum > 0) heroPlayerCount.textContent = online + '/' + maximum;
      }
      renderPlayers(d.players?.list, online);
    } else if (!hadSuccess) {
      statusText.textContent = 'Статус недоступен';
    }
  }

  if (project.servers.vanilla === 'online' && onlineEl) {
    fetchStatus();
    setInterval(fetchStatus, 5 * 60 * 1000);
  }

  const wipeEl = document.getElementById('wipeDays');
  if (project.servers.vanilla === 'online' && wipeEl) {
    const wipe = new Date(WIPE_DATE + 'T00:00:00');
    const days = Math.max(0, Math.floor((Date.now() - wipe.getTime()) / 86400000));
    animateNumber(wipeEl, days);
  }

  function animateBrand(brand) {
    const logo = brand.querySelector('.brand__logo');
    const ring = document.createElement('span');
    ring.className = 'brand__pulse';
    ring.setAttribute('aria-hidden', 'true');
    brand.append(ring);
    const pulse = ring.animate([
      { transform: 'translateY(-50%) scale(.92)', opacity: .8 },
      { transform: 'translateY(-50%) scale(1.75)', opacity: 0 }
    ], { duration: 440, easing: 'cubic-bezier(.23,1,.32,1)' });
    pulse.onfinish = () => ring.remove();
    logo.animate([
      { transform: 'scale(.94)' },
      { transform: 'scale(1.11) rotate(-6deg)', offset: .46 },
      { transform: 'none' }
    ], { duration: 360, easing: 'cubic-bezier(.23,1,.32,1)' });
  }

  function isPlainClick(event) {
    return !event.defaultPrevented && event.button === 0 &&
      !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
  }

  function rememberAnchor(hash) {
    if (location.hash === hash) return;
    try { history.pushState(null, '', basePath() + location.search + hash); } catch {}
  }

  let scrollFrame = 0;
  function cancelScroll() {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
  }
  function moveTo(top) {
    cancelScroll();
    const start = window.scrollY;
    const end = Math.max(0, Math.min(top, document.documentElement.scrollHeight - window.innerHeight));
    const distance = end - start;
    if (reducedMotion.matches || Math.abs(distance) < 2) {
      window.scrollTo({ top: end, behavior: 'instant' });
      return;
    }
    const duration = Math.min(790, 350 + Math.abs(distance) * .17);
    const startTime = performance.now();
    function advanceScroll(now) {
      const progress = Math.max(0, Math.min(1, (now - startTime) / duration));
      const eased = progress * progress * (3 - 2 * progress);
      window.scrollTo({ top: start + distance * eased, behavior: 'instant' });
      scrollFrame = progress < 1 ? requestAnimationFrame(advanceScroll) : 0;
    }
    scrollFrame = requestAnimationFrame(advanceScroll);
  }
  window.addEventListener('wheel', cancelScroll, { passive: true });
  window.addEventListener('touchstart', cancelScroll, { passive: true });
  window.addEventListener('popstate', cancelScroll);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) cancelScroll();
  });
  document.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Tab'].includes(event.key)) cancelScroll();
  });

  const homeHero = document.querySelector('.hero#top');
  document.querySelectorAll('.brand').forEach(brand => {
    brand.addEventListener('click', event => {
      if (!isPlainClick(event) || !homeHero) return;
      event.preventDefault();
      if (!reducedMotion.matches) animateBrand(brand);
      rememberAnchor('');
      moveTo(0);
    });
  });

  document.querySelectorAll('a[href^="#"]:not(.brand)').forEach(link => {
    link.addEventListener('click', event => {
      if (!isPlainClick(event) || !link.hash) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      rememberAnchor(link.hash);
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      moveTo(window.scrollY + target.getBoundingClientRect().top - padding - margin);
    });
  });

  if (navLinks) {
    let hoveredLink;
    function positionNavIndicator() {
      if (mobileMenu.matches) return;
      const active = hoveredLink || navLinks.querySelector('a:focus-visible') || navLinks.querySelector('[aria-current]');
      const width = active?.offsetWidth;
      if (width) {
        navLinks.style.setProperty('--nav-x', active.offsetLeft + 'px');
        navLinks.style.setProperty('--nav-width', width + 'px');
      }
      navLinks.style.setProperty('--nav-opacity', width ? '1' : '0');
      navLinks.setAttribute('data-indicator', '');
    }
    navLinks.addEventListener('pointerover', event => {
      if (reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch') return;
      hoveredLink = event.target.closest('a');
      positionNavIndicator();
    });
    navLinks.addEventListener('pointerleave', () => {
      hoveredLink = null;
      positionNavIndicator();
    });
    navLinks.addEventListener('focusin', positionNavIndicator);
    navLinks.addEventListener('focusout', () => requestAnimationFrame(positionNavIndicator));
    window.addEventListener('resize', positionNavIndicator, { passive: true });
    document.fonts?.ready.then(positionNavIndicator);
    positionNavIndicator();

    const sectionLinks = new Map();
    navLinks.querySelectorAll('a[href^="#"]').forEach(link => {
      const section = document.getElementById(link.hash.slice(1));
      if (section) sectionLinks.set(section, link);
    });
    if (sectionLinks.size && 'IntersectionObserver' in window) {
      const currentSections = new Set();
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) currentSections.add(entry.target);
          else currentSections.delete(entry.target);
        }
        const active = sectionLinks.get([...currentSections].at(-1));
        for (const link of sectionLinks.values()) {
          if (link === active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        }
        positionNavIndicator();
      }, { rootMargin: '-20% 0px -77% 0px' });
      for (const section of sectionLinks.keys()) observer.observe(section);
    }
  }

  const faqItems = document.querySelectorAll('.faq__item');
  faqItems.forEach(item => {
    const q = item.querySelector('.faq__q');
    const a = item.querySelector('.faq__a');
    if (!q || !a) return;
    q.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      faqItems.forEach(other => {
        other.classList.remove('open');
        const oa = other.querySelector('.faq__a');
        other.querySelector('.faq__q')?.setAttribute('aria-expanded', 'false');
        if (oa) oa.inert = true;
      });
      if (!isOpen) {
        item.classList.add('open');
        q.setAttribute('aria-expanded', 'true');
        a.inert = false;
      }
    });
  });

  const toTop = document.getElementById('toTop');
  if (toTop) {
    const toggleTop = () => toTop.classList.toggle('show', window.scrollY > 600);
    toggleTop();
    window.addEventListener('scroll', toggleTop, { passive: true });
    toTop.addEventListener('click', () => moveTo(0));
  }

  function spring(value, stiffness, damping) {
    return { value, target: value, velocity: 0, stiffness, damping };
  }

  // Parallax Ticket from DesignBookmark Motion Studies uses four spring substeps per frame.
  function stepSprings(springs, elapsed) {
    const step = Math.max(0, Math.min(elapsed, 1 / 30)) / 4;
    for (let i = 0; i < 4; i++) {
      for (const axis of springs) {
        axis.velocity += ((axis.target - axis.value) * axis.stiffness - axis.velocity * axis.damping) * step;
        axis.value += axis.velocity * step;
      }
    }
  }

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const pointerFraction = (point, start, length) => clamp(2 * (point - start) / length - 1, -1, 1);
  const springAtRest = axis => Math.abs(axis.value - axis.target) < .002 && Math.abs(axis.velocity) < .02;

  // The button and its label use separate springs, as in DesignBookmark's Magnetic Button.
  document.querySelectorAll('.magnetic').forEach(field => {
    const button = field.querySelector('.mc-btn, .nav__status, .author-contact__link');
    const label = button?.querySelector('.magnetic__label');
    if (!label) return;
    const x = spring(0, 170, 24);
    const y = spring(0, 170, 24);
    const labelX = spring(0, 220, 25);
    const labelY = spring(0, 220, 25);
    const scale = spring(1, 400, 35);
    const axes = [x, y, labelX, labelY, scale];
    let hovered = false;
    let pressed = false;
    let frame = 0;
    let lastTime;

    function animateButton(now) {
      stepSprings(axes, (now - lastTime) / 1000);
      lastTime = now;
      const settled = axes.every(springAtRest);
      if (settled) axes.forEach(axis => { axis.value = axis.target; axis.velocity = 0; });
      if (settled && !hovered && !pressed) {
        button.style.removeProperty('translate');
        button.style.removeProperty('scale');
        label.style.removeProperty('translate');
      } else {
        button.style.translate = x.value + 'px ' + y.value + 'px';
        button.style.scale = scale.value;
        label.style.translate = labelX.value + 'px ' + labelY.value + 'px';
      }
      frame = settled ? 0 : requestAnimationFrame(animateButton);
    }
    function updateButton() {
      scale.target = pressed ? .985 : hovered ? 1.008 : 1;
      if (frame) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(animateButton);
    }
    field.addEventListener('pointermove', event => {
      if (reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch') return;
      const bounds = field.getBoundingClientRect();
      const horizontal = pointerFraction(event.clientX, bounds.left, bounds.width);
      const vertical = pointerFraction(event.clientY, bounds.top, bounds.height);
      hovered = true;
      x.target = horizontal * 4;
      y.target = vertical * 2;
      labelX.target = horizontal * 1.5;
      labelY.target = vertical;
      updateButton();
    });
    field.addEventListener('pointerleave', () => {
      if (!hovered) return;
      hovered = false;
      x.target = y.target = labelX.target = labelY.target = 0;
      updateButton();
    });
    button.addEventListener('pointerdown', event => {
      if (reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch' || event.button !== 0) return;
      pressed = true;
      updateButton();
    });
    function releaseButton() {
      if (!pressed) return;
      pressed = false;
      updateButton();
    }
    window.addEventListener('pointerup', releaseButton);
    window.addEventListener('pointercancel', releaseButton);
    window.addEventListener('blur', releaseButton);
    reducedMotion.addEventListener('change', () => {
      if (!reducedMotion.matches) return;
      cancelAnimationFrame(frame);
      frame = 0;
      pressed = hovered = false;
      for (const axis of axes) {
        axis.target = axis.value = axis === scale ? 1 : 0;
        axis.velocity = 0;
      }
      button.style.removeProperty('translate');
      button.style.removeProperty('scale');
      label.style.removeProperty('translate');
    });
  });

  const ticket = document.getElementById('mascotTicket');
  if (ticket && homeHero) {
    const stage = ticket.closest('.hero__float');
    const glints = ticket.querySelectorAll('.polaroid__glint');
    const shadow = stage.querySelector('.polaroid__shadow');
    const background = homeHero.querySelector('.hero__bg');
    const layers = Array.from(ticket.querySelectorAll('[data-depth]'), element => ({
      element, depth: Number(element.dataset.depth)
    }));
    const tilt = 7;
    const depth = 8;
    const pitch = spring(0, 220, 18);
    const yaw = spring(0, 220, 18);
    const flip = spring(0, 170, 15);
    const lift = spring(1, 300, 18);
    const shine = spring(0, 170, 24);
    const sceneX = spring(0, 220, 18);
    const sceneY = spring(0, 220, 18);
    const springs = [pitch, yaw, flip, lift, shine, sceneX, sceneY];
    let frame = 0;
    let lastTime = 0;
    let clock = 0;
    let visible = true;
    let hovering = false;
    let ticketPointer;
    let scenePointer;
    let x = 0;
    let y = 0;
    let bx = 0;
    let by = 0;

    function animateTicket(now) {
      const elapsed = Math.max(0, Math.min((now - lastTime) / 1000, 1 / 30));
      lastTime = now;
      clock += elapsed;
      if (ticketPointer) {
        const bounds = stage.getBoundingClientRect();
        x = pointerFraction(ticketPointer.x, bounds.left, bounds.width);
        y = pointerFraction(ticketPointer.y, bounds.top, bounds.height);
        ticketPointer = null;
      }
      if (scenePointer) {
        const bounds = homeHero.getBoundingClientRect();
        bx = pointerFraction(scenePointer.x, bounds.left, bounds.width);
        by = pointerFraction(scenePointer.y, bounds.top, bounds.height);
        scenePointer = null;
      }
      pitch.target = hovering ? -y * tilt : Math.sin(clock * .9) * 2;
      yaw.target = hovering ? x * tilt : Math.cos(clock * .7) * 3;
      const backgroundRange = mobileMenu.matches ? 7 : 24;
      sceneX.target = -bx * backgroundRange + Math.sin(clock * .41) * 4;
      sceneY.target = -by * backgroundRange * .55 + Math.cos(clock * .32) * 3;

      shine.target = hovering ? clamp(.24 + (x - y) * .16, .07, .43) : 0;
      stepSprings(springs, elapsed);
      const px = yaw.value / tilt;
      const py = -pitch.value / tilt;
      ticket.style.transform = 'rotateX(' + pitch.value + 'deg) rotateY(' + (yaw.value + flip.value) + 'deg) scale(' + lift.value + ')';
      for (const { element, depth: layerDepth } of layers) {
        element.style.translate = (px * depth * layerDepth) + 'px ' + (py * depth * layerDepth) + 'px';
      }
      glints.forEach((glint, index) => {
        const horizontal = index === 0 ? px : -px;
        glint.style.translate = (horizontal * 50) + 'px ' + (py * 36) + 'px';
        glint.style.opacity = shine.value * (index === 0 ? 1 : .65);
      });
      if (shadow) {
        shadow.style.translate = (-px * 15) + 'px ' + (17 - py * 12) + 'px';
        shadow.style.scale = String(.96 + (lift.value - 1) * 1.5);
      }
      background.style.translate = sceneX.value + 'px ' + sceneY.value + 'px';
      frame = requestAnimationFrame(animateTicket);
    }

    function syncTicket() {
      if (visible && !document.hidden && !reducedMotion.matches) {
        if (!frame) {
          lastTime = performance.now();
          frame = requestAnimationFrame(animateTicket);
        }
        return;
      }
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function syncMotionPreference() {
      if (reducedMotion.matches) {
        hovering = false;
        ticketPointer = scenePointer = null;
        bx = by = 0;
        for (const axis of [pitch, yaw, sceneX, sceneY, shine]) axis.value = axis.target = axis.velocity = 0;
        flip.value = flip.target;
        flip.velocity = 0;
        lift.value = lift.target = 1;
        lift.velocity = 0;
        ticket.style.removeProperty('transform');
        background.style.removeProperty('translate');
        for (const { element } of layers) element.style.removeProperty('translate');
        for (const glint of glints) glint.removeAttribute('style');
        shadow?.removeAttribute('style');
      }
      syncTicket();
    }
    reducedMotion.addEventListener('change', syncMotionPreference);

    const track = event => ({ x: event.clientX, y: event.clientY });
    stage.addEventListener('pointermove', event => {
      if (reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch') return;
      hovering = true;
      ticketPointer = track(event);
    });
    stage.addEventListener('pointerleave', () => {
      hovering = false;
      ticketPointer = null;
    });
    homeHero.addEventListener('pointermove', event => {
      if (!reducedMotion.matches && finePointer.matches && event.pointerType !== 'touch') scenePointer = track(event);
    });
    homeHero.addEventListener('pointerleave', () => {
      scenePointer = null;
      bx = by = 0;
    });
    ticket.addEventListener('pointerdown', event => {
      if (!reducedMotion.matches && event.button === 0) lift.target = .97;
    });
    const releaseLift = () => { lift.target = 1; };
    window.addEventListener('pointerup', releaseLift);
    window.addEventListener('pointercancel', releaseLift);
    window.addEventListener('blur', releaseLift);
    const burst = stage.querySelector('.polaroid__burst');
    let lastFlip = 0;
    let consecutiveFlips = 0;
    burst.addEventListener('animationend', () => stage.classList.remove('is-celebrating'));
    reducedMotion.addEventListener('change', () => {
      stage.classList.remove('is-celebrating');
      consecutiveFlips = 0;
    });
    ticket.addEventListener('click', () => {
      window.tklchGoal?.('polaroid_flip');
      const flipped = ticket.getAttribute('aria-pressed') !== 'true';
      ticket.setAttribute('aria-pressed', String(flipped));
      if (flipped) ticket.setAttribute('aria-describedby', 'ticketDetails');
      else ticket.removeAttribute('aria-describedby');
      flip.target = flipped ? 180 : 0;
      if (reducedMotion.matches) {
        flip.value = flip.target;
        return;
      }
      lift.velocity += 1.1;
      const now = performance.now();
      consecutiveFlips = now - lastFlip <= 1000 ? consecutiveFlips + 1 : 1;
      lastFlip = now;
      if (consecutiveFlips === 3) {
        consecutiveFlips = 0;
        stage.classList.add('is-celebrating');
      }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          hovering = false;
          ticketPointer = scenePointer = null;
          bx = by = 0;
        }
        homeHero.toggleAttribute('data-scene-paused', !visible);
        syncTicket();
      }).observe(homeHero);
    }
    document.addEventListener('visibilitychange', syncTicket);
    syncTicket();
  }

  document.querySelectorAll('.feature, .step, .community__link, [data-spring-card]').forEach(card => {
    const landscape = card.querySelector('.server-card__landscape');
    const light = card.querySelector('.server-card__light');
    const isModded = card.classList.contains('server-card--modded');
    const horizontal = spring(0, 220, 18);
    const vertical = spring(0, 220, 18);
    const press = spring(1, 400, 35);
    const axes = [horizontal, vertical, press];
    let bounds;
    let frame = 0;
    let lastTime;

    function clearCardMotion() {
      card.style.removeProperty('transform');
      landscape?.style.removeProperty('translate');
      light?.style.removeProperty('translate');
      light?.style.removeProperty('opacity');
    }

    function animateCard(now) {
      stepSprings(axes, (now - lastTime) / 1000);
      lastTime = now;
      if (axes.every(springAtRest)) {
        frame = 0;
        if (!bounds && press.target === 1) {
          clearCardMotion();
          for (const axis of axes) {
            axis.value = axis.target;
            axis.velocity = 0;
          }
          return;
        }
        for (const axis of axes) axis.value = axis.target;
      } else {
        frame = requestAnimationFrame(animateCard);
      }
      card.style.transform = 'perspective(950px) rotateX(' + (-vertical.value * 2) + 'deg) rotateY(' + (horizontal.value * 2.8) + 'deg) scale(' + press.value + ')';
      if (landscape && light) {
        const depth = isModded ? 13 : 8;
        landscape.style.translate = (-horizontal.value * depth) + 'px ' + (-vertical.value * depth * .55) + 'px';
        light.style.translate = (horizontal.value * 86) + 'px ' + (vertical.value * 56) + 'px';
        light.style.opacity = String(clamp(Math.hypot(horizontal.value, vertical.value) * (isModded ? .5 : .34), 0, .72));
      }
    }

    function startCard() {
      if (frame) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(animateCard);
    }
    card.addEventListener('pointermove', event => {
      if (reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch') return;
      bounds ??= card.getBoundingClientRect();
      horizontal.target = pointerFraction(event.clientX, bounds.left, bounds.width);
      vertical.target = pointerFraction(event.clientY, bounds.top, bounds.height);
      startCard();
    });
    function resetCard() {
      if (!bounds && press.target === 1) return;
      bounds = null;
      horizontal.target = vertical.target = 0;
      press.target = 1;
      startCard();
    }
    card.addEventListener('pointerleave', resetCard);
    card.addEventListener('pointercancel', resetCard);
    reducedMotion.addEventListener('change', () => {
      if (!reducedMotion.matches) return;
      cancelAnimationFrame(frame);
      frame = 0;
      bounds = null;
      for (const axis of axes) {
        axis.target = axis.value = axis === press ? 1 : 0;
        axis.velocity = 0;
      }
      clearCardMotion();
    });
    if (card.matches('a')) {
      card.addEventListener('pointerdown', event => {
        if (reducedMotion.matches || event.button !== 0) return;
        press.target = .985;
        startCard();
      });
      card.addEventListener('pointerup', () => {
        press.target = 1;
        if (!reducedMotion.matches) startCard();
      });
    }
  });

  const historyPanel = document.getElementById('projectHistory');
  if (historyPanel) {
    const rail = historyPanel.querySelector('.history__steps');
    const tabs = Array.from(rail.querySelectorAll('[role="tab"]'));
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    function selectStage(index) {
      if (tabs[index].getAttribute('aria-selected') === 'true') return;
      tabs.forEach((tab, i) => {
        const active = i === index;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        panels[i].hidden = !active;
      });
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectStage(i));
      tab.addEventListener('keydown', event => {
        const target = {
          ArrowLeft: (i + tabs.length - 1) % tabs.length,
          ArrowRight: (i + 1) % tabs.length,
          Home: 0,
          End: tabs.length - 1
        }[event.key];
        if (typeof target !== 'number') return;
        event.preventDefault();
        selectStage(target);
        tabs[target].focus();
      });
    });
    rail.hidden = false;
  }

  const galleryTrack = document.getElementById('galleryTrack');
  if (galleryTrack) {
    const gallery = galleryTrack.closest('.gallery');
    const slides = Array.from(galleryTrack.querySelectorAll('.gallery__slide'));
    const links = slides.map(slide => slide.querySelector('.gallery__image'));
    const galleryControls = document.getElementById('galleryControls');
    const galleryCount = document.getElementById('galleryCount');
    const galleryPrev = document.getElementById('galleryPrev');
    const galleryNext = document.getElementById('galleryNext');
    const galleryExpand = document.getElementById('galleryExpand');
    const galleryThumbs = document.getElementById('galleryThumbs');
    const lightbox = document.getElementById('lightbox');
    const lbImg = document.getElementById('lbImg');
    const lbCaption = document.getElementById('lbCaption');
    const lbCount = document.getElementById('lbCount');
    const lbPrev = document.getElementById('lbPrev');
    const lbNext = document.getElementById('lbNext');
    const lastSlide = slides.length - 1;
    let galleryIndex = 0;
    let galleryTarget = null;
    let slideFrame = 0;
    let lightboxIndex = 0;
    let shownLightboxIndex = 0;
    let lightboxRequest = 0;
    let drag;
    let ignoreDragClick = false;

    const thumbnails = galleryThumbs ? slides.map((slide, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'gallery__thumb';
      button.setAttribute('aria-label', slide.querySelector('figcaption').textContent);
      button.setAttribute('aria-controls', 'galleryTrack');
      const image = document.createElement('img');
      image.src = slide.querySelector('img').getAttribute('src');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      button.append(image);
      button.addEventListener('click', () => scrollToSlide(index, true));
      return button;
    }) : [];
    if (galleryThumbs) {
      galleryThumbs.append(...thumbnails);
      galleryThumbs.hidden = false;

      const fixedParts = Array.from(gallery.querySelectorAll('.gallery__head, .history, .gallery__thumbs, .author-contact'));
      function updateGalleryHeight() {
        const top = parseFloat(getComputedStyle(gallery).paddingTop);
        const reserved = fixedParts.reduce((height, part) => {
          const style = getComputedStyle(part);
          return height + part.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
        }, top + 14);
        gallery.style.setProperty('--gallery-overhead', Math.ceil(reserved) + 'px');
      }
      updateGalleryHeight();
      if ('ResizeObserver' in window) {
        const gallerySize = new ResizeObserver(updateGalleryHeight);
        fixedParts.forEach(part => gallerySize.observe(part));
      }
      window.addEventListener('resize', updateGalleryHeight, { passive: true });

      const thumbImages = thumbnails.map(button => button.firstElementChild);
      const magnifications = thumbnails.map(() => spring(1, 220, 25));
      let pointerX = null;
      let layoutDirty = false;
      let dockFrame = 0;
      let dockTime;

      function animateDock(now) {
        dockFrame = 0;
        if (layoutDirty) {
          layoutDirty = false;
          magnifications.forEach((axis, index) => {
            const { left, width } = thumbnails[index].getBoundingClientRect();
            const distance = pointerX === null ? Infinity : Math.abs(pointerX - left - width / 2);
            axis.target = 1 + .15 * Math.max(0, 1 - distance / (width * 1.65)) ** 2;
          });
        }
        stepSprings(magnifications, (now - dockTime) / 1000);
        const settled = magnifications.every(springAtRest);
        magnifications.forEach((axis, index) => {
          if (settled) {
            axis.value = axis.target;
            axis.velocity = 0;
          }
          thumbImages[index].style.setProperty('--thumb-magnification', axis.value.toFixed(3));
        });
        if (!settled) {
          dockTime = now;
          dockFrame = requestAnimationFrame(animateDock);
        }
      }

      function updateDock(x) {
        pointerX = x;
        layoutDirty = true;
        if (dockFrame) return;
        dockTime = performance.now();
        dockFrame = requestAnimationFrame(animateDock);
      }

      galleryThumbs.addEventListener('pointermove', event => {
        if (!reducedMotion.matches && finePointer.matches && event.pointerType !== 'touch') updateDock(event.clientX);
      });
      galleryThumbs.addEventListener('pointerleave', () => { if (pointerX !== null) updateDock(null); });
      galleryThumbs.addEventListener('scroll', () => { if (pointerX !== null) updateDock(pointerX); }, { passive: true });
      function resetDock() {
        if (!reducedMotion.matches && finePointer.matches) return;
        cancelAnimationFrame(dockFrame);
        dockFrame = 0;
        pointerX = null;
        magnifications.forEach((axis, index) => {
          axis.value = axis.target = 1;
          axis.velocity = 0;
          thumbImages[index].style.removeProperty('--thumb-magnification');
        });
      }
      reducedMotion.addEventListener('change', resetDock);
      finePointer.addEventListener('change', resetDock);
    }

    function selectThumbnail(index) {
      const thumbnail = thumbnails[index];
      if (!thumbnail || thumbnail.hasAttribute('aria-current')) return;
      galleryThumbs.querySelector('[aria-current]')?.removeAttribute('aria-current');
      thumbnail.setAttribute('aria-current', 'true');
      const strip = galleryThumbs.getBoundingClientRect();
      const bounds = thumbnail.getBoundingClientRect();
      const distance = bounds.left < strip.left ? bounds.left - strip.left : Math.max(0, bounds.right - strip.right);
      if (distance) galleryThumbs.scrollBy({ left: distance, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }

    function updateControls(index, count, previous, next) {
      count.textContent = (index + 1) + ' / ' + slides.length;
      previous.setAttribute('aria-disabled', String(index === 0));
      next.setAttribute('aria-disabled', String(index === lastSlide));
    }

    function stopSlideScroll() {
      cancelAnimationFrame(slideFrame);
      slideFrame = 0;
      galleryTarget = null;
      galleryTrack.classList.remove('is-sliding');
    }

    function scrollToSlide(index, smooth = false) {
      if (index < 0 || index > lastSlide) return;
      cancelAnimationFrame(slideFrame);
      const start = galleryTrack.scrollLeft;
      const left = slides[index].offsetLeft;
      const distance = left - start;
      galleryTarget = index;
      galleryTrack.classList.add('is-sliding');
      galleryTrack.classList.remove('is-dragging');
      if (reducedMotion.matches || !smooth || Math.abs(distance) < 1) {
        galleryTrack.scrollTo({ left, behavior: 'instant' });
        stopSlideScroll();
        syncGallery();
        return;
      }
      const started = performance.now();
      const duration = Math.min(560, 300 + Math.abs(distance) * .14);
      function advanceSlide(now) {
        const progress = clamp((now - started) / duration, 0, 1);
        const eased = 1 - (1 - progress) ** 3;
        galleryTrack.scrollTo({ left: start + distance * eased, behavior: 'instant' });
        if (progress < 1) slideFrame = requestAnimationFrame(advanceSlide);
        else {
          stopSlideScroll();
          syncGallery();
        }
      }
      slideFrame = requestAnimationFrame(advanceSlide);
    }

    function syncGallery() {
      const step = lastSlide > 0 ? slides[1].offsetLeft : galleryTrack.clientWidth;
      if (!step) return;
      const index = Math.max(0, Math.min(lastSlide, Math.round(galleryTrack.scrollLeft / step)));
      if (galleryTarget === null || galleryTarget === index) selectThumbnail(index);
      if (index === galleryIndex) return;
      galleryIndex = index;
      updateControls(index, galleryCount, galleryPrev, galleryNext);
    }

    const moveGallery = (direction) => scrollToSlide((galleryTarget ?? galleryIndex) + direction, true);
    galleryPrev.addEventListener('click', () => moveGallery(-1));
    galleryNext.addEventListener('click', () => moveGallery(1));
    galleryTrack.addEventListener('scroll', syncGallery, { passive: true });
    galleryTrack.addEventListener('wheel', stopSlideScroll, { passive: true });
    updateControls(0, galleryCount, galleryPrev, galleryNext);
    selectThumbnail(0);
    galleryControls.hidden = false;

    galleryTrack.addEventListener('dragstart', event => event.preventDefault());
    galleryTrack.addEventListener('pointerdown', event => {
      stopSlideScroll();
      ignoreDragClick = false;
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        left: galleryTrack.scrollLeft,
        index: galleryIndex,
        lastX: event.clientX,
        lastTime: event.timeStamp,
        velocity: 0,
        active: false
      };
    });
    galleryTrack.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const deltaX = event.clientX - drag.x;
      if (!drag.active) {
        if (Math.abs(deltaX) < 6) return;
        if (Math.abs(event.clientY - drag.y) > Math.abs(deltaX)) {
          drag = null;
          return;
        }
        galleryTrack.setPointerCapture(event.pointerId);
        galleryTrack.classList.add('is-dragging');
        drag.active = true;
      }
      const interval = Math.max(8, event.timeStamp - drag.lastTime);
      drag.velocity = drag.velocity * .35 + (drag.lastX - event.clientX) / interval * .65;
      drag.lastTime = event.timeStamp;
      drag.lastX = event.clientX;
      galleryTrack.scrollLeft = drag.left - deltaX;
    });

    function finishDrag(event) {
      if (drag?.id !== event.pointerId) return;
      const { active, x, index, lastTime, velocity } = drag;
      drag = null;
      if (!active) return;
      ignoreDragClick = true;
      const distance = x - event.clientX;
      const threshold = Math.min(84, galleryTrack.clientWidth * .15);
      const flick = !reducedMotion.matches && event.timeStamp - lastTime < 90 &&
        Math.abs(distance) > 18 && velocity * Math.sign(distance) > .5;
      const moved = event.type === 'pointerup' && (Math.abs(distance) >= threshold || flick);
      const target = Math.max(0, Math.min(lastSlide, index + (moved ? Math.sign(distance) : 0)));
      scrollToSlide(target, true);
    }

    galleryTrack.addEventListener('pointerup', finishDrag);
    galleryTrack.addEventListener('pointercancel', finishDrag);
    galleryTrack.addEventListener('lostpointercapture', finishDrag);
    galleryTrack.addEventListener('pointerleave', () => {
      if (!drag?.active) drag = null;
    });
    galleryTrack.addEventListener('click', event => {
      if (!ignoreDragClick || event.detail === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);

    function handleGalleryKeys(event, index, showSlide) {
      const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: lastSlide };
      if (!Object.hasOwn(targets, event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      showSlide(targets[event.key]);
    }
    gallery.addEventListener('keydown', event => {
      if (event.target.closest('.history')) return;
      const thumbnail = event.target.closest('.gallery__thumb');
      const currentIndex = thumbnail ? thumbnails.indexOf(thumbnail) : galleryTarget ?? galleryIndex;
      handleGalleryKeys(event, currentIndex, index => {
        if (index < 0 || index > lastSlide) return;
        scrollToSlide(index, true);
        if (event.target.closest('.gallery__image')) links[index].focus({ preventScroll: true });
        if (thumbnail) thumbnails[index].focus({ preventScroll: true });
      });
    });

    function showLightboxSlide(index) {
      if (index < 0 || index > lastSlide) return;
      lightboxIndex = index;
      const request = ++lightboxRequest;
      updateControls(index, lbCount, lbPrev, lbNext);
      const src = links[index].href;
      function showImage() {
        lbImg.src = src;
        lbImg.alt = links[index].querySelector('img').alt;
        lbCaption.textContent = slides[index].querySelector('figcaption').textContent;
        shownLightboxIndex = index;
      }
      if (reducedMotion.matches || !lightbox.open || index === shownLightboxIndex || typeof lbImg.animate !== 'function') {
        showImage();
        return;
      }
      const incoming = new Image();
      incoming.src = src;
      (incoming.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => {
        if (!lightbox.open || request !== lightboxRequest) return;
        const direction = Math.sign(index - shownLightboxIndex);
        lbImg.getAnimations().forEach(animation => animation.cancel());
        lbImg.parentElement.querySelector('.lightbox__previous')?.remove();
        const outgoing = lbImg.cloneNode(false);
        outgoing.removeAttribute('id');
        outgoing.alt = '';
        outgoing.className = 'lightbox__previous';
        lbImg.after(outgoing);
        showImage();
        const timing = { duration: 340, easing: 'cubic-bezier(.23,1,.32,1)' };
        lbImg.animate([{ transform: 'translateX(' + direction * 9 + '%)', opacity: .35 }, { transform: 'none', opacity: 1 }], timing);
        lbCaption.getAnimations().forEach(animation => animation.cancel());
        lbCaption.animate([{ opacity: .35, translate: '0 4px' }, { opacity: 1, translate: 'none' }], timing);
        const exit = outgoing.animate([{ opacity: 1 }, { transform: 'translateX(' + direction * -9 + '%)', opacity: 0 }], timing);
        exit.onfinish = () => outgoing.remove();
      });
    }

    if (typeof lightbox.showModal === 'function') {
      const body = lightbox.querySelector('.lightbox__body');
      let travelingImage;
      let closing = false;
      const timing = { duration: 320, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'both' };

      function clearTravel() {
        travelingImage?.remove();
        travelingImage = null;
        body.getAnimations().forEach(animation => animation.cancel());
        lightbox.classList.remove('is-traveling');
      }

      function imageBounds(image, naturalWidth, naturalHeight) {
        const rect = image.getBoundingClientRect();
        const scale = Math.min(rect.width / naturalWidth, rect.height / naturalHeight);
        const width = naturalWidth * scale;
        const height = naturalHeight * scale;
        return { left: rect.left + (rect.width - width) / 2, top: rect.top + (rect.height - height) / 2, width, height };
      }

      function travelPhoto(index, reverse = false) {
        const image = links[index].querySelector('img');
        if (!image.naturalWidth || !image.naturalHeight) return null;
        const dimensions = [image.naturalWidth, image.naturalHeight];
        const thumbnail = imageBounds(image, ...dimensions);
        const enlarged = imageBounds(lbImg, ...dimensions);
        if (!thumbnail.width || !enlarged.width || thumbnail.top + thumbnail.height < 90 ||
            thumbnail.top >= innerHeight - 54 || thumbnail.left + thumbnail.width < 0 || thumbnail.left >= innerWidth) return null;
        lightbox.classList.add('is-traveling');
        const photo = new Image();
        travelingImage = photo;
        photo.src = image.currentSrc;
        photo.alt = '';
        photo.className = 'lightbox__travel-image';
        for (const [property, value] of Object.entries(enlarged)) photo.style[property] = value + 'px';
        lightbox.append(photo);
        const shift = 'translate(' + (thumbnail.left - enlarged.left) + 'px,' + (thumbnail.top - enlarged.top) + 'px) scale(' + thumbnail.width / enlarged.width + ')';
        const frames = [{ transform: shift, opacity: .84 }, { transform: 'none', opacity: 1 }];
        const animation = photo.animate(reverse ? frames.reverse() : frames, timing);
        animation.onfinish = () => {
          if (travelingImage !== photo) return;
          if (reverse) lightbox.close();
          else clearTravel();
        };
        return animation;
      }

      function openLightbox(index) {
        if (lightbox.open) return;
        showLightboxSlide(index);
        const animate = !reducedMotion.matches && typeof lbImg.animate === 'function';
        if (animate) lightbox.classList.add('has-image-transition');
        lightbox.showModal();
        window.tklchGoal?.('gallery_fullscreen');
        if (animate && !travelPhoto(index)) lightbox.classList.remove('has-image-transition');
      }

      function closeLightbox(event) {
        event.preventDefault();
        if (closing || !lightbox.open) return;
        if (reducedMotion.matches || travelingImage || typeof lbImg.animate !== 'function') {
          lightbox.close();
          return;
        }
        closing = true;
        scrollToSlide(lightboxIndex);
        lightbox.classList.add('is-closing');
        const transition = shownLightboxIndex === lightboxIndex && travelPhoto(lightboxIndex, true);
        const fade = body.animate([{ opacity: 1 }, { opacity: 0 }], timing);
        if (!transition) fade.onfinish = () => lightbox.close();
      }
      galleryExpand.hidden = false;
      galleryExpand.addEventListener('click', () => openLightbox(galleryIndex));
      links.forEach((link, index) => {
        link.addEventListener('click', event => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          openLightbox(index);
        });
      });
      function navigateLightbox(index) {
        if (closing || index < 0 || index > lastSlide) return;
        if (travelingImage) clearTravel();
        showLightboxSlide(index);
      }
      lbPrev.addEventListener('click', () => navigateLightbox(lightboxIndex - 1));
      lbNext.addEventListener('click', () => navigateLightbox(lightboxIndex + 1));
      lightbox.addEventListener('keydown', event => handleGalleryKeys(event, lightboxIndex, navigateLightbox));
      lightbox.querySelector('.lightbox__dismiss').addEventListener('submit', closeLightbox);
      lightbox.addEventListener('cancel', closeLightbox);
      lightbox.addEventListener('click', event => {
        if (event.target === lightbox) closeLightbox(event);
      });
      lightbox.addEventListener('close', () => {
        closing = false;
        clearTravel();
        lightbox.classList.remove('has-image-transition', 'is-closing');
        lightboxRequest++;
        lbImg.getAnimations().forEach(animation => animation.cancel());
        lbImg.parentElement.querySelector('.lightbox__previous')?.remove();
        scrollToSlide(lightboxIndex);
        links[lightboxIndex].focus({ preventScroll: true });
      });
      reducedMotion.addEventListener('change', () => {
        if (!reducedMotion.matches || !lightbox.open) return;
        if (closing) lightbox.close();
        else clearTravel();
      });
    }
  }


  const reveals = document.querySelectorAll('.reveal');
  if (!reducedMotion.matches && reveals.length && 'IntersectionObserver' in window) {
    const entryObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const item = entry.target;
        if (entry.isIntersecting || entry.boundingClientRect.bottom <= 0) {
          if (entry.isIntersecting && item.classList.contains('is-waiting')) {
            item.classList.add('is-arriving');
            function finishArrival(event) {
              if (event.target !== item) return;
              item.classList.remove('is-arriving');
              item.removeEventListener('animationend', finishArrival);
            }
            item.addEventListener('animationend', finishArrival);
          }
          item.classList.remove('is-waiting');
          entryObserver.unobserve(item);
        } else if (entry.boundingClientRect.top >= window.innerHeight - 34) {
          item.classList.add('is-waiting');
        }
      }
    }, { rootMargin: '0px 0px -34px' });
    reveals.forEach(item => entryObserver.observe(item));
  }

  const twitchCard = document.getElementById('twitchCard');
  if (twitchCard) {
    const preview = document.getElementById('twitchPreview');
    const status = document.querySelector('#twitchStatus span:last-child');
    const modal = document.getElementById('twitchModal');
    const player = document.getElementById('twitchPlayer');
    const chat = document.getElementById('twitchChat');
    const parent = location.hostname;
    const embedSupported = Boolean(parent) &&
      (location.protocol === 'https:' || parent === 'localhost' || parent === '127.0.0.1');

    const loadChat = document.getElementById('twitchChatLoad');
    if (embedSupported) loadChat.hidden = false;
    else chat.textContent = 'Чат доступен на Twitch.';
    loadChat.addEventListener('click', () => {
      const chatURL = new URL('https://www.twitch.tv/embed/' + TWITCH_USER + '/chat');
      chatURL.searchParams.set('parent', parent);
      chatURL.searchParams.set('darkpopout', '');
      const frame = document.createElement('iframe');
      frame.title = 'Чат Twitch ' + TWITCH_USER;
      frame.src = chatURL.href;
      chat.replaceChildren(frame);
      frame.focus({ preventScroll: true });
    }, { once: true });

    function updateStream(state) {
      if (twitchCard.dataset.state === state) return;
      twitchCard.dataset.state = state;
      status.textContent = { live: 'В эфире', offline: 'Сейчас не в эфире', unknown: 'Статус эфира недоступен' }[state];
    }
    async function checkTwitch() {
      const endpoint = 'https://decapi.me/twitch/uptime/' + TWITCH_USER;
      for (const url of [endpoint, 'https://api.allorigins.win/raw?url=' + encodeURIComponent(endpoint)]) {
        try {
          const response = await fetchWithTimeout(url, 4000);
          if (!response.ok) continue;
          const message = (await response.text()).trim();
          if (/\b(?:offline|not live)\b/i.test(message)) return updateStream('offline');
          if (/\b\d+\s*(?:day|hour|min|sec)/i.test(message) || /^\d{1,3}:\d{2}:\d{2}$/.test(message)) {
            return updateStream('live');
          }
        } catch {}
      }
      updateStream('unknown');
    }

    preview.addEventListener('click', event => {
      if (!isPlainClick(event) || !embedSupported || twitchCard.dataset.state !== 'live' ||
        window.innerWidth < 450 || window.innerHeight < 385 || typeof modal.showModal !== 'function') return;
      event.preventDefault();
      const playerURL = new URL('https://player.twitch.tv/');
      playerURL.searchParams.set('channel', TWITCH_USER);
      playerURL.searchParams.set('parent', parent);
      playerURL.searchParams.set('autoplay', 'true');
      const frame = document.createElement('iframe');
      frame.title = 'Прямой эфир Twitch ' + TWITCH_USER;
      frame.allowFullscreen = true;
      frame.allow = 'autoplay; fullscreen; picture-in-picture';
      frame.src = playerURL.href;
      player.replaceChildren(frame);
      modal.showModal();
    });
    modal.addEventListener('close', () => player.replaceChildren());
    modal.addEventListener('click', event => {
      if (event.target === modal) {
        const bounds = modal.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) modal.close();
      }
    });

    let streamVisible = !('IntersectionObserver' in window);
    if (streamVisible) checkTwitch();
    else new IntersectionObserver(([entry]) => {
      streamVisible = entry.isIntersecting;
      if (streamVisible && twitchCard.dataset.state === 'loading') checkTwitch();
    }, { rootMargin: '200px' }).observe(twitchCard);
    setInterval(() => {
      if (streamVisible && !document.hidden) checkTwitch();
    }, 5 * 60 * 1000);
  }

  // ФОРМА ЗАЯВКИ
  const appealForm = document.getElementById('appealForm');
  if (appealForm && !project.recruitmentOpen) {
    appealForm.addEventListener('submit', event => event.preventDefault());
  }
  if (appealForm && project.recruitmentOpen) {
    const trackApplicationStart = event => {
      if (event.target.matches('input:not([type="hidden"]), textarea, select')) {
        window.tklchGoal?.('application_start', true);
      }
    };
    appealForm.addEventListener('focusin', trackApplicationStart);
    appealForm.addEventListener('input', trackApplicationStart);
    document.getElementById('appealTitle').textContent = 'Заявка на whitelist';
    const box   = document.getElementById('appealBox');
    const done  = document.getElementById('appealDone');
    const errEl = document.getElementById('appealErr');
    const btn   = document.getElementById('appealSubmit');
    btn.disabled = false;
    btn.querySelector('span').textContent = 'Отправить заявку';
    const about = document.getElementById('fAbout');
    const nickField = document.getElementById('fNick');
    const nickAvatar = document.getElementById('nickAvatar');
    const capQ = document.getElementById('capQ');

    // Генерация капчи
    const capA = 1 + Math.floor(Math.random() * 12);
    const capB = 1 + Math.floor(Math.random() * 12);
    const capExpiry = Date.now() + 5 * 60 * 1000;
    let capToken = '';

    async function generateToken(a, b, expiry) {
      const data = `${a}:${b}:${Math.floor(expiry / 300000)}`;
      const msgBuffer = new TextEncoder().encode(data);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16);
    }

    generateToken(capA, capB, capExpiry).then(token => {
      capToken = token;
    });
    if (capQ) capQ.textContent = capA + ' + ' + capB + ' =';

    if (nickField && nickAvatar) {
      const syncAvatar = () => {
        const v = nickField.value.trim();
        if (/^[a-zA-Z0-9_]{3,16}$/.test(v)) {
          nickAvatar.src = 'https://mc-heads.net/avatar/' + encodeURIComponent(v) + '/64';
          nickAvatar.classList.add('show');
        } else {
          nickAvatar.classList.remove('show');
        }
      };
      nickField.addEventListener('input', syncAvatar);
    }

    const setErr = (field, on) => { if (field) field.closest('.field').classList.toggle('field--err', on); };
    const showErr = (msg) => { if (errEl) { errEl.textContent = msg; errEl.hidden = false; } };
    const hideErr = () => { if (errEl) errEl.hidden = true; };

    const DUP_KEY = 'tklch_appeal_sent';
    const sentNicks = () => { try { return JSON.parse(localStorage.getItem(DUP_KEY) || '{}'); } catch (e) { return {}; } };
    const alreadySent = (n) => { const m = sentNicks(); const t = m[n.toLowerCase()]; return !!(t && (Date.now() - t < 2 * 3600 * 1000)); };
    const rememberNick = (n) => { const m = sentNicks(); m[n.toLowerCase()] = Date.now(); try { localStorage.setItem(DUP_KEY, JSON.stringify(m)); } catch (e) {} };

    appealForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!project.recruitmentOpen || btn.disabled) return;
      hideErr();
      const nick        = document.getElementById('fNick');
      const age         = document.getElementById('fAge');
      const agree       = document.getElementById('rulesAgree');
      const gotcha      = document.getElementById('fGotcha');
      const capInput    = document.getElementById('fCap');

      if (gotcha && gotcha.value) { finish(); return; }

      const nickOk     = /^[a-zA-Z0-9_]{3,16}$/.test(nick.value.trim());
      const aboutOk    = about.value.trim().length > 0 && about.value.trim().length <= 1000;
      const ageNum     = parseInt(age.value, 10);
      const ageOk      = !isNaN(ageNum) && ageNum >= 6 && ageNum <= 99;
      const capOk      = capInput && parseInt(capInput.value, 10) === capA + capB;
      const sourceEl   = document.getElementById('fSource');
      const sourceVal  = sourceEl ? sourceEl.value.trim() : '';
      const sourceOk   = sourceVal.length > 0 && sourceVal.length <= 200;

      setErr(nick, !nickOk); setErr(about, !aboutOk); setErr(age, !ageOk); setErr(sourceEl, !sourceOk);

      if (!nickOk || !aboutOk || !ageOk || !sourceOk) { showErr('Проверь подсвеченные поля.'); return; }
      if (!capOk) { showErr('Неверный ответ на пример.'); return; }
      if (!agree.checked) { showErr('Нужно подтвердить правила.'); return; }
      const pdAgree = document.getElementById('pdAgree');
      if (pdAgree && !pdAgree.checked) { showErr('Нужно дать согласие на обработку данных.'); return; }

      const data = {
        nick: nick.value.trim(),
        about: about.value.trim(),
        age: ageNum,
        friend: document.getElementById('fFriend').value.trim(),
        contact: document.getElementById('fContact') ? document.getElementById('fContact').value.trim() : '',
        source: sourceVal,
        _gotcha: gotcha ? gotcha.value : '',
        _ca: capA, _cb: capB, _cr: capInput ? parseInt(capInput.value, 10) : NaN
      };

      if (alreadySent(data.nick)) { showErr('Заявка уже отправлена недавно.'); return; }

      btn.disabled = true;
      const originalContent = Array.from(btn.childNodes);
      const spinner = document.createElement('span');
      spinner.className = 'spinner';
      spinner.style.cssText = 'width:18px;height:18px;border-width:2.5px';
      btn.replaceChildren(spinner, ' Отправляем…');

      try {
        if (SEND_MODE === 'telegram') {
          const r = await fetch(WORKER_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
          let j = null; try { j = await r.json(); } catch (_) {}
          if (!j || j.ok !== true) {
            const code = j && (j.error || j.status);
            if (code === 'dup') showErr('Заявка уже есть.');
            else if (code === 'rate' || code === 'ipn') showErr('Много заявок с этого IP.');
            else if (code === 'captcha' || code === 'invalid') showErr('Ошибка проверки.');
            else if (code === 'flood') showErr('Подожди минуту.');
            else showErr('Ошибка отправки.');
            btn.disabled = false; btn.replaceChildren(...originalContent); return;
          }
          window.tklchGoal?.('application_success', true);
        } else {
          await new Promise(res => setTimeout(res, 700));
        }
        rememberNick(data.nick);
        finish();
      } catch (err) {
        showErr('Не удалось отправить.');
        btn.disabled = false; btn.replaceChildren(...originalContent);
      }
    });

    function finish() {
      if (box) box.hidden = true;
      if (done) { done.hidden = false; done.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    }
  }

  // DISCORD WIDGET
  const discordCountEl = document.getElementById('discordCount');
  async function fetchDiscordStats() {
    if (!discordCountEl) return;
    try {
      const widgetUrl = `https://discord.com/api/guilds/${DISCORD_GUILD_ID}/widget.json`;
      const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(widgetUrl)}`;
      const response = await fetchWithTimeout(proxyUrl, 5000);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      const onlineCount = readCount(data?.presence_count);
      if (onlineCount === null) throw new TypeError('Invalid Discord presence count');
      const count = document.createElement('span');
      count.style.color = '#4ade80';
      count.style.fontWeight = 'bold';
      count.textContent = String(onlineCount);
      discordCountEl.replaceChildren(count);
      discordCountEl.title = `${onlineCount} человек онлайн`;
    } catch (e) {
      discordCountEl.textContent = 'N/A';
      discordCountEl.title = 'Не удалось получить статистику';
    }
  }

  if (discordCountEl) {
    fetchDiscordStats();
    setInterval(fetchDiscordStats, 2 * 60 * 1000);
  }

  /* проверка вайтлиста */
  (function () {
    if (!project.recruitmentOpen || project.servers.vanilla !== 'online') return;
    var btn = document.getElementById('wlBtn');
    var inp = document.getElementById('wlNick');
    var res = document.getElementById('wlRes');
    if (!btn || !inp || !res) return;
    btn.addEventListener('click', async function () {
      var nick = inp.value.trim();
      if (!/^[a-zA-Z0-9_]{3,16}$/.test(nick)) {
        res.hidden = false; res.className = 'wl-check__res no';
        res.textContent = 'Введи корректный ник: латиница, цифры и _.';
        return;
      }
      btn.disabled = true;
      try {
        var r = await fetch(WORKER_URL + '?check=' + encodeURIComponent(nick));
        var j = await r.json();
        res.hidden = false;
        if (j && j.wl) {
          res.className = 'wl-check__res ok';
          res.textContent = '✅ ' + nick + ' в whitelist — заходи на сервер!';
        } else {
          res.className = 'wl-check__res no';
          res.textContent = 'Пока нет. Заявки смотрят вручную — подожди немного.';
        }
      } catch (e) {
        res.hidden = false; res.className = 'wl-check__res no';
        res.textContent = 'Не удалось проверить — попробуй позже.';
      }
      btn.disabled = false;
    });
  })();
})();
