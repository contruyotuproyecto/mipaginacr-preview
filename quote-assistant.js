(() => {
  const assistant = document.querySelector('[data-quote-assistant]');
  if (!assistant || assistant.dataset.initialized === 'true') return;
  const configNode = assistant.querySelector('[data-assistant-config]');
  if (!configNode) return;
  const { steps, projectOrder, ui, maxDetails, locale, direct, whatsappBase, serviceIds, pageCode = "WEB" } = JSON.parse(configNode.textContent);
  const find = key => assistant.querySelector(`[data-assistant-${key}]`);
  const backdrop = document.querySelector('[data-assistant-backdrop]');
  const toggle = find('toggle'), panel = find('panel'), closeButton = find('close');
  const status = find('status'), progressContext = find('progress-context');
  const progress = find('progress'), progressFill = find('progress-fill');
  const form = find('form'), fieldset = find('fieldset'), question = find('question');
  const hint = find('hint'), options = find('options'), review = find('review');
  const reviewHeading = find('review-heading'), summary = find('summary');
  const stepActions = find('step-actions'), backButton = find('back'), nextButton = find('next');
  const reviewActions = find('review-actions'), details = find('details'), characterCount = find('count');
  const whatsappLink = find('whatsapp'), resetButton = find('reset'), error = find('error');
  const projectSummary = find('project-summary'), selectedVisual = find('selected-visual');
  const selectedTitle = find('selected-title'), changeProject = find('change-project'), body = find('body');
  if ([backdrop, toggle, panel, closeButton, status, progressContext, progress, progressFill, form, fieldset,
    question, hint, options, review, reviewHeading, summary, stepActions, backButton, nextButton,
    reviewActions, details, characterCount, whatsappLink, resetButton, error, projectSummary,
    selectedVisual, selectedTitle, changeProject, body].some(element => !element)) return;
  assistant.dataset.initialized = 'true';

  const templates = [...assistant.querySelectorAll('[data-assistant-project-template]')];
  const answers = Array(steps.length).fill('');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pageRegions = [...document.body.children].filter(region => region !== assistant && region !== backdrop);
  const styleProperties = {
    html: ['overflow', 'scroll-behavior'],
    body: ['position', 'top', 'left', 'right', 'width', 'overflow']
  };
  let currentStep = 0, isReviewing = false, pageLock = null, closeTimer = 0, lastOpener = toggle;
  const selectedOption = step => steps[step].options.find(option => option.value === answers[step]);
  const format = (text, values) => Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, value), text);
  const wellFormed = value => Array.from(value, character => {
    const code = character.codePointAt(0);
    return code >= 0xd800 && code <= 0xdfff ? '\ufffd' : character;
  }).join('');

  const shortcuts = find('shortcuts'), quick = find('direct'), restart = find('restart');
  const entry = document.querySelector('[data-quote-page-open]');
  const initialLabel = entry?.textContent;
  const key = 'mpcr.quote.1';
  const reference = () => window.mpcr?.reference() || pageCode;
  let placement = 'floating', attempt, handedOff = false;
  const projectIndex = () => steps[0].options.indexOf(selectedOption(0));
  function track(event, fields = {}) {
    window.mpcr?.track(event, { placement, attempt,
      service: serviceIds[projectIndex()], ...fields });
  }
  function updateQuickLink() {
    quick.href = direct[projectIndex() + 1].slice(0, -pageCode.length) + 'RAPIDO-' + reference();
  }
  function sync() {
    updateQuickLink();
    restart.hidden = !answers.some(Boolean);
    shortcuts.hidden = isReviewing;
    if (entry) entry.textContent = restart.hidden ? initialLabel : (locale === 'es' ? 'Continuar consulta' : 'Resume inquiry');
    // Store only validated option indexes, never the optional note.
    try {
      if (restart.hidden) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify({
        choices: steps.map((step, i) => step.options.indexOf(selectedOption(i))),
        currentStep, isReviewing, attempt
      }));
    } catch {}
  }
  function restore() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (!Array.isArray(saved?.choices) || saved.choices.length !== steps.length) return;
      steps.forEach((step, i) => {
        const n = saved.choices[i];
        answers[i] = Number.isInteger(n) ? step.options[n]?.value || '' : '';
      });
      const missing = answers.indexOf('');
      currentStep = Number.isInteger(saved.currentStep) && saved.currentStep >= 0 && saved.currentStep < steps.length
        ? Math.min(saved.currentStep, missing < 0 ? steps.length - 1 : missing) : 0;
      isReviewing = saved.isReviewing === true && missing < 0;
      if (typeof saved.attempt === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(saved.attempt)) attempt = saved.attempt;
    } catch {}
  }

  function snapshotStyles(element, properties) {
    return Object.fromEntries(properties.map(property => [property, element.style.getPropertyValue(property)]));
  }
  function restoreStyles(element, values, except = []) {
    Object.entries(values).forEach(([property, value]) => {
      if (except.includes(property)) return;
      if (value) element.style.setProperty(property, value);
      else element.style.removeProperty(property);
    });
  }
  function lockPage() {
    if (pageLock) return;
    pageLock = {
      scrollY: window.scrollY,
      htmlStyles: snapshotStyles(document.documentElement, styleProperties.html),
      bodyStyles: snapshotStyles(document.body, styleProperties.body),
      inertStates: pageRegions.map(region => [region, region.inert])
    };
    pageRegions.forEach(region => { region.inert = true; });
    document.documentElement.style.setProperty('overflow', 'hidden');
    document.documentElement.style.setProperty('scroll-behavior', 'auto');
    document.body.style.setProperty('position', 'fixed');
    document.body.style.setProperty('top', `${-pageLock.scrollY}px`);
    document.body.style.setProperty('left', '0');
    document.body.style.setProperty('right', '0');
    document.body.style.setProperty('width', '100%');
    document.body.style.setProperty('overflow', 'hidden');
  }
  function unlockPage() {
    if (!pageLock) return;
    const lock = pageLock;
    pageLock = null;
    lock.inertStates.forEach(([region, wasInert]) => { region.inert = wasInert; });
    restoreStyles(document.body, lock.bodyStyles);
    restoreStyles(document.documentElement, lock.htmlStyles, ['scroll-behavior']);
    document.documentElement.style.setProperty('scroll-behavior', 'auto');
    window.scrollTo(0, lock.scrollY);
    requestAnimationFrame(() => restoreStyles(document.documentElement, lock.htmlStyles));
  }
  function clearError() {
    error.hidden = true;
    error.textContent = '';
    details.removeAttribute('aria-invalid');
  }
  function setProgress(label, context, value) {
    status.textContent = label;
    progressContext.textContent = context;
    progress.setAttribute('aria-valuenow', String(value));
    progress.setAttribute('aria-valuetext', label);
    progressFill.style.transform = `scaleX(${value / steps.length})`;
  }
  function showProject(target, project) {
    target.textContent = project.label;
    if (project.price) {
      const price = document.createElement('span');
      price.className = 'quote-price';
      price.textContent = project.price;
      target.append(price);
    }
  }
  function renderProjectSummary() {
    const project = selectedOption(0);
    projectSummary.hidden = currentStep === 0 || isReviewing || !project;
    if (projectSummary.hidden) return;
    showProject(selectedTitle, project);
    const template = templates.find(template => template.dataset.projectValue === project.value);
    const visual = template?.content.querySelector('.quote-project-visual');
    selectedVisual.replaceChildren(...(visual ? [visual.cloneNode(true)] : []));
  }
  function selectAnswer(input, label, answer) {
    if (!steps[currentStep].options.some(option => option.value === answer)) return;
    answers[currentStep] = answer;
    sync();
    options.querySelectorAll('.quote-assistant-choice').forEach(choice => choice.classList.remove('is-selected'));
    label.classList.add('is-selected');
    input.checked = true;
    nextButton.disabled = false;
    clearError();
  }
  function renderQuestion(shouldFocus = false) {
    isReviewing = false;
    sync();
    assistant.classList.remove('is-reviewing');
    assistant.dataset.step = String(currentStep);
    fieldset.hidden = false;
    review.hidden = true;
    stepActions.hidden = false;
    reviewActions.hidden = true;
    clearError();
    const step = steps[currentStep];
    question.textContent = step.question;
    hint.textContent = step.hint;
    setProgress(format(ui.step, {current: currentStep + 1, total: steps.length}), currentStep === 0 ? ui.start : ui.choose, currentStep + 1);
    backButton.hidden = currentStep === 0;
    nextButton.firstChild.textContent = (currentStep === steps.length - 1 ? ui.seeReview : ui.next);
    nextButton.disabled = !selectedOption(currentStep);
    options.classList.toggle('is-project-options', currentStep === 0);
    // Display web prices together without reordering the saved choices.
    const choices = currentStep === 0 ? projectOrder.map(index => step.options[index]) : step.options;
    options.replaceChildren(...choices.map((option, index) => {
      const template = currentStep === 0 ? templates.find(template => template.dataset.projectValue === option.value) : null;
      const label = template ? template.content.firstElementChild.cloneNode(true) : document.createElement('label');
      const input = template ? label.querySelector('input') : document.createElement('input');
      if (!template) {
        label.className = 'quote-assistant-choice';
        const text = document.createElement('span');
        text.className = 'quote-choice-title';
        text.textContent = option.label;
        label.append(input, text);
      }
      const id = `quote-assistant-option-${currentStep}-${index}`;
      label.style.setProperty('--card-index', String(index));
      input.type = 'radio';
      input.name = `quote-assistant-step-${currentStep}`;
      input.id = id;
      input.value = option.value;
      input.checked = answers[currentStep] === option.value;
      if (input.checked) label.classList.add('is-selected');
      label.htmlFor = id;
      input.setAttribute('aria-describedby', 'quote-assistant-hint');
      input.addEventListener('change', () => selectAnswer(input, label, option.value));
      return label;
    }));
    renderProjectSummary();
    body.scrollTop = 0;
    if (shouldFocus) question.focus({ preventScroll: true });
  }
  function buildMessage() {
    const lines = [ui.greeting, ''];
    steps.forEach((step, index) => {
      if (index) lines.push('');
      lines.push(`${step.summaryLabel}: ${selectedOption(index)?.messageLabel ?? ''}`);
    });
    const extra = wellFormed(details.value.slice(0, maxDetails)).trim().replace(/\r?\n/g, '\r\n');
    if (extra) lines.push('', `${ui.detailLabel}: ${extra}`);
    return lines.join('\r\n');
  }
  function updateWhatsAppLink() {
    if (answers.some((_, index) => !selectedOption(index))) {
      whatsappLink.removeAttribute('href');
      return;
    }
    whatsappLink.href = whatsappBase + '?text=' + encodeURIComponent(buildMessage() + '\nRef: COTIZADOR-' + reference());
  }
  document.addEventListener('mpcr:reference', () => {
    updateQuickLink();
    if (isReviewing) updateWhatsAppLink();
  });
  function renderReview(shouldFocus = false) {
    const invalidStep = answers.findIndex((_, index) => !selectedOption(index));
    if (invalidStep !== -1) {
      currentStep = invalidStep;
      renderQuestion(true);
      error.textContent = ui.selectionError;
      error.hidden = false;
      return;
    }
    isReviewing = true;
    sync();
    assistant.classList.add('is-reviewing');
    clearError();
    fieldset.hidden = true;
    review.hidden = false;
    stepActions.hidden = true;
    reviewActions.hidden = false;
    renderProjectSummary();
    setProgress(ui.reviewStatus, ui.reviewContext, steps.length);
    summary.replaceChildren(...steps.map((step, index) => {
      const row = document.createElement('div'), content = document.createElement('div');
      const term = document.createElement('dt'), definition = document.createElement('dd'), edit = document.createElement('button');
      row.className = 'quote-assistant-summary-row';
      term.textContent = step.summaryLabel;
      if (index === 0) showProject(definition, selectedOption(index));
      else definition.textContent = selectedOption(index).label;
      edit.className = 'quote-assistant-edit';
      edit.type = 'button';
      edit.dataset.editStep = String(index);
      edit.setAttribute('aria-label', format(ui.editAnswer, {label: step.summaryLabel}));
      edit.textContent = ui.edit;
      content.append(term, definition);
      row.append(content, edit);
      return row;
    }));
    characterCount.textContent = String(details.value.length);
    updateWhatsAppLink();
    body.scrollTop = 0;
    if (shouldFocus) reviewHeading.focus({ preventScroll: true });
  }
  function advance() {
    if (!selectedOption(currentStep)) {
      error.textContent = ui.selectionError;
      error.hidden = false;
      return;
    }
    track('quote_step_completed', { step: currentStep + 1 });
    if (currentStep < steps.length - 1) {
      // FLIP only the visual thumbnail; questions and controls are immediately usable.
      const visual = currentStep === 0 ? options.querySelector('.is-selected .quote-project-visual') : null;
      const from = visual?.getBoundingClientRect();
      currentStep += 1;
      renderQuestion(true);
      if (from && !reducedMotion.matches && selectedVisual.animate) {
        const to = selectedVisual.getBoundingClientRect();
        if (to.width && to.height) selectedVisual.animate([
          { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: .7 },
          { transform: 'none', opacity: 1 }
        ], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
      return;
    }
    renderReview(true);
    track('quote_review');
  }
  function openAssistant(opener = toggle, origin = 'cta') {
    placement = window.mpcr?.position(opener) || 'content';
    handedOff = false;
    attempt ||= crypto.randomUUID?.();
    const resume = answers.some(Boolean);
    const project = opener.dataset.quoteProject;
    if (project && !resume && steps[0].options.some(option => option.value === project)) {
      answers[0] = project;
      currentStep = 0;
      isReviewing = false;
    }
    if (isReviewing) renderReview();
    else renderQuestion();
    if (origin === 'cta') track('cta_click', { mode: 'quote' });
    track('quote_open', { origin: resume ? 'resume' : origin });
    lastOpener = opener;
    window.clearTimeout(closeTimer);
    assistant.classList.remove('is-closing');
    panel.inert = false;
    lockPage();
    backdrop.hidden = false;
    panel.hidden = false;
    assistant.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      backdrop.classList.add('is-visible');
      if (isReviewing) reviewHeading.focus({ preventScroll: true });
      else question.focus({ preventScroll: true });
    });
  }
  function reset() {
    attempt = crypto.randomUUID?.();
    answers.fill('');
    details.value = '';
    whatsappLink.removeAttribute('href');
    characterCount.textContent = '0';
    currentStep = 0;
    renderQuestion(true);
    track('quote_open', { origin: 'restart' });
  }
  function closeAssistant(restoreFocus = true) {
    if (panel.hidden || assistant.classList.contains('is-closing')) return;
    if (!handedOff && !isReviewing) track('quote_close', { step: currentStep + 1 });
    assistant.classList.remove('is-open');
    assistant.classList.add('is-closing');
    panel.inert = true;
    toggle.setAttribute('aria-expanded', 'false');
    backdrop.classList.remove('is-visible');
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      panel.hidden = true;
      panel.inert = false;
      backdrop.hidden = true;
      assistant.classList.remove('is-closing');
      unlockPage();
      if (restoreFocus) {
        const opener = lastOpener;
        const visible = opener?.isConnected && opener.getClientRects().length > 0 &&
          getComputedStyle(opener).visibility !== 'hidden' && !opener.closest('[hidden], [inert]');
        (visible ? opener : document.querySelector('main') || toggle).focus({ preventScroll: true });
      }
    }, reducedMotion.matches ? 130 : 180);
  }
  toggle.addEventListener('click', () => {
    if (panel.hidden) openAssistant();
    else closeAssistant();
  });
  document.addEventListener('click', event => {
    const opener = event.target.closest('[data-quote-assistant-open]');
    if (!opener) return;
    event.preventDefault();
    openAssistant(opener);
  });
  closeButton.addEventListener('click', () => closeAssistant());
  whatsappLink.addEventListener('click', event => {
    if (answers.some((_, index) => !selectedOption(index))) { event.preventDefault(); renderReview(true); return; }
    if (details.value.length > maxDetails) {
      event.preventDefault();
      details.setAttribute('aria-invalid', 'true');
      error.textContent = ui.detailError;
      error.hidden = false;
      details.focus();
      return;
    }
    updateWhatsAppLink();
    handoff('quote');
    closeAssistant();
  });
  backButton.addEventListener('click', () => { if (currentStep > 0) { currentStep -= 1; renderQuestion(true); } });
  changeProject.addEventListener('click', () => { currentStep = 0; renderQuestion(true); });
  nextButton.addEventListener('click', advance);
  form.addEventListener('submit', event => { event.preventDefault(); if (!isReviewing) advance(); });
  summary.addEventListener('click', event => {
    const edit = event.target.closest('[data-edit-step]');
    if (!edit) return;
    const step = Number(edit.dataset.editStep);
    if (!Number.isInteger(step) || step < 0 || step >= steps.length) return;
    currentStep = step;
    renderQuestion(true);
  });
  details.addEventListener('input', () => {
    details.value = wellFormed(details.value.slice(0, maxDetails));
    characterCount.textContent = String(details.value.length);
    clearError();
    updateWhatsAppLink();
  });
  function handoff(mode) {
    handedOff = true;
    track('cta_click', { mode, surface: 'assistant' });
    track('whatsapp_click', { mode, surface: 'assistant' });
  }
  quick.addEventListener('click', () => {
    sync();
    handoff('direct');
    closeAssistant();
  });
  restart.addEventListener('click', reset);
  resetButton.addEventListener('click', reset);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); closeAssistant(); }
  });
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter(element => {
        if (element.closest('[hidden]') || !element.getClientRects().length) return false;
        if (element instanceof HTMLInputElement && element.type === 'radio') {
          const radios = [...options.querySelectorAll('input[type="radio"]')];
          return element === (radios.find(radio => radio.checked) || radios[0]);
        }
        return true;
      });
    if (!focusable.length) { event.preventDefault(); closeButton.focus(); return; }
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !focusable.includes(document.activeElement))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
      event.preventDefault(); first.focus();
    }
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) panel.getAnimations({subtree: true}).forEach(animation => animation.cancel());
  });
  restore();
  if (isReviewing) renderReview();
  else renderQuestion();
  assistant.hidden = false;
  const params = new URLSearchParams(location.search);
  const onContactPage = /^\/(contacto|en\/contact)\/?$/.test(location.pathname);
  if ((entry && params.get('resume') === '1') || (onContactPage && params.get('cotizar') === '1')) {
    openAssistant(entry || document.getElementById('cotizar') || toggle, 'auto');
  }
})();
