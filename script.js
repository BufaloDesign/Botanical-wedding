/* ==========================================================================
   CUSTOM CURSOR LOGIC
   ========================================================================== */
const cursor = document.querySelector('.custom-cursor');
const follower = document.querySelector('.custom-cursor-follower');
let mouseX = 0, mouseY = 0;
let posX = 0, posY = 0;

document.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  
  // Instant position for the dot
  if (cursor) {
    cursor.style.left = `${mouseX}px`;
    cursor.style.top = `${mouseY}px`;
  }
});

// Smooth follower logic
function updateFollower() {
  posX += (mouseX - posX) * 0.15;
  posY += (mouseY - posY) * 0.15;
  
  if (follower) {
    follower.style.left = `${posX}px`;
    follower.style.top = `${posY}px`;
  }
  
  requestAnimationFrame(updateFollower);
}
updateFollower();

// Add hover class on interactive elements
const hoverables = document.querySelectorAll('a, button, input, textarea, .play-switch, .wax-seal, .color-circle, .map-pin');
hoverables.forEach(item => {
  item.addEventListener('mouseenter', () => {
    cursor.classList.add('hover');
    follower.classList.add('hover');
  });
  item.addEventListener('mouseleave', () => {
    cursor.classList.remove('hover');
    follower.classList.remove('hover');
  });
});

/* ==========================================================================
   PROCEDURAL AUDIO ENGINE (WEB AUDIO API)
   ========================================================================== */
class WeddingAudioEngine {
  constructor() {
    this.ctx = null;
    this.isPlaying = false;
    this.currentChordIndex = 0;
    this.sequenceTimer = null;
    this.nodes = [];
    
    // Warm chords definition (Fmaj7, Cmaj7, Am9, G6)
    // Frequencies correspond to: [Bass, Pad1, Pad2, Pad3]
    this.chordProgression = [
      {
        bass: 174.61,  // F3
        pads: [220.00, 261.63, 329.63], // A3, C4, E4
        arpeggio: [174.61, 220.00, 261.63, 329.63, 392.00, 329.63, 261.63, 220.00] // F3, A3, C4, E4, G4, E4, C4, A3
      },
      {
        bass: 130.81,  // C3
        pads: [196.00, 246.94, 329.63], // G3, B3, E4
        arpeggio: [130.81, 196.00, 246.94, 329.63, 392.00, 329.63, 246.94, 196.00] // C3, G3, B3, E4, G4, E4, B3, G3
      },
      {
        bass: 110.00,  // A2
        pads: [164.81, 196.00, 261.63], // E3, G3, C4
        arpeggio: [110.00, 164.81, 196.00, 261.63, 329.63, 261.63, 196.00, 164.81] // A2, E3, G3, C4, E4, C4, G3, E3
      },
      {
        bass: 98.00,   // G2
        pads: [146.83, 196.00, 246.94], // D3, G3, B3
        arpeggio: [98.00, 146.83, 196.00, 246.94, 293.66, 246.94, 196.00, 146.83] // G2, D3, G3, B3, D4, B3, G3, D3
      }
    ];
  }

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  start() {
    this.init();
    if (this.isPlaying) return;
    this.isPlaying = true;
    
    // Resume audio context if suspended (browser security)
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    this.playNextSection();
  }

