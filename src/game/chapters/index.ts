import type { ChapterId } from '../types';
import type { ChapterDef } from './types';
import { CHAPTER_1 } from './chapter1';
import { CHAPTER_2 } from './chapter2';
import { CHAPTER_3 } from './chapter3';

export const CHAPTERS: Record<ChapterId, ChapterDef> = {
  1: CHAPTER_1,
  2: CHAPTER_2,
  3: CHAPTER_3,
};

export * from './types';
