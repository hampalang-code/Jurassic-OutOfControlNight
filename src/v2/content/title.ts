/**
 * v2.0 title copy, legal/AI/16+ notices, credits and the prologue card.
 * Owned by narrative; re-exported by ./index.ts.
 */
import type { PrologueCopy, TitleCopy } from './types';

export const TITLE_COPY: TitleCopy = {
  title: '侏罗纪公园：失控之夜',
  enTitle: 'JURASSIC PARK: NIGHTFALL',
  tagline: '风暴登陆，围栏失守。天亮之前，把人带回来。',
  fanDisclaimer:
    '本作是非商业同人致敬作品，与 Universal Pictures、Amblin Entertainment 及相关权利人无关；Jurassic Park 相关名称与设定归其权利人所有。全部美术、音乐、文本与配音脚本均为原创，请勿用于商业用途。',
  contentWarning:
    '16+ 写实生存惊悚提示：本作包含枪击、爆炸、恐龙受伤与死亡演出，以及伤口、血迹、恐龙尸体等写实画面与角色死亡（生存难度可消耗应急针复活，硬核难度失败即结束）。不含肢解、虐杀与折磨特写；孩子（蒂姆、莱克斯）与同伴不会死亡。请酌情游玩。',
  aiVoiceNotice:
    '配音声明：本作全部人声由构建期 Edge TTS 神经网络语音合成（AI 合成，非真人配音，不模仿任何演员），音频随游戏本地打包，运行时无外部请求。',
  credits: [
    { role: '概念与设计', text: 'Agent Team' },
    { role: '程序与引擎', text: 'Agent Team · 2.5D 等距写实生存系统' },
    { role: '关卡与地图', text: 'Agent Team · 三张半开放区域地图' },
    { role: '写实美术', text: 'Agent Team · 程序化 Canvas 写实电影风' },
    { role: '原创音频', text: 'Agent Team · WebAudio 实时合成配乐与音效' },
    { role: '叙事文本', text: 'Agent Team · 简体中文原创剧本、档案与无线电' },
    { role: '配音合成', text: 'Agent Team · Edge TTS 构建期 AI 配音（12 声部）' },
    { role: '测试与验收', text: 'Agent Team · 自动化测试、浏览器验收与人工走查' },
    {
      role: '特别说明',
      text: '本作不含电影片段、台词、配乐、演员肖像或官方标识；所有角色、剧情与文本均为同人原创演绎；配音为 AI 合成，非真人。',
    },
  ],
};

export const PROLOGUE_COPY: PrologueCopy = {
  title: '风暴夜',
  enTitle: 'THE STORM',
  voiceKey: 'prologue',
  body: [
    '1993 年 6 月 11 日，努布拉岛。开园前的最后一次验收就排在周一，哈蒙德把四名顾问请上了岛。',
    '下午四点，热带风暴“海伦”提前转向。老周的观景吉普翻进东区排水沟，两个孩子沿着维护栈道跑向游客中心。',
    '傍晚，东区的“维护旁路”吞掉了围栏最后一点电压。霸王龙撞开围栏，迅猛龙与双脊龙先后出笼，游客中心陷入黑暗。',
    '哈蒙德在码头安全屋打开无线电：黎明之前，把活着的人带上晨星号。',
    '而岛上那四个人，各自还有要找的人、要还的债。这一夜，从风暴登陆开始。',
  ],
};
