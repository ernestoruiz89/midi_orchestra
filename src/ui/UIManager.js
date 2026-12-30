import { SAXES, legacySaxIds } from '../audio/SaxParts.js';
import { CATALOG_IDS, SOLO_CATALOG } from '../audio/SoloCatalog.js';
import { soloFamily } from '../audio/SoloParts.js';
import { DemoSongs } from '../audio/DemoSongs.js';
import { GM_PROGRAM_MAP } from '../audio/SoundEngine.js';
import { i18n } from '../i18n/I18nManager.js';
import { KaraokeManager } from './KaraokeManager.js';
import { bindMidiSearch } from './MidiSearch.js';

/**
 * UIManager handles DOM interactions, playback controls, modals,
 * drag-and-drop file imports, audio mixer sliders, and keyboard shortcuts.
 */
export class UIManager {
  constructor(soundEngine, midiPlayer, sceneManager) {
    this.soundEngine = soundEngine;
    this.midiPlayer = midiPlayer;
    this.sceneManager = sceneManager;

    this.isSeeking = false;
    this.stageOnly = false;
    this.isMutedMaster = false;
    this.previousMasterVolume = soundEngine.masterVolume;
    this.showAllInstruments = localStorage.getItem('midi_orchestra_instrument_visibility') === 'all';
    this._shareSongId = null;
    this._shareMidiUrl = null;

    this._createSoloControls();
    this._cacheDOM();
    this._bindPlaybackControls();
    this._bindFullscreen();
    this._bindSongTitleShare();
    this._bindCameraToolbar();
    this._bindVirtualBandStrip();
    this._bindDemoSongsModal();
    bindMidiSearch(async (song, signal) => {
      const loaded = await this.loadMidiFromUrl(song.url, { displayTitle: song.title, signal, unlockAudio: true });
      return loaded && this.midiPlayer.isPlaying;
    });
    this._bindFileUploadAndDropzone();
    this._bindMidiSourceModal();
    this._bindMixerDrawer();
    this._bindMidiOutputSelector();
    this._bindTrackInspectorModal();
    this._bindHelpModal();
    this._bindQualitySettings();
    this._bindEqualizerSettings();
    this._bindLanguageSwitcher();
    this._bindGlobalKeyboardShortcuts();
    this._bindMidiPlayerCallbacks();
    this.karaokeManager = new KaraokeManager(this.midiPlayer, i18n);
    this.midiPlayer.setAlwaysShowInstruments(this.showAllInstruments);
    this._updateInstrumentVisibilityButton();
  }

  _createSoloControls() {
    const camera = document.querySelector('[data-preset="panFlute"]');
    const mixer = document.querySelector('.mixer-strip[data-inst="panFlute"]');
    for (const id of [...CATALOG_IDS, ...SAXES]) {
      const button = camera.cloneNode(false);
      button.dataset.preset = id;
      button.dataset.i18n = 'camera.' + id;
      button.textContent = i18n.t(button.dataset.i18n);
      camera.before(button);
      const strip = mixer.cloneNode(true);
      strip.dataset.inst = id;
      strip.querySelector('.vu-fill').id = 'vu-mix-' + id;
      const label = strip.querySelector('.strip-name');
      label.dataset.i18n = 'instruments.' + id;
      label.textContent = i18n.t(label.dataset.i18n);
      strip.querySelector('.strip-icon').textContent = SAXES.includes(id) ? '🎷' : {
        piano: '\u{1f3b9}', drum: '\u{1f941}', flute: '\u{1fa88}', guitar: '\u{1fa95}'
      }[SOLO_CATALOG[id].spot];
      mixer.before(strip);
    }
  }

  _cacheDOM() {
    this.dom = {
      // Playback
      btnPlay: document.getElementById('btn-play'),
      btnStop: document.getElementById('btn-stop'),
      btnLoop: document.getElementById('btn-loop'),
      btnFullscreen: document.getElementById('btn-fullscreen'),
      iconPlay: document.getElementById('icon-play'),
      iconPause: document.getElementById('icon-pause'),
      seekSlider: document.getElementById('seek-slider'),
      seekFill: document.getElementById('seek-progress-fill'),
      timeCurrent: document.getElementById('time-current'),
      timeTotal: document.getElementById('time-total'),
      speedPills: document.querySelectorAll('.speed-pill'),
      masterVolume: document.getElementById('master-volume'),
      btnMasterMute: document.getElementById('btn-master-mute'),

      // Header Meta
      songTitle: document.getElementById('current-song-title'),
      songBpm: document.getElementById('current-song-bpm'),

      // Header Buttons
      btnToggleLang: document.getElementById('btn-toggle-lang'),
      btnOpenSongs: document.getElementById('btn-open-songs'),
      btnOpenMidi: document.getElementById('btn-open-midi'),
      fileInput: document.getElementById('file-input'),
      btnOpenTracks: document.getElementById('btn-open-tracks'),
      btnToggleMixer: document.getElementById('btn-toggle-mixer'),
      btnOpenHelp: document.getElementById('btn-open-help'),

      // Camera
      btnDirectorMode: document.getElementById('btn-director-mode'),
      camButtons: document.querySelectorAll('.cam-btn[data-preset]'),
      btnAutoRotate: document.getElementById('btn-auto-rotate'),
      btnLightShow: document.getElementById('btn-light-show'),
      btnInstrumentVisibility: document.getElementById('btn-instrument-visibility'),

      // MIDIJam Virtual Band Strip
      bandCards: document.querySelectorAll('.band-inst-card'),
      soloButtons: document.querySelectorAll('.solo-btn'),
      muteButtons: document.querySelectorAll('.mute-btn'),
      vuBars: {
        piano: document.getElementById('vu-piano'),
        drums: document.getElementById('vu-drums'),
        guitar: document.getElementById('vu-guitar'),
        acousticGuitar: document.getElementById('vu-acousticGuitar'),
        bass: document.getElementById('vu-bass'),
        trumpet: document.getElementById('vu-trumpet'),
        violin: document.getElementById('vu-violin'),
        flute: document.getElementById('vu-flute'),
        xylophone: document.getElementById('vu-xylophone'),
        synth: document.getElementById('vu-synth')
      },

      // Modals & Drawers
      modalSongs: document.getElementById('modal-songs'),
      btnCloseSongs: document.getElementById('btn-close-songs'),
      demoSongsList: document.getElementById('demo-songs-list'),
      modalMidiSource: document.getElementById('modal-midi-source'),
      btnCloseMidiSource: document.getElementById('btn-close-midi-source'),
      btnSelectMidiFile: document.getElementById('btn-select-midi-file'),
      formMidiUrl: document.getElementById('form-midi-url'),
      inputMidiUrl: document.getElementById('input-midi-url'),
      btnClearMidiUrl: document.getElementById('btn-clear-midi-url'),
      modalEqualizer: document.getElementById('modal-equalizer'),
      btnOpenEqualizer: document.getElementById('btn-open-equalizer'),
      btnCloseEqualizer: document.getElementById('btn-close-equalizer'),
      selectEqualizerPreset: document.getElementById('select-equalizer-preset'),
      equalizerInputs: document.querySelectorAll('.equalizer-band input'),
      btnResetEqualizer: document.getElementById('btn-reset-equalizer'),
      equalizerCurve: document.getElementById('equalizer-curve'),
      equalizerFill: document.getElementById('equalizer-fill'),
      equalizerPoints: {
        bass: document.getElementById('equalizer-point-bass'),
        mid: document.getElementById('equalizer-point-mid'),
        treble: document.getElementById('equalizer-point-treble')
      },

      drawerMixer: document.getElementById('drawer-mixer'),
      btnCloseMixer: document.getElementById('btn-close-mixer'),
      selectMidiOut: document.getElementById('select-midi-out'),

      modalTracks: document.getElementById('modal-tracks'),
      btnCloseTracks: document.getElementById('btn-close-tracks'),
      pianoLayout: document.getElementById('piano-layout'),
      tracksTableBody: document.getElementById('tracks-table-body'),

      modalHelp: document.getElementById('modal-help'),
      btnCloseHelp: document.getElementById('btn-close-help'),

      dropzoneOverlay: document.getElementById('dropzone-overlay'),
      toast: document.getElementById('toast'),
      toastMessage: document.getElementById('toast-message')
    };
  }

