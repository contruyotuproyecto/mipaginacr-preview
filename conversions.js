(() => {
  const { route, commercial } = document.currentScript.dataset;
  const locale = document.documentElement.lang;
  const params = new URLSearchParams(location.search);
  const debug = ['localhost', '127.0.0.1'].includes(location.hostname) && params.has('debug_events');
  // Empty until a first-party receiver and consent mechanism are approved.
  const endpoint = '';
  const allowed = navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1';
  const consent = () => allowed && (debug || (endpoint && window.miPaginaAnalyticsConsent === true));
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
  const key = 'mpcr.attribution.1';
  const lifetime = 30 * 60 * 1000;
  function clean(entry) {
    if (!entry || !sources.includes(entry.source) || !media.includes(entry.medium)
      || typeof entry.campaign !== 'string' || !Object.hasOwn(campaigns, entry.campaign)
      || !creatives.includes(entry.creative)) return null;
    const { source, medium, campaign, creative, term } = entry;
    return { source, medium, campaign, creative, term: terms.includes(term) ? term : undefined };
  }
  let first, last, expires;
  if (allowed) {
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
  const reference = () => last && expires > Date.now()
    ? campaigns[last.campaign] + '-' + last.creative.toUpperCase() : 'WEB';
  function track(event, fields) {
    try {
      if (!consent()) return;
      const data = { event, locale, route, ...fields, test: debug };
      if (expires > Date.now()) Object.assign(data, { first, last });
      if (debug) window.dispatchEvent(new CustomEvent('mpcr:test', { detail: data }));
      else if (/^\/[a-z0-9][a-z0-9/-]*$/.test(endpoint)) {
        fetch(endpoint, { method: 'POST', body: JSON.stringify(data), keepalive: true,
          mode: 'same-origin', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' }).catch(() => {});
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
    if (node.closest('.premium-contact')) return 'closing';
    return 'content';
  }
  window.mpcr = { track, reference, position };
  const config = JSON.parse(document.querySelector('[data-assistant-config]').textContent);
  const direct = new Map();
  for (const link of document.links) {
    if (!link.href.startsWith(config.whatsappBase + '?') || link.closest('[data-quote-assistant]')) continue;
    const index = config.direct.findIndex(url => new URL(url).href === link.href);
    if (index < 0) continue;
    direct.set(link, index);
    link.href = config.direct[index].replace(/WEB$/, reference());
  }
  if (commercial && incoming && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') track('landing_view', {});
  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.defaultPrevented) return;
    const placement = position(link);
    if (direct.has(link)) {
      const index = direct.get(link);
      link.href = config.direct[index].replace(/WEB$/, reference());
      const fields = { placement, mode: 'direct', service: config.serviceIds[index - 1] };
      track('cta_click', fields);
      track('whatsapp_click', fields);
    } else if (link.matches('.web-demos-action a, .hero-showcase, .hero-secondary, .mobile-hero-scene, .premium-project, .project-entry')
        && link.origin !== location.origin) {
      track('portfolio_outbound_click', { placement, project: link.hostname });
    }
  });
})();
