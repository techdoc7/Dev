import { avatar, icon } from './icons.js';
import { regionById } from '../../shared/world.js';

const prompts = [
  'Where am I?',
  'Show me something beautiful.',
  'Take me to the palace.',
  'Tell me about this forest.',
  'What secrets can I discover?',
];
export class Chat {
  constructor(app) {
    this.app = app;
    this.history = [];
    this.mode = 'connecting';
    this.busy = false;
    this.checking = false;
  }
  async status() {
    if (this.checking) return;
    this.checking = true;
    this.mode = 'connecting';
    try {
      const res = await fetch('/api/status', { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw Error();
      const d = await res.json();
      this.mode = ['demo', 'live'].includes(d.mode) ? d.mode : 'offline';
    } catch {
      this.mode = 'offline';
    }
    this.checking = false;
    this.refresh();
  }
  mount(body) {
    this.unmount();
    this.body = body;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    body.innerHTML = `<div class="chat-identity"><span data-avatar>${avatar}</span><div><strong>GLASS</strong><small id="model-status"></small></div><i class="link-light"></i></div><div class="chat-log" role="log" aria-live="polite"></div><div class="chat-suggestions"></div><form class="chat-form"><input aria-label="Message GLASS" placeholder="Ask GLASS a question…" maxlength="1200" autocomplete="off" required/>${Recognition ? `<button type="button" id="mic" aria-label="Dictate a message" title="Dictate a message">${icon('mic', 16)}</button>` : ''}<button class="send-message" type="submit" aria-label="Send message">${icon('send', 17)}</button></form><div class="chat-foot"><span>CONTEXT LINK &nbsp; / &nbsp; ${regionById(this.app.region).name.toUpperCase()}</span></div>`;
    body.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const i = body.querySelector('input'),
        s = i.value.trim();
      if (s && !this.busy) {
        i.value = '';
        this.send(s);
      }
    };
    if (Recognition) {
      const mic = body.querySelector('#mic');
      mic.onclick = () => {
        if (this.recorder) {
          this.recorder.stop();
          return;
        }
        const r = new Recognition();
        this.recorder = r;
        r.lang = 'en-US';
        r.interimResults = false;
        r.onresult = (e) => {
          body.querySelector('input').value = e.results[0][0].transcript;
          body.querySelector('input').focus();
        };
        r.onerror = (e) =>
          this.app.ui.toast(
            e.error === 'not-allowed'
              ? 'Microphone permission was declined.'
              : 'Voice input is unavailable. You can type your message.',
          );
        r.onend = () => {
          this.recorder = null;
          mic.classList.remove('listening');
        };
        try {
          r.start();
          mic.classList.add('listening');
        } catch {
          this.recorder = null;
          this.app.ui.toast('Voice input could not start.');
        }
      };
    }
    this.refresh();
    if (this.mode === 'connecting' || this.mode === 'offline') this.status();
  }
  refresh() {
    if (!this.body) return;
    const b = this.body;
    b.querySelector('#model-status').textContent = {
      demo: 'FIELD GUIDE · DEMO MODE',
      live: 'MODEL LINK · LIVE',
      connecting: 'CONNECTING TO GUIDE',
      offline: 'GUIDE SERVER OFFLINE',
    }[this.mode];
    const log = b.querySelector('.chat-log');
    log.replaceChildren();
    const msg = (role, text) => {
      const row = document.createElement('article');
      row.className = 'message ' + role;
      const who = document.createElement('small');
      who.textContent = role === 'user' ? 'VISITOR' : role === 'error' ? 'CONNECTION' : 'GLASS';
      const p = document.createElement('p');
      p.textContent = text;
      row.append(who, p);
      log.append(row);
    };
    if (!this.history.length)
      msg(
        'assistant',
        this.mode === 'offline'
          ? 'The guide server is offline. Start the Node server to connect.'
          : `I’m here. ${regionById(this.app.region).note}`,
      );
    for (const h of this.history) msg(h.role, h.text);
    if (this.busy) {
      const dots = document.createElement('div');
      dots.className = 'typing';
      dots.textContent = 'GLASS is listening to the light';
      dots.append(Object.assign(document.createElement('span'), { textContent: ' …' }));
      log.append(dots);
    }
    log.scrollTop = log.scrollHeight;
    const s = b.querySelector('.chat-suggestions');
    s.replaceChildren();
    if (!this.busy && this.mode !== 'offline')
      for (const text of this.history.length ? prompts.slice(0, 2) : prompts) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = text;
        btn.onclick = () => this.send(text);
        s.append(btn);
      }
    if (this.mode === 'offline') {
      const retry = document.createElement('button');
      retry.textContent = 'Reconnect guide';
      retry.onclick = () => this.status();
      s.append(retry);
    }
    b.querySelector('.send-message').disabled = this.busy || this.mode === 'offline';
  }
  async send(text) {
    if (this.busy || !text.trim()) return;
    this.busy = true;
    this.history.push({ role: 'user', text });
    this.refresh();
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, context: this.app.context() }),
        signal: AbortSignal.timeout(29000),
      });
      const d = await res.json();
      if (!res.ok) throw Error(typeof d.error === 'string' ? d.error : 'The guide could not reply.');
      if (typeof d.reply !== 'string' || !Array.isArray(d.actions))
        throw Error('The guide returned an unreadable reply.');
      this.mode = d.mode === 'live' ? 'live' : 'demo';
      this.history.push({ role: 'assistant', text: d.reply });
      this.app.companion.speaking = 4;
      this.speak(d.reply);
      for (const action of d.actions) this.app.toolAction(action);
    } catch (e) {
      this.history.push({
        role: 'error',
        text:
          e.name === 'TimeoutError'
            ? 'The guide connection timed out. Please try again.'
            : e instanceof TypeError
              ? 'The guide server could not be reached. Please try again.'
              : e.message,
      });
    } finally {
      this.busy = false;
      this.history = this.history.slice(-36);
      this.refresh();
    }
  }
  speak(text) {
    if (!this.app.settings.voice || this.app.settings.muted || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.93;
    u.pitch = 1.04;
    u.volume = this.app.settings.master;
    speechSynthesis.speak(u);
  }
  unmount() {
    if (this.recorder) {
      this.recorder.abort();
      this.recorder = null;
    }
    this.body = null;
  }
}
