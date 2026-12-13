// A tiny music box made with the Web Audio API: an original waltz in 3/4,
// plus soft footsteps while the girl walks. Off until the speaker button is tapped.

// [semitones from C5 (null = rest), beats]
const MELODY: [number | null, number][] = [
  [7, 1], [4, 1], [7, 1], [12, 2], [11, 1], [9, 1], [7, 1], [4, 1], [5, 3],
  [5, 1], [2, 1], [5, 1], [11, 2], [9, 1], [7, 1], [5, 1], [2, 1], [4, 3],
  [7, 1], [4, 1], [7, 1], [12, 2], [14, 1], [16, 1], [14, 1], [12, 1], [9, 3],
  [11, 1], [12, 1], [14, 1], [12, 1], [7, 1], [4, 1], [5, 1], [2, 1], [11, -1], [12, 3],
]
// bass notes per bar (semitones from C3), one per 3 beats
const BASS = [0, 7, 5, 7, 2, 7, 0, 7, 0, 4, 5, 9, 7, 5, 0, 0]

export class MusicBox {
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private nextTime = 0
  private idx = 0
  private beat = 0
  private lastStep = -1
  private on = false
  private readonly bpm = 132

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AC()
      this.out = this.ctx.createGain()
      this.out.gain.value = 0.18
      this.out.connect(this.ctx.destination)
    }
    void this.ctx.resume()
    this.on = true
    this.nextTime = this.ctx.currentTime + 0.1
    this.timer = setInterval(() => this.schedule(), 80)
  }

  stop() {
    this.on = false
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    void this.ctx?.suspend()
  }

  /** Called while walking with a growing phase; plays a soft tap on each footfall. */
  step(phase: number) {
    if (!this.on || !this.ctx || !this.out) return
    const n = Math.floor(phase / Math.PI)
    if (n === this.lastStep) return
    this.lastStep = n
    const t = this.ctx.currentTime
    const len = 0.06
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * len), this.ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3
    const src = this.ctx.createBufferSource(); src.buffer = buf
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900
    const g = this.ctx.createGain(); g.gain.value = 0.5
    src.connect(f).connect(g).connect(this.out)
    src.start(t)
  }

  private bell(freq: number, at: number, dur: number, vol: number) {
    const ctx = this.ctx!, g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(vol, at + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur)
    g.connect(this.out!)
    for (const [mult, v, type] of [[1, 1, 'sine'], [2, 0.35, 'sine'], [3.01, 0.12, 'triangle']] as const) {
      const o = ctx.createOscillator(), og = ctx.createGain()
      o.type = type; o.frequency.value = freq * mult; og.gain.value = v
      o.connect(og).connect(g); o.start(at); o.stop(at + dur + 0.05)
    }
  }

  private schedule() {
    if (!this.ctx) return
    const spb = 60 / this.bpm
    while (this.nextTime < this.ctx.currentTime + 0.3) {
      const [semi, beatsRaw] = MELODY[this.idx]
      const beats = Math.abs(beatsRaw)
      if (semi !== null) this.bell(523.25 * 2 ** (semi / 12), this.nextTime, 1.4, 0.5)
      // waltz bass on the first beat of each bar, soft chord taps on beats 2 and 3
      for (let b = 0; b < beats; b++) {
        const gb = this.beat + b
        const when = this.nextTime + b * spb
        const root = 130.81 * 2 ** (BASS[Math.floor(gb / 3) % BASS.length] / 12)
        if (gb % 3 === 0) this.bell(root, when, 1.1, 0.35)
        else this.bell(root * 2 ** (7 / 12) * 2, when, 0.5, 0.1)
      }
      this.beat += beats
      this.nextTime += beats * spb
      this.idx = (this.idx + 1) % MELODY.length
      if (this.idx === 0) this.beat = 0
    }
  }
}
