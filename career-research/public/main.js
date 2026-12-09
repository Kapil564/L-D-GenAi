const form = document.getElementById('career-form');
const submitBtn = document.getElementById('submit-btn');
const statusBadge = document.getElementById('status-badge');
const errorBanner = document.getElementById('error-banner');
const outputBox = document.getElementById('output-box');

const PRESETS = {
  backend: {
    targetRole: 'Backend Developer',
    currentSkills: 'JavaScript, Node.js, Express, MongoDB',
    experienceLevel: 'Fresher',
    location: 'India',
    weeksAvailable: '8',
  },
  aiEngineer: {
    targetRole: 'AI Engineer',
    currentSkills: 'Python, SQL, REST APIs',
    experienceLevel: 'Mid-level',
    location: 'United States',
    weeksAvailable: '12',
  },
};

const announcer = document.createElement('div');
announcer.setAttribute('aria-live', 'polite');
announcer.classList.add('visually-hidden');
document.body.append(announcer);

let announceTimer;
const linkError = (el, shown) => {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
};

const syncAria = (el, announce = false) => {
  if (!el.matches?.('input, textarea')) return;
  const invalid = el.matches(':user-invalid') || el.classList.contains('user-invalid-fallback');
  el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
  linkError(el, invalid);

  if (invalid && announce && el.dataset.error) {
    const errEl = document.getElementById(el.dataset.error);
    if (errEl) {
      clearTimeout(announceTimer);
      announceTimer = setTimeout(() => {
        announcer.textContent = errEl.textContent.trim();
      }, 300);
    }
  }
};

const trimValidityCheck = (el) => {
  if (!el.matches('input[type="text"], textarea')) return;
  if (el.id === 'weeksAvailable') {
    const val = el.value.trim();
    if (val.length === 0) {
      el.setCustomValidity('');
      return;
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < 1 || num > 52) {
      el.setCustomValidity('Enter a whole number from 1 to 52.');
    } else {
      el.setCustomValidity('');
    }
    return;
  }

  if (el.required && el.value.trim().length === 0 && el.value.length > 0) {
    el.setCustomValidity('Please enter non-whitespace text.');
  } else {
    el.setCustomValidity('');
  }
};

form.querySelectorAll('input, textarea').forEach((el) => el.setAttribute('aria-invalid', 'false'));

form.addEventListener('blur', (e) => {
  trimValidityCheck(e.target);
  syncAria(e.target, true);
}, true);

form.addEventListener('input', (e) => {
  trimValidityCheck(e.target);
  syncAria(e.target, false);
});

form.addEventListener('invalid', (e) => {
  if (!CSS.supports('selector(:user-invalid)')) {
    e.target.classList.add('user-invalid-fallback');
  }
  syncAria(e.target, false);
}, true);

form.addEventListener('reset', () => {
  setTimeout(() => {
    form.querySelectorAll('input, textarea').forEach((el) => {
      el.setCustomValidity('');
      el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
      syncAria(el, false);
    });
    errorBanner.hidden = true;
    errorBanner.textContent = '';
    statusBadge.textContent = 'Idle';
    statusBadge.removeAttribute('data-state');
    outputBox.innerHTML = '<p class="placeholder-text">Submit a career profile to generate a gap analysis and roadmap.</p>';
  });
});

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = PRESETS[btn.dataset.preset];
    if (!preset) return;
    form.elements.targetRole.value = preset.targetRole;
    form.elements.currentSkills.value = preset.currentSkills;
    form.elements.location.value = preset.location;
    form.elements.weeksAvailable.value = preset.weeksAvailable;
    const expRadio = form.querySelector(`input[name="experienceLevel"][value="${preset.experienceLevel}"]`);
    if (expRadio) expRadio.checked = true;
    form.querySelectorAll('input, textarea').forEach((el) => {
      el.setCustomValidity('');
      syncAria(el, false);
    });
  });
});

