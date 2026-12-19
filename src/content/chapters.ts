/**
 * Chapter titles, subtitles, taglines and locations.
 * Owned by the narrative teammate; re-exported by ./index.ts.
 */
import type { ChapterId, ChapterMeta } from '../game/types';

export const CHAPTER_COPY: Record<ChapterId, ChapterMeta> = {
  1: {
    id: 1,
    title: '围栏之外',
    enTitle: 'BEYOND THE FENCE',
    tagline: '雨林里的灯一盏盏灭了。围栏之外，有什么东西醒了。',
    location: '努布拉岛 · 雨林、围栏区与维护站',
  },
  2: {
    id: 2,
    title: '厨房里的猎手',
    enTitle: 'HUNTERS IN THE KITCHEN',
    tagline: '有些脚步声，不该出现在这里。',
    location: '游客中心 · 大厅、厨房、医疗室与控制室',
  },
  3: {
    id: 3,
    title: '恐龙乱斗',
    enTitle: 'DINO BRAWL',
    tagline: '让它们打成一团，然后趁乱上船。',
    location: '围栏区 · 诱饵站与码头',
  },
};
