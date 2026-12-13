const menu = document.querySelector('.menu');
const navigation = document.querySelector('#navigation');

function setMenu(open) {
  navigation.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}
menu.addEventListener('click', event => {
  const opening = !navigation.classList.contains('open');
  setMenu(opening);
  if (opening && !event.detail) navigation.querySelector('a').focus();
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
  if (!event.target.closest('.sticker')) closeNotes();
});
document.addEventListener('keydown', event => {
  document.documentElement.classList.add('keys-active');
  if (event.key === 'Escape') {
    if (navigation.classList.contains('open')) {
      setMenu(false);
      menu.focus();
    }
    closeNotes();
  }
});
document.addEventListener('pointerdown', () => document.documentElement.classList.remove('keys-active'));
document.addEventListener('focusin', event => {
  if (!event.target.closest('.nav-inner')) setMenu(false);
  if (!event.target.closest('.sticker')) closeNotes();
});

const stage = document.querySelector('.stage');
const stickers = document.querySelectorAll('.sticker');
const reset = document.querySelector('.reset');
const hint = document.querySelector('.hint');
const rays = document.querySelector('.rays');

function closeNotes() {
  for (const sticker of stickers) {
    sticker.classList.remove('active');
    sticker.querySelector('button').setAttribute('aria-expanded', 'false');
    sticker.querySelector('.note').hidden = true;
  }
}

function toggleNote(sticker) {
  const note = sticker.querySelector('.note');
  const open = note.hidden;
  closeNotes();
  if (!open) return;
  sticker.classList.add('active');
  sticker.querySelector('button').setAttribute('aria-expanded','true');
  note.hidden = false;
  note.style.removeProperty('translate');
  const bounds = stage.getBoundingClientRect();
  const box = note.getBoundingClientRect();
  const shiftX = Math.max(bounds.left + 10 - box.left, Math.min(0, bounds.right - box.right - 10));
  const shiftY = box.bottom > bounds.bottom - 20 ? -box.height - sticker.offsetHeight - 16 : 0;
  note.style.translate = shiftX + 'px ' + shiftY + 'px';
}

function resetStickers() {
  closeNotes();
  for (const sticker of stickers) {
    sticker.style.removeProperty('--dx');
    sticker.style.removeProperty('--dy');
  }
  reset.hidden = true;
  hint.hidden = false;
  rays.style.visibility = '';
}
reset.addEventListener('click', () => {
  resetStickers();
  document.querySelector('.computer button').focus({preventScroll:true});
});
window.addEventListener('resize', resetStickers);

for (const sticker of stickers) {
  const button = sticker.querySelector('button');
  let start;
  let dragged = false;
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    start = {
      x: event.clientX, y: event.clientY,
      box: sticker.getBoundingClientRect(), bounds: stage.getBoundingClientRect(),
      dx: parseFloat(sticker.style.getPropertyValue('--dx')) || 0,
      dy: parseFloat(sticker.style.getPropertyValue('--dy')) || 0
    };
    dragged = false;
  });
  button.addEventListener('pointermove', event => {
    if (!start || !button.hasPointerCapture(event.pointerId)) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    if (!dragged) {
      dragged = true;
      closeNotes();
      sticker.classList.add('moving');
      reset.hidden = false;
      if (sticker.contains(hint)) hint.hidden = true;
      if (sticker.classList.contains('camera')) rays.style.visibility = 'hidden';
    }
    const {bounds, box} = start;
    const x = Math.max(bounds.left - box.left + 8, Math.min(dx, bounds.right - box.right - 8));
    const y = Math.max(bounds.top - box.top + menu.parentElement.offsetHeight, Math.min(dy, bounds.bottom - box.bottom - 52));
    sticker.style.setProperty('--dx', start.dx + x + 'px');
    sticker.style.setProperty('--dy', start.dy + y + 'px');
  });
  button.addEventListener('lostpointercapture', () => {
    sticker.classList.remove('moving');
    start = null;
  });
  button.addEventListener('click', event => {
    if (!dragged || !event.detail) toggleNote(sticker);
  });
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in-view');
      observer.unobserve(entry.target);
    }
  }, {threshold: .6});
  document.querySelectorAll('.underline').forEach(node => observer.observe(node));
}

// Keep the displayed value and the pending operation separate, like a pocket calculator.
const display = document.querySelector('output');
const keys = document.querySelector('.keys');
const operations = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b
};
let value = Math.PI;
let previous = 0;
let operation = '';
let replace = true;
let operandEntered = false;

