// Import only on browsers where the GM AudioWorklet failed. Named exports
// keep the unused Tone effects and instruments out of this chunk as well.
export {
  AMSynth, Analyser, Channel, Chorus, Compressor, EQ3, FMSynth, Limiter,
  MonoSynth, PolySynth, Reverb, Synth, connect, gainToDb, getDestination,
  now, setContext
} from 'tone';
export { default as Soundfont } from 'soundfont-player';
