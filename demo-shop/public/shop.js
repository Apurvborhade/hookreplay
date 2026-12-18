const POLL_MS = 1000;
const byId = (id) => document.getElementById(id);

let broken = false;

// Kept for this tab only, because the URL contains the endpoint's secret token.
const hookUrlInput = byId('hook-url');
hookUrlInput.value = sessionStorage.getItem('hookUrl') ?? '';
hookUrlInput.addEventListener('input', () => {
  sessionStorage.setItem('hookUrl', hookUrlInput.value);
});
byId('setup').open = !hookUrlInput.value;
byId('forward-url').textContent = `${location.origin}/webhook`;

function setText(element, text) {
  // Writing the same text again would make screen readers repeat it on every check.
  if (element.textContent !== text) element.textContent = text;
}

function logItem({ at, attempt, result }) {
  const item = document.createElement('li');
  const time = new Date(at).toLocaleTimeString();
  item.textContent = `${time}${attempt ? `, attempt ${attempt}` : ''}: ${result}`;
  return item;
}

function render(state) {
  broken = state.broken;
  byId('hookreplay-link').href = state.hookReplayUrl;
  const status = byId('order-status');
  setText(status, state.order.status);
  status.classList.toggle('paid', state.order.status === 'PAID');
  setText(
    byId('shop-health'),
    broken
      ? 'The shop is broken: its webhook route answers 500.'
      : 'The shop is working: its webhook route accepts payments.',
  );
  setText(byId('toggle'), broken ? 'Fix the shop' : 'Break the shop');
  byId('log-empty').hidden = state.log.length > 0;
  byId('log').replaceChildren(...state.log.map(logItem));
}

async function call(path, options) {
  const res = await fetch(path, options);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return body;
}

async function act(path, { body, done = '' } = {}) {
  setText(byId('message'), '');
  try {
    render(
      await call(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      }),
    );
    setText(byId('message'), done);
  } catch (err) {
    setText(byId('message'), err.message);
  }
}

byId('pay').addEventListener('click', async () => {
  byId('pay').disabled = true;
  await act('/api/pay', {
    body: { hookUrl: hookUrlInput.value },
    done: 'Payment made. The webhook was sent to HookReplay.',
  });
  byId('pay').disabled = false;
});
byId('toggle').addEventListener('click', () => act(broken ? '/api/fix' : '/api/break'));
byId('reset').addEventListener('click', () => act('/api/reset'));

async function poll() {
  try {
    render(await call('/api/state'));
  } catch {
    setText(byId('shop-health'), 'The shop is not responding. Is it still running?');
  }
  setTimeout(poll, POLL_MS);
}
poll();
