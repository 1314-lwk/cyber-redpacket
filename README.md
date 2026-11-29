# 赛博红包 · 金雨机

手势驱动的粒子红包：握拳把红包叫出来，张开手撕开它，一台破机器一本正经地给你发 ¥3.50。

**在线体验**：https://1314-lwk.github.io/cyber-redpacket/ （手机 Chrome / Safari 打开，需允许摄像头）

![封面](docs/shots/cover.png)

## 手势

| 动作 | 发生什么 |
|---|---|
| ✊ 握拳 | 四周粒子螺旋收拢，聚成竖版烫金红包，封口"啪"地压紧 |
| 🖐 张开手 | 红包从中间撕成两片滑开，满屏红包雨；彩蛋红包混在里面 |
| 🤏 捏合 | 从雨里抓一张票据：钱抛向手心、卡片带碎片爆出（8 种入场随机） |
| 🙌 双手张开 | 红包鼓胀，金光溢出 |
| ✊ 握拳 | 塌缩 → 金爆 → 画面撕裂 → 镜头俯冲 → 慢镜 → 大字砸下 |

> 捏合时手边有彩蛋会出彩蛋卡（彩虹光晕）；捏 → 松 → 再捏 = 换一张，配色/转场/颜文字都不会连着重复。

## 没有摄像头也能玩

底部按钮：`唤红包 / 撕开 / 抽一张 / 鼓起来 / 拍碎`，键盘 `1`~`5` 同效。

## 本地运行

```bash
npm install
npm run dev      # http://localhost:5180
```

```bash
npm run build && npm run preview   # http://localhost:4180
```

MediaPipe 模型（约 24MB）在 `mediapipe/` 里随仓库提供，不依赖 CDN。摄像头只在 `localhost` 或 HTTPS 下可用。

## 截图

| 红包雨 | 抽卡 | 终章 |
|---|---|---|
| ![](docs/shots/rain.png) | ![](docs/shots/card.png) | ![](docs/shots/finale.png) |

## 结构

```
index.html          全部 UI（票据卡 / 终章大字 / 撕裂层 / 碎片层 / 按钮）
src/rp-main.js      场景、红包本体、粒子聚形、红包雨、手势状态机、相机
src/rp/sfx.js       WebAudio 合成音效（零音频文件）
mediapipe/          本地手势模型
```

手势阈值与生日版项目对齐（捏合 0.50/0.72、张开 2.8/2.1、握拳 0.68/0.45、连续 2 帧确认），手型判定全部用 2D 距离——MediaPipe 的 z 是相对深度，掌心朝屏时 3D 距离会把张开误判成蜷起。

## 技术栈

Three.js（InstancedMesh + 自定义 ShaderPass）· MediaPipe Hands · Vite · 零后端、零音频素材
