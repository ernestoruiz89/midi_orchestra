import { i18n } from '../i18n/I18nManager.js';

function externalLink(label, url) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label + ' ↗';
  return link;
}

function licenseCredit(license) {
  const cc = license.match(/^CC[ -](BY(?:[ -]SA)?)[ -]([34]\.0)$/i);
  if (cc) return externalLink(license, 'https://creativecommons.org/licenses/' +
    cc[1].toLowerCase().replace(' ', '-') + '/' + cc[2] + '/');
  if (license === 'CC0-1.0') return externalLink(license, 'https://creativecommons.org/publicdomain/zero/1.0/');
  return license;
}

export function bindMidiSearch(playSong) {
  const open = document.getElementById('btn-search-midi');
  const dialog = document.getElementById('midi-search');
  const close = dialog.querySelector('.modal-close');
  const input = dialog.querySelector('input');
  const source = dialog.querySelector('select');
  const status = dialog.querySelector('.search-status');
  const list = dialog.querySelector('.search-results');
  const pages = dialog.querySelector('.search-pages');
  const [previous, next] = pages.querySelectorAll('button');
  const labels = new Map(Array.from(source.options, option => [option.value, option.textContent]));
  let offset = 0;
  let previousOffset = 0;
  let nextOffset = 0;
  let timer;
  let request;
  let playback;

  function translate() {
    input.placeholder = i18n.t('search.placeholder');
    source.setAttribute('aria-label', i18n.t('search.all'));
    open.setAttribute('aria-label', i18n.t('search.title'));
    close.setAttribute('aria-label', i18n.t('quality.close'));
  }
  translate();
  i18n.onLocaleChange(translate);

  async function play(song, button) {
    if (playback) return;
    const controller = new AbortController();
    playback = controller;
    input.disabled = source.disabled = true;
    list.inert = pages.inert = true;
    button.textContent = i18n.t('search.playing');
    status.textContent = i18n.t('search.playing');
    const unavailable = () => {
      status.textContent = i18n.t('search.unavailable') + ' ';
      status.append(externalLink(i18n.t('search.openSource'), song.page));
    };
    try {
      const started = await playSong(song, controller.signal);
      if (controller.signal.aborted) return;
      if (started) dialog.close();
      else unavailable();
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('MIDI playback failed:', error);
      unavailable();
    } finally {
      if (controller === playback) {
        playback = null;
        input.disabled = source.disabled = false;
        list.inert = pages.inert = false;
        button.textContent = i18n.t('search.play');
        if (dialog.open) button.focus();
      }
    }
  }

  function describeSong(info, song) {
    info.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = song.title;
    info.append(title);
    const midicn = song.source === 'midicn';
    const credits = [song.artist, !midicn && song.detail].filter(Boolean).join(' · ');
    if (credits) {
      const artist = document.createElement('span');
      artist.textContent = artist.title = credits;
      info.append(artist);
    }
    if (midicn) {
      info.append(externalLink('midicn-lib', 'https://github.com/midicn/midi-library'), ' · ',
        externalLink(song.detail, song.page));
    } else if (song.source === 'pdmx' || (song.source === 'zenpiano' && song.score)) {
      if (song.source === 'zenpiano') info.append(externalLink('ZenPiano', song.page), ' · ');
      info.append(externalLink('PDMX', 'https://zenodo.org/records/15571083'), ' · ',
        externalLink('MuseScore', song.score || song.page));
      if (song.zenPianoPage) info.append(' · ', externalLink('ZenPiano', song.zenPianoPage));
    } else {
      info.append(externalLink(labels.get(song.source), song.page));
    }
    if (song.originalPage && song.originalPage !== song.url) {
      info.append(' · ', externalLink(new URL(song.originalPage).hostname.replace(/^www\./, ''), song.originalPage));
    }
    if (song.license) info.append(' · ', licenseCredit(song.license));
  }

  function resultRow({ alternatives = [], ...song }) {
    const row = document.createElement('li');
    const body = document.createElement('div');
    const info = document.createElement('div');
    const button = document.createElement('button');
    body.append(info);
    button.className = 'btn btn-secondary';
    button.textContent = i18n.t('search.play');
    function selectSong(selected) {
      song = selected;
      describeSong(info, song);
      button.setAttribute('aria-label', button.textContent + ' ' + song.title);
    }
    selectSong(song);
    if (alternatives.length) {
      const versions = [song, ...alternatives];
      const select = document.createElement('select');
      select.setAttribute('aria-label', i18n.t('search.version') + ' · ' + song.title);
      versions.forEach((item, index) => {
        select.add(new Option(labels.get(item.source) + ' · ' + (index + 1) + '/' + versions.length, index));
      });
      select.addEventListener('change', () => selectSong(versions[select.selectedIndex]));
      body.append(select);
    }
    button.addEventListener('click', () => play(song, button));
    row.append(body, button);
    return row;
  }

  function search(start = 0, debounce = 0) {
    clearTimeout(timer);
    request?.abort();
    const controller = new AbortController();
    request = controller;
    offset = start;
    status.textContent = i18n.t('search.loading');
    pages.hidden = true;
    list.replaceChildren();
    const params = new URLSearchParams({ q: input.value.trim(), source: source.value, offset });
    timer = setTimeout(async () => {
      try {
        const response = await fetch('/midi-search?' + params, { signal: controller.signal });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const { items, total, pageSize, availableSources } = await response.json();
        if (controller.signal.aborted) return;
        if (availableSources) {
          for (const option of source.options) {
            if (option.value) option.hidden = option.disabled = !availableSources.includes(option.value);
          }
        }
        previousOffset = Math.max(0, offset - pageSize);
        nextOffset = offset + items.length;
        status.textContent = total ? i18n.t('search.count', offset + 1, nextOffset, total) : i18n.t('search.empty');
        list.replaceChildren(...items.map(resultRow));
        list.scrollTop = 0;
        previous.disabled = offset === 0;
        next.disabled = nextOffset >= total;
        pages.hidden = previous.disabled && next.disabled;
      } catch (error) {
        if (controller.signal.aborted) return;
        status.textContent = i18n.t('search.error') + ' ';
        const retry = document.createElement('button');
        retry.className = 'btn btn-secondary';
        retry.textContent = i18n.t('search.retry');
        retry.addEventListener('click', () => search(offset));
        status.append(retry);
      }
    }, debounce);
  }

  open.addEventListener('click', () => {
    dialog.showModal();
    input.select();
    search(offset);
  });
  input.addEventListener('input', () => search(0, 200));
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') search();
  });
  source.addEventListener('change', () => search());
  previous.addEventListener('click', () => search(previousOffset));
  next.addEventListener('click', () => search(nextOffset));
  dialog.addEventListener('keydown', event => event.stopPropagation());
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    request?.abort();
    playback?.abort();
    playback = null;
    input.disabled = source.disabled = false;
    list.inert = pages.inert = false;
  });
}