  _bindFullscreen() {
    const button = this.dom.btnFullscreen;
    const stage = this.sceneManager.container;
    const request = stage.requestFullscreen || stage.webkitRequestFullscreen;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    const nativeStage = () => (document.fullscreenElement || document.webkitFullscreenElement) === stage;
    let cursorTimer, lastTap;
    const showCursor = () => {
      clearTimeout(cursorTimer);
      stage.style.cursor = '';
      if (this.stageOnly) cursorTimer = setTimeout(() => { stage.style.cursor = 'none'; }, 1800);
    };
    const setStageOnly = active => {
      if (this.stageOnly === active) return;
      this.stageOnly = active;
      lastTap = null;
      document.body.classList.toggle('stage-only', active);
      if (active) stage.addEventListener('pointermove', showCursor);
      else stage.removeEventListener('pointermove', showCursor);
      showCursor();
      if (!active) button.focus({ preventScroll: true });
    };

    // The browser can leave full screen independently via Esc or Back.
    const sync = () => setStageOnly(nativeStage());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    button.addEventListener('click', async () => {
      if (this.stageOnly) {
        if (nativeStage()) {
          try { await exit.call(document); } catch { sync(); }
        } else {
          setStageOnly(false);
        }
        return;
      }
      // Some mobile browsers and embedded players only allow an in-page view.
      if (!request || !exit) {
        setStageOnly(true);
        return;
      }
      try {
        await request.call(stage, { navigationUI: 'hide' });
      } catch {
        setStageOnly(true);
      }
    });

    // Touch browsers may send two individual clicks without a dblclick.
    stage.addEventListener('click', event => {
      if (!this.stageOnly) return;
      const { timeStamp, clientX, clientY } = event;
      const doubleTap = lastTap && timeStamp - lastTap.timeStamp < 400 &&
        Math.hypot(clientX - lastTap.clientX, clientY - lastTap.clientY) < 32;
      if (event.detail === 2 || doubleTap) button.click();
      else if (event.pointerType !== 'mouse') lastTap = { timeStamp, clientX, clientY };
    });
  }

