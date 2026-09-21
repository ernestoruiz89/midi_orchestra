/**
 * KaraokeManager handles the real-time presentation and synchronization
 * of song lyrics in the dedicated area above the playback controls bar.
 */
export class KaraokeManager {
  constructor(midiPlayer, i18n) {
    this.midiPlayer = midiPlayer;
    this.i18n = i18n;

    this.isEnabled = true;
    this.hasLyrics = false;
    this.karaokeData = null;

    this.currentLineIndex = -1;
    this.currentSyllableIndex = -1;
    this.lastState = null;

    this._initDom();
    this._bindEvents();
  }

  _initDom() {
    this.dom = {
      bar: document.getElementById('karaoke-bar'),
      badgeDot: document.querySelector('.karaoke-badge-dot'),
      badgeText: document.getElementById('karaoke-badge-text'),
      statusHint: document.getElementById('karaoke-status-hint'),
      btnClose: document.getElementById('btn-karaoke-close'),
      btnToggleHeader: document.getElementById('btn-toggle-lyrics'),
      activeLine: document.getElementById('karaoke-active-line'),
      nextLine: document.getElementById('karaoke-next-line')
    };
  }

  _bindEvents() {
    // Close button inside the karaoke box
    if (this.dom.btnClose) {
      this.dom.btnClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggle(false);
      });
    }

    // Header toggle button
    if (this.dom.btnToggleHeader) {
      this.dom.btnToggleHeader.addEventListener('click', () => {
        if (!this.hasLyrics) return;
        this.toggle(!this.isEnabled);
      });
    }

    // Hook into midiPlayer callbacks
    this.midiPlayer.onKaraokeLoaded = (karaokeData) => {
      this.setKaraokeData(karaokeData);
    };

    this.midiPlayer.onKaraokeUpdate = (frame) => {
      this.updateFrame(frame);
    };
  }

  /**
   * Updates the karaoke dataset when a new MIDI / KAR file is loaded.
   */
  setKaraokeData(data) {
    this.karaokeData = data;
    this.hasLyrics = Boolean(data && data.hasLyrics && data.lines && data.lines.length > 0);
    this.currentLineIndex = -1;
    this.currentSyllableIndex = -1;
    this.lastState = null;

    if (this.dom.btnToggleHeader) {
      if (this.hasLyrics) {
        this.dom.btnToggleHeader.classList.remove('disabled');
        this.dom.btnToggleHeader.style.display = 'inline-flex';
        this.dom.btnToggleHeader.classList.toggle('active', this.isEnabled);
        this.dom.btnToggleHeader.title = this.i18n.t('karaoke.toggleTitle') || 'Toggle Karaoke Lyrics';
      } else {
        this.dom.btnToggleHeader.classList.add('disabled');
        this.dom.btnToggleHeader.style.display = 'none';
        this.dom.btnToggleHeader.classList.remove('active');
      }
    }

    if (this.hasLyrics && this.isEnabled) {
      this.show();
      // Render initial preview
      const initialLine = data.lines[0];
      const nextLine = data.lines[1] || null;
      this._renderActiveLine(initialLine, -1);
      this._renderNextLine(nextLine);
      this._setStatusHint(this.i18n.t('karaoke.ready') || 'Ready');
    } else {
      this.hide();
    }
  }

  /**
   * Real-time update frame called on every animation frame during playback.
   */
  updateFrame(frame) {
    if (!this.hasLyrics || !this.isEnabled || !this.dom.bar) return;

    const { state, activeLine, nextLine, syllableIndex, countdown } = frame;

    // 1. Status hints for intro and instrumental sections
    if (state === 'intro') {
      const sec = Math.ceil(countdown || 0);
      const text = sec > 0 ? `${this.i18n.t('karaoke.intro') || 'Intro'} (${sec}s)` : (this.i18n.t('karaoke.intro') || 'Intro');
      this._setStatusHint(text);
      this._setBadgePulsing(true);

      if (activeLine && activeLine.index !== this.currentLineIndex) {
        this._renderActiveLine(activeLine, -1);
        this._renderNextLine(nextLine);
        this.currentLineIndex = activeLine.index;
      }
      return;
    }

    if (state === 'instrumental') {
      const sec = Math.ceil(countdown || 0);
      const text = sec > 0 ? `${this.i18n.t('karaoke.instrumental') || 'Solo'} (${sec}s)` : (this.i18n.t('karaoke.instrumental') || 'Solo');
      this._setStatusHint(text);
      this._setBadgePulsing(true);

      if (nextLine) {
        this._renderNextLine(nextLine);
      }
      return;
    }

    if (state === 'ended') {
      this._setStatusHint('');
      this._setBadgePulsing(false);
      return;
    }

    // 2. Normal Singing state
    this._setStatusHint('');
    this._setBadgePulsing(false);

    if (!activeLine) return;

    // Check if line changed
    if (activeLine.index !== this.currentLineIndex) {
      this.currentLineIndex = activeLine.index;
      this._renderActiveLine(activeLine, syllableIndex);
      this._renderNextLine(nextLine);
    } else {
      // Line is the same; update syllable highlight classes if syllable changed
      if (syllableIndex !== this.currentSyllableIndex) {
        this.currentSyllableIndex = syllableIndex;
        this._updateSyllableClasses(syllableIndex);
      }
    }
  }

  _renderActiveLine(line, activeSyllableIndex) {
    if (!this.dom.activeLine) return;
    if (!line) {
      this.dom.activeLine.innerHTML = '';
      return;
    }

    const fragment = document.createDocumentFragment();
    line.syllables.forEach((syl, idx) => {
      const span = document.createElement('span');
      span.className = 'karaoke-syllable';
      span.dataset.index = idx;

      if (idx < activeSyllableIndex) {
        span.classList.add('past');
      } else if (idx === activeSyllableIndex) {
        span.classList.add('current');
      } else {
        span.classList.add('future');
      }

      span.textContent = syl.text;
      fragment.appendChild(span);
    });

    this.dom.activeLine.innerHTML = '';
    this.dom.activeLine.appendChild(fragment);
    this.currentSyllableIndex = activeSyllableIndex;
  }

  _updateSyllableClasses(activeSyllableIndex) {
    if (!this.dom.activeLine) return;
    const spans = this.dom.activeLine.querySelectorAll('.karaoke-syllable');
    spans.forEach((span, idx) => {
      span.classList.remove('past', 'current', 'future');
      if (idx < activeSyllableIndex) {
        span.classList.add('past');
      } else if (idx === activeSyllableIndex) {
        span.classList.add('current');
      } else {
        span.classList.add('future');
      }
    });
  }

  _renderNextLine(nextLine) {
    if (!this.dom.nextLine) return;
    if (!nextLine) {
      this.dom.nextLine.textContent = '';
      return;
    }
    this.dom.nextLine.textContent = nextLine.fullText;
  }

  _setStatusHint(text) {
    if (this.dom.statusHint) {
      this.dom.statusHint.textContent = text;
      this.dom.statusHint.style.display = text ? 'inline-block' : 'none';
    }
  }

  _setBadgePulsing(pulsing) {
    if (this.dom.badgeDot) {
      this.dom.badgeDot.classList.toggle('pulsing', Boolean(pulsing));
    }
  }

  show() {
    if (!this.dom.bar) return;
    this.dom.bar.classList.remove('hidden');
    document.body.classList.add('karaoke-active');
    if (this.dom.btnToggleHeader) {
      this.dom.btnToggleHeader.classList.add('active');
    }
  }

  hide() {
    if (!this.dom.bar) return;
    this.dom.bar.classList.add('hidden');
    document.body.classList.remove('karaoke-active');
    if (this.dom.btnToggleHeader) {
      this.dom.btnToggleHeader.classList.remove('active');
    }
  }

  toggle(visible) {
    this.isEnabled = typeof visible === 'boolean' ? visible : !this.isEnabled;
    if (this.isEnabled && this.hasLyrics) {
      this.show();
      // Re-trigger current frame
      if (this.midiPlayer && this.karaokeData) {
        this.updateFrame(this.midiPlayer.karaokeData ? 
          this.midiPlayer._updateKaraoke() : null);
      }
    } else {
      this.hide();
    }
  }
}
