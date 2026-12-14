import {Audio, Video} from '@remotion/media';
import {Composition, registerRoot, staticFile, Track} from 'remotion';

// 将同一底片按原始切点拆成独立镜头。音轨连续播放，让混响尾音跨过剪辑点。
const Wanxiang = () => (
  <>
    <Track name="画面">
      <Video name="一瞬 · 展扇" src={staticFile('light.mp4')} durationInFrames={120} muted />
      <Video name="万象 · 金波" src={staticFile('light.mp4')} from={120} trimBefore={120} durationInFrames={120} muted />
      <Video name="流光 · 莲开" src={staticFile('light.mp4')} from={240} trimBefore={240} durationInFrames={240} muted />
      <Video name="山海 · 飞鹤" src={staticFile('light.mp4')} from={480} trimBefore={480} durationInFrames={340} muted />
      <Video name="星河 · 蝶翼" src={staticFile('light.mp4')} from={820} trimBefore={820} durationInFrames={140} muted />
      <Video name="天灯 · 烟花" src={staticFile('light.mp4')} from={960} trimBefore={960} durationInFrames={240} muted />
      <Video name="归扇 · 题名" src={staticFile('light.mp4')} from={1200} trimBefore={1200} durationInFrames={240} muted />
    </Track>
    <Track name="音乐与拟音">
      <Audio name="一瞬万象 · 原声" src={staticFile('light.wav')} durationInFrames={1440} />
    </Track>
  </>
);

const Root = () => (
  <Composition id="Wanxiang" component={Wanxiang} width={1920} height={1080} fps={60} durationInFrames={1440} />
);

registerRoot(Root);
