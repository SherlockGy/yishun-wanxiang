# 一瞬万象

24 秒中文动态设计作品，以折扇展开一场流动的东方幻想。水面莲花逐层绽放，飞鹤掠过山海，流光蝶翼引向漫天花灯与烟花，最后归于题名。

![一瞬万象封面](assets/cover.jpg)

**[下载 4K 成片](https://github.com/SherlockGy/yishun-wanxiang/releases/download/v1.0.0/wanxiang-4k.mp4)** · **[查看发布页](https://github.com/SherlockGy/yishun-wanxiang/releases/tag/v1.0.0)**

## 成片规格

| 项目 | 规格 |
| --- | --- |
| 画面 | 3840 × 2160，16∶9 |
| 时长 | 24 秒，共 1,440 帧 |
| 帧率 | 60 FPS |
| 视频 | MP4，H.264，平均约 72 Mbps |
| 音频 | 立体声，综合响度约 −14 LUFS |
| 文案 | 简体中文 |

## 打开工程

安装 Node.js 与 npm 后，在工程根目录执行。

```sh
npm ci
npm run studio
```

打开终端显示的本地地址，选择 `Wanxiang`。时间轴包含七个独立镜头与连续音轨，可以调整剪辑和音乐。执行 `npm run check` 检查 TypeScript。

工程使用 `public/light.mp4` 作为 1080p、60 FPS 的无声剪辑素材，使用 `public/light.wav` 作为 48 kHz 立体声音轨。完整 4K 带声成片通过上方 Release 下载。

画面中的字形、材质和运动已经合成到剪辑素材中。修改这些细节时，需要调整生成源码并重新渲染。

## 文件说明

| 位置 | 内容 |
| --- | --- |
| `src/index.tsx` | Remotion 时间轴、镜头与音轨 |
| `public/light.mp4` | 定稿画面的无声剪辑素材 |
| `public/light.wav` | 定稿配乐与拟音 |
| `assets/cover.jpg` | 4K 横版封面 |
| `atelier/film.mm` | 原生 Metal 渲染器、中文字形与视频编码 |
| `atelier/base.msl` | 几何、噪声、文字采样及缓动函数 |
| `atelier/poster.msl` | 折扇、烫金字与片尾题名 |
| `atelier/lotus.msl` | 莲花开放、水面涟漪与反射 |
| `atelier/land.msl` | 山海、帆船、雁阵与飞鹤 |
| `atelier/bloom.msl` | 蝶翼、展翅与飞行轨迹 |
| `atelier/stars.msl` | 星空、天灯、烟花与倒影 |
| `atelier/main.msl` | 镜头衔接、快门采样、高光与颗粒 |
| `atelier/cover.msl` | 封面构图 |
| `atelier/orchestra.mjs` | 配乐与拟音的生成源码 |

## 重新渲染画面

原生渲染需要支持 Metal 的 Mac、Xcode 命令行工具，以及系统提供的宋体和苹方字体。Remotion 剪辑预览可以直接使用工程附带的素材。

在工程根目录执行以下命令。渲染器会拒绝覆盖已有输出，请为再次渲染选择新的文件名。

```sh
zsh atelier/build.sh
./work/film work/master.mov 3840 10 0 1440
./work/film work/preview.mp4 1920 9 0 1440
./work/film work/cover/ 3840 10 1440
node atelier/orchestra.mjs work/mix.wav
```

视频参数依次为输出位置、宽度、每像素采样次数、起始帧与结束帧。结束帧不包含在输出中。宽度使用 16 的倍数，高度按 16∶9 计算。

以斜杠结尾的输出位置切换至静帧模式，后面可列出多个帧号。第 1,440 帧用于生成封面。

MOV 输出为无声 ProRes 422 HQ，4K 中间文件约需 5 GB。MP4 输出为无声 H.264。生成分享成片时，需要将画面转码为 H.264、`yuv420p`，再与音轨合流。工程附带的 `public/light.wav` 已完成响度校准，可直接用于合流。音乐脚本输出的原始混音需要单独校准响度。

