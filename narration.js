import { pointer } from './input.js';
import { typeText, readTime, element } from './ui.js';
import { wait, animate } from './fx.js';

const REACTION_GAP_MIN = 0.3, REACTION_GAP_MAX = 0.9, REACTION_FADE = 0.8;
const IRIS_OPEN = 120, IRIS_CLOSED = -15;
const linear = k => k;

export class Narration {
  start({ black = false } = {}){
    if (this.offPointer) return;
    this.overlay = element('overlay');
    this.overlay.style.opacity = black ? 1 : 0;
    this.iris = element('iris');
    this.iris.hidden = true;
    this.subtitle = element('subtitle');
    this.reactionEls = new Set();
    this.sayId = 0;
    this.endLine = null;
    this.offPointer = pointer({ tap: () => this.skip() });
  }

  stop(){
    if (!this.offPointer) return;
    this.offPointer();
    this.offPointer = null;
    this.subtitle.stopTyping?.();
    for (const el of [this.overlay, this.iris, this.subtitle, ...this.reactionEls]) el.remove();
    this.reactionEls.clear();
  }

  skip(){
    if (this.subtitle.stopTyping) this.subtitle.stopTyping();
    else this.endLine?.();
  }

  async say(html){
    const id = ++this.sayId;
    await typeText(this.subtitle, html);
    if (id !== this.sayId) return;
    await new Promise(done => {
      const timer = setTimeout(done, readTime(html) * 1000);
      this.endLine = () => { clearTimeout(timer); done(); };
    });
    if (id !== this.sayId) return;
    this.endLine = null;
    this.subtitle.classList.remove('on');
  }

  async reactions(lines){
    if (!lines.length) return;
    const shown = [];
    for (const html of lines){
      const el = element('reaction');
      el.innerHTML = html;
      el.style.left = 15 + Math.random() * 70 + '%';
      el.style.top  = 15 + Math.random() * 65 + '%';
      void el.offsetWidth;
      el.classList.add('on');
      this.reactionEls.add(el);
      shown.push(el);
      await wait(REACTION_GAP_MIN + Math.random() * (REACTION_GAP_MAX - REACTION_GAP_MIN));
    }
    await wait(readTime(lines[lines.length - 1]));
    shown.forEach(el => el.classList.remove('on'));
    await wait(REACTION_FADE);
    shown.forEach(el => { el.remove(); this.reactionEls.delete(el); });
  }

  async fadeToBlack(seconds = 2.5, { iris = false } = {}){
    if (!iris){
      const from = Number(this.overlay.style.opacity);
      return animate(seconds, k => this.overlay.style.opacity = from + (1 - from) * k);
    }
    this.iris.hidden = false;
    await animate(seconds, k => this.iris.style.setProperty('--r', IRIS_OPEN + (IRIS_CLOSED - IRIS_OPEN) * k + 'vmax'));
    this.overlay.style.opacity = 1;
    this.iris.hidden = true;
    this.iris.style.setProperty('--r', IRIS_OPEN + 'vmax');
  }

  fadeFromBlack(seconds = 3){
    return animate(seconds, k => this.overlay.style.opacity = 1 - k, linear);
  }
}
