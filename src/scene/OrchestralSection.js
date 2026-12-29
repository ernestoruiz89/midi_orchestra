// A section has one mixer strip but can receive independent MIDI parts.
// Named desks are reserved first. A single unnamed track can play a chord
// across the full section, from the highest voice down to the lowest.
export class OrchestralSection {
  constructor(family, section, fingering) {
    this.family = family;
    this.section = section;
    this.fingering = fingering;
    this.seats = new Map();
    this.notes = [];
    this.time = 0;
  }

  setTracks(tracks) {
    this.seats.clear();
    const parts = tracks.filter(t => t.instrument === this.family).sort((a, b) => b.meanPitch - a.meanPitch);
    const free = new Set(this.players.map(p => p.seat));
    const unnamed = [];
    for (const track of parts) {
      const seats = this.section(track.name || '', track, parts);
      if (!seats) {
        unnamed.push(track);
        continue;
      }
      this.seats.set(track.index, seats);
      seats.forEach(i => free.delete(i));
    }
    const available = free.size ? [...free] : this.players.map(p => p.seat);
    for (const [i, track] of unnamed.entries()) {
      const start = Math.floor(i * available.length / unnamed.length);
      const end = Math.floor((i + 1) * available.length / unnamed.length);
      this.seats.set(track.index, available.slice(start, Math.max(end, start + 1)));
    }
  }

  onNoteOn(pitch, velocity = 0.8, time = 0, track, duration = 0.5) {
    this.notes.push({ pitch, velocity, track, end: time + duration, duration });
    this._divide();
  }

  onNoteOff(pitch, force, track) {
    if (force) return this.reset();
    let index = -1;
    for (const [i, n] of this.notes.entries()) {
      if (n.track === track && n.pitch === pitch && (index < 0 || n.end < this.notes[index].end)) index = i;
    }
    if (index < 0) return;
    const [ended] = this.notes.splice(index, 1);
    for (const p of this.players) {
      if (p.note?.source === ended) p.note = null;
    }
    // Sustaining desks don't re-attack when an adjacent voice ends.
    if (this.notes.some(n => !this.players.some(p => p.note?.source === n))) this._divide();
  }

  _divide() {
    const parts = new Map();
    // A soloist follows the last attack, returning to the previous held
    // pitch on release. A full section distributes simultaneous voices.
    const sounding = this.players.length === 1 ? this.notes.slice(-1) : this.notes;
    const allSeats = this.players.map(p => p.seat);
    for (const n of sounding) {
      const seats = this.seats.get(n.track) ?? allSeats;
      const key = seats.join(',');
      if (!parts.has(key)) parts.set(key, { seats, voices: [] });
      parts.get(key).voices.push(n);
    }
    for (const { seats, voices } of parts.values()) {
      voices.sort((a, b) => b.pitch - a.pitch);
      for (let i = 0; i < seats.length; i++) {
        const p = this.players[seats[i]];
        const index = seats.length === 1 ? 0 : Math.round(i * (voices.length - 1) / (seats.length - 1));
        const source = voices[index];
        if (p.note?.source === source) continue;
        p.note = { source, ...source, ...this.fingering(source.pitch, p) };
        p.pulse = p.note;
        p.attack = true;
      }
    }
  }

}
