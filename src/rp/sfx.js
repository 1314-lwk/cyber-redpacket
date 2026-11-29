/* ============================================================
   音效：全部由 WebAudio 现场合成，不加载任何音频文件。
   为什么不用素材：这个项目的冲击力有一半在声音上，但加音频文件会让
   仓库变重、首屏变慢；撕纸 / 沙沙 / 叮 / 闷响这几种声音合成足够真。
   ============================================================ */

let ctx = null
let master = null
let noiseBuf = null
let rainSrc = null
let rainGain = null

export function initAudio() {
  if (ctx) return
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = 0.5
  master.connect(ctx.destination)

  const n = Math.floor(ctx.sampleRate * 2)
  noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
}

/** 浏览器要求必须由用户手势唤起 AudioContext */
export function resume() {
  if (ctx && ctx.state === 'suspended') ctx.resume()
}

export function enabled() {
  return !!ctx
}

function decay(g, t0, a, d, peak) {
  const p = Math.max(peak, 0.0002)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(p, t0 + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d)
}

/** 一段带扫频的噪声：撕纸 / 风声 / 沙沙都由它派生 */
function noiseHit({ dur = 0.3, gain = 0.3, type = 'bandpass', f0 = 900, f1 = 300, q = 1.2, delay = 0 } = {}) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  const flt = ctx.createBiquadFilter()
  flt.type = type
  flt.Q.value = q
  flt.frequency.setValueAtTime(f0, t)
  flt.frequency.exponentialRampToValueAtTime(Math.max(f1, 40), t + dur)
  const g = ctx.createGain()
  decay(g, t, 0.008, dur, gain)
  src.connect(flt).connect(g).connect(master)
  src.start(t)
  src.stop(t + dur + 0.06)
}

function tone({ f = 880, f2 = 0, dur = 0.4, gain = 0.2, type = 'sine', delay = 0 } = {}) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(f2, 30), t + dur)
  const g = ctx.createGain()
  decay(g, t, 0.006, dur, gain)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.06)
}

/** 封口压紧：一声短促的"啪" */
export function press() {
  noiseHit({ dur: 0.12, gain: 0.22, type: 'lowpass', f0: 2400, f1: 400, q: 0.7 })
  tone({ f: 180, f2: 90, dur: 0.16, gain: 0.18, type: 'triangle' })
}

/** 撕开红包：长一点的撕裂声 */
export function tear() {
  noiseHit({ dur: 0.42, gain: 0.34, type: 'bandpass', f0: 2600, f1: 700, q: 1.6 })
  noiseHit({ dur: 0.5, gain: 0.18, type: 'highpass', f0: 3200, f1: 1200, q: 0.8, delay: 0.05 })
}

/** 一粒红包砸在镜头上 */
export function thud() {
  tone({ f: 120, f2: 52, dur: 0.22, gain: 0.26, type: 'sine' })
  noiseHit({ dur: 0.1, gain: 0.12, type: 'lowpass', f0: 1200, f1: 220, q: 0.6 })
}

/** 到账提示音 */
export function ding() {
  tone({ f: 1320, dur: 0.55, gain: 0.14 })
  tone({ f: 1980, dur: 0.45, gain: 0.07, delay: 0.02 })
  tone({ f: 660, dur: 0.7, gain: 0.06, delay: 0.05 })
}

/** 聚形 / 鼓起来：一阵上升的风 */
export function whoosh() {
  noiseHit({ dur: 0.7, gain: 0.2, type: 'bandpass', f0: 220, f1: 2200, q: 1.1 })
}

/** 终章爆开 */
export function boom() {
  tone({ f: 90, f2: 34, dur: 0.9, gain: 0.4, type: 'sine' })
  noiseHit({ dur: 1.1, gain: 0.3, type: 'lowpass', f0: 1800, f1: 160, q: 0.7 })
  noiseHit({ dur: 0.5, gain: 0.16, type: 'highpass', f0: 2800, f1: 900, q: 0.9, delay: 0.03 })
}

/** 红包雨底噪：一个持续的沙沙声，靠 gain 淡入淡出 */
export function rain(on, level = 0.075) {
  if (!ctx) return
  if (on) {
    if (rainSrc) {
      rainGain.gain.cancelScheduledValues(ctx.currentTime)
      rainGain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.6)
      return
    }
    rainSrc = ctx.createBufferSource()
    rainSrc.buffer = noiseBuf
    rainSrc.loop = true
    const flt = ctx.createBiquadFilter()
    flt.type = 'bandpass'
    flt.frequency.value = 1400
    flt.Q.value = 0.55
    rainGain = ctx.createGain()
    rainGain.gain.value = 0.0001
    rainSrc.connect(flt).connect(rainGain).connect(master)
    rainSrc.start()
    rainGain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.8)
  } else if (rainGain) {
    rainGain.gain.cancelScheduledValues(ctx.currentTime)
    rainGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.7)
  }
}

/** 抽卡落定 */
export function card() {
  tone({ f: 520, f2: 780, dur: 0.28, gain: 0.12, type: 'triangle' })
  noiseHit({ dur: 0.22, gain: 0.1, type: 'highpass', f0: 2600, f1: 4200, q: 0.7 })
}

/** 彩蛋：一串上行的叮，比到账音更"亮" */
export function chime() {
  const notes = [784, 988, 1319, 1568, 1976]
  notes.forEach((f, i) => {
    tone({ f, dur: 0.55, gain: 0.12 - i * 0.018, delay: i * 0.07, type: 'sine' })
  })
}
