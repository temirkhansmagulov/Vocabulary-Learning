// The app's own drawings. Emojis are for word pictures and buttons, these show how well a word is known.
// Every drawing is 40×40 in one colour, the text colour around it. class "f" is filled, everything else is a line.
const LEAVES = (y, w = 8, h = 5) =>
  `<path d="M20 ${y}c-1-${h - 1}-${w - 3}-${h}-${w}-${h} 0 4 3 ${h} ${w} ${h}M20 ${y}c1-${h - 1} ${w - 3}-${h} ${w}-${h} 0 4-3 ${h}-${w} ${h}"/>`;
const GROUND = '<path d="M9 34h22"/>';

// A word in the new-word lesson: one drawing for each step in LESSON_STEPS
const GROWTH = [
  `${GROUND}<ellipse class="f" cx="20" cy="28.3" rx="6.5" ry="4.6"/>`,
  `${GROUND}<path d="M20 34v-8"/>${LEAVES(26, 8, 6)}`,
  `${GROUND}<path d="M20 34V16"/>${LEAVES(29)}${LEAVES(19, 7, 6)}`,
  `${GROUND}<path d="M20 34V18"/>${LEAVES(29)}<path class="f" d="M20 6c5.5 4 5.5 10 0 13-5.5-3-5.5-9 0-13"/>`,
  `${GROUND}<path d="M20 34V21"/>${LEAVES(30)}<path class="f" d="M20 2.500a4 4 0 0 1 3.9 4.9 4 4 0 1 1 1.4 7.3 4 4 0 1 1-5.3 4.2 4 4 0 1 1-5.3-4.2 4 4 0 1 1 1.4-7.300A4 4 0 0 1 20 2.500z"/><circle class="hole" cx="20" cy="12.8" r="2.8"/>`,
];

const STATUS = {
  // simpler and bigger than in GROWTH, because these are shown at the size of text
  new: '<g transform="rotate(38 20 20)"><ellipse cx="20" cy="20" rx="9.5" ry="15"/><path d="M20 12c-2 5 2 8 0 14"/></g>',
  learning: `<path d="M20 35V20"/>${LEAVES(20, 14, 12)}`,
  learned:
    '<path d="M9 35h22M20 35V20M20 28l5-4M20 25l-4-3"/><path d="M20 5c5 0 7.5 3.5 7.3 6.5 3 1 4.2 3.5 3.7 6-.6 3.3-3.6 5-6.5 4.5-2.5 2-6.5 2-9 0-2.9.5-5.9-1.2-6.5-4.5-.5-2.5.7-5 3.7-6C12.5 8.5 15 5 20 5z"/>',
  active:
    '<path d="M11 7h18a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H18l-7 6v-6a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5zM13 14h14M13 20h9"/>',
  hard: '<path d="M20 6l15 27H5zM20 16v8"/><circle class="f" cx="20" cy="28.5" r="1.9"/>',
};

const HEART = '<path class="f" d="M20 34C8 26 4 20 5 14c1-7 10-9 15-2 5-7 14-5 15 2 1 6-3 12-15 20z"/>';

const drawing = (inside, cls = '', label = '') =>
  `<svg class="draw ${cls}" viewBox="0 0 40 40" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${inside}</svg>`;

// Icons of the interface, 24×24 lines, from Lucide (https://lucide.dev, ISC license). To add one, open it there,
// copy what is inside <svg>, and give it a name that says what it is for.
const ICONS = {
  sound:
    '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  slow: '<path d="m12 10 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a8 8 0 1 0-16 0v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3l2-4z"/><path d="M4.82 7.9 8 10"/><path d="M15.18 7.9 12 10"/><path d="M16.93 10H20a2 2 0 0 1 0 4H2"/>',
};
const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