  stop() {
    this.isPlaying = false;
    clearTimeout(this.sequenceTimer);
    
    // Stop all playing oscillators gracefully
    this.nodes.forEach(node => {
      try {
        node.gain.gain.setValueAtTime(node.gain.gain.value, this.ctx.currentTime);
        node.gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.8);
        setTimeout(() => node.osc.stop(), 800);
      } catch (e) {
        // Already stopped or errored
      }
    });
    this.nodes = [];
  }

  playNextSection() {
    if (!this.isPlaying) return;
    
    const now = this.ctx.currentTime;
    const chord = this.chordProgression[this.currentChordIndex];
    const duration = 5.0; // 5 seconds per chord

    // Play pad synthesizer notes (warm triangle waves)
    chord.pads.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.value = freq;
      
      // Gentle Pad Envelope (Slow attack, long decay)
      gainNode.gain.setValueAtTime(0, now);
      gainNode.gain.linearRampToValueAtTime(0.04, now + 0.8 + idx * 0.1);
      gainNode.gain.setValueAtTime(0.04, now + duration - 1.0);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      
      // Connect nodes
      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      
      osc.start(now);
      osc.stop(now + duration);
      
      const nodeRef = { osc, gain: gainNode };
      this.nodes.push(nodeRef);
      
      // Clean up reference after finished
      setTimeout(() => {
        this.nodes = this.nodes.filter(n => n !== nodeRef);
      }, duration * 1000);
    });

    // Play Bass note (soft low triangle)
    const bassOsc = this.ctx.createOscillator();
    const bassGain = this.ctx.createGain();
    bassOsc.type = 'triangle';
    bassOsc.frequency.value = chord.bass;
    
    bassGain.gain.setValueAtTime(0, now);
    bassGain.gain.linearRampToValueAtTime(0.06, now + 0.5);
    bassGain.gain.setValueAtTime(0.06, now + duration - 1.0);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    
    bassOsc.connect(bassGain);
    bassGain.connect(this.ctx.destination);
    
    bassOsc.start(now);
    bassOsc.stop(now + duration);
    
    const bassNodeRef = { osc: bassOsc, gain: bassGain };
    this.nodes.push(bassNodeRef);
    setTimeout(() => {
      this.nodes = this.nodes.filter(n => n !== bassNodeRef);
    }, duration * 1000);

    // Schedule pluck arpeggios within the chord window
    chord.arpeggio.forEach((freq, idx) => {
      const scheduleTime = idx * 0.6; // Pluck every 600ms
      if (scheduleTime < duration - 0.5) {
        this.playPluckNote(freq, now + scheduleTime);
      }
    });

    // Loop logic
    this.currentChordIndex = (this.currentChordIndex + 1) % this.chordProgression.length;
    this.sequenceTimer = setTimeout(() => {
      this.playNextSection();
    }, duration * 1000);
  }

  playPluckNote(freq, time) {
    if (!this.isPlaying) return;

    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.value = freq;

    // Filter to make the triangle wave sound warmer like a nylon guitar or key
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000, time);
    filter.Q.setValueAtTime(1, time);

    // Pluck Envelope: Instant attack, exponential decay
    gainNode.gain.setValueAtTime(0, time);
    gainNode.gain.linearRampToValueAtTime(0.09, time + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, time + 1.2);

    osc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.start(time);
    osc.stop(time + 1.2);

    const pluckNodeRef = { osc, gain: gainNode };
    this.nodes.push(pluckNodeRef);
    setTimeout(() => {
      this.nodes = this.nodes.filter(n => n !== pluckNodeRef);
    }, 1500);
  }
}

// Instantiate the sound engine
const audio = new WeddingAudioEngine();

/* ==========================================================================
   WIDGETS & BUTTON CONTROLS (TURNTABLE COLLABORATION)
   ========================================================================== */
const floatWidget = document.getElementById('floating-audio-widget');
const playPauseBtn = document.getElementById('play-pause-btn');
const miniVinyl = document.getElementById('mini-vinyl');
const miniArm = document.getElementById('mini-arm');

const mainVinyl = document.getElementById('main-vinyl');
const mainTonearm = document.getElementById('main-tonearm');
const mainSwitch = document.getElementById('turntable-switch');
const powerLed = document.getElementById('power-indicator');
const songTime = document.getElementById('song-time');
const audioWave = document.getElementById('audio-wave');

let audioSeconds = 0;
let timerInterval = null;

