type Child = Node | string | null | undefined | false;

/** Minimal element builder: `el('button.btn.green', { onclick }, 'Play')`. */
export function el<K extends keyof HTMLElementTagNameMap>(
  spec: K | `${K}.${string}`,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & { style?: string; data?: Record<string, string> } = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag) as HTMLElementTagNameMap[K];
  if (classes.length) node.className = classes.join(' ');
  const { style, data, ...rest } = props;
  Object.assign(node, rest);
  if (style) node.setAttribute('style', style);
  if (data) for (const [key, value] of Object.entries(data)) node.dataset[key] = value;
  // A button's words go in a span that can be trimmed to the letters, so they sit in the middle of the pill.
  const label = tag === 'button' && (classes.includes('btn') || classes.includes('best-time'));
  for (const child of children) if (child) node.append(label && typeof child === 'string' ? labelled(child) : child);
  return node;
}

const labelled = (text: string) => {
  const span = document.createElement('span');
  span.className = 'label';
  span.textContent = text;
  return span;
};

/** Change a button's words, keeping them centred. */
export function setLabel(button: HTMLElement, text: string): void {
  button.replaceChildren(labelled(text));
}

export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

const MEDAL = ['', '🥇', '🥈', '🥉', '4th'];

/** A level's race record: for each difficulty, the best place finished, or a blank where it has not been raced. */
export function raceMedals(races: Partial<Record<string, number>> | undefined, difficulties: { id: string; name: string }[]): HTMLElement {
  const row = el('div.medals');
  for (const { id, name } of difficulties) {
    const place = races?.[id];
    row.append(el(`div.medal${place ? `.p${place}` : '.none'}`, { title: place ? `${name}: best place ${place}` : `${name}: not raced yet` }, el('span', {}, name), el('b', {}, place ? MEDAL[place] : '·')));
  }
  return row;
}

export function formatTime(seconds: number, hundredths = false): string {
  // Cut, not rounded, the way a race clock reads; the nudge keeps 41.87 from reading as 41.86 in floating point.
  const parts = Math.floor(seconds * (hundredths ? 100 : 10) + 1e-6);
  const per = hundredths ? 100 : 10;
  const whole = Math.floor(parts / per);
  const rest = String(parts % per).padStart(hundredths ? 2 : 1, '0');
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${rest}`;
}

export function stars(filled: number, total = 5): HTMLElement {
  const row = el('div.stars');
  for (let i = 0; i < total; i++) {
    row.append(el('img', { src: asset(i < filled ? 'assets/ui/star.png' : 'assets/ui/star-empty.png'), alt: '', draggable: false }));
  }
  return row;
}

/** Tap handler that swallows the second tap of a double-tap. */
export function onTap(node: HTMLElement, handler: () => void): void {
  let last = -Infinity;
  node.addEventListener('click', (e) => {
    e.preventDefault();
    if (e.timeStamp - last < 350) return;
    last = e.timeStamp;
    handler();
  });
}

/** "1 apple", "5 cherries", "3 peaches": ingredient names are singular or already plural. */
export function countOf(n: number, name: string): string {
  const word = name.toLowerCase();
  if (n === 1 || word.endsWith('s')) return `${n} ${word}`;
  if (word.endsWith('y')) return `${n} ${word.slice(0, -1)}ies`;
  if (word.endsWith('ch') || word.endsWith('o')) return `${n} ${word}es`;
  return `${n} ${word}s`;
}

/** A padlock, its shackle swung open or clicked shut. */
export const padlock = (open: boolean) =>
  `<svg viewBox="0 0 24 24"><path d="${open ? 'M8 11V7a4 4 0 0 1 7.6-1.7' : 'M8 11V7a4 4 0 0 1 8 0v4'}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/></svg>`;

/** Keep the class `more` on a list while there is more of it below, for its last row to fade. Call what comes back when its contents change. */
export function fadeMore(list: HTMLElement): () => void {
  const check = () => list.classList.toggle('more', list.scrollHeight - list.clientHeight - list.scrollTop > 4);
  list.addEventListener('scroll', check, { passive: true });
  return () => requestAnimationFrame(check);
}
