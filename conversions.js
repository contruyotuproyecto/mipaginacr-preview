(() => {
  const { route } = document.currentScript.dataset;
  const locale = document.documentElement.lang;
  const params = new URLSearchParams(location.search);
  const debug = ['localhost', '127.0.0.1'].includes(location.hostname) && params.has('debug_events');
  // No endpoint on branches, mirrors or other hosts. Local previews stay on loopback.
  const receiver = new Map([
    ['https://mipaginacr.com', 'https://mipaginacr-analytics.paulo2890.workers.dev'],
    ['http://127.0.0.1:48732', 'http://127.0.0.1:48732'],
    ['http://localhost:48734', 'http://127.0.0.1:48733']
  ]).get(location.origin);
  const preference = 'mpcr.analytics.v1';
  const duration = 90 * 86400000;
  const protectedBrowser = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const panel = document.getElementById('mp-consent');
  const settings = document.querySelector('[data-analytics-settings]');
  const accept = panel.querySelector('[data-analytics-accept]');
  const decline = panel.querySelector('[data-analytics-decline]');
  let volatileChoice;
  function readChoice() {
    try {
      const saved = volatileChoice || JSON.parse(localStorage.getItem(preference));
      if (saved && typeof saved.yes === 'boolean' && Number.isFinite(saved.until)
          && saved.until > Date.now() && saved.until <= Date.now() + duration) return saved.yes;
    } catch {}
  }
  const consent = () => !protectedBrowser() && readChoice() === true;
  const sources = ['facebook', 'instagram', 'fb', 'ig', 'meta'];
  const media = ['paid_social', 'cpc'];
  const campaigns = { web: 'WEB', tienda: 'TIENDA', cotizaciones: 'COT' };
  const creatives = ['a1', 'b1'];
  const terms = ['feed', 'stories', 'reels'];
  const pick = (name, list) => list.find(value => params.get('utm_' + name) === value);
  const campaign = pick('campaign', Object.keys(campaigns));
  const creative = pick('content', creatives);
  const source = pick('source', sources), medium = pick('medium', media);
  const incoming = source && medium && campaign && creative
    ? { source, medium, campaign, creative, term: pick('term', terms) } : null;
  const key = 'mpcr.attribution.1' + (debug ? '.test' : '');
  const lifetime = 30 * 60 * 1000;
  function clean(entry) {
    if (!entry || !sources.includes(entry.source) || !media.includes(entry.medium)
      || typeof entry.campaign !== 'string' || !Object.hasOwn(campaigns, entry.campaign)
      || !creatives.includes(entry.creative)) return null;
    const { source, medium, campaign, creative, term } = entry;
    return { source, medium, campaign, creative, term: terms.includes(term) ? term : undefined };
  }
  let first, last, expires;
  function attribute() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (saved?.expires > Date.now() && saved.expires <= Date.now() + lifetime) {
        first = clean(saved.first);
        last = clean(saved.last);
        expires = saved.expires;
      } else if (saved) sessionStorage.removeItem(key);
    } catch {}
    if (incoming) {
      first ||= incoming;
      last = incoming;
      expires = Date.now() + lifetime;
      try { sessionStorage.setItem(key, JSON.stringify({ first, last, expires })); } catch {}
    }
  }
  const config = JSON.parse(document.querySelector('[data-assistant-config]').textContent);
  const pageCode = config.pageCode || 'WEB';
  const reference = () => consent() && last && expires > Date.now()
    ? pageCode + '-' + campaigns[last.campaign] + '-' + last.creative.toUpperCase() : pageCode;
  const directHref = index => config.direct[index].slice(0, -pageCode.length) + reference();

  // No analytics storage unless the existing consent gate is open. Never persist
  // a full referrer, query string, note, contact detail or visitor identifier.
  const visitKey = 'mpcr.visit.1' + (debug ? '.test' : '');
  const channels = ['google_probable', 'paid_meta', 'referral', 'unknown'];
  const entries = new Set(['WEB', 'INICIO', 'DISENO', 'PROY', 'COTIZAR', 'SERVICIOS']);
  const kinds = ['direct', 'quick', 'quote'];
  let newVisit = false;
  function readVisit() {
    try {
      const v = JSON.parse(sessionStorage.getItem(visitKey));
      if (v && Number.isFinite(v.expires) && v.expires > Date.now() && v.expires <= Date.now() + lifetime
          && channels.includes(v.channel) && typeof v.entry === 'string' && entries.has(v.entry.replace(/-EN$/, ''))) {
        return { channel: v.channel, entry: v.entry, expires: v.expires, sent: kinds.filter(k => Array.isArray(v.sent) && v.sent.includes(k)) };
      }
    } catch {}
  }
  function startVisit() {
    if (!consent()) return;
    let ref;
    try { ref = new URL(document.referrer); } catch {}
    const tagged = [...params.keys()].some(k => /^(utm_|gclid$|gbraid$|wbraid$|fbclid$|msclkid$)/i.test(k));
    const external = ref && ref.origin !== location.origin;
    const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    if (reloaded || (!external && !tagged)) {
      const active = readVisit();
      if (active) return active;
    }
    let channel = 'unknown';
    if (incoming) channel = 'paid_meta';
    else if (!tagged && external && ref.protocol === 'https:') {
      channel = /^(www\.)?google\.(com|co\.cr)$/.test(ref.hostname) ? 'google_probable' : 'referral';
    }
    newVisit = true;
    const visit = { channel, entry: pageCode, expires: Date.now() + lifetime, sent: [] };
    try { sessionStorage.setItem(visitKey, JSON.stringify(visit)); } catch {}
    return visit;
  }
  let visit;
  function send(kind, first) {
    if (!receiver || !consent()) return;
    // Serialize a new, fixed-shape record. Debug details, referrers and form fields stay out.
    const body = JSON.stringify({ entry: visit.entry, page: pageCode, channel: visit.channel, kind, first });
    fetch(receiver + '/api/analytics', {
      method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-MPCR-Consent': 'v1' },
      // WebKit sends Origin: null in same-origin mode with no-referrer. The URL is pinned above.
      keepalive: true, mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'
    }).catch(() => {}); // No retries or persistent queue. Contact must always work.
  }
  function track(event, fields) {
    try {
      if (!consent()) return;
      if (!visit || visit.expires <= Date.now()) {
        start();
        if (event === 'landing_view' || !visit) return;
      }
      const data = { event, locale, route, ...fields, test: debug, channel: visit.channel, entry: visit.entry };
      if (event === 'whatsapp_click') {
        visit = readVisit() || visit;
        const kind = fields.mode === 'quote' ? 'quote' : fields.surface === 'assistant' ? 'quick' : 'direct';
        data.firstWhatsAppClick = visit.sent.length === 0;
        if (!visit.sent.includes(kind)) {
          visit.sent.push(kind);
          try { sessionStorage.setItem(visitKey, JSON.stringify(visit)); } catch {}
          if (!debug) send(kind, data.firstWhatsAppClick);
        }
      } else if (!debug && event === 'landing_view') send('visit', false);
      if (debug) {
        if (expires > Date.now()) Object.assign(data, { first, last });
        window.dispatchEvent(new CustomEvent('mpcr:test', { detail: data }));
      }
    } catch {}
  }
  function position(node) {
    if (node.matches('[data-assistant-toggle]')) return 'floating';
    if (node.closest('header')) return 'header';
    if (node.closest('footer')) return 'footer';
    if (node.closest('.premium-hero')) return 'hero';
    if (node.closest('.quote-landing')) return 'quote_page';
    if (node.closest('.premium-portfolio, .project-entry')) return 'portfolio';
    if (node.closest('.page-lead')) return route === '/contacto/' || route === '/en/contact/' ? 'contact' : 'hero';
    if (node.closest('.web-demos-action')) return 'case';
    if (node.closest('.service-detail-list')) return 'services';
    if (node.closest('.premium-contact, .closing')) return 'closing';
    return 'content';
  }
  window.mpcr = { track, reference, position };
  const direct = new Map();
  for (const link of document.links) {
    if (!link.href.startsWith(config.whatsappBase + '?') || link.closest('[data-quote-assistant]')) continue;
    const index = config.direct.findIndex(url => new URL(url).href === link.href);
    if (index < 0) continue;
    direct.set(link, index);
    link.href = directHref(index);
  }
  function refreshLinks() {
    for (const [link, index] of direct) link.href = directHref(index);
    document.dispatchEvent(new Event('mpcr:reference'));
  }
  function stop() {
    first = last = expires = visit = undefined;
    for (const base of ['mpcr.attribution.1', 'mpcr.visit.1']) {
      try { sessionStorage.removeItem(base); sessionStorage.removeItem(base + '.test'); } catch {}
    }
    refreshLinks();
  }
  function start() {
    if (!consent()) return stop();
    attribute();
    newVisit = false;
    visit = startVisit();
    refreshLinks();
    if (newVisit && visit) track('landing_view', {});
  }
  function show(open) {
    panel.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
    accept.disabled = protectedBrowser();
    const status = panel.querySelector('[data-analytics-status]');
    status.hidden = !open || readChoice() === undefined || protectedBrowser();
    const es = locale === 'es';
    status.textContent = consent()
      ? (es ? 'Medición activa. Pulsa Rechazar para retirar el permiso.' : 'Analytics is on. Choose Decline to withdraw consent.')
      : (es ? 'Medición desactivada.' : 'Analytics is off.');
    panel.querySelector('[data-analytics-protected]').hidden = protectedBrowser() === false;
    if (!open) panel.querySelector('details').open = false;
  }
  function choose(yes) {
    const wasEnabled = consent();
    const choice = { yes: yes && !protectedBrowser(), until: Date.now() + duration };
    try { localStorage.setItem(preference, JSON.stringify(choice)); volatileChoice = undefined; }
    catch { volatileChoice = choice; }
    show(false);
    if (!consent()) stop();
    else if (!wasEnabled) start();
    if (returnFocus) settings.focus();
    returnFocus = false;
  }
  let returnFocus = false;
  settings.hidden = false;
  settings.addEventListener('click', () => {
    returnFocus = true;
    show(true);
    panel.querySelector('details').open = true;
    decline.focus();
  });
  accept.addEventListener('click', () => choose(true));
  decline.addEventListener('click', () => choose(false));
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') { show(false); settings.focus({preventScroll:true}); returnFocus = false; }
  });
  // Never let a floating notice obscure a keyboard user's focused control.
  document.addEventListener('focusin', e => {
    if (panel.hidden || panel.contains(e.target) || e.target === settings
        || !e.target.matches('a,button,input,textarea,select,summary')) return;
    const a = panel.getBoundingClientRect(), b = e.target.getBoundingClientRect();
    if (a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left) {
      e.target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  });
  function reconcile() {
    if (!consent()) stop();
    else if (!visit || visit.expires <= Date.now()) start();
    show(readChoice() === undefined && !protectedBrowser());
  }
  window.addEventListener('storage', e => {
    if (e.key === preference || e.key === null) { volatileChoice = undefined; reconcile(); }
  });
  window.addEventListener('pageshow', e => { if (e.persisted) reconcile(); });
  reconcile();
  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.defaultPrevented) return;
    const placement = position(link);
    if (direct.has(link)) {
      const index = direct.get(link);
      link.href = directHref(index);
      const fields = { placement, mode: 'direct', service: config.serviceIds[index - 1] };
      track('cta_click', fields);
      track('whatsapp_click', fields);
    } else if (link.matches('.web-demos-action a, .hero-showcase, .hero-secondary, .mobile-hero-scene, .premium-project, .project-entry')
        && link.origin !== location.origin) {
      track('portfolio_outbound_click', { placement, project: link.hostname });
    }
  });
})();
