// Short sounds and the celebration at the end. The sounds are made here, so there are no files to load.
// Whether they are on is decided in js/app.js. Animations of cards and buttons are in style.css, under .motion.
const effects = {
  until: 0, // when the current sound ends: words are spoken after it
  // [frequency, start, length] in seconds
  TUNES: {
    right: {
      wave: 'sine',
      loud: 0.16,
      notes: [
        [659, 0, 0.09],
        [988, 0.07, 0.14],
      ],
    },
    wrong: {
      wave: 'triangle',
      loud: 0.14,
      notes: [
        [247, 0, 0.1],
        [208, 0.09, 0.16],
      ],
    },
    end: {
      wave: 'sine',
      loud: 0.16,
      notes: [
        [523, 0, 0.14],
        [659, 0.11, 0.14],
        [784, 0.22, 0.14],
        [1047, 0.33, 0.4],
      ],
    },
  },
  play(name) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      const a = (this.context ??= new Context()),
        { wave, loud, notes } = this.TUNES[name];
      // Phones stop it after a call or when the app was in the background
      if (a.state !== 'running') a.resume();
      const now = a.currentTime + 0.01;
      for (const [frequency, start, length] of notes) {
        const tone = a.createOscillator(),
          volume = a.createGain();
        tone.type = wave;
        tone.frequency.value = frequency;
        volume.gain.setValueAtTime(0, now + start);
        volume.gain.linearRampToValueAtTime(loud, now + start + 0.012);
        volume.gain.exponentialRampToValueAtTime(0.001, now + start + length);
        tone.connect(volume).connect(a.destination);
        tone.start(now + start);
        tone.stop(now + start + length + 0.02);
      }
      this.until = Date.now() + Math.max(...notes.map(([, start, length]) => start + length)) * 1000;
    } catch {}
  },
  // Small pieces of paper. They are over everything, but don't catch taps.
  confetti() {
    const box = document.createElement('div');
    box.className = 'confetti';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = Array.from({ length: 28 }, (_, i) => {
      const x = (i * 37) % 100,
        turn = ((i * 53) % 360) + 180;
      return `<i class="hue-${['blue', 'green', 'gold', 'pink', 'violet'][i % 5]}" style="left:${x}%;--turn:${turn}deg;--side:${((i * 29) % 60) - 30}px;animation-delay:${(i % 7) * 50}ms"></i>`;
    }).join('');
    document.body.append(box);
    setTimeout(() => box.remove(), 2200);
  },
};