const appendInlineMarkdown = (parent, text) => {
  const tokenRe = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.append(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    if (match[1] !== undefined) {
      const code = document.createElement('code');
      code.textContent = match[1];
      parent.append(code);
    } else if (match[2] !== undefined) {
      const strong = document.createElement('strong');
      strong.textContent = match[2];
      parent.append(strong);
    } else if (match[3] !== undefined) {
      const em = document.createElement('em');
      em.textContent = match[3];
      parent.append(em);
    } else if (match[4] !== undefined && match[5] !== undefined) {
      const link = document.createElement('a');
      link.href = match[5];
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = match[4];
      parent.append(link);
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.append(document.createTextNode(text.slice(lastIndex)));
  }
};

const renderMarkdown = (container, markdown) => {
  const fragment = document.createDocumentFragment();
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  let inCode = false;
  let codeLines = [];
  let paraLines = [];
  let listEl = null;
  let listTag = null;

  const flushParagraph = () => {
    if (paraLines.length === 0) return;
    const p = document.createElement('p');
    appendInlineMarkdown(p, paraLines.join(' '));
    fragment.append(p);
    paraLines = [];
  };

  const flushList = () => {
    if (!listEl) return;
    fragment.append(listEl);
    listEl = null;
    listTag = null;
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      flushParagraph();
      flushList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = codeLines.join('\n');
        pre.append(code);
        fragment.append(pre);
        inCode = false;
        codeLines = [];
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushParagraph();
      flushList();
      fragment.append(document.createElement('hr'));
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const h = document.createElement(`h${headingMatch[1].length}`);
      appendInlineMarkdown(h, headingMatch[2]);
      fragment.append(h);
      continue;
    }

    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      const bq = document.createElement('blockquote');
      appendInlineMarkdown(bq, quoteMatch[1]);
      fragment.append(bq);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (listTag !== 'ul') {
        flushList();
        listEl = document.createElement('ul');
        listTag = 'ul';
      }
      const li = document.createElement('li');
      appendInlineMarkdown(li, ulMatch[1]);
      listEl.append(li);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (listTag !== 'ol') {
        flushList();
        listEl = document.createElement('ol');
        listTag = 'ol';
      }
      const li = document.createElement('li');
      appendInlineMarkdown(li, olMatch[1]);
      listEl.append(li);
      continue;
    }

    flushList();
    paraLines.push(trimmed);
  }

  if (inCode && codeLines.length > 0) {
    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = codeLines.join('\n');
    pre.append(code);
    fragment.append(pre);
  }
  flushParagraph();
  flushList();

  container.replaceChildren(fragment);
};

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBanner.hidden = true;
  errorBanner.textContent = '';

  for (const el of form.elements) {
    trimValidityCheck(el);
  }

  if (!form.checkValidity()) {
    const firstInvalid = form.querySelector(':invalid');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  const formData = new FormData(form);
  const rawSkills = String(formData.get('currentSkills') || '');
  const currentSkills = rawSkills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const payload = {
    targetRole: String(formData.get('targetRole') || '').trim(),
    currentSkills,
    experienceLevel: String(formData.get('experienceLevel') || '').trim(),
    location: String(formData.get('location') || '').trim(),
  };

  const weeksRaw = String(formData.get('weeksAvailable') || '').trim();
  if (weeksRaw.length > 0) {
    payload.weeksAvailable = Number(weeksRaw);
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Analyzing...';
  statusBadge.textContent = 'Loading';
  statusBadge.dataset.state = 'loading';

  try {
    const res = await fetch('/career/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(body.error || `Request failed with status ${res.status}`);
    }

    renderMarkdown(outputBox, body.response || '');
    statusBadge.textContent = '200 OK';
    statusBadge.dataset.state = 'success';
  } catch (err) {
    errorBanner.textContent = err.message || 'Unable to complete career research.';
    errorBanner.hidden = false;
    statusBadge.textContent = 'Error';
    statusBadge.dataset.state = 'error';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Analyze Career Path';
  }
});
