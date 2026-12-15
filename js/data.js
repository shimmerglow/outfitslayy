const P = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  hanger: '<path d="M12 6a2 2 0 1 1 2-2M12 6v2L3 15a1.5 1.5 0 0 0 1 2.7h16A1.5 1.5 0 0 0 21 15l-9-7"/>',
  sparkle: '<path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4zM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  calAdd: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M12 13v5M9.5 15.5h5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  next: '<path d="M9 18l6-6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  heart: '<path d="M12 20s-7-4.4-9-9a4.6 4.6 0 0 1 9-3 4.6 4.6 0 0 1 9 3c-2 4.6-9 9-9 9z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  wand: '<path d="M4 20L16 8M14 4v3M18 8h3M17 5l2-2M19 12v.01M12 3v.01"/>',
  brush: '<path d="M14 4l6 6-8 8H6v-6z"/><path d="M4 20l2-2"/>',
  eraser: '<path d="M8 20h12M4 15l9-9 6 6-7 7H8z"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.5M6.4 6.4C3.8 8.2 2 12 2 12s4 7 10 7a9 9 0 0 0 4-.9"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8 12h8M8 16h6"/>',
  swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  export: '<path d="M12 15V4M7 8l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
  import: '<path d="M12 4v11M7 10l5 5 5-5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  tuck: '<path d="M6 4h12l2 8H4z"/><path d="M5 12h14v8H5z"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
  repair: '<path d="M14 6a4 4 0 0 0 5 5l-8 8a2.1 2.1 0 0 1-3-3z"/>'
};
export const icon = (n, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[n] || ''}</svg>`;

export const TYPES = [['tops', 'Tops'], ['bottoms', 'Bottoms'], ['skirts', 'Skirts'], ['dresses', 'Dresses'], ['outerwear', 'Outerwear'], ['shoes', 'Shoes'], ['bags', 'Bags'], ['accessories', 'Accessories'], ['jewellery', 'Jewellery'], ['innerwear', 'Innerwear']];
export const TYPEN = Object.fromEntries(TYPES);
export const COLOURS = [
  ['black', 'Black', '#1E1B1F'], ['white', 'White', '#FFFFFF'], ['cream', 'Cream', '#F3EADB'], ['beige', 'Beige', '#D9C3A0'],
  ['brown', 'Brown', '#8A5A3B'], ['grey', 'Grey', '#9A9A9A'], ['navy', 'Navy', '#2B3A67'], ['blue', 'Blue', '#7C93C9'],
  ['green', 'Green', '#6E7F48'], ['yellow', 'Yellow', '#E8C84A'], ['orange', 'Orange', '#D98A3D'], ['red', 'Red', '#B23A3A'],
  ['pink', 'Pink', '#F2A3C4'], ['purple', 'Purple', '#9B7FC9'], ['gold', 'Gold', '#C9B27A'], ['silver', 'Silver', '#C8CBD0'],
  ['multi', 'Print or multi', 'repeating-linear-gradient(45deg,#B23A3A 0 6px,#E8C84A 6px 12px,#7C93C9 12px 18px,#FDFBF7 18px 24px)']
];
export const COLN = Object.fromEntries(COLOURS.map(c => [c[0], c[1]]));
export const COLHEX = Object.fromEntries(COLOURS.map(c => [c[0], c[2]]));
export const MATERIALS = ['Cotton', 'Linen', 'Denim', 'Wool', 'Knit', 'Silk', 'Satin', 'Chiffon', 'Polyester', 'Viscose', 'Leather', 'Faux leather', 'Suede', 'Velvet', 'Lace', 'Metal', 'Other'];
export const OCCASIONS = ['Everyday', 'Work', 'Brunch', 'Date night', 'Party', 'Formal', 'Beach', 'Comfy', 'Travel', 'Gym'];
export const SEASONS = ['Summer', 'Autumn', 'Winter', 'Spring'];
export const DIFFICULTY = [[1, 'Easy'], [2, 'Takes thought'], [3, 'Tricky']];
export const SORTS = [['worn-most', 'Most worn'], ['worn-least', 'Least worn'], ['new', 'Recently added'], ['fav', 'Favourites first'], ['easy', 'Easiest to style'], ['hard', 'Trickiest to style'], ['repair', 'Needs repair first']];

/* names a sampled rgb the way people would, by hue first, then how light and rich it is */
export function nearestColour([r, g, b]) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2 * 100; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = (l > 50 ? d / (2 - mx - mn) : d / (mx + mn)) * 100; h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60; }
  if (l < 13) return 'black';
  if (l > 92 && s < 40) return 'white';
  if (s < 14) return l < 22 ? 'black' : l > 86 ? 'white' : 'grey';
  if (h < 14 || h >= 345) return l > 72 ? 'pink' : l < 30 && s < 50 ? 'brown' : 'red';
  if (h < 42) { if (l > 82) return 'cream'; if (l > 62 && s < 65) return 'beige'; if (l < 48 || s < 40) return 'brown'; return 'orange'; }
  if (h < 66) { if (l > 84) return 'cream'; if (s < 45 && l > 55) return 'beige'; if (l < 38) return 'brown'; if (s < 60 && l < 60) return 'gold'; return 'yellow'; }
  if (h < 170) return l > 88 ? 'cream' : 'green';
  if (h < 255) return l < 34 ? 'navy' : 'blue';
  if (h < 290) return l > 72 ? 'purple' : 'purple';
  return l > 52 ? 'pink' : 'purple';
}

/* where a piece lands on the stage the first time: centre x/y and width as % of the stage, and its layer */
export const ZONE = {
  shoes: { x: 50, y: 87, w: 30, z: 1 }, innerwear: { x: 50, y: 40, w: 32, z: 2 }, bottoms: { x: 50, y: 66, w: 34, z: 3 },
  skirts: { x: 50, y: 56, w: 38, z: 4 }, tops: { x: 50, y: 34, w: 40, z: 5 }, dresses: { x: 50, y: 50, w: 42, z: 5 },
  outerwear: { x: 50, y: 37, w: 50, z: 7 }, bags: { x: 72, y: 52, w: 24, z: 8 }, jewellery: { x: 50, y: 24, w: 14, z: 9 }, accessories: { x: 50, y: 20, w: 20, z: 9 }
};
export const STYLES = { none: 'As it is', tucked: 'Tucked in', half: 'Half tuck', over: 'Worn over' };

export const DEFAULT_LINES = ['Be your best creative self.', 'You look and feel amazing, Diva.', "You're the best whimsy amazing soul to ever have graced this humble planet."];
export const PROMPTS = [
  'Build a look around one colour you almost never wear.', 'Style one piece three ways: brunch, work, a night out.', 'Dress as if your outfit were a song. Which one?',
  "Pick a piece you haven't worn in a month and give it a new partner.", 'Make a look for a version of you living in Paris in 1965.', 'Clash two patterns on purpose and make it work.',
  "Design the outfit you'd wear to celebrate a win you haven't had yet.", 'Choose a dessert and dress like it.', 'Build a look where the accessories do all the talking.',
  'Turn your comfiest piece into something polished.', 'Monochrome head to toe. Pick a shade that feels brave.', 'Make a look for the weather you wish you had today.',
  'Layer three things that normally live in different seasons.', "Dress for the character you'd play in your favourite show.", 'Earth tones only, with one surprise.',
  'Make your most-worn piece look brand new.', 'Three pieces, one feeling. Name the feeling first.'
];

export function mannequinSVG(kind) {
  const tone = '#C9CCAE', stand = '#889063', shade = 'rgba(53,64,36,.14)';
  const plinth = `<ellipse cx="180" cy="575" rx="120" ry="20" fill="#E5D7C4"/><ellipse cx="180" cy="571" rx="120" ry="18" fill="#F3EADB"/>`;
  if (kind === 'form') return `<svg viewBox="0 0 360 600" xmlns="http://www.w3.org/2000/svg">${plinth}