function formatTime(sec) {
  const mins = Math.floor(sec / 60);
  const secs = sec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function updateTimer() {
  audioSeconds++;
  if (songTime) {
    songTime.textContent = formatTime(audioSeconds);
  }
}

function toggleAudio() {
  if (audio.isPlaying) {
    audio.stop();
    clearInterval(timerInterval);
    
    // Update float widget UI
    miniVinyl.classList.remove('playing');
    playPauseBtn.querySelector('.play-icon').classList.remove('hidden');
    playPauseBtn.querySelector('.pause-icon').classList.add('hidden');
    floatWidget.querySelector('.audio-status-label').textContent = "Música pausada";
    
    // Update main turntable UI
    if (mainVinyl) mainVinyl.classList.remove('playing');
    if (powerLed) powerLed.style.backgroundColor = '#cfd8d3';
    if (audioWave) audioWave.classList.remove('playing');
  } else {
    audio.start();
    timerInterval = setInterval(updateTimer, 1000);
    
    // Update float widget UI
    miniVinyl.classList.add('playing');
    playPauseBtn.querySelector('.play-icon').classList.add('hidden');
    playPauseBtn.querySelector('.pause-icon').classList.remove('hidden');
    floatWidget.querySelector('.audio-status-label').textContent = "Escuchando...";
    
    // Update main turntable UI
    if (mainVinyl) mainVinyl.classList.add('playing');
    if (powerLed) {
      powerLed.style.backgroundColor = 'var(--terracota-light)';
      powerLed.style.boxShadow = '0 0 8px var(--terracota-light)';
    }
    if (audioWave) audioWave.classList.add('playing');
  }
}

// Listeners
if (playPauseBtn) playPauseBtn.addEventListener('click', toggleAudio);
if (mainSwitch) mainSwitch.addEventListener('click', toggleAudio);

// Show floating widget after scrolling past Hero section
window.addEventListener('scroll', () => {
  const heroSection = document.getElementById('hero');
  if (heroSection) {
    const heroHeight = heroSection.offsetHeight;
    if (window.scrollY > heroHeight - 100) {
      floatWidget.classList.remove('audio-widget-collapsed');
    } else {
      floatWidget.classList.add('audio-widget-collapsed');
    }
  }
});

/* ==========================================================================
   COUNTDOWN TIMER
   ========================================================================== */
const timerGrid = document.getElementById('countdown-timer');
if (timerGrid) {
  const targetDateStr = timerGrid.getAttribute('data-target-date');
  const targetDate = new Date(targetDateStr).getTime();
  
  const daysEl = document.getElementById('days');
  const hoursEl = document.getElementById('hours');
  const minutesEl = document.getElementById('minutes');
  const secondsEl = document.getElementById('seconds');
  
  function updateCountdown() {
    const now = new Date().getTime();
    const diff = targetDate - now;
    
    if (diff <= 0) {
      if (daysEl) daysEl.textContent = "00";
      if (hoursEl) hoursEl.textContent = "00";
      if (minutesEl) minutesEl.textContent = "00";
      if (secondsEl) secondsEl.textContent = "00";
      return;
    }
    
    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);
    
    if (daysEl) daysEl.textContent = d < 10 ? '0' + d : d;
    if (hoursEl) hoursEl.textContent = h < 10 ? '0' + h : h;
    if (minutesEl) minutesEl.textContent = m < 10 ? '0' + m : m;
    if (secondsEl) secondsEl.textContent = s < 10 ? '0' + s : s;
  }
  
  updateCountdown();
  setInterval(updateCountdown, 1000);
}

/* ==========================================================================
   CALENDAR OBSERVATION & ICS DOWNLOAD
   ========================================================================== */
const calendarSection = document.getElementById('calendario');
const bloomingFlower = document.getElementById('blooming-flower');

const calendarObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('active');
      if (bloomingFlower) {
        bloomingFlower.style.transform = 'scale(1)';
      }
    }
  });
}, { threshold: 0.25 });

if (calendarSection) {
  calendarObserver.observe(calendarSection);
}

