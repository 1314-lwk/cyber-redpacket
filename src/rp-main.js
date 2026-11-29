/* ============================================================
   赛博红包 · 金雨机

   五幕（与生日版一一对应，骨架不动、只换主体）：
     握拳 → 粒子聚成巨型红包
     张开 → 先黑场再撕开，红包雨满屏
     捏合 → 从金雨里抽出一张票据（金额荒诞）
     双手 → 捧起来，红包鼓胀
     握拳 → 拍碎，金爆 + 大字

   设计要点：
   - 竖屏优先：相机按「画面高度 80% / 宽度 82%」反推距离，横竖都不裁切
   - 雨分四层景深，最前一层"贴脸"，有物件从镜头前擦过才有空间感
   - 雨里最近的红包会"躲"手：只躲离手最近的三片，才有活物感
   - 音效全部 WebAudio 合成（见 rp/sfx.js），不加载音频文件
   ============================================================ */
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import * as sfx from './rp/sfx.js'

const BASE = import.meta.env.BASE_URL || './'
const MODEL_DIR = `${BASE}mediapipe/hands/`

const CFG = {
  W: 9,        // 红包宽
  H: 14.5,     // 红包高（竖长，天生适配手机）
  D: 0.55,     // 厚度
  fov: 40,
  gold: 0xffc94a,
  red: 0xa3101a,
  rainN: 560,
}

/* ---------------- 金额池 ----------------
   A 惊喜档（大数字 + 荒谬条件）58%
   B 自嘲档（小数字 + 冠冕堂皇）30%
   C 生活档（到账的不是钱）12%
   文案一律说人话：不写"本机 / 分辨率 / 协议"这类技术词，普通人也看得懂 */
const AMT_A = [
  ['¥888,888.00', '单位：欢乐豆'],
  ['¥131,400', '币种：越南盾 · 约合 ¥38'],
  ['¥9,999,999', '状态：已冻结，原因：太有钱'],
  ['¥1,000,000', '有效期 0.3 秒（已过期）'],
  ['¥666', '手续费 ¥665.99 · 实付 ¥0.01'],
  ['¥10,000', '已存入你上辈子的账户'],
  ['¥520,131', '需本人到月球分行领取'],
  ['¥2,000', '已发出，被风刮走了'],
]
const AMT_B = [
  ['¥0.01', '这是我全部的家当'],
  ['¥3.50', '够买半杯奶茶的吸管'],
  ['¥8.88', '已转给「前任的猫」'],
  ['¥52.0', '仅限本人使用，不能花'],
  ['¥200', '满 1000 可提现（当前 0.01）'],
  ['¥12.5', '外卖满减券，已过期'],
  ['¥1.00', '凑个整，图个吉利（并不）'],
]
const AMT_C = [
  ['到账：一个「已读」', '对方正在输入…（已输入两年）'],
  ['到账：一句「在吗」', '已超过 2 分钟，撤不回了'],
  ['到账：0.3 秒的勇气', '不可提现，也不可延期'],
  ['到账：一段 4 秒的沉默', '时长已用完，请充值'],
  ['到账：周一早八的闹钟', '不可关闭，不可退货'],
]

/* 彩蛋台词：全说人话，只夸状态 / 手感 / 品味，绝不碰长相、年龄、单身与否 */
const EGG_LINES = [
  '你今天看起来像是睡够了八小时。',
  '刚才那一捏，比拆快递还利索。',
  '你一笑，这台机器的风扇都转快了两圈。',
  '检测结果：你是会把最后一块蛋糕留给自己的人。',
  '你今天的好运余额：充足。查询方式：不告诉你。',
  '它见过很多只手，你这只最有礼貌。',
  '如果你现在有点累，这条是替你按的暂停键。',
  '你比昨天的自己多撑了一天，这挺了不起的。',
  '今日份夸奖已到账，不用回礼，也不用客气。',
  '你这人有个优点：不装。机器最怕装的。',
  '它偷偷把你的手记成了「好看」。这不严谨，但它坚持。',
  '你刚刚那个动作，值得一张贴纸。贴纸没了，就这句吧。',
  '外面可能在下雨，但你这条是晴天。',
  '它不会说话，只会发红包。这句是它硬挤出来的。',
  '你值得一个更大的红包。它只有这个，但它尽力了。',
  '今天的你，及格线以上，往上不封顶。',
  '这一条没有金额。这一条是它想说又不敢大声说的。',
  '恭喜你，抽中了全场唯一一句真话。',
]

/* 颜文字装饰：每次抽卡换一个，大小各一组 */
const KAMO_BIG = [
  '(๑•̀ㅂ•́)و✧', 'ヾ(≧▽≦*)o', '(*/ω＼*)', '(๑¯ω¯๑)', '( ・_・)ノ',
  '(￣▽￣)ノ', '(๑•́ ₃ •̀๑)', '_(:3」∠)_', 'orz', '(ง •̀_•́)ง',
  '(◍•ᴗ•◍)', '٩(ˊᗜˋ*)و', '(๑>ᴗ<๑)', '(◕‿◕)', '(づ｡◕‿‿◕｡)づ',
  'ヽ(°〇°)ﾉ', '( ˘ ³˘)', '(*ﾉωﾉ)', '(｡･ω･｡)', 'ᕕ( ᐛ )ᕗ',
]
const KAMO_SMALL = [
  '～ ♡ ～', '· ﹏ ·', '✧(≖ ◡ ≖✿)', '(*´∀｀*)', '（＾ν＾）',
  'ヽ(°〇°)ﾉ', '(´･ω･`)', '✿◕ ‿ ◕✿', '(๑ˇεˇ๑)•*¨*•.¸¸♪', '♡( ◡‿◡ )',
  '( ˘⌣˘)♡', '٩(◕‿◕)۶', '(｡･ω･｡)ﾉ♡',
]

/* 表情贴纸：每次抽卡随机挑几个，凑成一行"贴纸墙" */
const EMOJIS = ['🧧', '✨', '🍬', '🍰', '🌸', '🎀', '🧸', '🍀', '💫', '🍊', '🎐', '🪄']

const NOTES = [
  '本券不可兑现 · 最终解释权归这台机器所有<br>如对结果有异议，请自行反省',
  '此红包不含现金，含少量情绪价值<br>请尽快使用，过期不补',
  '本券有效期至你开心为止<br>逾期作废，不作补偿',
  '本红包由空气赞助<br>最终解释权归风所有',
]

/* 抽签：一轮内不重复，且不与上一次相同（用户要求"不能跟上一次一样"） */
const lastPick = { A: -1, B: -1, C: -1, egg: -1, kamo: -1, kamoBig: -1, wm: -1, note: -1, theme: -1, tr: -1 }

function pickAvoid(key, len) {
  if (len <= 1) return 0
  let i = Math.floor(Math.random() * len)
  if (i === lastPick[key]) i = (i + 1 + Math.floor(Math.random() * (len - 1))) % len
  lastPick[key] = i
  return i
}

function pickEgg() {
  return {
    v: EGG_LINES[pickAvoid('egg', EGG_LINES.length)],
    sub: '彩蛋 · 它想说句人话',
    quote: true,
    egg: true,
  }
}

function pickAmount() {
  const r = Math.random()
  const [k, pool] = r < 0.58 ? ['A', AMT_A] : r < 0.88 ? ['B', AMT_B] : ['C', AMT_C]
  const [v, sub] = pool[pickAvoid(k, pool.length)]
  return { v, sub, short: !v.startsWith('¥') }
}

/* ---------------- DOM ---------------- */
const $ = (id) => document.getElementById(id)
const elHint = $('rp-hint')
const elCard = $('rp-card')
const elAmt = elCard && elCard.querySelector('.amt')
const elSub = elCard && elCard.querySelector('.sub')
const elFinal = $('rp-final')
const elBlack = $('rp-black')
const elShock = $('rp-shock')
const elDbg = $('rp-dbg')
const elStage = $('rp-stage')
const elSplit = $('rp-split')
const elFreeze = $('rp-freeze')
const elCardBurst = $('rp-cardburst')

// 手部骨架画布：必须在 resize() 之前就初始化，否则顶层调用会踩 TDZ
let handCanvas = null
let handCtx = null
let handDpr = 1

/* ---------------- 渲染骨架 ---------------- */
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x050406)
scene.fog = new THREE.FogExp2(0x050406, 0.011)

const camera = new THREE.PerspectiveCamera(CFG.fov, 1, 0.1, 400)

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.06
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.domElement.id = 'rp-canvas'
document.getElementById('rp-stage').appendChild(renderer.domElement)