<rect x="174" y="330" width="12" height="230" rx="5" fill="${stand}"/><circle cx="180" cy="92" r="11" fill="${stand}"/><rect x="170" y="98" width="20" height="24" rx="6" fill="${tone}"/>
<path d="M118 132 Q180 112 242 132 Q252 168 236 210 Q222 248 228 290 Q236 322 218 340 L142 340 Q124 322 132 290 Q138 248 124 210 Q108 168 118 132 Z" fill="${tone}"/>
<path d="M180 124 V340" stroke="${shade}" stroke-width="2"/><path d="M134 246 Q180 262 226 246" fill="none" stroke="${shade}" stroke-width="2"/></svg>`;
  return `<svg viewBox="0 0 360 600" xmlns="http://www.w3.org/2000/svg">${plinth}
<g fill="${tone}"><ellipse cx="180" cy="66" rx="27" ry="33"/><rect x="170" y="94" width="20" height="28" rx="8"/>
<path d="M128 126 Q180 112 232 126 Q246 132 248 150 L262 300 Q264 322 254 330 Q246 334 244 322 L230 196 L226 250 Q236 290 234 312 L126 312 Q124 290 134 250 L130 196 L116 322 Q114 334 106 330 Q96 322 98 300 L112 150 Q114 132 128 126 Z"/>
<path d="M126 306 L234 306 Q238 360 222 430 L212 548 Q210 562 196 562 L194 562 Q186 562 186 548 L182 380 L178 380 L174 548 Q174 562 166 562 L164 562 Q150 562 148 548 L138 430 Q122 360 126 306 Z"/></g>
<path d="M180 330 V372" stroke="${shade}" stroke-width="2"/><path d="M140 250 Q180 262 220 250" fill="none" stroke="${shade}" stroke-width="2"/></svg>`;
}
