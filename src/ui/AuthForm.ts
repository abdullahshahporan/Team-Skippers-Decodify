import { loadOnline } from '@/online';
import { cleanName } from '@/online/progress';

/**
 * Sign in / create account as a real HTML form over the canvas: native inputs give
 * phones the right keyboard and let password managers work.
 */

const STYLE = `
.dfy-auth { --bg: rgba(5, 9, 22, 0.78); --panel: #14213f; --line: #2b4470; --text: #eaf3ff;
  --muted: #a9bcd4; --accent: #2f9e6e; --focus: #ffd166; --error: #ffb4b4; --ok: #b7f0c8;
  position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; padding: 12px;
  background: var(--bg); font: 16px/1.4 system-ui, sans-serif; color: var(--text); overflow-y: auto; }
.dfy-auth form { width: min(380px, 100%); background: var(--panel); border: 1px solid var(--line);
  border-radius: 12px; padding: 18px; display: grid; gap: 10px; }
.dfy-auth h2 { margin: 0; font-size: 22px; }
.dfy-auth .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.dfy-auth label { display: grid; gap: 4px; font-size: 14px; color: var(--muted); }
.dfy-auth input { font: inherit; color: var(--text); background: #0b1228; border: 1px solid var(--line);
  border-radius: 8px; padding: 9px 10px; min-width: 0; }
.dfy-auth button { font: inherit; color: var(--text); background: #22314f; border: 1px solid var(--line);
  border-radius: 8px; padding: 9px 12px; cursor: pointer; }
.dfy-auth button:hover { background: #2b3d61; }
.dfy-auth button.primary { background: var(--accent); border-color: var(--accent); font-weight: 600; }
.dfy-auth button.link { background: none; border: none; padding: 2px; color: var(--muted); text-decoration: underline; justify-self: start; }
.dfy-auth .tabs button[aria-selected="true"] { border-color: var(--focus); color: var(--focus); }
.dfy-auth button:disabled { opacity: 0.6; cursor: progress; }
.dfy-auth input:focus-visible, .dfy-auth button:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.dfy-auth .msg { min-height: 1.4em; margin: 0; font-size: 14px; }
.dfy-auth .msg.error { color: var(--error); }
.dfy-auth .msg.ok { color: var(--ok); }
.dfy-auth .hint { margin: 0; font-size: 13px; color: var(--muted); }
.dfy-auth [hidden] { display: none !important; }
`;

const ERRORS: Record<string, string> = {
  'auth/invalid-email': 'That email address does not look right.',
  'auth/missing-email': 'Type your email address first.',
  'auth/missing-password': 'Type your password.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/email-already-in-use': 'This email already has an account. Use Sign in.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'No account with this email. Use Create account.',
  'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
  'auth/network-request-failed': 'No internet connection. Try again when you are online.',
  'auth/popup-blocked': 'The browser blocked the Google window. Allow pop-ups, or use email.',
  'auth/unauthorized-domain': 'Google sign-in is not allowed on this website yet.',
  'auth/operation-not-allowed': 'This sign-in method is turned off for this game.',
};

function friendly(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  return ERRORS[code] ?? 'Something went wrong. Please try again.';
}

let open = false;

/** Opens the form. Resolves when it closes (signed in, or closed by the player). */
export function openAuthForm(): Promise<void> {
  if (open) return Promise.resolve();
  open = true;

  if (!document.getElementById('dfy-auth-style')) {
    const style = document.createElement('style');
    style.id = 'dfy-auth-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  const root = document.createElement('div');
  root.className = 'dfy-auth';
  root.innerHTML = `
    <form novalidate aria-labelledby="dfy-auth-title">
      <h2 id="dfy-auth-title">Your Decodify account</h2>
      <p class="hint">Save your progress and get on the leaderboard.</p>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" data-mode="in" aria-selected="true">Sign in</button>
        <button type="button" role="tab" data-mode="up" aria-selected="false">Create account</button>
      </div>
      <label data-only="up" hidden>Player name (shown on the leaderboard)
        <input name="name" autocomplete="nickname" maxlength="16" placeholder="3 to 16 letters or numbers">
      </label>
      <label>Email
        <input name="email" type="email" autocomplete="email" inputmode="email" required>
      </label>
      <label>Password
        <input name="password" type="password" autocomplete="current-password" minlength="6" required>
      </label>
      <p class="msg" role="status" aria-live="polite"></p>
      <button type="submit" class="primary">Sign in</button>
      <button type="button" data-action="google">Continue with Google</button>
      <button type="button" class="link" data-action="reset" data-only="in">Forgot password?</button>
      <button type="button" data-action="close">Close</button>
    </form>`;

  const form = root.querySelector('form') as HTMLFormElement;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const msg = root.querySelector('.msg') as HTMLParagraphElement;
  const submit = form.querySelector('button[type="submit"]') as HTMLButtonElement;
  const buttons = [...form.querySelectorAll('button')];
  let mode: 'in' | 'up' = 'in';

  const say = (text: string, kind: 'error' | 'ok' | '' = '') => {
    msg.textContent = text;
    msg.className = `msg ${kind}`;
  };
  const busy = (on: boolean) => buttons.forEach((b) => (b.disabled = on && b.dataset.action !== 'close'));

  const setMode = (next: 'in' | 'up') => {
    mode = next;
    form.querySelectorAll<HTMLElement>('[data-only]').forEach((el) => (el.hidden = el.dataset.only !== mode));
    form.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.mode === mode)));
    submit.textContent = mode === 'in' ? 'Sign in' : 'Create account';
    field('password').autocomplete = mode === 'in' ? 'current-password' : 'new-password';
    say('');
  };

  return new Promise<void>((resolve) => {
    const close = () => {
      root.remove();
      open = false;
      resolve();
    };

    const run = async (task: () => Promise<void>, done?: string) => {
      busy(true);
      say('Please wait...');
      try {
        await task();
        if (done) say(done, 'ok');
        else close();
      } catch (error) {
        if ((error as { code?: string })?.code === 'auth/popup-closed-by-user') say('');
        else say(friendly(error), 'error');
      } finally {
        busy(false);
      }
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const email = field('email').value.trim();
      const password = field('password').value;
      if (mode === 'up') {
        const name = cleanName(field('name').value);
        if (!name) return say('Pick a name: 3 to 16 letters, numbers, space, - or _.', 'error');
        if (password.length < 6) return say('Use a password with at least 6 characters.', 'error');
        void run(async () => (await loadOnline()).signUp(name, email, password));
      } else {
        void run(async () => (await loadOnline()).signIn(email, password));
      }
    });

    form.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest('button');
      if (!button) return;
      if (button.dataset.mode) setMode(button.dataset.mode as 'in' | 'up');
      else if (button.dataset.action === 'close') close();
      else if (button.dataset.action === 'google') void run(async () => (await loadOnline()).signInWithGoogle());
      else if (button.dataset.action === 'reset') {
        const email = field('email').value.trim();
        if (!email) return say('Type your email above, then press Forgot password again.', 'error');
        void run(async () => (await loadOnline()).resetPassword(email), 'Check your email for a link to set a new password.');
      }
    });

    // Keep typing and taps inside the form away from the game's own key and pointer handlers.
    for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
      root.addEventListener(type, (event) => {
        if (type === 'keydown' && (event as KeyboardEvent).key === 'Escape') close();
        event.stopPropagation();
      });
    }
    root.addEventListener('click', (event) => {
      if (event.target === root) close();
    });

    document.body.appendChild(root);
    field('email').focus();
  });
}
