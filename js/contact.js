// Messages to the author. The app has no server: a link opens Telegram with a ready text, and the user sends it.
// If you copy this app, write your own Telegram username here. An empty one hides the links.
const CONTACT = 'temirkhanSmagulov';

const contactLink = (text) => `https://t.me/${CONTACT}?text=${encodeURIComponent(text)}`;

// Version of the app and the kind of phone, to find the cause of a problem. Nothing about the learner.
const appVersion = () => document.querySelector('script[src*="js/app.js"]')?.src.split('?v=')[1] || '?';
const deviceName = (agent) => {
  const system = /\(([^)]*)\)/.exec(agent)?.[1] || agent,
    browser = /(?:YaBrowser|SamsungBrowser|Edg|OPR|Firefox|FxiOS|CriOS|Chrome|Version)\/\d+/.exec(agent)?.[0] || '';
  return [system, browser.replace('/', ' ').replace('Version', 'Safari')].filter(Boolean).join(', ');
};

// labels: texts of the interface. The user writes after the last line.
const mistakeText = (c, course, labels, version) =>
  [
    labels.mistakeIn,
    `${c.word}${c.pos ? ` (${c.pos}${c.level ? ', ' + c.level : ''})` : ''} – ${c.russian}`,
    c.definition,
    c.example && c.example.replace(/[\[\]]/g, '') + (c.exampleRu ? ` – ${c.exampleRu}` : ''),
    `${course}, ${labels.version} ${version}`,
    '',
    labels.whatIsWrong + ' ',
  ]
    .filter((x) => typeof x === 'string')
    .join('\n');
const feedbackText = (labels, version, device) =>
  [labels.feedbackAbout, `${labels.version} ${version}, ${device}`, '', labels.yourMessage + ' '].join('\n');
