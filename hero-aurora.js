// Approved mobile Aurora. No external requests or motion controls.
(() => {
  document.documentElement.dataset.heroEffect = 'aurora';
  document.addEventListener('DOMContentLoaded', () => {
    const hero = document.querySelector('.premium-hero');
    const title = document.querySelector('#home-title');
    if (!hero || !title) return;
    const layer = document.createElement('div');
    layer.className = 'hero-atmosphere';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    hero.prepend(layer);
    if (!window.matchMedia('(max-width: 600px)').matches) return;
    const label = title.textContent;
    title.setAttribute('aria-label', label);
    title.replaceChildren();
    let index = 0;
    for (const word of label.split(/(\s+)/)) {
      if (/^\s+$/.test(word)) { title.append(word); continue; }
      const span = document.createElement('span');
      span.className = 'hero-word';
      if (/^(crecer|grow)/i.test(word)) span.classList.add('premium-hero-accent');
      span.setAttribute('aria-hidden', 'true');
      for (const letter of word) {
        const char = document.createElement('span');
        char.textContent = letter;
        char.style.setProperty('--delay', `${index++ * 16}ms`);
        span.append(char);
      }
      title.append(span);
    }

  });
})();