// Generate and download .ics file on button click
const downloadIcsBtn = document.getElementById('download-ics-btn');
if (downloadIcsBtn) {
  downloadIcsBtn.addEventListener('click', () => {
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Sofía y Mateo//Invitacion de Boda//ES',
      'BEGIN:VEVENT',
      'UID:boda-sofia-mateo-2026@valleflorido.com',
      'DTSTAMP:20260611T000000Z',
      'DTSTART:20261114T170000', // Saturday, Nov 14, 2026, 17:00 (Local time)
      'DTEND:20261115T020000',   // Ends next morning, 02:00
      'SUMMARY:Boda de Sofía & Mateo',
      'DESCRIPTION:Acompáñanos a celebrar nuestro gran día en Finca The Willows Estates. Recepción desde las 17:00 H.',
      'LOCATION:Finca The Willows Estates, Camino Real de los Eucaliptos Km. 12.5, Valle Florido',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
    
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8;' });
    const link = document.createElement('a');
    
    if (navigator.msSaveBlob) { // IE 10+
      navigator.msSaveBlob(blob, 'boda_sofia_y_mateo.ics');
    } else {
      link.href = URL.createObjectURL(blob);
      link.setAttribute('download', 'boda_sofia_y_mateo.ics');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  });
}

/* ==========================================================================
   LOVE STORY DIGITAL BOOK FLIP
   ========================================================================== */
const bookPages = document.querySelectorAll('.book-page');
const prevBtn = document.getElementById('prev-page-btn');
const nextBtn = document.getElementById('next-page-btn');
const pageLabel = document.getElementById('book-pages-label');
const openCoverTrigger = document.querySelector('.next-page-trigger');
let currentPageIndex = 0;

function updateBookState() {
  bookPages.forEach((page, idx) => {
    if (idx === currentPageIndex) {
      page.classList.add('active');
    } else {
      page.classList.remove('active');
    }
  });
  
  // Disable button edges
  if (prevBtn) prevBtn.disabled = (currentPageIndex === 0);
  if (nextBtn) nextBtn.disabled = (currentPageIndex === bookPages.length - 1);
  
  // Update pagination indicator
  if (pageLabel) {
    pageLabel.textContent = `${currentPageIndex + 1} de ${bookPages.length}`;
  }
}

if (prevBtn) {
  prevBtn.addEventListener('click', () => {
    if (currentPageIndex > 0) {
      currentPageIndex--;
      updateBookState();
    }
  });
}

if (nextBtn) {
  nextBtn.addEventListener('click', () => {
    if (currentPageIndex < bookPages.length - 1) {
      currentPageIndex++;
      updateBookState();
    }
  });
}

if (openCoverTrigger) {
  openCoverTrigger.addEventListener('click', () => {
    currentPageIndex = 1;
    updateBookState();
  });
}

updateBookState();

/* ==========================================================================
   CRONOGRAMA TIMELINE SVG AND SCROLL FILL
   ========================================================================== */
const timelineItems = document.querySelectorAll('.scroll-timeline-trigger');
const pathFill = document.getElementById('timeline-path-fill');

// Animate timeline nodes blooming on scroll
const timelineObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('active');
    }
  });
}, { threshold: 0.4 });

timelineItems.forEach(item => {
  timelineObserver.observe(item);
});

// Dynamic timeline line fill calculation based on viewport scroll progress through the timeline container
window.addEventListener('scroll', () => {
  const container = document.querySelector('.timeline-container');
  if (!container || !pathFill) return;
  
  const rect = container.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  
  // Calculate percentage of container scrolled
  const totalHeight = rect.height;
  const scrolledDistance = -rect.top + (viewportHeight / 2);
  
  let percent = scrolledDistance / totalHeight;
  percent = Math.max(0, Math.min(1, percent)); // Clamp between 0 and 1
  
  // Update SVG path stroke-dashoffset (using 600 as total path length reference in viewBox)
  const pathLength = 600;
  const offset = pathLength - (percent * pathLength);
  pathFill.style.strokeDashoffset = offset;
});

/* ==========================================================================
   MESA DE REGALOS (BANK DETAILS MODAL)
   ========================================================================== */
const bankModal = document.getElementById('bank-modal');
const btnShowBank = document.getElementById('btn-show-bank');
const modalClose = document.getElementById('modal-close-btn');
const modalOverlay = document.getElementById('modal-overlay');
const btnCopyClabe = document.getElementById('btn-copy-clabe');
const clabeText = document.getElementById('clabe-number');
const copyClabeSuccess = document.getElementById('copy-clabe-success');

if (btnShowBank && bankModal) {
  btnShowBank.addEventListener('click', () => {
    bankModal.classList.remove('hidden');
  });
}

function hideBankModal() {
  if (bankModal) {
    bankModal.classList.add('hidden');
  }
}

if (modalClose) modalClose.addEventListener('click', hideBankModal);
if (modalOverlay) modalOverlay.addEventListener('click', hideBankModal);

// Clipboard CLABE copy
if (btnCopyClabe && clabeText && copyClabeSuccess) {
  btnCopyClabe.addEventListener('click', () => {
    const rawClabe = clabeText.textContent.replace(/\s/g, ''); // strip spaces
    navigator.clipboard.writeText(rawClabe).then(() => {
      copyClabeSuccess.classList.remove('hidden');
      setTimeout(() => {
        copyClabeSuccess.classList.add('hidden');
      }, 2500);
    });
  });
}

/* ==========================================================================
   RSVP INTERACTIVE ENVELOPE AND FORM SUBMISSION
   ========================================================================== */
