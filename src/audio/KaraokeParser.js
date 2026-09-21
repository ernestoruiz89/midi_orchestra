import { BasicMIDI } from 'spessasynth_core';

const CHAR_BACKSLASH = 92; // '\\' -> paragraph / screen break
const CHAR_SLASH = 47;     // '/'  -> line break

/**
 * Safely decodes binary byte data into text, attempting UTF-8 first
 * with graceful fallback to Latin-1 / Windows-1252 for international lyrics.
 */
function decodeLyricBytes(data) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('latin1').decode(data);
  }
}

export class KaraokeParser {
  /**
   * Parses lyrics and timestamps from an ArrayBuffer of a MIDI / KAR file.
   * @param {ArrayBuffer} arrayBuffer
   * @returns {{ hasLyrics: boolean, lines: Array, fullText: string, isKaraoke: boolean }}
   */
  static parse(arrayBuffer) {
    if (!arrayBuffer || !(arrayBuffer instanceof ArrayBuffer || arrayBuffer.buffer instanceof ArrayBuffer)) {
      return { hasLyrics: false, lines: [], fullText: '', isKaraoke: false };
    }

    const buffer = arrayBuffer instanceof ArrayBuffer
      ? arrayBuffer
      : arrayBuffer.buffer.slice(arrayBuffer.byteOffset, arrayBuffer.byteOffset + arrayBuffer.byteLength);

    let basicMidi;
    try {
      basicMidi = BasicMIDI.fromArrayBuffer(buffer);
    } catch (err) {
      console.warn('[KaraokeParser] Failed to parse MIDI with BasicMIDI:', err);
      return { hasLyrics: false, lines: [], fullText: '', isKaraoke: false };
    }

    if (!basicMidi.lyrics || basicMidi.lyrics.length === 0) {
      return { hasLyrics: false, lines: [], fullText: '', isKaraoke: Boolean(basicMidi.isKaraokeFile) };
    }

    // 1. Extract raw decoded events
    const rawEvents = [];
    for (let i = 0; i < basicMidi.lyrics.length; i++) {
      const msg = basicMidi.lyrics[i];
      const text = decodeLyricBytes(msg.data);
      if (!text) continue;

      // Filter out Soft Karaoke header messages (@KMIDI, @T, @V, @L, etc.)
      const trimmed = text.trim();
      if (trimmed.startsWith('@')) continue;

      const time = basicMidi.midiTicksToSeconds(msg.ticks);
      rawEvents.push({
        ticks: msg.ticks,
        time,
        text
      });
    }

    if (rawEvents.length === 0) {
      return { hasLyrics: false, lines: [], fullText: '', isKaraoke: Boolean(basicMidi.isKaraokeFile) };
    }

    // 2. Check if file uses Soft Karaoke / Tune1000 conventions ('/' and '\\')
    const hasKarFormatting = rawEvents.some(e => {
      const code = e.text.charCodeAt(0);
      return code === CHAR_BACKSLASH || code === CHAR_SLASH;
    });

    const lines = [];
    let currentSyllables = [];
    let isNewParagraph = false;

    for (let i = 0; i < rawEvents.length; i++) {
      const item = rawEvents[i];
      let txt = item.text;
      let isNewLine = false;
      let isNewPara = false;

      if (hasKarFormatting) {
        const firstCode = txt.charCodeAt(0);
        if (firstCode === CHAR_BACKSLASH) {
          isNewLine = true;
          isNewPara = true;
          txt = txt.slice(1);
        } else if (firstCode === CHAR_SLASH) {
          isNewLine = true;
          txt = txt.slice(1);
        } else if (txt.includes('\r') || txt.includes('\n')) {
          isNewLine = true;
          txt = txt.replace(/[\r\n]+/g, '');
        }
      } else {
        // Standard MIDI lyric events without '/' or '\\'
        if (txt.includes('\r') || txt.includes('\n')) {
          isNewLine = true;
          txt = txt.replace(/[\r\n]+/g, '');
        } else if (currentSyllables.length > 0) {
          const prev = currentSyllables[currentSyllables.length - 1];
          const timeGap = item.time - prev.time;
          // Substantial pause between words or punctuation followed by a pause
          if (timeGap > 1.8) {
            isNewLine = true;
          } else if (/[.!?]$/.test(prev.text.trim()) && timeGap > 0.8) {
            isNewLine = true;
          } else if (currentSyllables.length >= 10 && prev.text.endsWith(' ')) {
            isNewLine = true;
          }
        }
      }

      // If a new line was triggered and we have accumulated syllables, flush the current line
      if (isNewLine && currentSyllables.length > 0) {
        lines.push({
          syllables: currentSyllables,
          isNewParagraph
        });
        currentSyllables = [];
        isNewParagraph = isNewPara;
      }

      currentSyllables.push({
        time: item.time,
        text: txt,
        raw: item.text
      });
    }

    if (currentSyllables.length > 0) {
      lines.push({
        syllables: currentSyllables,
        isNewParagraph
      });
    }

    // 3. Post-process lines: calculate precise durations and boundary times
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const nextLine = lines[li + 1];
      line.index = li;
      line.startTime = line.syllables[0].time;
      line.fullText = line.syllables.map(s => s.text).join('').trim();

      for (let si = 0; si < line.syllables.length; si++) {
        const syl = line.syllables[si];
        const nextSyl = line.syllables[si + 1];
        if (nextSyl) {
          syl.duration = Math.max(0.08, nextSyl.time - syl.time);
        } else if (nextLine) {
          const gapToNextLine = nextLine.syllables[0].time - syl.time;
          syl.duration = Math.min(3.0, Math.max(0.3, gapToNextLine));
        } else {
          syl.duration = 1.5;
        }
        syl.endTime = syl.time + syl.duration;
      }

      line.endTime = line.syllables[line.syllables.length - 1].endTime;

      const prevLine = lines[li - 1];
      line.leadTime = prevLine
        ? Math.max(prevLine.endTime, line.startTime - 2.5)
        : Math.max(0, line.startTime - 3.0);
    }

