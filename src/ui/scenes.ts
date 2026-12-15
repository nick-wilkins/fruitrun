import type { Glass } from '../data/clues';

const scene = (inside: string) => `<svg viewBox="0 0 290 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${inside}</svg>`;

/** Each world as a little view, by its index into WORLDS. The sky goes on up, for a tall picture. */
export const SCENES = [
  scene(
    '<rect y="-200" width="290" height="320" fill="#a9dcf2"/><circle cx="240" cy="22" r="15" fill="#ffd34d"/><g fill="#fff" opacity=".85"><ellipse cx="52" cy="28" rx="24" ry="8"/><ellipse cx="66" cy="22" rx="14" ry="9"/></g><path d="M0 74Q70 38 150 70T290 58V120H0z" fill="#93cf5c"/><path d="M0 96Q90 66 180 92T290 84V120H0z" fill="#6fb344"/><g fill="#fff3dc"><circle cx="32" cy="102" r="3"/><circle cx="252" cy="104" r="3"/><circle cx="222" cy="98" r="2.5"/></g><g fill="#e8556a"><circle cx="50" cy="108" r="3"/><circle cx="270" cy="96" r="3"/></g>',
  ),
  scene(
    '<rect y="-200" width="290" height="320" fill="#b5e3ea"/><path d="M0 34Q60 20 112 30V120H0zM178 30Q230 18 290 36V120H178z" fill="#4f9a5a"/><path d="M84 36H206V108H84z" fill="#a27650"/><path d="M112 34H178V108H112z" fill="#63bfe0"/><path d="M126 38V102M145 38V106M164 38V102" stroke="#dff5fb" stroke-width="5" stroke-linecap="round"/><path d="M0 102Q145 84 290 102V120H0z" fill="#3fa3c9"/><path d="M40 104Q48 74 42 50" stroke="#8a5a2c" stroke-width="7" fill="none"/><path d="M42 50Q20 36 8 56 26 50 42 50 60 34 78 54 60 50 42 50 40 30 22 28 36 38 42 50 52 30 66 30 50 38 42 50z" fill="#2f7d46"/>',
  ),
  scene(
    '<rect y="-200" width="290" height="320" fill="#fbdde0"/><path d="M0 82Q140 52 290 80V120H0z" fill="#a8cf73"/><path d="M116 62H174V102H116z" fill="#fff3dc"/><path d="M106 64L145 34 184 64z" fill="#c65b3c"/><path d="M138 80H153V102H138z" fill="#8a5a2c"/><path d="M196 72H234V102H196z" fill="#fbe5b7"/><path d="M188 74L215 52 242 74z" fill="#b5592a"/><path d="M62 104V58M264 106V66" stroke="#7a4a26" stroke-width="8"/><g fill="#f29ab2"><circle cx="46" cy="52" r="20"/><circle cx="76" cy="50" r="21"/><circle cx="61" cy="34" r="20"/><circle cx="254" cy="58" r="16"/><circle cx="276" cy="56" r="17"/><circle cx="264" cy="42" r="16"/></g><path d="M0 104Q145 92 290 104V120H0z" fill="#86b957"/>',
  ),
];

/** A gold medal on a ribbon, for the count of awards. */
export const medalSvg =
  '<svg viewBox="0 0 76 76" aria-hidden="true"><path d="M22 42L14 70 26 65 33 74 40 48zM54 42L62 70 50 65 43 74 36 48z" fill="#d2483a" stroke="#7d1f16" stroke-width="3" stroke-linejoin="round"/><circle cx="38" cy="30" r="26" fill="#ffc93a" stroke="#8a4b00" stroke-width="3.5"/><circle cx="38" cy="30" r="18.5" fill="#f6b02c" stroke="#e08f1f" stroke-width="2"/><path d="M38 17L42 26 52 27 44.5 33.5 47 43 38 38 29 43 31.5 33.5 24 27 34 26z" fill="#fff3a6" stroke="#fff3a6" stroke-width="2" stroke-linejoin="round"/></svg>';

const glass = (inside: string) => `<svg viewBox="0 0 40 40" fill="currentColor" aria-hidden="true">${inside}</svg>`;

/** The glasses recipes come in, as plain shapes. */
export const GLASSES: Record<Glass, string> = {
  mug: glass('<path d="M6 12h22v18a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z"/><path d="M28 17h3a4 4 0 0 1 4 4v2a4 4 0 0 1-4 4h-3" fill="none" stroke="currentColor" stroke-width="3"/><path d="M12 9q-3-3 0-6M18 9q-3-3 0-6M24 9q-3-3 0-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  tall: glass('<path d="M10 10h20l-3 24a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3z"/><path d="M21 12l4-10h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  jar: glass('<rect x="11" y="4" width="18" height="5" rx="2"/><path d="M12 11h16q5 3 5 8v12a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5V19q0-5 5-8z"/>'),
  dome: glass('<path d="M9 15q0-10 11-10t11 10z"/><rect x="6" y="15.5" width="28" height="4" rx="2"/><path d="M9 21h22l-3 13a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3z"/>'),
  short: glass('<path d="M6 13h28l-2 19a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z"/><rect x="11" y="4" width="8" height="8" rx="2" transform="rotate(-10 15 8)"/><rect x="21" y="5" width="7" height="7" rx="2" transform="rotate(14 24 8)"/>'),
  goblet: glass('<path d="M8 5h24q1 18-10 20v7h6a2 2 0 0 1 2 4H10a2 2 0 0 1 2-4h6v-7Q7 23 8 5z"/>'),
  curvy: glass('<path d="M10 4h20q1 7-3 12 5 5 4 12-2 5-7 5h3a2 2 0 0 1 0 4H13a2 2 0 0 1 0-4h3q-5 0-7-5-1-7 4-12-4-5-3-12z"/>'),
};