const envelopeWrapper = document.getElementById('envelope-wrapper');
const envelopeSeal = document.getElementById('envelope-wax-seal');
const envelopeHint = document.getElementById('envelope-hint-text');

const rsvpForm = document.getElementById('rsvp-form');
const rsvpSuccess = document.getElementById('rsvp-success-msg');
const resetFormBtn = document.getElementById('btn-reset-form');
const attendanceRadio = document.getElementsByName('attendance');
const paxGroup = document.getElementById('pax-group');
const dietGroup = document.getElementById('diet-group');

// Open/Close Envelope
if (envelopeSeal && envelopeWrapper) {
  envelopeSeal.addEventListener('click', (e) => {
    e.stopPropagation();
    envelopeWrapper.classList.toggle('open');
    if (envelopeWrapper.classList.contains('open')) {
      if (envelopeHint) envelopeHint.textContent = "Haz clic en la carta para cerrarla";
    } else {
      if (envelopeHint) envelopeHint.textContent = "Haz clic en el sobre para abrirlo y confirmar";
    }
  });
}

// Make letters clickable to close envelope when open
const letterInside = document.getElementById('letter-form-container');
if (letterInside && envelopeWrapper) {
  letterInside.addEventListener('click', (e) => {
    // Only close if the click is outside inputs/buttons
    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'LABEL') {
      envelopeWrapper.classList.remove('open');
      if (envelopeHint) envelopeHint.textContent = "Haz clic en el sobre para abrirlo y confirmar";
    }
  });
}

// Hide or show ticket counter / diet depending on attendance selection
if (attendanceRadio) {
  attendanceRadio.forEach(radio => {
    radio.addEventListener('change', (e) => {
      if (e.target.value === 'no') {
        if (paxGroup) paxGroup.classList.add('hidden');
        if (dietGroup) dietGroup.classList.add('hidden');
      } else {
        if (paxGroup) paxGroup.classList.remove('hidden');
        if (dietGroup) dietGroup.classList.remove('hidden');
      }
    });
  });
}

// Form Submission handling
if (rsvpForm) {
  rsvpForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const guestName = document.getElementById('guest-name').value;
    const attendance = document.querySelector('input[name="attendance"]:checked').value;
    const paxCount = document.getElementById('pax-count').value;
    const successPaxText = document.getElementById('success-pax-text');
    
    // Customize success output
    if (attendance === 'no') {
      if (successPaxText) {
        successPaxText.textContent = `Agradecemos enormemente tu respuesta, ${guestName}. Lamentamos que no puedas acompañarnos, pero sabemos que estarás con nosotros en pensamiento.`;
      }
    } else {
      if (successPaxText) {
        successPaxText.textContent = `¡Qué gran alegría, ${guestName}! Hemos reservado ${paxCount} boletos para ti. Nos vemos el 14 de Noviembre.`;
      }
    }
    
    // Toggle views inside card
    rsvpForm.classList.add('hidden');
    if (rsvpSuccess) rsvpSuccess.classList.remove('hidden');
  });
}

// Reset / edit form response
if (resetFormBtn) {
  resetFormBtn.addEventListener('click', () => {
    if (rsvpForm) rsvpForm.classList.remove('hidden');
    if (rsvpSuccess) rsvpSuccess.classList.add('hidden');
  });
}

/* ==========================================================================
   HASHTAG BANNER CLIPBOARD COPY
   ========================================================================== */
const btnCopyHashtag = document.getElementById('btn-copy-hashtag');
const hashtagText = document.getElementById('wedding-hashtag');
const copyHashtagSuccess = document.getElementById('copy-hashtag-success');

if (btnCopyHashtag && hashtagText && copyHashtagSuccess) {
  btnCopyHashtag.addEventListener('click', () => {
    navigator.clipboard.writeText(hashtagText.textContent).then(() => {
      copyHashtagSuccess.classList.remove('hidden');
      setTimeout(() => {
        copyHashtagSuccess.classList.add('hidden');
      }, 2500);
    });
  });
}

/* ==========================================================================
   GENERAL SCROLL REVEAL INITIALIZATION
   ========================================================================== */
const revealElements = document.querySelectorAll('.reveal');
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('active');
    }
  });
}, { threshold: 0.15 });

revealElements.forEach(el => {
  revealObserver.observe(el);
});