    const fullText = lines.map(l => l.fullText).join('\n');

    return {
      hasLyrics: lines.length > 0,
      lines,
      fullText,
      isKaraoke: Boolean(basicMidi.isKaraokeFile)
    };
  }

  /**
   * Determines the current playback state, active line, next line and syllable progress
   * given a song timestamp in seconds.
   * @param {Array} lines - Array of parsed lines from KaraokeParser.parse()
   * @param {number} currentTime - Current song playback time in seconds
   * @returns {{ state: string, activeLine: object|null, nextLine: object|null, syllableIndex: number, syllableProgress: number, countdown: number|null }}
   */
  static getFrame(lines, currentTime) {
    if (!lines || lines.length === 0) {
      return {
        state: 'empty',
        activeLine: null,
        nextLine: null,
        syllableIndex: -1,
        syllableProgress: 0,
        countdown: null
      };
    }

    const firstLine = lines[0];
    const lastLine = lines[lines.length - 1];

    // Case 1: Intro before singing starts
    if (currentTime < firstLine.leadTime) {
      return {
        state: 'intro',
        activeLine: firstLine,
        nextLine: lines[1] || null,
        syllableIndex: -1,
        syllableProgress: 0,
        countdown: Math.max(0, firstLine.startTime - currentTime)
      };
    }

    // Case 2: Song ended past all lyrics
    if (currentTime > lastLine.endTime + 2.0) {
      return {
        state: 'ended',
        activeLine: null,
        nextLine: null,
        syllableIndex: -1,
        syllableProgress: 0,
        countdown: null
      };
    }

    // Case 3: Find current active line
    let activeIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const nextLine = lines[i + 1];
      const endThreshold = nextLine ? Math.min(line.endTime + 0.8, nextLine.leadTime) : line.endTime + 2.0;

      if (currentTime >= line.leadTime && currentTime < endThreshold) {
        activeIndex = i;
        break;
      }
    }

    // If currentTime fell into an instrumental gap between lines
    if (activeIndex === -1) {
      // Find the upcoming line
      const nextIdx = lines.findIndex(l => l.startTime > currentTime);
      if (nextIdx !== -1) {
        const nextLine = lines[nextIdx];
        const prevLine = lines[nextIdx - 1];
        const gap = nextLine.startTime - (prevLine ? prevLine.endTime : 0);

        if (gap > 4.5 && currentTime < nextLine.leadTime) {
          return {
            state: 'instrumental',
            activeLine: null,
            nextLine,
            syllableIndex: -1,
            syllableProgress: 0,
            countdown: Math.max(0, nextLine.startTime - currentTime)
          };
        }
        activeIndex = Math.max(0, nextIdx - 1);
      } else {
        activeIndex = lines.length - 1;
      }
    }

    const activeLine = lines[activeIndex];
    const nextLine = lines[activeIndex + 1] || null;

    // Find active syllable within the active line
    let sylIndex = -1;
    let sylProgress = 0;

    if (currentTime < activeLine.startTime) {
      sylIndex = -1;
      sylProgress = 0;
    } else if (currentTime >= activeLine.endTime) {
      sylIndex = activeLine.syllables.length;
      sylProgress = 1;
    } else {
      for (let s = 0; s < activeLine.syllables.length; s++) {
        const syl = activeLine.syllables[s];
        if (currentTime >= syl.time && currentTime < syl.endTime) {
          sylIndex = s;
          sylProgress = Math.max(0, Math.min(1, (currentTime - syl.time) / syl.duration));
          break;
        }
      }
      if (sylIndex === -1 && currentTime >= activeLine.startTime) {
        // Between syllables
        for (let s = 0; s < activeLine.syllables.length; s++) {
          if (currentTime >= activeLine.syllables[s].time) {
            sylIndex = s;
            sylProgress = 1;
          }
        }
      }
    }

    return {
      state: 'singing',
      activeLine,
      nextLine,
      syllableIndex: sylIndex,
      syllableProgress: sylProgress,
      countdown: null
    };
  }
}
