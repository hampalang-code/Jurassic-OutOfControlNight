/**
 * Title, disclaimer, credits and prologue copy for 《侏罗纪公园：失控之夜》.
 * Owned by the narrative teammate; re-exported by ./index.ts.
 */
import type { PrologueCopy, TitleCopy } from '../game/types';

export const TITLE_COPY: TitleCopy = {
  title: '侏罗纪公园：失控之夜',
  enTitle: 'JURASSIC PARK: NIGHTFALL',
  tagline: '风暴切断了电，也切断了退路。天亮之前，离开这座岛。',
};

export const FAN_DISCLAIMER =
  '本作是非商业同人致敬作品，与 Universal Pictures、Amblin Entertainment 及相关权利人无关；Jurassic Park 相关名称与设定归其权利人所有。全部美术、音乐、文本与配音台词均为原创/原创演绎；配音为 AI 合成语音（Microsoft Edge 神经网络语音，构建期生成、本地打包），不是真人演员录音，也不模仿电影演员，不含电影原声。请勿用于商业用途。';

export const CREDITS: { role: string; text: string }[] = [
  { role: '概念与设计', text: 'Agent Team' },
  { role: '程序与关卡', text: 'Agent Team' },
  { role: '原创美术', text: 'Agent Team · SVG / Canvas 程序化绘制' },
  { role: '原创音频', text: 'Agent Team · WebAudio 实时合成' },
  { role: '原创配音', text: 'Agent Team · Microsoft Edge 神经网络语音（构建期生成、本地打包、运行时离线）' },
  { role: '原创文本', text: 'Agent Team · 简体中文剧本、档案与无线电' },
  { role: '测试与验收', text: 'Agent Team · 自动化测试与人工验收' },
  { role: '特别说明', text: '本作不含电影片段、台词、配乐、原声或演员肖像；配音为 AI 合成，不模仿演员；所有角色与故事均为同人原创演绎。' },
];

export const PROLOGUE_COPY: PrologueCopy = {
  title: '风暴夜',
  enTitle: 'THE STORM',
  body: [
    '1993 年 6 月 11 日，努布拉岛。热带风暴“海伦”在傍晚登陆，把整座岛关进了雨里。',
    '二十点零五分，东区围栏的电压归零。有人从内部把安保系统切进了“维护模式”——随后，灯一盏接一盏地灭了。',
    '霸王龙撞开了断电的围栏，迅猛龙在游客中心的走廊里散步。岛上还留着四个人：一个古生物学家、一个古植物学家、一个混沌学家，和一个猎场看守。',
    '他们从四个方向出发，彼此只能在无线电里听见对方。码头安全屋里，哈蒙德对着话筒一遍遍呼叫：黎明之前恢复系统，赶到码头。最后一班船，不等人。',
  ],
};
