type Cue = 'timer' | 'completed'
export type CuePreference = 'sound' | 'vibration'

const key = (preference: CuePreference) => `fitogether-cue-${preference}`
let context: AudioContext | undefined

export function cueEnabled(preference: CuePreference): boolean {
  return localStorage.getItem(key(preference)) === 'on'
}

export function setCueEnabled(preference: CuePreference, enabled: boolean) {
  localStorage.setItem(key(preference), enabled ? 'on' : 'off')
}

export function prepareWorkoutCues() {
  if (!cueEnabled('sound') || typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext()
    return context.resume().catch(() => {})
  } catch { /* The visual cue remains available. */ }
}

export function playWorkoutCue(cue: Cue) {
  if (cueEnabled('vibration')) navigator.vibrate?.(cue === 'completed' ? [60, 65, 100] : 75)
  if (context?.state !== 'running' || !cueEnabled('sound')) return
  const at = context.currentTime
  const tone = context.createOscillator()
  const volume = context.createGain()
  tone.frequency.setValueAtTime(cue === 'completed' ? 820 : 620, at)
  tone.connect(volume).connect(context.destination)
  volume.gain.setValueAtTime(0.12, at)
  volume.gain.exponentialRampToValueAtTime(0.001, at + 0.26)
  tone.start(at)
  tone.stop(at + 0.26)
  tone.onended = () => { tone.disconnect(); volume.disconnect() }
}
