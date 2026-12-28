// Short sounds, for when the player is looking at the game and not at the app.

let audio: AudioContext | null = null

/** Browsers only allow sound after a click, so call this from one. */
export function allowSounds() {
  audio ??= new AudioContext()
  // It can also be stopped later, like when the speakers change.
  if (audio.state !== 'running') void audio.resume()
}

/** For when there's nothing to say for now. An open one keeps the computer's sound output busy, even in silence. */
export function closeSounds() {
  audio?.close().catch(() => {})
  audio = null
}

/** Notes one after another: pitch, when it starts and how long it lasts, in seconds. */
function play(notes: [pitch: number, at: number, length: number][], volume: number) {
  allowSounds()
  if (!audio) return
  for (const [pitch, at, length] of notes) {
    const start = audio.currentTime + at
    const [tone, gain] = [audio.createOscillator(), audio.createGain()]
    tone.frequency.value = pitch
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(volume, start + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.001, start + length)
    tone.connect(gain).connect(audio.destination)
    tone.start(start)
    tone.stop(start + length)
  }
}

export const sounds = {
  next: () => play([[660, 0, 0.09]], 0.25),
  found: () => play([[784, 0, 0.14], [1047, 0.11, 0.14], [1319, 0.22, 0.35]], 0.35),
  /** Falls: went past the right one. */
  back: () => play([[880, 0, 0.13], [587, 0.13, 0.13], [392, 0.26, 0.3]], 0.35),
  problem: () => play([[220, 0, 0.25]], 0.35),
}