function showNumber(number) {
  value = number;
  replace = true;
  if (!Number.isFinite(number)) {
    display.textContent = 'Error';
    operation = '';
    return;
  }
  const rounded = String(Number(number.toPrecision(9)));
  display.textContent = rounded.length > 10 ? number.toExponential(3) : rounded;
}
function calculate(key) {
  if (key === 'clear' || !Number.isFinite(value)) {
    operation = '';
    operandEntered = false;
    showNumber(0);
    if (key === 'clear') return;
  }
  if (key in operations || key === '=') {
    if (operation && (operandEntered || key === '=')) {
      showNumber(operations[operation](previous, value));
      if (!Number.isFinite(value)) return;
    }
    previous = value;
    operation = key === '=' ? '' : key;
    replace = true;
    operandEntered = false;
    return;
  }
  operandEntered = true;
  if (key === 'pi') return showNumber(Math.PI);
  if (key === 'sign') return showNumber(-value);
  let digits = replace ? '0' : display.textContent;
  if (key === 'back') {
    digits = digits.slice(0, -1) || '0';
  } else {
    if (digits.length >= 10 || (key === '.' && digits.includes('.'))) return;
    digits = digits === '0' && key !== '.' ? key : digits + key;
  }
  display.textContent = digits;
  value = Number(digits);
  replace = false;
}
keys.addEventListener('click', event => {
  const key = event.target.closest('button');
  if (key) calculate(key.dataset.key || key.textContent);
});
keys.addEventListener('keydown', event => {
  const shortcuts = {Escape: 'clear', Backspace: 'back'};
  if (!/^[0-9.+*/=-]$/.test(event.key) && !(event.key in shortcuts)) return;
  event.preventDefault();
  calculate(shortcuts[event.key] || event.key);
});

const form = document.querySelector('form');
const statusLine = document.querySelector('#status');
const send = form.querySelector('button');
const sendLabel = send.querySelector('span');
const onGitHubPages = location.hostname.endsWith('.github.io');

if (onGitHubPages) {
  document.querySelector('#contact-instructions').textContent =
    'Draft your message here, then copy it and send it to me on LinkedIn.';
  sendLabel.textContent = 'Copy message';
  send.querySelector('svg').remove();
}

async function copyDraft(fields) {
  const draft = [fields.subject, fields.message, fields.name + ' · ' + fields.email].join('\n\n');
  try {
    await navigator.clipboard.writeText(draft);
    const linkedIn = document.querySelector('.profile-links a').cloneNode(true);
    linkedIn.textContent = 'Open LinkedIn';
    statusLine.replaceChildren('Message copied. ', linkedIn, ' to send it.');
  } catch {
    statusLine.textContent = 'Clipboard access is blocked. Copy the text manually to send it on LinkedIn.';
  }
}

form.addEventListener('input', event => event.target.setCustomValidity(''));
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (send.disabled) return;
  for (const field of form.querySelectorAll('[required]')) {
    if (field.value.trim()) continue;
    field.setCustomValidity('Please fill out this field.');
    field.reportValidity();
    return;
  }
  const fields = Object.fromEntries(new FormData(form));
  if (onGitHubPages) return copyDraft(fields);
  const inputs = form.querySelectorAll('[required]');
  inputs.forEach(input => { input.readOnly = true; });
  send.disabled = true;
  sendLabel.textContent = 'Sending…';
  statusLine.textContent = '';
  statusLine.classList.remove('error');
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(fields),
      signal: AbortSignal.timeout(25000)
    });
    const result = await response.json();
    if (!response.ok || !result.sent) throw new Error(result.error || 'unavailable');
    form.reset();
    statusLine.textContent = 'Message sent. Thanks for getting in touch!';
  } catch (error) {
    statusLine.classList.add('error');
    const messages = {
      invalid: 'Check your name, email, subject and message, then try again.',
      limit: 'Please wait a minute before sending another message.'
    };
    statusLine.textContent = messages[error.message] || 'Couldn’t confirm delivery. Try again later or reach me on LinkedIn.';
  } finally {
    inputs.forEach(input => { input.readOnly = false; });
    send.disabled = false;
    sendLabel.textContent = 'Send message';
    const buttonTop = send.getBoundingClientRect().top;
    if (buttonTop >= 0 && buttonTop < window.innerHeight) {
      statusLine.scrollIntoView({block: 'nearest'});
    }
  }
});
