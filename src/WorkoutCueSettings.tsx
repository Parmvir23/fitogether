import { useState } from 'react'
import { cueEnabled, playWorkoutCue, prepareWorkoutCues, setCueEnabled } from './workoutCues'

export function WorkoutCueSettings() {
  const [sound, setSound] = useState(() => cueEnabled('sound'))
  const [vibration, setVibration] = useState(() => cueEnabled('vibration'))
  return <section className="settings-section training-settings">
    <h2>Workout cues</h2>
    <p>Play a cue when a timer ends or a session is saved. These settings apply to this browser.</p>
    <label className="training-check"><input type="checkbox" checked={sound} onChange={event => {
      const enabled = event.target.checked
      setCueEnabled('sound', enabled); setSound(enabled)
      if (enabled) prepareWorkoutCues()
    }}/> Timer and completion chimes</label>
    {typeof navigator.vibrate === 'function' && <label className="training-check"><input type="checkbox" checked={vibration} onChange={event => {
      setCueEnabled('vibration', event.target.checked); setVibration(event.target.checked)
    }}/> Vibration</label>}
    {sound && <button className="secondary-button" onClick={async () => { await prepareWorkoutCues(); playWorkoutCue('timer') }}>Test chime</button>}
  </section>
}