/* 色差撕裂：红蓝通道左右错开 + 按扫描线分段，冲击时像信号被打断 */
const GlitchShader = {
  uniforms: { tDiffuse: { value: null }, uAmt: { value: 0 }, uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAmt;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      float a = clamp(uAmt, 0.0, 1.0);
      // 横向条带：一半的行被错得更多，看起来像画面被切成几段
      float band = step(0.55, fract(vUv.y * 14.0 + uTime * 2.3));
      float shift = a * (0.0045 + band * 0.012);
      vec4 col;
      col.r = texture2D(tDiffuse, vUv + vec2(shift, 0.0)).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - vec2(shift, 0.0)).b;
      col.a = 1.0;
      // 撕裂时整体提亮一点，边缘压暗，像过载的屏
      col.rgb *= 1.0 + a * 0.12;
      float vig = smoothstep(1.15, 0.35, length(vUv - 0.5) * 1.6);
      col.rgb *= mix(1.0, vig, a * 0.55);
      gl_FragColor = col;
    }
  `,
}
const glitchPass = new ShaderPass(GlitchShader)

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.82, 0.7, 0.56)
composer.addPass(bloom)
composer.addPass(glitchPass)
composer.addPass(new OutputPass())

scene.add(new THREE.AmbientLight(0x6a3a42, 1.5))

const key = new THREE.DirectionalLight(0xffd9a0, 3.1)
key.position.set(4, 9, 12)
scene.add(key)

const rim = new THREE.DirectionalLight(0xff3a4a, 1.4)
rim.position.set(-8, -4, -9)
scene.add(rim)

const coreLight = new THREE.PointLight(0xffb347, 0, 40, 2)
scene.add(coreLight)

/* ---------------- 贴图 ---------------- */
const TEX = {}

/** 三套皮肤：经典红金 / 黑金 / 深红密纹。每次聚形随机换一套，不长一个样 */
const SKINS = [
  { base: ['#8d0c13', '#b3131d', '#5a050a'], motif: '¥', dense: false, ink: '#8d0c13', emi: 0x5c0009 },
  { base: ['#120809', '#241012', '#080304'], motif: '机', dense: true, ink: '#120809', emi: 0x140700 },
  { base: ['#5f060e', '#900a16', '#2c0305'], motif: '金', dense: true, ink: '#5f060e', emi: 0x3a0006 },
  { base: ['#04241c', '#0a3b2c', '#021410'], motif: '福', dense: true, ink: '#04241c', emi: 0x00180f },
  { base: ['#220a33', '#33104d', '#12041c'], motif: '财', dense: false, ink: '#220a33', emi: 0x140024 },
]

function makeFaceTexture(variant = 0) {
  const sk = SKINS[variant % SKINS.length]
  const W = 512, H = 820
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')

  const g = x.createLinearGradient(0, 0, W * 0.7, H)
  g.addColorStop(0, sk.base[0])
  g.addColorStop(0.45, sk.base[1])
  g.addColorStop(1, sk.base[2])
  x.fillStyle = g
  x.fillRect(0, 0, W, H)

  // 中心提亮 + 四角压暗
  const rg = x.createRadialGradient(W / 2, H * 0.46, 40, W / 2, H * 0.46, W * 0.95)
  rg.addColorStop(0, 'rgba(255,120,90,.16)')
  rg.addColorStop(0.55, 'rgba(0,0,0,.16)')
  rg.addColorStop(1, 'rgba(0,0,0,.72)')
  x.fillStyle = rg
  x.fillRect(0, 0, W, H)

  // 斜向柔光：没有它整张卡像纯色色块
  const sg = x.createLinearGradient(0, 0, W * 0.85, H * 0.7)
  sg.addColorStop(0, 'rgba(255,235,200,.14)')
  sg.addColorStop(0.38, 'rgba(255,235,200,.03)')
  sg.addColorStop(0.52, 'rgba(255,255,255,0)')
  sg.addColorStop(1, 'rgba(255,120,80,.06)')
  x.fillStyle = sg
  x.fillRect(0, 0, W, H)

  // 烫金边框
  x.strokeStyle = '#e6b74c'
  x.lineWidth = 3.5
  x.strokeRect(24, 24, W - 48, H - 48)
  x.globalAlpha = 0.5
  x.lineWidth = 1.2
  x.strokeRect(37, 37, W - 74, H - 74)
  x.globalAlpha = 1

  // 菱形连续纹
  x.fillStyle = '#e6b74c'
  const diamond = (cx, cy, r, ry) => {
    x.beginPath()
    x.moveTo(cx, cy - ry); x.lineTo(cx + r, cy); x.lineTo(cx, cy + ry); x.lineTo(cx - r, cy)
    x.closePath(); x.fill()
  }
  for (let i = 0; i < 22; i++) {
    const t = (i + 0.5) / 22
    diamond(37 + t * (W - 74), 30, 4, 6)
    diamond(37 + t * (W - 74), H - 30, 4, 6)
  }
  for (let i = 0; i < 30; i++) {
    const t = (i + 0.5) / 30
    diamond(30, 37 + t * (H - 74), 6, 4)
    diamond(W - 30, 37 + t * (H - 74), 6, 4)
  }

  // 密纹皮肤：内部再加两列小菱形，视觉密度立刻上去
  if (sk.dense) {
    x.globalAlpha = 0.32
    for (let i = 0; i < 18; i++) {
      const t = (i + 0.5) / 18
      diamond(W * 0.16, 130 + t * (H - 300), 3.2, 5)
      diamond(W * 0.84, 130 + t * (H - 300), 3.2, 5)
    }
    x.globalAlpha = 1
  }

  // 四角角标
  x.strokeStyle = '#e6b74c'
  x.lineWidth = 2.4
  const L = 22
  for (const [px, py, sx, sy] of [[24, 24, 1, 1], [W - 24, 24, -1, 1], [24, H - 24, 1, -1], [W - 24, H - 24, -1, -1]]) {
    x.beginPath()
    x.moveTo(px, py + sy * L); x.lineTo(px, py); x.lineTo(px + sx * L, py)
    x.stroke()
  }

  // 封口压条
  x.fillStyle = 'rgba(30,2,5,.9)'
  x.fillRect(0, 0, W, 118)
  x.strokeStyle = '#e6b74c'
  x.lineWidth = 2
  x.beginPath(); x.moveTo(0, 118); x.lineTo(W, 118); x.stroke()
  x.globalAlpha = 0.75
  x.lineWidth = 1
  x.beginPath(); x.moveTo(0, 106); x.lineTo(W, 106); x.stroke()
  x.globalAlpha = 1

  // 火漆封
  x.beginPath(); x.arc(W / 2, 60, 30, 0, Math.PI * 2)
  x.fillStyle = '#d8a83c'; x.fill()
  x.beginPath(); x.arc(W / 2, 60, 22, 0, Math.PI * 2)
  x.fillStyle = sk.ink; x.fill()
  x.fillStyle = '#f0cf82'
  x.font = 'bold 24px "Songti SC", serif'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillText('机', W / 2, 61)

  // 中央金币
  const cy = H * 0.46
  x.beginPath(); x.arc(W / 2, cy, 120, 0, Math.PI * 2)
  const cg = x.createRadialGradient(W / 2 - 30, cy - 34, 10, W / 2, cy, 124)
  cg.addColorStop(0, '#ffeeb4'); cg.addColorStop(0.55, '#e0b445'); cg.addColorStop(1, '#9a6d16')
  x.fillStyle = cg; x.fill()
  x.beginPath(); x.arc(W / 2, cy, 103, 0, Math.PI * 2)
  x.strokeStyle = 'rgba(60,6,10,.55)'; x.lineWidth = 3; x.stroke()

  x.fillStyle = sk.ink
  x.font = 'bold 128px "Times New Roman", "Songti SC", serif'
  x.fillText(sk.motif, W / 2, cy + 2)

  // 免责文字：放大成两行，原来 18px 在手机上根本看不清
  x.fillStyle = 'rgba(255,236,196,.92)'
  x.font = '600 34px "PingFang SC","Microsoft YaHei",sans-serif'
  x.fillText('本券不可兑现', W / 2, H - 196)
  x.fillStyle = 'rgba(255,226,176,.66)'
  x.font = '500 24px "PingFang SC","Microsoft YaHei",sans-serif'
  x.fillText('最终解释权归本机所有', W / 2, H - 152)
  x.globalAlpha = 0.5
  x.font = '500 16px ui-monospace, monospace'
  x.fillText('SERIAL 0x' + Math.floor(Math.random() * 0xffffff).toString(16).toUpperCase(), W / 2, H - 118)
  x.globalAlpha = 1

  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** 背面：同色但无纹，只有一道封口折线 */
function makeBackTexture() {
  const W = 512, H = 820
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#a5111b'); g.addColorStop(1, '#5f070c')
  x.fillStyle = g; x.fillRect(0, 0, W, H)
  x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4
  x.beginPath(); x.moveTo(0, 118); x.lineTo(W, 118); x.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 雨里的小红包：一张更简化的面（远看只认得出"红+金条"） */
function makePacketTexture() {
  const W = 256, H = 360
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#c01521'); g.addColorStop(0.5, '#a5111b'); g.addColorStop(1, '#6d0810')
  x.fillStyle = g
  x.fillRect(0, 0, W, H)

  x.fillStyle = 'rgba(40,2,5,.85)'
  x.fillRect(0, 0, W, 74)
  x.strokeStyle = '#e6b74c'; x.lineWidth = 2
  x.beginPath(); x.moveTo(0, 74); x.lineTo(W, 74); x.stroke()

  x.strokeStyle = 'rgba(230,183,76,.85)'; x.lineWidth = 3
  x.strokeRect(8, 8, W - 16, H - 16)

  x.beginPath(); x.arc(W / 2, H * 0.56, 52, 0, Math.PI * 2)
  x.fillStyle = '#dcb04a'; x.fill()
  x.fillStyle = '#8d0c13'
  x.font = 'bold 64px "Times New Roman", serif'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillText('¥', W / 2, H * 0.56 + 2)

  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 彩蛋：白色可染色底 + 镂空问号。靠 instanceColor 染成各种荧光色，一张图染色出十几种 */
function makeEggTexture() {
  const W = 256, H = 360
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')

  const rr = (px, py, w, h, r) => {
    x.beginPath()
    x.moveTo(px + r, py)
    x.lineTo(px + w - r, py); x.quadraticCurveTo(px + w, py, px + w, py + r)
    x.lineTo(px + w, py + h - r); x.quadraticCurveTo(px + w, py + h, px + w - r, py + h)
    x.lineTo(px + r, py + h); x.quadraticCurveTo(px, py + h, px, py + h - r)
    x.lineTo(px, py + r); x.quadraticCurveTo(px, py, px + r, py)
    x.closePath()
  }

  x.fillStyle = '#ffffff'
  rr(6, 6, W - 12, H - 12, 14)
  x.fill()

  x.strokeStyle = 'rgba(255,255,255,.75)'
  x.lineWidth = 3
  rr(20, 20, W - 40, H - 40, 8)
  x.stroke()

  // 顶部封条
  x.globalAlpha = 0.55
  x.fillStyle = '#ffffff'
  x.fillRect(6, 6, W - 12, 46)
  x.globalAlpha = 1

  // 问号挖空：染色后中间会露出背景，比画个彩色字更像"待打开"
  x.globalCompositeOperation = 'destination-out'
  x.font = 'bold 170px "Times New Roman", serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText('?', W / 2, H * 0.5)

  // 撒几个小孔，像镂空的花纹
  for (let i = 0; i < 14; i++) {
    x.beginPath()
    x.arc(24 + Math.random() * (W - 48), 70 + Math.random() * (H - 110), 2 + Math.random() * 3, 0, Math.PI * 2)
    x.fill()
  }
  x.globalCompositeOperation = 'source-over'

  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 粒子贴图：一个软圆点 */
function makeSprite() {
  const S = 64
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,220,150,.85)')
  g.addColorStop(1, 'rgba(255,180,80,0)')
  x.fillStyle = g
  x.fillRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/* ---------------- 红包本体 ---------------- */
const envGroup = new THREE.Group()
scene.add(envGroup)

TEX.faces = [makeFaceTexture(0), makeFaceTexture(1), makeFaceTexture(2)]
TEX.back = makeBackTexture()
TEX.packet = makePacketTexture()
TEX.egg = makeEggTexture()
TEX.sprite = makeSprite()

const edgeMat = new THREE.MeshStandardMaterial({
  color: 0x3a0509, metalness: 0.85, roughness: 0.35, emissive: 0x1a0002, emissiveIntensity: 0.5,
})
const faceMat = new THREE.MeshStandardMaterial({
  map: TEX.faces[0], metalness: 0.45, roughness: 0.4,
  transparent: true, opacity: 0, emissive: 0x5c0009, emissiveIntensity: 1.15,
})
const backMat = new THREE.MeshStandardMaterial({
  map: TEX.back, metalness: 0.35, roughness: 0.55,
  transparent: true, opacity: 0, emissive: 0x3a0006, emissiveIntensity: 0.6,
})

/** 换皮肤：贴图 + 自发光一起换（只换贴图会被红色自发光拉回红底） */
function applySkin(i) {
  if (!TEX.faces) return
  const k = i % SKINS.length
  faceMat.map = TEX.faces[k]
  faceMat.emissive.setHex(SKINS[k].emi)
  faceMat.needsUpdate = true
}

const envGeo = new THREE.BoxGeometry(CFG.W, CFG.H, CFG.D)
const envelope = new THREE.Mesh(envGeo, [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, backMat])
envelope.visible = false
envGroup.add(envelope)

/* 粒子外壳：聚形时从四面八方收拢到红包表面 */
const SHELL_N = 2400
const shellPos = new Float32Array(SHELL_N * 3)
const shellTarget = new Float32Array(SHELL_N * 3)
const shellStart = new Float32Array(SHELL_N * 3)
const shellSeed = new Float32Array(SHELL_N)

function buildShell() {
  for (let i = 0; i < SHELL_N; i++) {
    const i3 = i * 3
    // 70% 落在正/背面，30% 落在边缘轮廓上
    let tx, ty, tz
    if (Math.random() < 0.7) {
      tx = (Math.random() - 0.5) * CFG.W
      ty = (Math.random() - 0.5) * CFG.H
      tz = (Math.random() < 0.5 ? 1 : -1) * (CFG.D / 2 + 0.02)
    } else {
      const side = Math.floor(Math.random() * 4)
      const u = Math.random()
      if (side === 0) { tx = (u - 0.5) * CFG.W; ty = CFG.H / 2 }
      else if (side === 1) { tx = (u - 0.5) * CFG.W; ty = -CFG.H / 2 }
      else if (side === 2) { tx = CFG.W / 2; ty = (u - 0.5) * CFG.H }
      else { tx = -CFG.W / 2; ty = (u - 0.5) * CFG.H }
      tz = (Math.random() - 0.5) * CFG.D
    }
    shellTarget[i3] = tx
    shellTarget[i3 + 1] = ty
    shellTarget[i3 + 2] = tz

    // 起点：半径 26~46 的球壳上，略扁
    const th = Math.random() * Math.PI * 2
    const ph = Math.acos(Math.random() * 2 - 1)
    const r = 26 + Math.random() * 20
    shellStart[i3] = Math.sin(ph) * Math.cos(th) * r
    shellStart[i3 + 1] = Math.cos(ph) * r * 0.8
    shellStart[i3 + 2] = Math.sin(ph) * Math.sin(th) * r * 0.7

    shellSeed[i] = Math.random()
  }
  shellPos.set(shellStart)
}
buildShell()

const shellGeo = new THREE.BufferGeometry()
shellGeo.setAttribute('position', new THREE.BufferAttribute(shellPos, 3))
shellGeo.setAttribute('aSeed', new THREE.BufferAttribute(shellSeed, 1))

const shellMat = new THREE.PointsMaterial({
  size: 0.17,
  map: TEX.sprite,
  color: 0xffd27a,
  transparent: true,
  opacity: 1,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  sizeAttenuation: true,
})
const shell = new THREE.Points(shellGeo, shellMat)
shell.frustumCulled = false
envGroup.add(shell)

/* ---------------- 红包雨 ---------------- */
const rainGeo = new THREE.PlaneGeometry(1, 1.44)
const rainMat = new THREE.MeshBasicMaterial({
  map: TEX.packet,
  transparent: true,
  opacity: 1,
  side: THREE.DoubleSide,
  depthWrite: false,
})
const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, CFG.rainN)
rainMesh.frustumCulled = false
rainMesh.count = 0
scene.add(rainMesh)

/* 彩蛋用独立网格：可染色、更大、转得更快，一眼能从红雨里认出来 */
const EGG_MAX = 48
const EGG_TINTS = [0xff5c8a, 0xffd166, 0x7cf6a0, 0x4fd8ff, 0xb48bff, 0xff8a3c, 0x5ce1e6]
const eggMat = new THREE.MeshBasicMaterial({
  map: TEX.egg,
  transparent: true,
  side: THREE.DoubleSide,
  depthWrite: false,
  opacity: 0.96,
})
const eggMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.4), eggMat, EGG_MAX)
eggMesh.frustumCulled = false
eggMesh.count = 0
scene.add(eggMesh)
{
  const col = new THREE.Color()
  for (let i = 0; i < EGG_MAX; i++) eggMesh.setColorAt(i, col.setHex(EGG_TINTS[i % EGG_TINTS.length]))
  if (eggMesh.instanceColor) eggMesh.instanceColor.needsUpdate = true
}

const drops = []
const _m4 = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()

let halfW = 14
let halfH = 12

function spawnDrop(d, initial = false) {
  const L = d.layer
  const y0 = initial ? -halfH * 1.2 + Math.random() * halfH * 2.8 : halfH * 1.25 + Math.random() * 8
  d.x = (Math.random() * 2 - 1) * halfW * 1.15
  d.y = y0
  d.z = d.baseZ + (Math.random() - 0.5) * d.zJit
  d.rx = Math.random() * Math.PI * 2
  d.ry = Math.random() * Math.PI * 2
  d.rz = (Math.random() - 0.5) * 0.5
  d.spin = (Math.random() - 0.5) * 2.4
  d.sway = 0.4 + Math.random() * 1.6
  d.phase = Math.random() * 10
  d.hit = false
  // 每次重生重新掷一次：约 4.5% 是彩蛋，颜色也重抽 —— 盲盒感来自这里
  d.egg = Math.random() < 0.015 // 降频：约 2% 的雨片是彩蛋
  d.tint = EGG_TINTS[Math.floor(Math.random() * EGG_TINTS.length)]
  void L
}

function initDrops() {
  const layers = [
    { n: 310, z: [-26, -10], s: [0.2, 0.38], v: [8, 13] },   // 远景：一片小红点
    { n: 178, z: [-10, 2], s: [0.42, 0.7], v: [13, 19] },    // 中景
    { n: 52, z: [2, 7], s: [0.85, 1.35], v: [18, 24] },      // 近景
    { n: 5, z: [7, 9.5], s: [1.9, 2.7], v: [24, 30] },       // 贴脸：只留 5 片
  ]
  drops.length = 0
  for (const L of layers) {
    for (let i = 0; i < L.n; i++) {
      const d = {
        layer: 0,
        baseZ: L.z[0] + Math.random() * (L.z[1] - L.z[0]),
        zJit: 1.2,
        scale: L.s[0] + Math.random() * (L.s[1] - L.s[0]),
        vy: L.v[0] + Math.random() * (L.v[1] - L.v[0]),
      }
      d.layer = L === layers[3] ? 3 : L === layers[2] ? 2 : 1
      spawnDrop(d, true)
      drops.push(d)
    }
  }
  rainMesh.count = drops.length
}
initDrops()

/* ---------------- 火花 / 金粉 ---------------- */
const SPARK_N = 700
const sparkPos = new Float32Array(SPARK_N * 3)
const sparkVel = new Float32Array(SPARK_N * 3)
const sparkLife = new Float32Array(SPARK_N)
let sparkCursor = 0

const sparkGeo = new THREE.BufferGeometry()
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3))
const sparkMat = new THREE.PointsMaterial({
  size: 0.3, map: TEX.sprite, color: 0xffcf6a,
  transparent: true, opacity: 0.95, depthWrite: false,
  blending: THREE.AdditiveBlending,
})
const sparks = new THREE.Points(sparkGeo, sparkMat)
sparks.frustumCulled = false
scene.add(sparks)

function emit(x, y, z, n = 10, power = 6) {
  for (let i = 0; i < n; i++) {
    const k = sparkCursor++ % SPARK_N
    const i3 = k * 3
    sparkPos[i3] = x; sparkPos[i3 + 1] = y; sparkPos[i3 + 2] = z
    const th = Math.random() * Math.PI * 2
    const ph = Math.acos(Math.random() * 2 - 1)
    const sp = power * (0.35 + Math.random() * 0.9)
    sparkVel[i3] = Math.sin(ph) * Math.cos(th) * sp
    sparkVel[i3 + 1] = Math.cos(ph) * sp
    sparkVel[i3 + 2] = Math.sin(ph) * Math.sin(th) * sp
    sparkLife[k] = 0.5 + Math.random() * 0.7
  }
  sparkGeo.attributes.position.needsUpdate = true
}

function updateSparks(dt) {
  let alive = 0
  for (let k = 0; k < SPARK_N; k++) {
    if (sparkLife[k] <= 0) continue
    alive++
    const i3 = k * 3
    sparkLife[k] -= dt
    sparkVel[i3 + 1] -= 9 * dt
    sparkPos[i3] += sparkVel[i3] * dt
    sparkPos[i3 + 1] += sparkVel[i3 + 1] * dt
    sparkPos[i3 + 2] += sparkVel[i3 + 2] * dt
    if (sparkLife[k] <= 0) sparkPos[i3 + 1] = -999
  }
  if (alive) sparkGeo.attributes.position.needsUpdate = true
  sparkMat.opacity = 0.95
}

/* ---------------- 终章金爆 ---------------- */
const BURST_N = 900
const burstPos = new Float32Array(BURST_N * 3)
const burstVel = new Float32Array(BURST_N * 3)
const burstSeed = new Float32Array(BURST_N)
let burstOn = false
let burstT = 0

function buildBurst() {
  for (let i = 0; i < BURST_N; i++) {
    const i3 = i * 3
    const th = Math.random() * Math.PI * 2
    const ph = Math.acos(Math.random() * 2 - 1)
    const sp = 7 + Math.random() * 22
    burstVel[i3] = Math.sin(ph) * Math.cos(th) * sp
    burstVel[i3 + 1] = Math.cos(ph) * sp * 0.9 + 3
    burstVel[i3 + 2] = Math.sin(ph) * Math.sin(th) * sp * 0.7
    burstSeed[i] = Math.random()
    burstPos[i3 + 1] = -999
  }
}
buildBurst()

const burstGeo = new THREE.BufferGeometry()
burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3))
const burstMat = new THREE.PointsMaterial({
  size: 0.26, map: TEX.sprite, color: 0xffc253,
  transparent: true, opacity: 1, depthWrite: false,
  blending: THREE.AdditiveBlending,
})
const burst = new THREE.Points(burstGeo, burstMat)
burst.frustumCulled = false
scene.add(burst)

/* ---------------- 状态 ---------------- */
const S = {
  mode: 'IDLE',
  mt: 0,
  asm: 0,
  tearing: 0,
  infl: 0,
  shake: 0,
  camD: 30,
  hand: null,
  cardOn: false,
  hitStop: 0,   // 顿帧剩余时长
  fovK: 0,      // 冲击变焦量
  suck: 0,      // 抽卡时把雨吸向手心的剩余时长
  freezeOn: false,
  dive: 0,      // 镜头穿进去进度（1→0）
  wantTear: false,
  glitch: 0,  // 色差撕裂强度
  slow: 0,    // 慢动作剩余秒数
}

/**
 * 冲击三件套：顿帧 + 变焦 + 整屏过载。
 * 比单纯抖屏"响"得多，而且几乎不花钱——停的是时间，不是帧。
 */
function punchFX(k = 1) {
  if (S.clean) return // 截图模式：不要任何瞬时特效
  S.hitStop = Math.max(S.hitStop, 0.085 * k)
  S.fovK = Math.min(1.5, S.fovK + 0.95 * k)
  S.shake = Math.max(S.shake, 0.95 * k)
  S.glitch = Math.min(1.35, Math.max(S.glitch, 0.85 * k))
  if (elStage) {
    elStage.classList.remove('fx-hit')
    void elStage.offsetWidth
    elStage.classList.add('fx-hit')
    clearTimeout(S.fxTimer)
    S.fxTimer = setTimeout(() => elStage.classList.remove('fx-hit'), 190)
  }
}

/** 撕开：两片红包皮滑开，缝里就是红包雨 */
function splitOpen(cb) {
  punchFX(1.25)
  if (!elSplit) { cb && cb(); shock(); return }
  elSplit.classList.remove('on')
  elSplit.style.opacity = '1'
  void elSplit.offsetWidth
  setTimeout(() => {
    elSplit.classList.add('on')
    cb && cb()
    shock()
    punchFX(0.9)
  }, 85)
  setTimeout(() => {
    elSplit.style.opacity = '0'
    elSplit.classList.remove('on')
  }, 760)
}

function setHint(txt) {
  if (elHint) elHint.textContent = txt
}

function setMode(m, force = false) {
  if (S.mode === m && !force) return
  const prev = S.mode
  S.mode = m
  S.mt = 0

  if (m === 'ENV') {
    // 每次重来换一套皮肤，避免"永远同一个红包"
    applySkin(Math.floor(Math.random() * SKINS.length))
    envGroup.visible = true
    envelope.visible = true
    S.asm = 0
    S.tearing = 0
    S.infl = 0
    faceMat.opacity = 0
    backMat.opacity = 0
    shell.visible = true
    shellMat.opacity = 1
    envGroup.scale.setScalar(1)
    envGroup.position.set(0, 0, 0)
    stopRain()
    hideCard()
    hideFinal()
    sfx.whoosh()
    setHint('张开手 · 撕开它')
  }

  if (m === 'RAIN') {
    sfx.tear()
    splitOpen(() => {
      S.tearing = 0
      startRain()
      sfx.rain(true)
    })
    setHint('捏合 · 抓一张')
  }

  if (m === 'CARD') {
    S.suck = 0.55 // 捏住的那一刻，雨被吸向手心
    cardFX(0.45) // 抽卡用轻冲击：顿帧/白闪会把卡片第一帧糊住
    showCard(nearEgg() ? pickEgg() : pickAmount())
  }

  if (m === 'INFL') {
    S.infl = 0
    punchFX(0.55)
    sfx.whoosh()
    setHint('握拳 · 拍碎它')
  }

  if (m === 'FIN') {
    hideCard()
    doFinale()
  }

  if (m === 'IDLE') {
    setHint('握拳 · 把红包叫出来')
  }
  void prev
}

/* ---------------- 黑场 + 白闪 ---------------- */
function blackFlash(cb) {
  if (!elBlack) { cb && cb(); return }
  elBlack.classList.remove('on')
  void elBlack.offsetWidth
  elBlack.style.transition = 'opacity .13s linear'
  elBlack.style.opacity = '1'
  setTimeout(() => {
    cb && cb()
    elBlack.style.transition = 'opacity .34s ease-out'
    elBlack.style.opacity = '0'
    shock()
  }, 150)
}

/** 画面撕裂：抓当前这一帧，按锯齿缝裁成两半，各自飞走；底下露出来的是已经在俯冲的实时画面 */
function tearScreen() {
  const el = document.getElementById('rp-tear')
  if (!el) return
  let url
  try {
    composer.render() // 自己再画一帧，保证绘制缓冲里一定有内容
    url = renderer.domElement.toDataURL('image/jpeg', 0.74)
  } catch (e) {
    console.warn('[rp] 抓帧失败', e)
    return
  }
  if (!url || url.length < 2000) return

  const N = 12
  const pts = []
  for (let i = 0; i <= N; i++) pts.push([50 + (Math.random() - 0.5) * 9, (i / N) * 100])
  const fmt = (p) => `${p[0].toFixed(2)}% ${p[1].toFixed(2)}%`
  const left = [[0, 0], ...pts, [0, 100]].map(fmt).join(',')
  const right = [[100, 0], ...pts.slice().reverse(), [100, 100]].map(fmt).join(',')

  const l = el.querySelector('.l')
  const r = el.querySelector('.r')
  l.style.clipPath = `polygon(${left})`
  r.style.clipPath = `polygon(${right})`
  l.style.backgroundImage = `url(${url})`
  r.style.backgroundImage = `url(${url})`

  el.classList.remove('on')
  el.style.opacity = '1'
  void el.offsetWidth
  el.classList.add('on')

  setTimeout(() => {
    el.style.opacity = '0'
    el.classList.remove('on')
  }, 980)
  setTimeout(() => {
    l.style.backgroundImage = ''
    r.style.backgroundImage = ''
  }, 1700)
}

function shock() {
  if (!elShock) return
  elShock.classList.remove('on')
  void elShock.offsetWidth
  elShock.classList.add('on')
  clearTimeout(S.shockTimer)
  S.shockTimer = setTimeout(() => elShock.classList.remove('on'), 620)
}

/* ---------------- 卡片 ----------------
   八套配色 + 六种入场转场，每次抽卡都换一套，且不与上一次重复。
   配色写进 CSS 变量，样式表只负责布局，换色不用改 DOM。 */
const CARD_THEMES = [
  { n: '深红金', c1: '#2a070c', c2: '#1a0407', c3: '#2e070d', line: '#ffc94a', ink: '#ffe9ad', sub: 'rgba(246,226,182,.66)', glow: 'rgba(255,160,60,.38)', chip: '#fff3d6', chipInk: '#2a070c', tsh: '0 0 26px rgba(255,180,70,.65), 0 3px 0 rgba(0,0,0,.5)' },
  { n: '黑金', c1: '#17120a', c2: '#0b0805', c3: '#1c150c', line: '#e8c15a', ink: '#ffeec0', sub: 'rgba(240,224,180,.6)', glow: 'rgba(232,193,90,.32)', chip: '#fbeec2', chipInk: '#1a1206', tsh: '0 0 24px rgba(230,190,90,.55), 0 3px 0 rgba(0,0,0,.55)' },
  { n: '薄荷', c1: '#062621', c2: '#03130f', c3: '#082e27', line: '#6ef0c8', ink: '#d8fff5', sub: 'rgba(200,255,240,.64)', glow: 'rgba(110,240,200,.34)', chip: '#e2fff8', chipInk: '#03201a', tsh: '0 0 24px rgba(110,240,200,.6), 0 3px 0 rgba(0,0,0,.45)' },
  { n: '紫罗兰', c1: '#1a0b2c', c2: '#0b0416', c3: '#1f0d34', line: '#b48bff', ink: '#eeddff', sub: 'rgba(228,210,255,.64)', glow: 'rgba(180,139,255,.38)', chip: '#f3e8ff', chipInk: '#1a0b2c', tsh: '0 0 26px rgba(180,139,255,.6), 0 3px 0 rgba(0,0,0,.5)' },
  { n: '霓虹粉', c1: '#2c0a1e', c2: '#15040e', c3: '#330b23', line: '#ff6fae', ink: '#ffd9e8', sub: 'rgba(255,214,232,.66)', glow: 'rgba(255,111,174,.4)', chip: '#ffe6f1', chipInk: '#3a0a1e', tsh: '0 0 26px rgba(255,111,174,.6), 0 3px 0 rgba(0,0,0,.5)' },
  { n: '落日橙', c1: '#301105', c2: '#180702', c3: '#381406', line: '#ff9a4a', ink: '#ffe2c4', sub: 'rgba(255,226,196,.66)', glow: 'rgba(255,154,74,.4)', chip: '#ffeedd', chipInk: '#2c0f03', tsh: '0 0 26px rgba(255,154,74,.6), 0 3px 0 rgba(0,0,0,.5)' },
  { n: '月白', c1: '#f7eedc', c2: '#e4d4b7', c3: '#f3e7d1', line: '#a8762a', ink: '#3a2410', sub: 'rgba(70,50,26,.74)', glow: 'rgba(255,244,208,.55)', chip: '#3a2410', chipInk: '#f7eedc', tsh: '0 2px 10px rgba(255,255,255,.55), 0 1px 0 rgba(120,80,30,.25)' },
  { n: '赛博青', c1: '#04242d', c2: '#021014', c3: '#052c37', line: '#4fd8ff', ink: '#d6f6ff', sub: 'rgba(200,240,255,.64)', glow: 'rgba(79,216,255,.38)', chip: '#d9fbff', chipInk: '#04222a', tsh: '0 0 26px rgba(79,216,255,.6), 0 3px 0 rgba(0,0,0,.5)' },
]

const CARD_TRS = ['burst', 'drop', 'flip', 'spin', 'slide', 'deal', 'slam', 'unfold']
const TR_FX = { burst: 0.62, drop: 0.44, flip: 0.24, spin: 0.46, slide: 0.32, deal: 0.4, slam: 0.72, unfold: 0.5 }

function applyCardTheme(t) {
  if (!elCard || !t) return
  elCard.style.setProperty('--c1', t.c1)
  elCard.style.setProperty('--c2', t.c2)
  elCard.style.setProperty('--c3', t.c3)
  elCard.style.setProperty('--line', t.line)
  elCard.style.setProperty('--ink', t.ink)
  elCard.style.setProperty('--sub', t.sub)
  elCard.style.setProperty('--glow', t.glow)
  elCard.style.setProperty('--chip', t.chip)
  elCard.style.setProperty('--chipInk', t.chipInk)
  elCard.style.setProperty('--tsh', t.tsh)
  elCard.dataset.theme = t.n
}

/** 卡片入场冲击：只给变焦 + 抖动 + 轻微色差，不顿帧、不白闪 */
function cardFX(k = 1) {
  if (S.noFx) return
  S.fovK = Math.min(1.2, S.fovK + 0.5 * k)
  S.shake = Math.max(S.shake, 0.5 * k)
  S.glitch = Math.min(1.1, Math.max(S.glitch, 0.5 * k))
}

/**
 * 抽中红包的"拆"：卡片出来的同时，红包碎片从中心炸开 + 一团中心闪光。
 * 以前只有卡片自己入场，看起来像"凭空出现一张纸"，没有"从红包里抽出来"的因果。
 */
function cardBurst(theme) {
  if (!elCardBurst) return
  elCardBurst.innerHTML = ''

  const cf = document.createElement('div')
  cf.className = 'cf'
  elCardBurst.appendChild(cf)

  // 冲击环按卡片自身尺寸起步（正好贴住卡片轮廓），再向外扩
  const ring = document.createElement('div')
  ring.className = 'ring'
  const cw = elCard ? elCard.offsetWidth : 400
  const ch = elCard ? elCard.offsetHeight : 576
  ring.style.width = cw + 'px'
  ring.style.height = ch + 'px'
  ring.style.margin = `${-ch / 2}px 0 0 ${-cw / 2}px`
  elCardBurst.appendChild(ring)

  // 碎片从卡片轮廓外侧起步：起点落在椭圆边上，再向外飞，
  // 这样无论层级如何都不会糊在卡片正面（卡片入场前半段是半透明的）
  const card = elCard ? elCard.getBoundingClientRect() : null
  const ax = Math.max(200, (card ? card.width : 400) / 2) * 1.03
  const ay = Math.max(280, (card ? card.height : 576) / 2) * 1.03

  const N = 26
  for (let i = 0; i < N; i++) {
    const sh = document.createElement('i')
    sh.className = 'sh'
    const a = (i / N) * Math.PI * 2 + Math.random() * 0.28
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const edge = 1 / Math.hypot(ca / ax, sa / ay)
    const x0 = ca * edge
    const y0 = sa * edge
    const d = 60 + Math.random() * 210
    sh.style.setProperty('--x0', Math.round(x0) + 'px')
    sh.style.setProperty('--y0', Math.round(y0) + 'px')
    sh.style.setProperty('--x1', Math.round(x0 + ca * d) + 'px')
    sh.style.setProperty('--y1', Math.round(y0 + sa * d * 1.12) + 'px')
    sh.style.setProperty('--rot', Math.round((Math.random() * 2 - 1) * 460) + 'deg')
    sh.style.background =
      i % 4 === 0
        ? 'linear-gradient(160deg,#ffe3a0,#c9971f)'
        : i % 5 === 0
          ? 'linear-gradient(160deg,#fff3d6,#d8c39a)'
          : 'linear-gradient(160deg,#e0202c,#7d0a12)'
    sh.style.animationDelay = (Math.random() * 0.05).toFixed(3) + 's'
    elCardBurst.appendChild(sh)
  }
  void theme
  setTimeout(() => {
    if (elCardBurst) elCardBurst.innerHTML = ''
  }, 950)
}

function clearCardCls() {
  elCard.classList.remove('on', 'out')
  for (const t of CARD_TRS) elCard.classList.remove('tr-' + t)
}

function showCard(a) {
  if (!elCard) return
  if (S.longQ) a = { v: '它偷偷把你的手记成了「好看」。这不严谨，但它坚持。', sub: '彩蛋 · 它想说句人话', quote: true, egg: true }

  // 先换主题、颜文字与免责文案：每次都不一样
  const thIdx = S.forceTheme != null ? S.forceTheme : pickAvoid('theme', CARD_THEMES.length)
  applyCardTheme(CARD_THEMES[thIdx])

  const kb = elCard.querySelector('.kamo')
  if (kb) {
    kb.textContent = KAMO_BIG[pickAvoid('kamoBig', KAMO_BIG.length)]
    // 长颜文字会把卡片撑破：先按最大字号排，超宽再等比缩
    kb.style.fontSize = '52px'
    const avail = (kb.parentElement ? kb.parentElement.clientWidth : 320) - 10
    const w = kb.getBoundingClientRect().width
    if (w > avail) kb.style.fontSize = Math.max(30, Math.floor((52 * avail) / w)) + 'px'
  }
  const ks = elCard.querySelector('.kamo2')
  if (ks) ks.textContent = KAMO_SMALL[pickAvoid('kamo', KAMO_SMALL.length)]
  const nt = elCard.querySelector('.note')
  if (nt) nt.innerHTML = NOTES[pickAvoid('note', NOTES.length)]

  const wm = elCard.querySelector('.wm')
  if (wm) wm.textContent = KAMO_BIG[pickAvoid('wm', KAMO_BIG.length)]

  const st = elCard.querySelector('.sticker')
  if (st) {
    const pool = EMOJIS.slice()
    const picked = []
    for (let i = 0; i < 4 && pool.length; i++) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0])
    st.textContent = picked.join(' ')
  }

  const se = elCard.querySelector('.serial')
  if (se) {
    const hex = () => Math.floor(Math.random() * 0x10000).toString(16).toUpperCase().padStart(4, '0')
    se.textContent = `NO. ${hex()} ${hex()}`
  }

  elAmt.textContent = a.v
  elAmt.classList.toggle('small', !!a.short)
  elAmt.classList.toggle('quote', !!a.quote)
  elCard.classList.toggle('egg', !!a.egg)
  const seal = elCard.querySelector('.seal')
  if (seal) seal.textContent = a.egg ? '彩蛋 · 未经验证' : '赛博红包 · 已发放'
  elSub.textContent = a.sub

  // 六种入场方式随机，且不与上一次相同
  const tr = S.forceTr || CARD_TRS[pickAvoid('tr', CARD_TRS.length)]
  clearCardCls()
  void elCard.offsetWidth
  cardBurst(CARD_THEMES[thIdx])
  if (tr === 'none') elCard.classList.add('on')
  else elCard.classList.add('on', 'tr-' + tr)
  cardFX(TR_FX[tr] || 0.3)

  S.cardOn = true
  if (a.egg) {
    sfx.chime()
    cardFX(0.9)
    emit(0, 0, 6, 26, 9)
  } else {
    sfx.card()
    sfx.ding()
  }
  setHint('再捏一次 · 换一张')
}

/** 再抽一张：已经开着卡就直接换一张（重播入场），否则先进 CARD */
function drawCard() {
  if (S.mode !== 'CARD') { setMode('CARD'); return }
  clearCardCls()
  void elCard.offsetWidth
  showCard(nearEgg() ? pickEgg() : pickAmount())
  S.shake = Math.max(S.shake, 0.45)
}

function hideCard() {
  if (!elCard) return
  clearCardCls()
  elCard.classList.add('out')
  S.cardOn = false
}

/* ---------------- 终章 ---------------- */
let finalAmount = null

function doFinale() {
  const a = finalAmount || pickAmount()
  burstOn = true
  burstT = 0
  for (let i = 0; i < BURST_N; i++) {
    const i3 = i * 3
    // 球形而不是方块：反向冲击塌缩时，看过去是一颗被压扁的球
    const th = Math.random() * Math.PI * 2
    const ph = Math.acos(Math.random() * 2 - 1)
    const r = 3.0 + Math.random() * 2.6
    burstPos[i3] = Math.sin(ph) * Math.cos(th) * r * 0.85
    burstPos[i3 + 1] = Math.cos(ph) * r
    burstPos[i3 + 2] = Math.sin(ph) * Math.sin(th) * r * 0.55
  }
  burstGeo.attributes.position.needsUpdate = true

  envelope.visible = false
  shell.visible = false
  punchFX(1.9)
  S.slow = 1.5 // 炸开之后慢镜头
  setTimeout(() => { S.dive = 1 }, 205) // 吸完之后镜头开始往里钻
  setTimeout(() => { S.wantTear = true }, 1780) // 爆开一小段再把画面撕开
  sfx.boom()
  shock()

  if (elFinal) {
    elFinal.querySelector('b').textContent = '恭喜发财'
    elFinal.querySelector('i').textContent = `${a.v}${a.short ? '' : ' · ' + a.sub}`
    elFinal.classList.remove('on')
    void elFinal.offsetWidth
    elFinal.classList.add('on')
    elFinal.style.opacity = ''
    setTimeout(() => {
      if (!elFinal) return
      elFinal.style.opacity = '1'
      elFinal.style.filter = 'none'
      elFinal.style.transform = 'translateY(-50%) scale(1)'
    }, 1100)
  }
  setHint('点一下屏幕 · 再来一次')

  setTimeout(() => {
    if (S.mode === 'FIN') setMode('ENV')
    if (elFinal) elFinal.classList.remove('on')
  }, 13000)
}

function hideFinal() {
  if (!elFinal) return
  elFinal.classList.remove('on')
  elFinal.style.opacity = ''
  elFinal.style.filter = ''
  elFinal.style.transform = ''
}

/* ---------------- 雨 ---------------- */
let rainOn = false

function startRain() {
  rainOn = true
  for (const d of drops) spawnDrop(d, true)
  envelope.visible = false
  shell.visible = false
}

function stopRain() {
  rainOn = false
  sfx.rain(false)
  rainMesh.count = 0
}

const _handW = new THREE.Vector3()

/** 手边有没有彩蛋：抓住就出花言巧语，没手就按概率给 */
function nearEgg() {
  if (S.forceEgg) return true
  if (!rainOn) return Math.random() < 0.07
  const hw = handWorld()
  if (!hw) return Math.random() < 0.07
  for (const d of drops) {
    if (!d.egg || d.ax == null) continue
    const dx = d.ax - hw.x
    const dy = d.ay - hw.y
    if (dx * dx + dy * dy < 16) return true
  }
  return Math.random() < 0.03
}

function handWorld() {
  if (!S.hand) return null
  _v.set(S.hand.x * 2 - 1, -(S.hand.y * 2 - 1), 0.4).unproject(camera)
  _v.sub(camera.position).normalize()
  // 必须落在「雨的前层」附近（z≈10），否则手和红包差十几米，"躲"永远不触发
  const k = (10 - camera.position.z) / (_v.z || -1)
  _handW.copy(camera.position).addScaledVector(_v, k)
  return _handW
}

function updateRain(dt, t) {
  if (!rainOn) return
  const hw = handWorld()

  // 捏住的一瞬间，附近的红包被吸向手心 —— "从雨里捞出一张"
  if (S.suck > 0) {
    if (!hw) S.suck = 0
    else {
      S.suck -= dt
      for (const d of drops) {
        const dx = hw.x - d.x
        const dy = hw.y - d.y
        const dist = Math.hypot(dx, dy)
        if (dist < 13 && dist > 0.05) {
          const pull = (1 - dist / 13) * 16 * dt
          d.x += (dx / dist) * pull
          d.y += (dy / dist) * pull
        }
      }
    }
  }

  let idx = 0
  let eidx = 0

  for (const d of drops) {
    d.y -= d.vy * dt
    const sway = Math.sin(t * 0.8 + d.phase) * d.sway * dt * 6
    d.rz += d.spin * dt * (d.egg ? 2.1 : 1)

    let x = d.x + sway
    let y = d.y

    // 会躲：只推离手最近的三片，才有活物感
    if (hw && d.layer >= 2) {
      const dx = x - hw.x
      const dy = y - hw.y
      const dist = Math.hypot(dx, dy)
      if (dist < 4.2 && dist > 0.001) {
        const push = (4.2 - dist) * 2.6 * dt
        x += (dx / dist) * push
        y += (dy / dist) * push * 0.6
      }
    }

    if (y < -halfH * 1.35) {
      if (d.layer === 3 && !d.hit) {
        emit(x, y, d.z, 12, 7)
        sfx.thud()
        if (S.fovK < 0.25) punchFX(0.18)
      }
      spawnDrop(d, false)
      y = d.y
      x = d.x
    }

    d.ax = x
    d.ay = y

    _e.set(d.rx, d.ry, d.rz)
    _q.setFromEuler(_e)
    _v.set(x, y, d.z)
    _s.setScalar(d.scale * (d.egg ? 1.32 : 1))
    _m4.compose(_v, _q, _s)

    if (d.egg && eidx < EGG_MAX) {
      eggMesh.setColorAt(eidx, _c.setHex(d.tint))
      eggMesh.setMatrixAt(eidx++, _m4)
    } else {
      rainMesh.setMatrixAt(idx++, _m4)
    }
  }
  rainMesh.instanceMatrix.needsUpdate = true
  rainMesh.count = idx
  eggMesh.instanceMatrix.needsUpdate = true
  eggMesh.count = eidx
  if (eggMesh.instanceColor) eggMesh.instanceColor.needsUpdate = true
}

/* ---------------- 尺寸 / 相机 ---------------- */
function resize() {
  const w = window.innerWidth
  const h = window.innerHeight
  const aspect = w / h

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(w, h)
  composer.setSize(w, h)

  camera.aspect = aspect
  // 竖屏优先：高度占 80%、宽度占 82%，取更远的那个距离
  const tan = Math.tan((CFG.fov * Math.PI) / 360)
  const needH = Math.max(CFG.H / 0.76, CFG.W / 0.84 / aspect)
  const d = needH / (2 * tan)
  S.camD = d
  camera.position.set(0, 1.2, d)
  camera.lookAt(0, -0.5, 0) // 视线压低 → 主体在画面里偏上，给底部按钮留位
  camera.updateProjectionMatrix()

  halfH = d * tan
  halfW = halfH * aspect
  resizeHand()

}
window.addEventListener('resize', resize)
resize()

/* ---------------- 手势 ----------------
   阈值直接对齐生日版 cake-main.js 的 TH，别再自己拍脑袋：
   捏合 0.50/0.72、食指伸展 1.45、张开 2.8/2.1、握拳 0.68/0.45、连续 2 帧确认。
   ------------------------------------ */
const TH = {
  PINCH_IN: 0.50,
  PINCH_OUT: 0.72,
  INDEX_UP: 1.45,
  OPEN_IN: 2.8,
  OPEN_OUT: 2.1,
  FIST_IN: 0.68,
  FIST_OUT: 0.45,
  DWELL: 2,
}
const V = { width: 160, height: 120 }
let video = null
let hands = null
let handFrames = 0
let dwell = 0
let want = 'IDLE'

const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * 手型指标：全部用 2D 距离。
 * MediaPipe 的 z 是相对深度，掌心朝镜头时整只手在深度上被压平，
 * 用 3D 距离会把"掌心张开"判成蜷起（只认手背的那个老 bug）。
 */
function metrics(h) {
  const w = h[0]
  const P = [[5, 8, 6], [9, 12, 10], [13, 16, 14], [17, 20, 18]]
  let open = 0
  let curl = 0
  let index = 0
  for (let i = 0; i < 4; i++) {
    const [m, tip, pip] = P[i]
    const rm = d2(h[m], w) || 1e-6
    const rt = d2(h[tip], w) / rm
    const rp = d2(h[pip], w) / rm
    if (i === 0) index = rt
    const straight = rt / Math.max(rp, 1e-6)
    if (straight > 1.12) open++
    else if (straight < 0.96) curl++
  }
  const hs = d2(h[9], h[0]) || 1e-6
  const pinch = d2(h[4], h[8]) / hs
  return { open, fist: curl / 4, pinch, index, x: 1 - h[9].x, y: h[9].y }
}

function desired(cur, list) {
  if (!list.length) return null
  const m = metrics(list[0])

  // 双手都摊开 → 鼓起来（只在已经撕开的阶段）
  if (list.length >= 2 && (cur === 'RAIN' || cur === 'CARD')) {
    const b = metrics(list[1])
    if (m.open >= 3 && b.open >= 3) return 'INFL'
  }

  // 1) 捏合：拇指食指贴近，且食指没完全蜷进掌心（排除握拳）
  //    已捏住时用更宽的 PINCH_OUT，避免手抖掉出
  const pinchIn = cur === 'CARD' ? TH.PINCH_OUT : TH.PINCH_IN
  if (m.pinch < pinchIn && (m.index > TH.INDEX_UP || m.open >= 2)) {
    return cur === 'CARD' ? null : 'CARD'
  }

  // 2) 张开：伸直 ≥ 3 根
  if (m.open > (cur === 'RAIN' ? TH.OPEN_OUT : TH.OPEN_IN)) {
    return cur === 'ENV' ? 'RAIN' : null
  }

  // 3) 握拳：蜷起 ≥ 3 根（保持时 ≥ 2 根）
  if (m.fist > (cur === 'ENV' ? TH.FIST_OUT : TH.FIST_IN)) {
    if (cur === 'INFL') return 'FIN'
    if (cur === 'IDLE' || cur === 'RAIN' || cur === 'CARD') return 'ENV'
  }

  // 4) 捏合松开 → 回到雨里（这样"捏-松-捏"就是再抽一张）
  if (cur === 'CARD' && m.pinch > TH.PINCH_OUT) return 'RAIN'

  return null
}

/* ---------------- 手部骨架投影 ---------------- */
/** 懒取 canvas */
function ensureHandCanvas() {
  if (handCanvas) return
  handCanvas = document.getElementById('rp-hand')
  handCtx = handCanvas ? handCanvas.getContext('2d') : null
}
const HAND_SCALE = 1.06

const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]
const HAND_JOINTS = [0, 1, 4, 5, 8, 9, 12, 13, 16, 17, 20]

function resizeHand() {
  ensureHandCanvas()
  if (!handCanvas) return
  handDpr = Math.min(window.devicePixelRatio || 1, 2)
  handCanvas.width = Math.floor(window.innerWidth * handDpr)
  handCanvas.height = Math.floor(window.innerHeight * handDpr)
}
resizeHand()

/** 蓝骨红关节 + 四角锁定框；以中指点为原点放大，手看起来比真手大一圈 */
function drawHands(list) {
  ensureHandCanvas()
  if (!handCtx) return
  const W = window.innerWidth
  const H = window.innerHeight
  handCtx.setTransform(handDpr, 0, 0, handDpr, 0, 0)
  handCtx.clearRect(0, 0, W, H)
  if (!list || !list.length) return

  for (const h of list) {
    const ox = h[9].x * W
    const oy = h[9].y * H
    const P = (i) => [(h[i].x * W - ox) * HAND_SCALE + ox, (h[i].y * H - oy) * HAND_SCALE + oy]

    const bones = new Path2D()
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const [a, b] of HAND_BONES) {
      const p = P(a)
      const q = P(b)
      bones.moveTo(p[0], p[1])
      bones.lineTo(q[0], q[1])
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0]
      if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0]
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]
      if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1]
    }

    handCtx.lineCap = 'round'
    handCtx.lineJoin = 'round'
    handCtx.shadowColor = 'rgba(0,240,255,.9)'

    handCtx.shadowBlur = 14
    handCtx.lineWidth = 7
    handCtx.strokeStyle = 'rgba(6,52,96,.6)'
    handCtx.stroke(bones)

    handCtx.shadowBlur = 7
    handCtx.lineWidth = 2.4
    handCtx.strokeStyle = '#8ef2ff'
    handCtx.stroke(bones)

    // 关节：青环 + 红心
    for (const i of HAND_JOINTS) {
      const p = P(i)
      const r = i === 4 || i >= 8 ? 5.6 : 4.4
      handCtx.beginPath()
      handCtx.arc(p[0], p[1], r + 3, 0, Math.PI * 2)
      handCtx.lineWidth = 1.2
      handCtx.strokeStyle = 'rgba(0,240,255,.8)'
      handCtx.shadowBlur = 8
      handCtx.stroke()

      handCtx.beginPath()
      handCtx.arc(p[0], p[1], r * 0.58, 0, Math.PI * 2)
      handCtx.fillStyle = '#ff2d55'
      handCtx.shadowColor = 'rgba(255,45,85,.95)'
      handCtx.shadowBlur = 7
      handCtx.fill()
      handCtx.shadowColor = 'rgba(0,240,255,.9)'
    }

    // 四角锁定框
    const pad = 20
    const bx = minX - pad
    const by = minY - pad
    const bw = maxX - minX + pad * 2
    const bh = maxY - minY + pad * 2
    const L = Math.min(bw, bh) * 0.2
    handCtx.strokeStyle = 'rgba(0,240,255,.45)'
    handCtx.lineWidth = 1.5
    handCtx.shadowBlur = 8
    handCtx.beginPath()
    handCtx.moveTo(bx, by + L); handCtx.lineTo(bx, by); handCtx.lineTo(bx + L, by)
    handCtx.moveTo(bx + bw - L, by); handCtx.lineTo(bx + bw, by); handCtx.lineTo(bx + bw, by + L)
    handCtx.moveTo(bx + bw, by + bh - L); handCtx.lineTo(bx + bw, by + bh); handCtx.lineTo(bx + bw - L, by + bh)
    handCtx.moveTo(bx + L, by + bh); handCtx.lineTo(bx, by + bh); handCtx.lineTo(bx, by + bh - L)
    handCtx.stroke()
    handCtx.shadowBlur = 0
  }
}

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = src
    s.crossOrigin = 'anonymous'
    s.onload = res
    s.onerror = rej
    document.head.appendChild(s)
  })
}

async function initHands() {
  if (!window.Hands) {
    try {
      await loadScript(`${MODEL_DIR}hands.js`)
    } catch (e) {
      console.warn('[rp] 本地 MediaPipe 失败，退回 CDN', e)
      await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/hands.js')
    }
  }
  video = document.getElementById('rp-video')
  if (!video) {
    video = document.createElement('video')
    video.style.cssText = 'position:fixed;left:-8px;top:0;width:2px;height:2px;opacity:.01'
    document.body.appendChild(video)
  }
  video.muted = true
  video.playsInline = true
  video.setAttribute('playsinline', 'true')
  video.setAttribute('muted', '')

  hands = new window.Hands({
    locateFile: (f) => new URL(`${MODEL_DIR}${f}`, document.baseURI).href,
  })
  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 0,
    minDetectionConfidence: 0.6,
    minTrackingConfidence: 0.6,
    selfieMode: true,
  })
  hands.onResults(onResults)

  await startCamera()
}

async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    })
    video.srcObject = stream
    await video.play()
    const b = document.getElementById('rp-cam')
    if (b) b.remove()
    const cw = document.getElementById('rp-camwrap')
    if (cw) cw.style.display = 'block'
    if (elDbg) elDbg.textContent = '等待手入画'
  } catch (e) {
    console.warn('[rp] 摄像头不可用', e)
    const cw = document.getElementById('rp-camwrap')
    if (cw) cw.style.display = 'none'
    if (elDbg) elDbg.textContent = '无摄像头 · 可用按钮 / 键盘 1-5'
    showCamRetry()
  }
}

function showCamRetry() {
  if (document.getElementById('rp-cam')) return
  const b = document.createElement('button')
  b.id = 'rp-cam'
  b.textContent = '点击开启摄像头'
  b.addEventListener('click', async () => {
    b.textContent = '正在开启…'
    sfx.initAudio(); sfx.resume()
    await startCamera()
    if (video && video.srcObject) b.remove()
    else b.textContent = '仍失败 · 点重试'
  })
  document.body.appendChild(b)
}

let pumping = false
function pump() {
  if (!hands || !video || !video.srcObject || pumping) return
  if (video.readyState < 2) return
  pumping = true
  hands.send({ image: video }).catch(() => {}).finally(() => { pumping = false })
}

function onResults(r) {
  handFrames++
  const list = (r.multiHandLandmarks || []).filter((h) => h && h.length >= 21)

  S.landmarks = list

  if (!list.length) {
    S.hand = null
    dwell = Math.max(0, dwell - 1)
    if (elDbg) elDbg.textContent = '未检测到手 · 手离镜头 40~60cm'
    return
  }

  const m = metrics(list[0])
  S.hand = { x: m.x, y: m.y }
  if (elDbg) {
    elDbg.textContent = `张 ${m.open} · 捏 ${m.pinch.toFixed(2)} · 拳 ${m.fist.toFixed(2)} · ${list.length} 手 · ${S.mode}`
  }

  const d = desired(S.mode, list)
  if (!d) { dwell = 0; want = S.mode; return }
  if (d !== want) { want = d; dwell = 0; return }
  dwell++
  if (dwell >= TH.DWELL) {
    dwell = 0
    setMode(d)
  }
}

/* ---------------- 交互兜底 ---------------- */
const ACT = {
  ENV: () => setMode('ENV'),
  RAIN: () => setMode('RAIN'),
  CARD: () => (S.mode === 'CARD' ? drawCard() : setMode('CARD')),
  INFL: () => setMode('INFL'),
  FIN: () => setMode('FIN'),
}

function boot() {
  sfx.initAudio()
  sfx.resume()
}

window.addEventListener('keydown', (e) => {
  boot()
  const map = { 1: 'ENV', 2: 'RAIN', 3: 'CARD', 4: 'INFL', 5: 'FIN' }
  if (map[e.key]) ACT[map[e.key]]()
  if (e.key === 'r' || e.key === 'R') setMode('ENV', true)
})

window.addEventListener('pointerdown', () => {
  boot()
  if (S.mode === 'FIN') setMode('ENV')
}, { passive: true })

for (const id of ['b-env', 'b-rain', 'b-card', 'b-infl', 'b-fin']) {
  const el = document.getElementById(id)
  if (el) el.addEventListener('click', (ev) => {
    ev.stopPropagation()
    boot()
    ACT[id.replace('b-', '').toUpperCase()]()
  })
}

/* ---------------- 主循环 ---------------- */
const FAST = import.meta.env.DEV && new URLSearchParams(location.search).has('fast')
const clock = new THREE.Clock()
let shakeSeed = Math.random() * 100

function updateShell(dt) {
  if (S.mode !== 'ENV') return
  S.asm = Math.min(1, S.asm + dt / 1.55)
  const a = S.asm
  const e = 1 - Math.pow(1 - a, 3)

  for (let i = 0; i < SHELL_N; i++) {
    const i3 = i * 3
    const sd = shellSeed[i]
    const lag = Math.min(1, Math.max(0, (e - sd * 0.22) / 0.78))
    const ee = lag * lag * (3 - 2 * lag)
    const sw = (1 - ee) * 6
    shellPos[i3] = shellStart[i3] + (shellTarget[i3] - shellStart[i3]) * ee + Math.sin(a * 9 + sd * 20) * sw
    shellPos[i3 + 1] = shellStart[i3 + 1] + (shellTarget[i3 + 1] - shellStart[i3 + 1]) * ee + Math.cos(a * 8 + sd * 15) * sw
    shellPos[i3 + 2] = shellStart[i3 + 2] + (shellTarget[i3 + 2] - shellStart[i3 + 2]) * ee
  }
  shellGeo.attributes.position.needsUpdate = true

  // 外壳越收越紧，实体越显越实；到 62% 时压一下封口（音效同步）
  const op = Math.max(0, (a - 0.55) / 0.45)
  faceMat.opacity = op
  backMat.opacity = op
  shellMat.opacity = 1 - op * 0.75
  coreLight.intensity = op * 26

  if (a > 0.62 && !S.pressed) {
    S.pressed = true
    sfx.press()
    S.shake = Math.max(S.shake, 0.5)
    emit(0, CFG.H / 2, 0, 18, 5)
  }
  if (a < 0.1) S.pressed = false
}

function updateEnvelope(dt, t) {
  if (S.mode === 'ENV') {
    envGroup.rotation.y = 0.17 + Math.sin(t * 0.5) * 0.07
    envGroup.rotation.x = 0.03 + Math.sin(t * 0.37) * 0.03
    const breathe = 1 + Math.sin(t * 1.4) * 0.004
    envGroup.scale.setScalar(breathe)
  }
  if (S.mode === 'INFL') {
    S.infl = Math.min(1, S.infl + dt / 0.9)
    const k = S.infl
    const ease = 1 - Math.pow(1 - k, 3)
    envGroup.scale.set(1 + ease * 0.22, 1 + ease * 0.26, 1 + ease * 0.32)
    envGroup.rotation.y = Math.sin(t * 1.6) * 0.05 * ease
    coreLight.intensity = 26 + ease * 60
    if (k > 0.45 && Math.random() < dt * 6) {
      emit((Math.random() - 0.5) * CFG.W, (Math.random() - 0.5) * CFG.H, 0, 3, 3)
    }
  }
  if (S.mode === 'FIN') {
    // 红包迅速塌缩，让位给金爆
    envGroup.scale.multiplyScalar(Math.max(0, 1 - dt * 6))
  }
  if (S.mode === 'RAIN' || S.mode === 'CARD') {
    envGroup.visible = false
    coreLight.intensity = 0
  }
}

const IMPLODE = 0.2 // 炸开前先反向吸 0.2s：吸进去 → 炸出来，中间那一下最狠

function updateBurst(dt) {
  if (!burstOn) return
  burstT += dt

  // 反向冲击：所有粒子先朝中心塌缩，同时把速度憋着
  if (burstT < IMPLODE) {
    const k = Math.max(0, 1 - dt * 11)
    for (let i = 0; i < BURST_N; i++) {
      const i3 = i * 3
      burstPos[i3] *= k
      burstPos[i3 + 1] *= k
      burstPos[i3 + 2] *= k
    }
    burstGeo.attributes.position.needsUpdate = true
    return
  }
  let alive = 0
  for (let i = 0; i < BURST_N; i++) {
    const i3 = i * 3
    if (burstT > 4.2) { burstPos[i3 + 1] = -999; continue }
    alive++
    burstVel[i3 + 1] -= 11 * dt
    burstVel[i3] *= 1 - dt * 0.55
    burstVel[i3 + 2] *= 1 - dt * 0.55
    burstPos[i3] += burstVel[i3] * dt
    burstPos[i3 + 1] += burstVel[i3 + 1] * dt
    burstPos[i3 + 2] += burstVel[i3 + 2] * dt
    if (Math.random() < dt * 1.1) {
      emit(burstPos[i3], burstPos[i3 + 1], burstPos[i3 + 2], 1, 2)
    }
  }
  if (alive) burstGeo.attributes.position.needsUpdate = true
  burstMat.opacity = Math.max(0, 1 - burstT / 3.6)
  if (burstT > 4.2) burstOn = false
}

function animate() {
  requestAnimationFrame(animate)
  const rawDt = Math.min(clock.getDelta(), 0.05)
  // 顿帧：把时间停住 85~150ms，画面静止但镜头还在推 —— "停住"本身就是冲击
  if (S.hitStop > 0) {
    S.hitStop -= rawDt
    if (!S.freezeOn) { S.freezeOn = true; elFreeze && elFreeze.classList.add('on') }
  } else if (S.freezeOn) {
    S.freezeOn = false
    elFreeze && elFreeze.classList.remove('on')
  }
  // 慢动作：终章炸开后整个世界按 0.28 倍速跑 1.5s，金雨变成慢镜
  let timeScale = 1
  if (S.slow > 0) {
    S.slow -= rawDt
    timeScale = 0.28
  }
  const dt = S.hitStop > 0 ? 0 : rawDt * timeScale * (FAST ? 9 : 1)
  const t = clock.elapsedTime

  if (S.clean) {
    S.glitch = 0
    S.hitStop = 0
    S.fovK = 0
    S.shake = 0
    S.slow = 0
  }

  // 色差撕裂衰减：冲击给一次，1/3 秒内收回
  if (S.glitch > 0.001) {
    S.glitch = Math.max(0, S.glitch - rawDt * 3.4)
    glitchPass.uniforms.uAmt.value = S.glitch
    glitchPass.uniforms.uTime.value = t
  } else if (glitchPass.uniforms.uAmt.value !== 0) {
    glitchPass.uniforms.uAmt.value = 0
  }

  pump()

  drawHands(S.landmarks || [])
  updateShell(dt)
  updateEnvelope(dt, t)
  updateRain(dt, t)
  updateSparks(dt)
  updateBurst(dt)

  // 冲击变焦：FOV 猛地撑开再弹回，比抖位置更"撞"
  if (S.fovK > 0.002) {
    S.fovK = Math.max(0, S.fovK - rawDt * 4.6)
    camera.fov = CFG.fov + S.fovK * 17
    camera.updateProjectionMatrix()
  }

  // 镜头抖动（炸开 / 砸屏 / 封口都会累加）
  if (S.shake > 0.001) {
    S.shake = Math.max(0, S.shake - dt * 1.9)
    const e = S.shake * S.shake
    camera.position.x = Math.sin(t * 47 + shakeSeed) * e * 0.5
    camera.position.y = 1.2 + Math.cos(t * 53 + shakeSeed) * e * 0.4
    camera.rotation.z = Math.sin(t * 41 + shakeSeed) * e * 0.008
  } else {
    camera.position.x = 0
    camera.position.y = 1.2
    camera.rotation.z = 0
  }

  // 镜头穿进去：从画面裂口一路钻进金粒内部，再退回来
  if (S.dive > 0) {
    S.dive = Math.max(0, S.dive - rawDt * 0.62)
    const k = 1 - S.dive
    const p = Math.sin(Math.PI * Math.min(1, k * 1.06))
    camera.position.z = S.camD - p * (S.camD - 7)
    camera.position.y += p * 1.4
    camera.position.x += Math.sin(k * 11) * p * 1.6
    camera.rotation.z += Math.sin(k * 8) * p * 0.055
    camera.fov = CFG.fov + S.fovK * 17 + p * 30
    camera.updateProjectionMatrix()
  } else {
    camera.position.z = S.camD
  }

  composer.render()

  // 必须在 render 之后同帧抓图，否则 WebGL 的绘制缓冲已经被清掉
  if (S.wantTear && !S.clean) {
    S.wantTear = false
    tearScreen()
  }
}

/* ---------------- 启动 ---------------- */
function start() {
  if (elDbg) elDbg.textContent = '正在加载手势…'
  initHands().catch((e) => {
    console.warn('[rp] 手势初始化失败', e)
    if (elDbg) elDbg.textContent = '手势不可用 · 用按钮 / 键盘 1-5'
    showCamRetry()
  })

  setMode('ENV')
  animate()

  requestAnimationFrame(() => {
    const l = document.getElementById('rp-loader')
    if (l) { l.classList.add('gone'); setTimeout(() => { l.style.display = 'none' }, 900) }
    window.__rpReady = true
    window.dispatchEvent(new Event('rp:ready'))
  })
}

start()

/* 开发期截图用：?s=rain|card|infl|fin 直接跳到某一幕（生产构建会被摇掉） */
if (import.meta.env.DEV) {
  const q = new URLSearchParams(location.search).get('s')
  if (q) {
    const m = q.toUpperCase()
    setTimeout(() => setMode(m === 'RAIN' ? 'ENV' : m), 600)
    if (m === 'RAIN') setTimeout(() => setMode('RAIN'), 2600)
  }
}

/* 开发期验证用：?skin=0|1|2 指定皮肤、?fake=1 画一只假手（生产构建摇掉） */
if (import.meta.env.DEV) {
  const q = new URLSearchParams(location.search)
  const sk = q.get('skin')
  if (sk != null) applySkin(Number(sk))
  if (q.has('egg')) S.forceEgg = true
  if (q.get('theme') != null) S.forceTheme = Number(q.get('theme'))
  if (q.get('tr')) S.forceTr = q.get('tr')
  if (q.has('nofx')) S.noFx = true
  if (q.has('clean')) S.clean = true
  if (q.has('lq')) S.longQ = true
  if (q.has('opaque')) setTimeout(() => { if (elCard) elCard.style.opacity = '1' }, 1500)
  if (q.has('noc')) setTimeout(() => { if (elCard) elCard.style.display = 'none' }, 1500)
  if (q.has('fake')) {
    const HAND21 = [
      [0.50, 0.82], [0.42, 0.74], [0.36, 0.68], [0.32, 0.63], [0.29, 0.59],
      [0.45, 0.63], [0.44, 0.54], [0.43, 0.48], [0.42, 0.43],
      [0.50, 0.61], [0.50, 0.51], [0.50, 0.44], [0.50, 0.38],
      [0.55, 0.62], [0.56, 0.53], [0.57, 0.47], [0.58, 0.42],
      [0.60, 0.65], [0.62, 0.58], [0.63, 0.53], [0.64, 0.49],
    ].map(([x, y]) => ({ x, y, z: 0 }))
    S.landmarks = [HAND21]
  }
}