  _bindQualitySettings() {
    const button = document.getElementById('btn-open-quality');
    const modal = document.getElementById('modal-quality');
    const select = document.getElementById('select-quality');
    const closeButton = document.getElementById('btn-close-quality');
    const description = document.getElementById('quality-description');
    const refresh = () => {
      select.value = this.sceneManager.quality;
      description.textContent = i18n.t(`quality.${select.value}Description`);
    };
    const close = () => {
      modal.classList.add('hidden');
      button.focus();
    };
    button.addEventListener('click', () => {
      refresh();
      modal.classList.remove('hidden');
      select.focus();
    });
    closeButton.addEventListener('click', close);
    modal.addEventListener('click', event => {
      if (event.target === modal) close();
    });
    modal.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') close();
      if (event.key === 'Tab') {
        event.preventDefault();
        (document.activeElement === select ? closeButton : select).focus();
      }
    });
    select.addEventListener('change', () => {
      this.sceneManager.setQuality(select.value);
      refresh();
    });
    i18n.onLocaleChange(refresh);
    refresh();
  }

  _bindEqualizerSettings() {
    const presets = {
      balanced: { bass: 0, mid: 0, treble: 0 },
      bassBoost: { bass: 5, mid: 0, treble: 1 },
      vocal: { bass: -2, mid: 4, treble: 1 },
      bright: { bass: -1, mid: 0, treble: 5 }
    };
    const bandPositions = { bass: 38, mid: 210, treble: 382 };
    const formatDb = value => `${value > 0 ? '+' : ''}${value.toFixed(value % 1 ? 1 : 0)} dB`;
    const getMatchingPreset = values => Object.entries(presets).find(([, preset]) => (
      Object.entries(preset).every(([band, value]) => values[band] === value)
    ))?.[0] || 'manual';

    const render = () => {
      const values = this.soundEngine.getGlobalEqualizer();
      this.dom.equalizerInputs.forEach(input => {
        const band = input.dataset.band;
        input.value = values[band];
        document.getElementById(`eq-value-${band}`).textContent = formatDb(values[band]);
      });
      this.dom.selectEqualizerPreset.value = getMatchingPreset(values);

      const y = band => 87 - (values[band] / 12) * 60;
      const bassY = y('bass');
      const midY = y('mid');
      const trebleY = y('treble');
      const curve = `M ${bandPositions.bass} ${bassY} Q 124 ${bassY} ${bandPositions.mid} ${midY} Q 296 ${midY} ${bandPositions.treble} ${trebleY}`;
      this.dom.equalizerCurve.setAttribute('d', curve);
      this.dom.equalizerFill.setAttribute('d', `${curve} L ${bandPositions.treble} 150 L ${bandPositions.bass} 150 Z`);
      Object.entries(bandPositions).forEach(([band, x]) => {
        const point = this.dom.equalizerPoints[band];
        point.setAttribute('cx', x);
        point.setAttribute('cy', y(band));
      });
    };

    const close = () => {
      this.dom.modalEqualizer.classList.add('hidden');
      document.getElementById('modal-quality').classList.remove('hidden');
      this.dom.btnOpenEqualizer.focus();
    };

    this.dom.btnOpenEqualizer.addEventListener('click', () => {
      document.getElementById('modal-quality').classList.add('hidden');
      render();
      this.dom.modalEqualizer.classList.remove('hidden');
    });
    this.dom.btnCloseEqualizer.addEventListener('click', close);
    this.dom.modalEqualizer.addEventListener('click', event => {
      if (event.target === this.dom.modalEqualizer) close();
    });
    this.dom.modalEqualizer.addEventListener('keydown', event => {
      if (event.key === 'Escape') close();
    });
    this.dom.equalizerInputs.forEach(input => {
      input.addEventListener('input', () => {
        this.soundEngine.setGlobalEqualizer({ [input.dataset.band]: Number(input.value) });
        render();
      });
    });
    this.dom.selectEqualizerPreset.addEventListener('change', () => {
      const preset = presets[this.dom.selectEqualizerPreset.value];
      if (preset) this.soundEngine.setGlobalEqualizer(preset);
      render();
    });
    this.dom.btnResetEqualizer.addEventListener('click', () => {
      this.soundEngine.resetGlobalEqualizer();
      render();
    });
    i18n.onLocaleChange(render);
  }

  _bindPlaybackControls() {
    // Browsers can restore a previous range-input value after a live reload.
    // Keep the UI in sync with the newly constructed audio engine so an old
    // 100% master fader cannot make the fresh calibrated mix look unchanged.
    this.dom.masterVolume.value = this.soundEngine.masterVolume;

    // Play / Pause
    this.dom.btnPlay.addEventListener('click', async () => {
      if (this.midiPlayer.isPlaying) {
        this.midiPlayer.pause();
      } else {
        const needsAudioLoad = !this.soundEngine.initialized || (
          !this.soundEngine.gmSynthReady && !this.soundEngine.gmSynthFailed
        );
        if (needsAudioLoad) this.showToast(i18n.t('toasts.loadingGmSoundfont'));

        this.dom.btnPlay.disabled = true;
        try {
          await this.midiPlayer.play();
        } finally {
          this.dom.btnPlay.disabled = false;
        }
      }
    });

    // Stop
    this.dom.btnStop.addEventListener('click', () => {
      this.midiPlayer.stop();
    });

    // Loop
    this.dom.btnLoop.addEventListener('click', () => {
      const isLoop = !this.midiPlayer.isLooping;
      this.midiPlayer.setLooping(isLoop);
      this.dom.btnLoop.classList.toggle('active', isLoop);
      this.showToast(isLoop ? i18n.t('toasts.loopOn') : i18n.t('toasts.loopOff'));
    });

    // Seek Slider
    this.dom.seekSlider.addEventListener('input', (e) => {
      this.isSeeking = true;
      const val = parseFloat(e.target.value);
      const targetTime = (val / 100) * this.midiPlayer.duration;
      this.dom.timeCurrent.textContent = this._formatTime(targetTime);
    });

    this.dom.seekSlider.addEventListener('change', (e) => {
      const val = parseFloat(e.target.value);
      const targetTime = (val / 100) * this.midiPlayer.duration;
      this.midiPlayer.seek(targetTime);
      this.isSeeking = false;
    });

    // Speed Pills
    this.dom.speedPills.forEach(pill => {
      pill.addEventListener('click', () => {
        this.dom.speedPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        const speed = parseFloat(pill.dataset.speed);
        this.midiPlayer.setPlaybackRate(speed);
        this.showToast(i18n.t('toasts.speed', speed));
      });
    });

    // Master Volume
    this.dom.masterVolume.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.soundEngine.setMasterVolume(val);
      this.isMutedMaster = val === 0;
      if (val > 0) this.previousMasterVolume = val;
    });

    this.dom.btnMasterMute.addEventListener('click', () => {
      this.isMutedMaster = !this.isMutedMaster;
      if (this.isMutedMaster) {
        this.previousMasterVolume = this.soundEngine.masterVolume || this.previousMasterVolume;
        this.soundEngine.setMasterVolume(0);
        this.dom.masterVolume.value = 0;
        this.showToast(i18n.t('toasts.mute'));
      } else {
        this.soundEngine.setMasterVolume(this.previousMasterVolume);
        this.dom.masterVolume.value = this.previousMasterVolume;
        this.showToast(i18n.t('toasts.unmute'));
      }
    });
  }

  _bindCameraToolbar() {
    // Keep each instrument's numbered instances together, in numeric order.
    // Move the actual buttons so keyboard focus follows the visual order too.
    const cameraGroups = new Map();
    this.dom.camButtons.forEach(button => {
      const type = button.dataset.preset.replace(/_\d+$/, '');
      if (!cameraGroups.has(type)) cameraGroups.set(type, []);
      cameraGroups.get(type).push(button);
    });
    const cameraButtons = [...this.dom.camButtons];
    const lastCameraButton = cameraButtons[cameraButtons.length - 1];
    const toolbar = lastCameraButton?.parentNode;
    const afterCameras = lastCameraButton?.nextSibling;
    for (const buttons of cameraGroups.values()) {
      buttons.sort((a, b) => {
        const instance = button => Number(button.dataset.preset.match(/_(\d+)$/)?.[1] || 1);
        return instance(a) - instance(b);
      });
      buttons.forEach(button => toolbar.insertBefore(button, afterCameras));
    }
    this.dom.camButtons = document.querySelectorAll('.cam-btn[data-preset]');
    this._enableCameraToolbarScrolling(toolbar);

    if (this.dom.btnDirectorMode) {
      this.dom.btnDirectorMode.addEventListener('click', () => {
        const active = this.sceneManager.cameraController.toggleDirectorMode();
        this.dom.btnDirectorMode.classList.toggle('active', active);
        if (active) {
          this.dom.camButtons.forEach(b => b.classList.remove('active'));
          this.showToast(i18n.t('toasts.directorOn'));
        } else {
          this.showToast(i18n.t('toasts.directorOff'));
        }
      });
    }

    this._bindCameraButtons(this.dom.camButtons);

    this.dom.btnAutoRotate.addEventListener('click', () => {
      const active = this.sceneManager.cameraController.toggleAutoRotate();
      this.dom.btnAutoRotate.classList.toggle('active', active);
      this.showToast(active ? i18n.t('toasts.orbitOn') : i18n.t('toasts.orbitOff'));
    });

    // Light Show Toggle
    if (this.dom.btnLightShow) {
      this.dom.btnLightShow.addEventListener('click', () => {
        const active = this.sceneManager.stage.toggleLightShow();
        this.dom.btnLightShow.classList.toggle('active', active);
        this.showToast(active ? i18n.t('toasts.lightShowOn') : i18n.t('toasts.lightShowOff'));
      });
    }

    if (this.dom.btnInstrumentVisibility) {
      this.dom.btnInstrumentVisibility.addEventListener('click', () => {
        this.showAllInstruments = !this.showAllInstruments;
        localStorage.setItem(
          'midi_orchestra_instrument_visibility',
          this.showAllInstruments ? 'all' : 'dynamic'
        );
        this.midiPlayer.setAlwaysShowInstruments(this.showAllInstruments);
        this._updateInstrumentVisibilityButton();
        this.showToast(i18n.t(
          this.showAllInstruments ? 'toasts.instrumentsAll' : 'toasts.instrumentsDynamic'
        ));
      });
    }
  }

  _bindCameraButtons(buttons) {
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.sceneManager.cameraController.directorMode) {
          this.sceneManager.cameraController.directorMode = false;
          if (this.dom.btnDirectorMode) this.dom.btnDirectorMode.classList.remove('active');
        }
        this.dom.camButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const preset = btn.dataset.preset;
        this.sceneManager.cameraController.setPreset(preset);
      });
    });
  }

  _enableCameraToolbarScrolling(toolbar) {
    if (!toolbar) return;

    toolbar.addEventListener('wheel', event => {
      if (!event.shiftKey && Math.abs(event.deltaX) < Math.abs(event.deltaY)) return;
      event.preventDefault();
      toolbar.scrollLeft += event.deltaX || event.deltaY;
    }, { passive: false });
  }

  _updateInstrumentVisibilityButton() {
    const button = this.dom?.btnInstrumentVisibility;
    if (!button) return;

    button.classList.toggle('active', this.showAllInstruments);
    button.textContent = i18n.t(
      this.showAllInstruments ? 'camera.instrumentsAll' : 'camera.instrumentsDynamic'
    );
    button.title = i18n.t(
      this.showAllInstruments ? 'camera.instrumentsAllTitle' : 'camera.instrumentsDynamicTitle'
    );
    button.setAttribute('aria-pressed', String(this.showAllInstruments));
  }

  _bindVirtualBandStrip() {
    this.soloedInstrument = null;
    this.mutedInstruments = new Set();

    // Click instrument card to view instrument
    this.dom.bandCards.forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.track-btn')) return;
        const inst = card.dataset.inst;
        if (this.sceneManager.cameraController.directorMode) {
          this.sceneManager.cameraController.directorMode = false;
          if (this.dom.btnDirectorMode) this.dom.btnDirectorMode.classList.remove('active');
        }
        this.dom.camButtons.forEach(b => b.classList.toggle('active', b.dataset.preset === inst));
        this.sceneManager.cameraController.setPreset(inst);
      });
    });

    // Solo buttons (S)
    this.dom.soloButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const inst = btn.dataset.inst;
        const allInsts = [
          ...CATALOG_IDS,
          'piano', 'hammond', 'pipeOrgan', 'choir', 'strings', 'brass', 'oboe', 'englishHorn', 'bassoon', 'piccolo', 'panFlute', 'drums', 'guitar', 'acousticGuitar', 'banjo', 'bass', 'doubleBass',
          'trumpet', 'trombone', 'tuba', 'frenchHorn', ...SAXES, 'clarinet', 'violin', 'viola', 'cello', 'flute',
          'xylophone', 'vibraphone', 'tubularBells', 'synth', 'cabasa', 'congas', 'timbales', 'timpani',
          'tambourine', 'maracas', 'whistle', 'guiro', 'triangle',
          'harp', 'harmonica', 'accordion', 'recorder', 'clap'
        ];
        const instLabel = i18n.t('instruments.' + inst) || inst;
        if (this.soloedInstrument === inst) {
          // Un-solo
          this.soloedInstrument = null;
          this.dom.soloButtons.forEach(b => b.classList.remove('active'));
          allInsts.forEach(i => {
            this.soundEngine.setChannelVolume(i, this.mutedInstruments.has(i) ? 0 : (this.soundEngine.volumes[i] ?? 0.85));
          });
          this.showToast(i18n.t('toasts.soloOff'));
        } else {
          // Solo this instrument
          this.soloedInstrument = inst;
          this.dom.soloButtons.forEach(b => b.classList.toggle('active', b.dataset.inst === inst));
          allInsts.forEach(i => {
            this.soundEngine.setChannelVolume(i, i === inst ? (this.soundEngine.volumes[i] ?? 0.85) : 0);
          });
          this.showToast(i18n.t('toasts.soloOn', instLabel.toUpperCase()));
        }
      });
    });

    // Mute buttons (M)
    this.dom.muteButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const inst = btn.dataset.inst;
        const isMuted = this.mutedInstruments.has(inst);
        const instLabel = i18n.t('instruments.' + inst) || inst;
        if (isMuted) {
          this.mutedInstruments.delete(inst);
          btn.classList.remove('active');
          if (!this.soloedInstrument || this.soloedInstrument === inst) {
            this.soundEngine.setChannelVolume(inst, this.soundEngine.volumes[inst]);
          }
          this.showToast(i18n.t('toasts.instUnmute', instLabel.toUpperCase()));
        } else {
          this.mutedInstruments.add(inst);
          btn.classList.add('active');
          this.soundEngine.setChannelVolume(inst, 0);
          this.showToast(i18n.t('toasts.instMute', instLabel.toUpperCase()));
        }
      });
    });
  }

  _bindDemoSongsModal() {
    // Populate demo list
    const songs = DemoSongs.getSongsList();
    this.dom.demoSongsList.innerHTML = '';

    songs.forEach(song => {
      const card = document.createElement('div');
      card.className = 'demo-song-card';
      card.innerHTML = `
        <div class="song-info">
          <h4>${song.name}</h4>
          <div class="song-tags">
            <span class="song-genre">${song.genre}</span>
            <span class="song-bpm-tag">${song.bpm} BPM</span>
          </div>
        </div>
        <div class="play-badge">▶ ${i18n.getLocale() === 'es' ? 'Reproducir' : 'Play'}</div>
      `;

      card.addEventListener('click', async () => {
        this.dom.modalSongs.classList.add('hidden');
        await this.loadDemoSong(song.id);
      });

      this.dom.demoSongsList.appendChild(card);
    });

    this.dom.btnOpenSongs.addEventListener('click', () => {
      this.dom.modalSongs.classList.remove('hidden');
    });

    this.dom.btnCloseSongs.addEventListener('click', () => {
      this.dom.modalSongs.classList.add('hidden');
    });
  }

  // All entry points share the same request. A slower download or audio
  // initialization must never replace the user's most recent selection.
  _beginSongLoad(parentSignal) {
    this._songLoad?.abort();
    const request = new AbortController();
    this._songLoad = request;
    if (parentSignal) {
      if (parentSignal.aborted) request.abort();
      else parentSignal.addEventListener('abort', () => request.abort(), { once: true, signal: request.signal });
    }
    return request.signal;
  }

  async loadDemoSong(songId, {
    autoplay = true,
    startTime = null,
    cameraPreset = 'overview',
    nonBlockingAutoplay = false
  } = {}) {
    const song = DemoSongs.getSongsList().find(item => item.id === songId);
    const selectedSongId = song?.id || songId;
    const signal = this._beginSongLoad();

    try {
      if (song?.file) {
        this.showToast(i18n.t('toasts.processingFile', song.name));
        const response = await fetch(song.file, { signal });
        if (!response.ok) {
          throw new Error(`Unable to load demo MIDI (${response.status})`);
        }
        const bytes = await response.arrayBuffer();
        if (signal.aborted) return;
        if (await this.midiPlayer.loadMidiData(bytes, decodeURIComponent(song.file.split('/').pop()), signal) === false) return;
        if (signal.aborted) return;
        this.midiPlayer.songName = song.name;
      } else {
        const songData = DemoSongs.getSongData(songId);
        this.midiPlayer.stop();
        if (!await this.midiPlayer._processTracks(songData, { fileName: `demo:${songId}`, signal })) return;
        if (signal.aborted) return;
        this.midiPlayer.clearKaraoke();
      }
    } catch (err) {
      if (signal.aborted) return;
      console.error('Failed to load demo MIDI:', err);
      this.showToast(i18n.t('toasts.fileError'));
      return;
    }

    this.dom.songTitle.textContent = this.midiPlayer.songName;
    this.dom.songBpm.textContent = `${this.midiPlayer.bpm} BPM`;
    this.dom.timeTotal.textContent = this._formatTime(this.midiPlayer.duration);
    this._shareSongId = selectedSongId;
    this._shareMidiUrl = null;
    this._setSongTitleShareable(true);

    const shouldStart = typeof startTime === 'number' && Number.isFinite(startTime)
      ? Math.min(Math.max(0, startTime), Math.max(0, this.midiPlayer.duration))
      : 0;
    if (shouldStart > 0) {
      this.midiPlayer.seek(shouldStart);
    }
    this._applySharedCameraPreset(cameraPreset);

    this.showToast(i18n.t('toasts.songLoaded', this.midiPlayer.songName));
    const autoplayPromise = this._startAutoplayIfRequested(autoplay, signal);
    if (!nonBlockingAutoplay) await autoplayPromise;
    if (signal.aborted) return;
    this._syncShareUrl(this.midiPlayer?.currentTime || shouldStart, { autoplay });
  }

  _bindFileUploadAndDropzone() {
    // Standard file input
    this.dom.fileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (file) {
        await this._handleFile(file);
        this.dom.modalMidiSource.classList.add('hidden');
      }
      e.target.value = '';
    });

    // Drag and Drop
    let dragCounter = 0;

    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      this.dom.dropzoneOverlay.classList.remove('hidden');
    });

    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        this.dom.dropzoneOverlay.classList.add('hidden');
        dragCounter = 0;
      }
    });

    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      dragCounter = 0;
      this.dom.dropzoneOverlay.classList.add('hidden');

      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        await this._handleFile(file);
      }
    });
  }

  _bindMidiSourceModal() {
    const close = () => {
      this.dom.modalMidiSource.classList.add('hidden');
      this.dom.btnOpenMidi.focus();
    };

    this.dom.btnOpenMidi.addEventListener('click', () => {
      this.dom.modalMidiSource.classList.remove('hidden');
      this.dom.inputMidiUrl.focus();
    });
    this.dom.btnCloseMidiSource.addEventListener('click', close);
    this.dom.modalMidiSource.addEventListener('click', (event) => {
      if (event.target === this.dom.modalMidiSource) close();
    });
    this.dom.btnSelectMidiFile.addEventListener('click', () => {
      this.dom.fileInput.click();
    });
    this.dom.btnClearMidiUrl.addEventListener('click', () => {
      this.dom.inputMidiUrl.value = '';
      this.dom.inputMidiUrl.focus();
    });
    this.dom.formMidiUrl.addEventListener('submit', async (event) => {
      event.preventDefault();
      const loaded = await this.loadMidiFromUrl(this.dom.inputMidiUrl.value);
      if (loaded) close();
    });
    this.dom.modalMidiSource.addEventListener('keydown', event => {
      if (event.key === 'Escape') close();
    });
  }

  async _handleFile(file) {
    if (!file.name.match(/\.(mid|midi|kar)$/i)) {
      this.showToast(i18n.t('toasts.invalidFile'));
      return;
    }

    const signal = this._beginSongLoad();
    try {
      this.showToast(i18n.t('toasts.processingFile', file.name));
      const buffer = await file.arrayBuffer();
      if (signal.aborted) return;
      if (await this.midiPlayer.loadMidiData(buffer, file.name, signal) === false) return;
      if (signal.aborted) return;

      this.dom.songTitle.textContent = file.name.replace(/\.[^/.]+$/, '');
      this._setSongTitleShareable(false);
      this.dom.songBpm.textContent = `${this.midiPlayer.bpm} BPM`;
      this.dom.timeTotal.textContent = this._formatTime(this.midiPlayer.duration);
      this._shareSongId = null;
      this._shareMidiUrl = null;
      this._clearShareUrl();

      // Always reset to Stage Overview by default
      this.sceneManager.cameraController.setPreset('overview', 0.8);
      this.dom.camButtons.forEach(b => b.classList.toggle('active', b.dataset.preset === 'overview'));
      if (this.dom.btnDirectorMode) this.dom.btnDirectorMode.classList.remove('active');

      this.showToast(i18n.t('toasts.fileLoaded', this.midiPlayer.trackInfos.length));
      await this.midiPlayer.play(signal);
    } catch (err) {
      if (signal.aborted) return;
      console.error('Error al cargar archivo MIDI:', err);
      this.showToast(i18n.t('toasts.fileError'));
    }
  }

  async loadMidiFromUrl(rawUrl, {
    autoplay = true,
    startTime = null,
    cameraPreset = 'overview',
    nonBlockingAutoplay = false,
    displayTitle,
    signal: parentSignal,
    unlockAudio = false
  } = {}) {
    let midiUrl;
    try {
      midiUrl = new URL(String(rawUrl || '').trim());
      if (!['http:', 'https:'].includes(midiUrl.protocol)) throw new Error('Unsupported protocol');
    } catch (err) {
      this.showToast(i18n.t('toasts.urlInvalid'));
      return false;
    }

    if (parentSignal?.aborted) return null;
    const signal = this._beginSongLoad(parentSignal);
    try {
      // Start Web Audio inside the search result's click gesture.
      if (unlockAudio) await this.soundEngine.init();
      if (signal.aborted) return null;
      const fileName = this._getMidiUrlFileName(midiUrl);
      this.showToast(i18n.t('toasts.processingFile', displayTitle || fileName));
      const response = await this._fetchRemoteMidi(midiUrl, signal);
      if (!response.ok) throw new Error(`Unable to load MIDI URL (${response.status})`);

      const bytes = await response.arrayBuffer();
      if (signal.aborted) return null;
      if (await this.midiPlayer.loadMidiData(bytes, fileName, signal) === false) return null;
      if (signal.aborted) return null;
      const catalogTitle = displayTitle || decodeURIComponent(response.headers.get('X-MIDI-Title') || '');
      if (catalogTitle) this.midiPlayer.songName = catalogTitle;

      this.dom.songTitle.textContent = this.midiPlayer.songName;
      this.dom.songBpm.textContent = `${this.midiPlayer.bpm} BPM`;
      this.dom.timeTotal.textContent = this._formatTime(this.midiPlayer.duration);
      this._shareSongId = null;
      this._shareMidiUrl = midiUrl.toString();
      this._setSongTitleShareable(true);

      const shouldStart = typeof startTime === 'number' && Number.isFinite(startTime)
        ? Math.min(Math.max(0, startTime), Math.max(0, this.midiPlayer.duration))
        : 0;
      if (shouldStart > 0) this.midiPlayer.seek(shouldStart);
      this._applySharedCameraPreset(cameraPreset);

      this.showToast(i18n.t('toasts.fileLoaded', this.midiPlayer.trackInfos.length));
      this._syncShareUrl(shouldStart, { autoplay });
      const autoplayPromise = this._startAutoplayIfRequested(autoplay, signal);
      if (!nonBlockingAutoplay) await autoplayPromise;
      return signal.aborted ? null : true;
    } catch (err) {
      if (signal.aborted) return null;
      console.error('Error loading MIDI URL:', err);
      this.showToast(i18n.t('toasts.urlError'));
      return false;
    }
  }

  _applySharedCameraPreset(requestedPreset = 'overview') {
    const legacy = requestedPreset?.match(/^sax(?:_\d+)?(?=_closeup$|$)/);
    if (legacy) {
      const entry = [...legacySaxIds(this.midiPlayer.trackInfos)].find(([, id]) => id === legacy[0]);
      if (entry) requestedPreset = requestedPreset.replace(legacy[0], entry[0]);
    }
    const cameraController = this.sceneManager.cameraController;
    const preset = cameraController.presets?.[requestedPreset] ? requestedPreset : 'overview';

    cameraController.setPreset(preset, 0.8);
    this.dom.camButtons.forEach(button => {
      button.classList.toggle('active', button.dataset.preset === preset);
    });
    if (this.dom.btnDirectorMode) this.dom.btnDirectorMode.classList.remove('active');
  }

  async _startAutoplayIfRequested(autoplay, signal) {
    if (!autoplay) return;

    try {
      await this.midiPlayer.play(signal);
    } catch (err) {
      if (signal?.aborted) return;
      console.warn('Shared-link autoplay was blocked:', err);
      this.showToast(i18n.getLocale() === 'es'
        ? 'El navegador bloqueó la reproducción automática. Presiona Reproducir.'
        : 'Autoplay was blocked. Press Play to start.');
    }
  }

  _getMidiUrlFileName(url) {
    // FreeMIDIs shares /Artist/Song/ pages. Each needs a distinct mixer preset key.
    const name = url.hostname === 'freemidis.net' && url.pathname.endsWith('/')
      ? url.pathname.slice(1, -1).replace('/', ' - ').replaceAll('_', ' ')
      : url.pathname.split('/').pop();
    const basename = decodeURIComponent(name || 'shared-midi.mid');
    return basename.match(/\.(mid|midi|kar)$/i) ? basename : `${basename || 'shared-midi'}.mid`;
  }

  async _fetchRemoteMidi(midiUrl, signal) {
    const proxyUrl = new URL('/midi-proxy', window.location.origin);
    proxyUrl.searchParams.set('url', midiUrl.toString());
    return fetch(proxyUrl, { signal });
  }

  _bindMixerDrawer() {
    document.getElementById('btn-reset-mixer').addEventListener('click', async () => {
      await this.midiPlayer.resetSongPreset();
      this._refreshMixerControls();
    });
    this.dom.btnToggleMixer.addEventListener('click', () => {
      this.dom.drawerMixer.classList.toggle('hidden');
    });

    this.dom.btnCloseMixer.addEventListener('click', () => {
      this.dom.drawerMixer.classList.add('hidden');
    });

    // Volume sliders and Mute / Solo buttons for available mixer channels.
    this.dom.mixerVuBars = {};
    this._bindMixerStrips(this.dom.drawerMixer.querySelectorAll('.mixer-strip'));
    this._refreshMixerControls();
  }

  _bindMixerStrips(strips) {
    strips.forEach(strip => {
      const inst = strip.dataset.inst;
      const slider = strip.querySelector('.vertical-slider');
      slider.max = '2';
      slider.setAttribute('aria-label', inst);
      const readout = document.createElement('output');
      readout.className = 'mixer-level';
      slider.after(readout);
      const btnMute = strip.querySelector('.btn-mute');
      const btnSolo = strip.querySelector('.btn-solo');
      const vu = strip.querySelector('.vu-fill');

      if (vu) {
        this.dom.mixerVuBars[inst] = vu;
      }

      if (this.soundEngine.volumes[inst] !== undefined) {
        slider.value = this.soundEngine.volumes[inst];
      }

      slider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        this.soundEngine.setInstrumentVolume(inst, val);
        readout.textContent = `${Math.round(val * 100)}%`;
        this.midiPlayer.saveSongPreset();
      });

      btnMute.addEventListener('click', () => {
        const isMuted = !btnMute.classList.contains('active');
        btnMute.classList.toggle('active', isMuted);
        this.soundEngine.setMute(inst, isMuted);
        this.midiPlayer.saveSongPreset();
      });

      btnSolo.addEventListener('click', () => {
        const isSolo = !btnSolo.classList.contains('active');
        btnSolo.classList.toggle('active', isSolo);
        this.soundEngine.setSolo(inst, isSolo);
        this.midiPlayer.saveSongPreset();
      });
    });
  }

  _refreshMixerControls() {
    this.dom.drawerMixer.querySelectorAll('.mixer-strip').forEach(strip => {
      const inst = strip.dataset.inst;
      const value = this.soundEngine.volumes[inst] ?? 1;
      strip.querySelector('.vertical-slider').value = value;
      const readout = strip.querySelector('.mixer-level');
      if (readout) readout.textContent = `${Math.round(value * 100)}%`;
      strip.querySelector('.btn-mute').classList.toggle('active', !!this.soundEngine.muted[inst]);
      strip.querySelector('.btn-solo').classList.toggle('active', !!this.soundEngine.solo[inst]);
    });
    // The compact dock's temporary mute/solo state must not cross song loads.
    if (!Object.values(this.soundEngine.gmTemporaryMuted).some(Boolean)) {
      this.mutedInstruments.clear();
      this.soloedInstrument = null;
      this.dom.muteButtons.forEach(button => button.classList.remove('active'));
      this.dom.soloButtons.forEach(button => button.classList.remove('active'));
    }
  }

  _bindMidiOutputSelector() {
    if (!this.dom.selectMidiOut) return;

    const updateDropdown = (outputs) => {
      const currentVal = this.dom.selectMidiOut.value || 'internal';
      this.dom.selectMidiOut.innerHTML = `
        <option value="internal">🔊 Web Studio (GeneralUser GS)</option>
      `;
      if (outputs && outputs.length > 0) {
        outputs.forEach(out => {
          const opt = document.createElement('option');
          opt.value = out.id;
          opt.textContent = `🎛️ MIDI Out: ${out.name}`;
          this.dom.selectMidiOut.appendChild(opt);
        });
      }
      this.dom.selectMidiOut.value = currentVal;
    };

    // Callback when MIDI devices connect or disconnect
    this.soundEngine.onMidiOutputsChanged = (outputs) => {
      updateDropdown(outputs);
    };

    // Initial check
    if (this.soundEngine.initWebMidi) {
      this.soundEngine.initWebMidi().then(outputs => {
        updateDropdown(outputs);
      });
    }

    this.dom.selectMidiOut.addEventListener('change', (e) => {
      const val = e.target.value;
      this.soundEngine.setMidiOutput(val);
      if (val === 'internal') {
        this.showToast(i18n.t('toasts.webStudioAudio'));
      } else {
        const selected = (this.soundEngine.midiOutputs || []).find(o => o.id === val);
        const name = selected ? selected.name : 'Windows MIDI Synth';
        this.showToast(i18n.t('toasts.midijamMode', name));
      }
    });
  }

  _bindTrackInspectorModal() {
    this.dom.btnOpenTracks.addEventListener('click', () => {
      this._renderTracksTable();
      this.dom.modalTracks.classList.remove('hidden');
    });

    this.dom.btnCloseTracks.addEventListener('click', () => {
      this.dom.modalTracks.classList.add('hidden');
    });

    this.dom.pianoLayout.addEventListener('change', event => {
      this.midiPlayer.setPianoLayout(event.target.value);
    });
  }

  _renderTracksTable() {
    const tracks = this.midiPlayer.trackInfos;
    this.dom.tracksTableBody.innerHTML = '';
    const isEs = i18n.getLocale() === 'es';
    const pianoTracks = tracks.filter(track => track.instrument === 'piano');
    this.dom.pianoLayout.closest('label').classList.toggle('hidden', pianoTracks.length < 2);
    this.dom.pianoLayout.value = this.midiPlayer.pianoLayout;

    if (tracks.length === 0) {
      this.dom.tracksTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#888;">${isEs ? 'No hay pistas cargadas' : 'No tracks loaded'}</td></tr>`;
      return;
    }

    const availableInstruments = [
      { id: 'piano', label: isEs ? '🎹 Piano de Cola' : '🎹 Grand Piano' },
      { id: 'strings', label: i18n.t('camera.strings') },
      { id: 'brass', label: i18n.t('camera.brass') },
      ...[...CATALOG_IDS, 'oboe', 'englishHorn', 'bassoon', 'piccolo', 'panFlute'].map(id => ({ id, label: i18n.t('camera.' + id) })),
      { id: 'choir', label: i18n.t('camera.choir') },
      { id: 'hammond', label: i18n.t('camera.hammond') },
      { id: 'pipeOrgan', label: i18n.t('camera.pipeOrgan') },
      { id: 'drums', label: isEs ? '🥁 Batería Acústica' : '🥁 Acoustic Drums' },
      { id: 'bass', label: isEs ? '🎸 Bajo de 4 cuerdas' : '🎸 4-string bass' },
      { id: 'fiveStringBass', label: isEs ? '🎸 Bajo de 5 cuerdas' : '🎸 5-string bass' },
      { id: 'fretlessBass', label: isEs ? '🎸 Bajo sin trastes' : '🎸 Fretless bass' },
      { id: 'doubleBass', label: isEs ? '🎻 Contrabajo / Bajo Acústico' : '🎻 Double Bass / Upright Bass' },
      { id: 'guitar', label: isEs ? '🎸 Guitarra Eléctrica' : '🎸 Electric Guitar' },
      { id: 'acousticGuitar', label: isEs ? '🎼 Acústica de acero' : '🎼 Steel-string acoustic' },
      { id: 'nylonGuitar', label: isEs ? '🎼 Española de nailon' : '🎼 Classical nylon guitar' },
      { id: 'banjo', label: isEs ? '🪕 Banjo de 5 Cuerdas' : '🪕 5-String Banjo' },
      { id: 'trumpet', label: isEs ? '🎺 Trompeta / Metales' : '🎺 Trumpet / Brass' },
      { id: 'trombone', label: isEs ? '🎺 Trombón de Varas' : '🎺 Tenor Trombone' },
      { id: 'tuba', label: isEs ? '🎺 Tuba Sinfónica' : '🎺 Concert Tuba' },
      { id: 'frenchHorn', label: isEs ? '📯 Corno Francés' : '📯 French Horn' },
      ...SAXES.map(id => ({ id, label: i18n.t('camera.' + id) })),
      { id: 'clarinet', label: isEs ? '🪵 Clarinete' : '🪵 Clarinet' },
      { id: 'violin', label: isEs ? '🎻 Violín de Concierto' : '🎻 Concert Violin' },
      { id: 'viola', label: i18n.t('camera.viola') },
      { id: 'cello', label: isEs ? '🎻 Violonchelo de Concierto' : '🎻 Concert Cello' },
      { id: 'flute', label: isEs ? '🪈 Flauta Travesera' : '🪈 Concert Flute' },
      { id: 'recorder', label: isEs ? '🪈 Flauta Dulce Barroca' : '🪈 Baroque Recorder' },
      { id: 'xylophone', label: isEs ? '🪵 Xilófono' : '🪵 Xylophone' },
      { id: 'vibraphone', label: i18n.t('camera.vibraphone') },
      { id: 'tubularBells', label: isEs ? '🔔 Campanas Tubulares' : '🔔 Tubular Bells' },
      { id: 'synth', label: isEs ? '🎹 Sintetizador Workstation' : '🎹 Synthesizer Workstation' },
      { id: 'cabasa', label: isEs ? '🪇 Cabasa / Percusión Latina' : '🪇 Cabasa / Latin Percussion' },
      { id: 'tambourine', label: isEs ? '🪘 Pandereta' : '🪘 Tambourine' },
      { id: 'maracas', label: isEs ? '🪇 Maracas' : '🪇 Maracas' },
      { id: 'guiro', label: isEs ? '🪵 Güiro' : '🪵 Guiro' },
      { id: 'whistle', label: isEs ? '📯 Silbato de Samba' : '📯 Samba Whistle' },
      { id: 'triangle', label: isEs ? '🔺 Triángulo' : '🔺 Triangle' },
      { id: 'congas', label: isEs ? '🪘 Bongó y Congas' : '🪘 Bongos & Congas' },
      { id: 'timbales', label: isEs ? '🪘 Timbales y Agogô' : '🪘 Timbales & Agogô' },
      { id: 'timpani', label: isEs ? '🪘 Timbales Sinfónicos / Timpani' : '🪘 Symphonic Timpani' },
      { id: 'harp', label: isEs ? '🪕 Arpa de Concierto' : '🪕 Concert Grand Harp' },
      { id: 'harmonica', label: isEs ? '🎷 Armónica' : '🎷 Harmonica' },
      { id: 'accordion', label: isEs ? '🪗 Acordeón' : '🪗 Accordion' },
      { id: 'clap', label: isEs ? '👏 Palmas / Aplausos' : '👏 Hand Clap' }
    ];

    tracks.forEach((track, idx) => {
      const row = document.createElement('tr');

      let selectHtml = `<select class="inst-select" data-track-index="${track.index}">`;
      availableInstruments.forEach(inst => {
        const selected = inst.id === (track.variant ?? track.instrument) ? 'selected' : '';
        selectHtml += `<option value="${inst.id}" ${selected}>${inst.label}</option>`;
      });
      selectHtml += `</select>`;

      const instanceTag = track.instanceIndex > 0 ? `<span style="color:#00f0ff; font-size:0.75rem; margin-left:6px; background:rgba(0,240,255,0.15); padding:2px 6px; border-radius:4px;">(${isEs ? 'Instancia' : 'Instance'} ${track.instanceIndex + 1})</span>` : '';
      const midiCode = Number.isInteger(track.programNumber) ? track.programNumber : '-';
      const midiInstrumentName = this._getMidiProgramName(track, isEs);

      row.innerHTML = `
        <td>${idx + 1}</td>
        <td><strong></strong>${instanceTag}</td>
        <td>${track.channel !== undefined ? track.channel : '-'}</td>
        <td><code class="midi-code" title="${midiInstrumentName}" aria-label="${midiInstrumentName}">${midiCode}</code></td>
        <td>${track.noteCount}</td>
        <td>${selectHtml}</td>
      `;

      row.querySelector('strong').textContent = track.name;
      const selectElem = row.querySelector('.inst-select');
      selectElem.addEventListener('change', async (e) => {
        const newInst = e.target.value;
        if (!await this.midiPlayer.setTrackInstrument(track.index, newInst)) return;
        const instLabel = availableInstruments.find(inst => inst.id === newInst)?.label || newInst;
        this.showToast(i18n.t('toasts.trackAssigned', track.name, instLabel.toUpperCase()));
      });

      this.dom.tracksTableBody.appendChild(row);
    });
  }

  _getMidiProgramName(track, isEs) {
    if (track.channel === 9 || track.instrument === 'drums') {
      return isEs ? 'Kit de percusión (canal MIDI 10)' : 'Percussion kit (MIDI channel 10)';
    }

    const program = Number.isInteger(track.programNumber) ? track.programNumber : null;
    const soundfontName = program !== null ? GM_PROGRAM_MAP[program]?.sf : null;
    if (!soundfontName) {
      return isEs ? 'Programa MIDI desconocido' : 'Unknown MIDI program';
    }

    return soundfontName
      .split(/_+/)
      .filter(Boolean)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  _bindHelpModal() {
    this.dom.btnOpenHelp.addEventListener('click', () => {
      this.dom.modalHelp.classList.remove('hidden');
    });

    this.dom.btnCloseHelp.addEventListener('click', () => {
      this.dom.modalHelp.classList.add('hidden');
    });
  }

  _bindLanguageSwitcher() {
    if (this.dom.btnToggleLang) {
      this.dom.btnToggleLang.addEventListener('click', () => {
        const newLang = i18n.toggleLocale();
        this.showToast(newLang === 'es' ? '🌐 Idioma: Español' : '🌐 Language: English');
      });
    }

    i18n.onLocaleChange((locale) => {
      this._onLocaleChanged(locale);
    });

    // Initial DOM translation
    i18n.updateDOM();
  }

  _onLocaleChanged(locale) {
    this._bindDemoSongsModal();
    this._setSongTitleShareable(Boolean(this._shareSongId || this._shareMidiUrl));
    this._updateInstrumentVisibilityButton();
    if (this.midiPlayer && this.midiPlayer.trackInfos && this.midiPlayer.trackInfos.length > 0) {
      this._renderTracksTable();
    }
  }

  _bindGlobalKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

      const cameraNumber = e.code.match(/^(?:Digit|Numpad)([1-7])$/);
      if (cameraNumber) {
        e.preventDefault();
        this._selectNumberedInstrument(Number(cameraNumber[1]) - 1);
        return;
      }

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          this.dom.btnPlay.click();
          break;
        case 'KeyR':
          this.midiPlayer.seek(0);
          this.midiPlayer.play();
          this.showToast(i18n.t('toasts.songRestarted'));
          break;
        case 'KeyL':
          this.dom.btnLoop.click();
          break;
        case 'KeyM':
          this.dom.btnMasterMute.click();
          break;
        case 'KeyC':
          this.dom.btnDirectorMode?.click();
          break;
        case 'KeyO':
          this.dom.btnAutoRotate?.click();
          break;
        case 'KeyV':
          this.dom.btnInstrumentVisibility?.click();
          break;
        case 'KeyF':
          if (document.querySelector('dialog[open], .modal-overlay:not(.hidden)')) return;
          e.preventDefault();
          this.dom.btnFullscreen.click();
          break;
        case 'KeyH':
          if (!this.stageOnly) this.dom.modalHelp.classList.toggle('hidden');
          break;
        case 'Escape':
          if (this.stageOnly) {
            this.dom.btnFullscreen.click();
            return;
          }
          this.dom.modalSongs.classList.add('hidden');
          this.dom.modalTracks.classList.add('hidden');
          this.dom.modalHelp.classList.add('hidden');
          this.dom.drawerMixer.classList.add('hidden');
          break;
      }
    });
  }

  _selectNumberedInstrument(slotIndex) {
    const visible = this.midiPlayer.getVisibleInstruments();
    const assigned = this.midiPlayer.getActiveInstruments();
    const ordered = [...new Set([...visible, ...assigned])];
    const instrument = ordered[slotIndex];

    if (!instrument) {
      this.showToast(i18n.t('toasts.cameraSlotEmpty', slotIndex + 1));
      return;
    }

    this._selectCameraPreset(instrument);
    const translationKey = `instruments.${instrument}`;
    const translatedLabel = i18n.t(translationKey);
    const label = translatedLabel === translationKey ? instrument : translatedLabel;
    this.showToast(i18n.t('toasts.cameraShortcut', slotIndex + 1, label));
  }

  _selectCameraPreset(preset) {
    const button = [...this.dom.camButtons].find(btn => btn.dataset.preset === preset);
    if (button) {
      button.click();
      return;
    }

    const basePreset = preset.split('_')[0];
    const resolvedPreset = this.sceneManager.cameraController.presets[preset]
      ? preset
      : basePreset;
    if (!this.sceneManager.cameraController.presets[resolvedPreset]) return;

    this.sceneManager.cameraController.toggleDirectorMode(false);
    this.dom.btnDirectorMode?.classList.remove('active');
    this.dom.camButtons.forEach(btn => btn.classList.remove('active'));
    this.sceneManager.cameraController.setPreset(resolvedPreset);
  }

  _bindMidiPlayerCallbacks() {
    this.midiPlayer.onPresetStorageError = () => this.showToast(i18n.t('mixer.storageError'));
    // Progress
    this.midiPlayer.onProgress = (current, total, percent) => {
      if (!this.isSeeking) {
        // The slider advances in 0.1% steps. Rewriting an unchanged range
        // input invalidates the playback bar on every animation frame.
        const step = Math.round(percent * 10) / 10;
        if (this.dom.seekSlider.valueAsNumber !== step) this.dom.seekSlider.value = step;
        const time = this._formatTime(current);
        if (this.dom.timeCurrent.textContent !== time) this.dom.timeCurrent.textContent = time;
      }
    };

    // State Change (Play/Pause/Stop)
    this.midiPlayer.onStateChange = (isPlaying, isPaused) => {
      if (isPlaying) {
        this.dom.iconPlay.style.display = 'none';
        this.dom.iconPause.style.display = 'block';
      } else {
        this.dom.iconPlay.style.display = 'block';
        this.dom.iconPause.style.display = 'none';
      }
    };

    // Visual preparation -> 3D scene only. MIDI audio still starts at Note On.
    this.midiPlayer.onNotePrepare = (instrument, midiPitch, noteName, velocity, duration, instanceId, instanceIndex, eventTime, trackIndex) => {
      this.sceneManager.handleNotePrepare(instrument, midiPitch, noteName, velocity, duration, instanceId, eventTime, trackIndex);
    };

    // Note On -> 3D scene dispatch (routed to specific duplicate instance)
    this.midiPlayer.onNoteOn = (instrument, midiPitch, noteName, velocity, duration, instanceId, instanceIndex, eventTime, trackIndex) => {
      this.sceneManager.handleNoteOn(instrument, midiPitch, noteName, velocity, duration, instanceId, eventTime, trackIndex);
    };

    // Note Off -> 3D scene dispatch (routed to specific duplicate instance)
    this.midiPlayer.onNoteOff = (instrument, midiPitch, noteName, force = false, instanceId = null, instanceIndex, trackIndex) => {
      this.sceneManager.handleNoteOff(instrument, midiPitch, noteName, force, instanceId, trackIndex);
    };
    this.midiPlayer.onResetVisuals = () => this.sceneManager.resetInstrumentAnimations();

    // Control Change (CC) -> 3D scene dispatch (pedals, expression, mod wheel)
    this.midiPlayer.onControlChange = (channel, controller, value, instrument) => {
      this.sceneManager.handleControlChange(channel, controller, value, instrument);
    };

    // Real-time VU meter updates from MidiPlayer activity decay (MIDIJam style)
    this.midiPlayer.onActivityUpdate = (activityMap) => {
      for (const inst in this.dom.vuBars) {
        const bar = this.dom.vuBars[inst];
        const act = activityMap[inst] || 0;
        if (bar) {
          const width = `${Math.min(100, Math.round(act * 100))}%`;
          if (bar.style.width !== width) bar.style.width = width;
        }
      }
      if (this.dom.mixerVuBars && !this.dom.drawerMixer.classList.contains('hidden')) {
        for (const inst in this.dom.mixerVuBars) {
          const mixerBar = this.dom.mixerVuBars[inst];
          const baseInst = inst.split('_')[0];
          const act = activityMap[inst] !== undefined ? activityMap[inst] : (activityMap[baseInst] || 0);
          if (mixerBar) {
            const height = `${Math.min(100, Math.round(act * 100))}%`;
            if (mixerBar.style.height !== height) mixerBar.style.height = height;
          }
        }
      }
    };

    this.midiPlayer.onPrepareInstruments = ids => this.sceneManager.prepareInstruments(ids);
    this.midiPlayer.onModelLoadError = error => {
      console.error('Failed to load an instrument model', error);
      this.showToast(i18n.t('toasts.modelError'));
    };

    // Automatically show only instruments present in loaded song
    this.midiPlayer.onActiveInstrumentsChanged = (activeList) => {
      this._applyActiveInstruments(activeList);
      this._refreshMixerControls();
      this.sceneManager.updatePianoMidiPrograms(this.midiPlayer.trackInfos);
      if (typeof this.sceneManager.updateCowbellVisibility === 'function') {
        this.sceneManager.updateCowbellVisibility(activeList.includes('cowbell'));
      }
    };
    this.midiPlayer.onTrackUpdate = () => {
      this._renderTracksTable();

      // Reframe the new layout, including a close-up of a tier that just merged.
      const camera = this.sceneManager.cameraController;
      const preset = camera.currentPreset;
      const piano = preset.match(/^piano(?:_\d+)?(?=_|$)/)?.[0];
      const solo = soloFamily(preset) ? preset.replace(/_(?:closeup|bell|rear|neck)$/, '') : null;
      const framedInstrument = solo || preset.match(/^(hammond|pipeOrgan|choir|strings|brass|vibraphone)(?=_|$)/)?.[0];
      if (framedInstrument && !this.sceneManager.allInstruments[framedInstrument]) {
        this._selectCameraPreset('overview');
      } else if (piano && !this.sceneManager.allInstruments[piano]) {
        const target = this.sceneManager.allInstruments.piano ? 'piano' : 'overview';
        camera.setPreset(target, 0.72);
        if (!camera.directorMode) {
          this.dom.camButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.preset === target));
        }
      } else if (piano || framedInstrument || preset === 'overview') {
        camera.setPreset(preset, 0.72);
      }
    };

    // MIDIs2Jam2-style stage density: the dock keeps every assigned track
    // available, while the 3D stage only shows instruments near an actual
    // performance window.
    this.midiPlayer.onVisibleInstrumentsChanged = (visibleList) => {
      if (this.sceneManager && typeof this.sceneManager.setVisibleInstruments === 'function') {
        this.sceneManager.setVisibleInstruments(visibleList);
      }
    };

    // Highlight active instruments when song is loaded
    this.midiPlayer.onSongLoaded = (songInfo) => {
      this.dom.songTitle.textContent = songInfo.name;
      this.dom.songBpm.textContent = `${songInfo.bpm} BPM`;
      this.dom.timeTotal.textContent = this._formatTime(songInfo.duration);
    };
  }

  // Create numbered controls only for additional solo channels in the score.
  // Keep the translated part of each label separate from its instance number.
  _ensureSoloControls(ids) {
    const buttons = [];
    for (const id of ids) {
      const family = soloFamily(id);
      if (!family || id === family || this.dom.mixerVuBars[id]) continue;
      const number = id.split('_')[1];
      const button = document.querySelector(`[data-preset="${family}"]`);
      const channel = this.dom.drawerMixer.querySelector(`[data-inst="${family}"]`);
      const clone = button.cloneNode(false);
      clone.dataset.preset = id;
      clone.removeAttribute('data-i18n');
      clone.removeAttribute('data-i18n-title');
      clone.removeAttribute('title');
      clone.classList.remove('active');
      const strip = channel.cloneNode(true);
      strip.dataset.inst = id;
      strip.querySelector('.vu-fill').id = 'vu-mix-' + id;
      strip.querySelector('output')?.remove();
      const label = strip.querySelector('.strip-name');
      const labels = [[clone, 'camera.' + family], [label, 'instruments.' + family]];
      if (family === 'panFlute') {
        const detail = clone.cloneNode(false);
        detail.dataset.preset = id + '_closeup';
        labels.push([detail, 'camera.panFlutePipes']);
        document.querySelector('[data-preset="panFlute_closeup"]').after(clone, detail);
        buttons.push(detail);
      } else {
        button.after(clone);
      }
      for (const [target, translation] of labels) {
        target.removeAttribute('data-i18n');
        const text = document.createElement('span');
        text.dataset.i18n = translation;
        text.textContent = i18n.t(text.dataset.i18n);
        target.replaceChildren(text, '\u00a0' + number);
      }
      channel.after(strip);
      buttons.push(clone);
      this._bindMixerStrips([strip]);
    }
    if (buttons.length) {
      this.dom.camButtons = document.querySelectorAll('.cam-btn[data-preset]');
      this._bindCameraButtons(buttons);
    }
  }

  // Show only instruments assigned to tracks in current MIDI song
  _applyActiveInstruments(activeInstrumentsList) {
    const activeList = activeInstrumentsList || this.midiPlayer.getActiveInstruments();
    const activeSet = new Set(activeList);
    this._ensureSoloControls(activeList);

    // 1. Arrange assigned instruments once per song/assignment. Dynamic
    // visibility during rests must not cause the stage to keep reshuffling.
    if (this.sceneManager && typeof this.sceneManager.layoutInstruments === 'function') {
      const prominenceByInstrument = this.midiPlayer.trackInfos.reduce((scores, track) => {
        if (track.instanceId) {
          scores[track.instanceId] = (scores[track.instanceId] || 0) + (track.noteCount || 0);
        }
        return scores;
      }, {});
      this.sceneManager.layoutInstruments(activeList, prominenceByInstrument, true, this.midiPlayer.trackInfos);
      this.sceneManager.allInstruments.strings?.setTracks(this.midiPlayer.trackInfos);
      this.sceneManager.allInstruments.brass?.setTracks(this.midiPlayer.trackInfos);
      for (const id of activeList) {
        this.sceneManager.allInstruments[id]?.setScore?.(this.midiPlayer.events, id);
      }
      this.sceneManager.allInstruments.choir?.setTracks(this.midiPlayer.trackInfos);
      this.sceneManager.allInstruments.hammond?.setTracks(this.midiPlayer.trackInfos);
      this.sceneManager.allInstruments.pipeOrgan?.setTracks(this.midiPlayer.trackInfos);
    }

    // 2. Update the 3D stage using the current musical time. Assigned
    // instruments remain available in the UI even while resting off-stage.
    if (this.sceneManager && typeof this.sceneManager.setVisibleInstruments === 'function') {
      this.sceneManager.setVisibleInstruments(this.midiPlayer.getVisibleInstruments());
    }

    // 3. Update JAM BAND dock: hide cards for instruments not in this song
    this.dom.bandCards.forEach(card => {
      const inst = card.dataset.inst;
      const isPresent = activeSet.has(inst);
      card.style.display = isPresent ? 'flex' : 'none';
    });

    // 4. Update Camera toolbar: hide buttons for instruments not on stage
    this.dom.camButtons.forEach(btn => {
      const preset = btn.dataset.preset;
      if (preset === 'overview' || preset === 'conductor') {
        btn.style.display = 'inline-flex';
      } else {
        const isPresent = activeSet.has(preset) || (preset === 'guitar_neck' && activeSet.has('guitar')) ||
          (preset.endsWith('_closeup') && activeSet.has(preset.slice(0, -8))) ||
          (preset.startsWith('pipeOrgan_') && activeSet.has('pipeOrgan')) ||
          (preset.startsWith('hammond_') && activeSet.has('hammond')) ||
          (preset.startsWith('vibraphone_') && activeSet.has('vibraphone')) ||
          (preset.startsWith('brass_') && activeSet.has('brass')) ||
          (preset.startsWith('strings_') && activeSet.has('strings')) ||
          (preset.startsWith('choir_') && activeSet.has('choir'));
        btn.style.display = isPresent ? 'inline-flex' : 'none';
      }
    });

    // Tracks sharing a keyboard still have their original mixer controls.
    if (this.dom.drawerMixer) {
      const mixerIds = new Set(this.midiPlayer.trackInfos.map(track => track.mixerId));
      const strips = this.dom.drawerMixer.querySelectorAll('.mixer-strip');
      strips.forEach(strip => {
        const inst = strip.dataset.inst;
        const isAssigned = mixerIds.has(inst) || activeSet.has(inst);
        strip.style.display = isAssigned ? 'flex' : 'none';
        strip.classList.remove('channel-inactive');
      });
    }
  }

  _formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  _bindSongTitleShare() {
    if (!this.dom.songTitle) return;

    const copyCurrentLink = async () => {
      if (!this._shareSongId && !this._shareMidiUrl) return;

      this._syncShareUrl(this.midiPlayer?.currentTime || 0);
      const copied = await this._copyShareUrlToClipboard();
      const isEs = i18n.getLocale() === 'es';
      this.showToast(copied
        ? (isEs ? 'Enlace de la canción copiado.' : 'Song link copied.')
        : (isEs ? 'No se pudo copiar el enlace.' : 'Could not copy the link.'));
    };

    this.dom.songTitle.addEventListener('click', copyCurrentLink);
    this.dom.songTitle.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      copyCurrentLink();
    });
  }

  _setSongTitleShareable(enabled) {
    if (!this.dom.songTitle) return;

    const isEs = i18n.getLocale() === 'es';
    this.dom.songTitle.classList.toggle('share-enabled', enabled);
    this.dom.songTitle.tabIndex = enabled ? 0 : -1;
    if (enabled) {
      this.dom.songTitle.setAttribute('role', 'button');
    } else {
      this.dom.songTitle.removeAttribute('role');
    }
    this.dom.songTitle.title = enabled
      ? (isEs ? 'Copiar enlace de esta canción, tiempo, cámara y reproducción actual' : 'Copy link to this song, time, current camera, and playback state')
      : '';
  }

  async _copyShareUrlToClipboard() {
    const url = window.location.href;

    if (!url) return false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        return true;
      } catch (err) {
        // continue with fallback
      }
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return success;
    } catch (err) {
      return false;
    }
  }

  _formatShareTime(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  _clearShareUrl() {
    const params = new URLSearchParams(window.location.search);
    params.delete('song');
    params.delete('demo');
    params.delete('midi');
    params.delete('t');
    params.delete('autoplay');
    params.delete('camera');

    const query = params.toString();
    const targetUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    window.history.replaceState({}, '', targetUrl);
  }

  _syncShareUrl(currentTime, { autoplay } = {}) {
    const isDemoSong = typeof this._shareSongId === 'string';
    const isRemoteMidi = typeof this._shareMidiUrl === 'string';
    if (!isDemoSong && !isRemoteMidi) {
      return;
    }

    const targetSecond = Math.max(0, Math.floor(currentTime || 0));
    const clamped = this.midiPlayer?.duration
      ? Math.min(targetSecond, Math.max(0, this.midiPlayer.duration))
      : targetSecond;

    const params = new URLSearchParams(window.location.search);
    params.delete('song');
    params.delete('demo');
    params.delete('midi');
    if (isRemoteMidi) {
      params.set('midi', this._shareMidiUrl);
    } else {
      params.set('song', this._shareSongId);
    }
    params.set('t', this._formatShareTime(clamped));

    const cameraController = this.sceneManager?.cameraController;
    const cameraPreset = cameraController?.currentPreset;
    if (cameraPreset && cameraController.presets?.[cameraPreset]) {
      params.set('camera', cameraPreset);
    } else {
      params.delete('camera');
    }
    const shouldAutoplay = typeof autoplay === 'boolean' ? autoplay : this.midiPlayer?.isPlaying;
    params.set('autoplay', shouldAutoplay ? '1' : '0');

    const query = params.toString();
    const targetUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    window.history.replaceState({}, '', targetUrl);
  }

  showToast(msg) {
    this.dom.toastMessage.textContent = msg;
    this.dom.toast.classList.remove('hidden');

    if (this._toastTimeout) clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      this.dom.toast.classList.add('hidden');
    }, 2800);
  }
}
