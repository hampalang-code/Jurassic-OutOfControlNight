import { describe, expect, it } from 'vitest';
import type {
  DynamicEventDef, NpcDef, QuestRewards, SideQuestDef,
} from '../content/types';
import type { ChapterId, NpcId, RunSave } from './types';
import * as E from './economy';
import * as P from './progression';

/* ========================================================================== */
/*  Mock content (tests never depend on narrative files)                      */
/* ========================================================================== */

function mockNpc(id: NpcId, chapter: ChapterId, rescueQuest: string): NpcDef {
  return {
    id, name: id, role: 'npc', chapter, bio: '', appearance: '',
    greeting: [], idle: [], rescueQuest, bonus: '',
  };
}

const NPCS: Record<NpcId, NpcDef> = {
  zhou: mockNpc('zhou', 1, 'sq-ch1-01'),
  xiaoman: mockNpc('xiaoman', 1, 'sq-ch1-02'),
  linlan: mockNpc('linlan', 2, 'sq-ch2-01'),
  ahai: mockNpc('ahai', 3, 'sq-ch3-01'),
};

const Q_ZHOU: SideQuestDef = {
  id: 'sq-ch1-01', chapter: 1, giver: 'zhou', offerMode: 'npc', title: '围栏巡检', summary: '',
  steps: [
    { id: 's1', text: '检查围栏 A', kind: 'interact', target: 'sq:ch1-01:a' },
    { id: 's2', text: '检查围栏 B', kind: 'collect', target: 'sq:ch1-01:b' },
    { id: 's3', text: '回报老周', kind: 'talk', target: 'zhou' },
  ],
  rewards: {
    materials: { metal: 2, cloth: 1 }, ammo: { ammo_pistol: 6 }, items: { medkit: 1 },
    blueprints: ['recipe:trap'], logs: ['log:ch1:1'],
  },
  rescueNpc: 'zhou',
};

const Q_XIAOMAN: SideQuestDef = {
  id: 'sq-ch1-02', chapter: 1, giver: 'xiaoman', offerMode: 'npc', title: '药箱', summary: '',
  steps: [
    { id: 's1', text: '取药箱', kind: 'interact', target: 'sq:ch1-02:med' },
    { id: 's2', text: '拿急救包', kind: 'collect', target: 'sq:ch1-02:kit' },
    { id: 's3', text: '交给小满', kind: 'talk', target: 'xiaoman' },
  ],
  rewards: { materials: { chemicals: 2 }, weapons: ['shotgun'] },
  rescueNpc: 'xiaoman',
};

const Q_RELIC: SideQuestDef = {
  id: 'sq-ch1-03', chapter: 1, giver: 'zhou', offerMode: 'npc', title: '巡逻员的遗物', summary: '',
  steps: [
    { id: 's1', text: '找到储物柜', kind: 'interact', target: 'sq:ch1-03:cache' },
    { id: 's2', text: '检查电台', kind: 'interact', target: 'sq:ch1-03:radio' },
    { id: 's3', text: '交还老周', kind: 'talk', target: 'talk:zhou' },
  ],
  rewards: { ammo: { ammo_pistol: 12 }, materials: { metal: 1 } },
};

const Q_EXTRA: SideQuestDef = {
  id: 'sq-ch1-99', chapter: 1, giver: 'zhou', offerMode: 'npc', title: '额外差事', summary: '',
  steps: [{ id: 's1', text: '检查箱子', kind: 'interact', target: 'sq:ch1-99:x' }],
  rewards: { materials: { wood: 1 } },
};

const Q_LINLAN: SideQuestDef = {
  id: 'sq-ch2-01', chapter: 2, giver: 'linlan', offerMode: 'npc', title: '配电校准', summary: '',
  steps: [
    { id: 's1', text: '校准继电器 A', kind: 'interact', target: 'sq:ch2-01:relay-a' },
    { id: 's2', text: '校准继电器 B', kind: 'interact', target: 'sq:ch2-01:relay-b' },
    { id: 's3', text: '校准继电器 C', kind: 'interact', target: 'sq:ch2-01:relay-c' },
    { id: 's4', text: '回报林岚', kind: 'talk', target: 'linlan' },
  ],
  rewards: { materials: { electronics: 2 } },
  rescueNpc: 'linlan',
};

const Q_LINLAN_LOG: SideQuestDef = {
  id: 'sq-ch2-02', chapter: 2, giver: 'linlan', offerMode: 'npc', title: '研究日志', summary: '',
  steps: [
    { id: 's1', text: '找到日志 A', kind: 'collect', target: 'sq:ch2-02:log-a' },
    { id: 's2', text: '找到日志 B', kind: 'collect', target: 'sq:ch2-02:log-b' },
    { id: 's3', text: '交给林岚', kind: 'talk', target: 'linlan' },
  ],
  rewards: { logs: ['log:ch2:1'], blueprints: ['recipe:syringe'] },
};

const Q_AHAI: SideQuestDef = {
  id: 'sq-ch3-01', chapter: 3, giver: 'ahai', offerMode: 'npc', title: '燃料与保险丝', summary: '',
  steps: [
    { id: 's1', text: '取燃料', kind: 'interact', target: 'sq:ch3-01:fuel' },
    { id: 's2', text: '取保险丝', kind: 'interact', target: 'sq:ch3-01:fuse' },
    { id: 's3', text: '回报阿海', kind: 'talk', target: 'ahai' },
  ],
  rewards: { materials: { metal: 2, cloth: 2 } },
  rescueNpc: 'ahai',
};

/** Radio-auto quest (no talk step): completes on the last step. */
const Q_RADIO: SideQuestDef = {
  id: 'sq-ch3-03', chapter: 3, giver: 'linlan', offerMode: 'radio-auto', title: '最后的证据', summary: '',
  steps: [
    { id: 's1', text: '下载核心数据', kind: 'interact', target: 'sq:ch3-03:core' },
    { id: 's2', text: '上传数据', kind: 'collect', target: 'sq:ch3-03:uplink' },
    { id: 's3', text: '清理天线区的迅猛龙', kind: 'kill', target: 'raptor' },
  ],
  rewards: { blueprints: ['recipe:syringe'], logs: ['log:ch3:1'], materials: { metal: 1 } },
};

const Q_EXTRA_2: SideQuestDef = {
  id: 'sq-ch1-98', chapter: 1, giver: 'zhou', offerMode: 'npc', title: '同步差事', summary: '',
  steps: [{ id: 's1', text: '检查同一箱子', kind: 'interact', target: 'sq:ch1-99:x' }],
  rewards: { materials: { cloth: 1 } },
};

const QUESTS: SideQuestDef[] = [
  Q_ZHOU, Q_XIAOMAN, Q_RELIC, Q_EXTRA, Q_LINLAN, Q_LINLAN_LOG, Q_AHAI, Q_RADIO, Q_EXTRA_2,
];

/** A quest with a prefixed kill target (`kill:trex`) to test target normalization. */
const Q_KILL_PREFIXED: SideQuestDef = {
  id: 'sq-ch1-kill', chapter: 1, giver: 'zhou', offerMode: 'npc', title: '击杀测试', summary: '',
  steps: [{ id: 's1', text: '击杀霸王龙', kind: 'kill', target: 'kill:trex' }],
  rewards: {},
};

function newRun(chapter: 1 | 2 | 3 = 1): RunSave {
  return E.createRun('grant', 'survival', { chapter, savedAt: 1000 });
}

function accept(run: RunSave, quest: SideQuestDef, now = 10): void {
  P.offerQuest(run, quest, now);
  P.acceptQuest(run, quest, now + 1);
}

/* ========================================================================== */
/*  Side quests: offer / accept / decline                                     */
/* ========================================================================== */

describe('side quest offer / accept / decline', () => {
  it('offers an NPC quest as offered and ignores a duplicate offer', () => {
    const run = newRun();
    const r1 = P.offerQuest(run, Q_ZHOU, 50);
    expect(r1).toEqual({ ok: true, questId: 'sq-ch1-01', status: 'offered', autoAccepted: false });
    expect(run.sideQuests['sq-ch1-01']).toEqual({ status: 'offered', step: 0, acceptedAt: 0 });
    expect(P.questStatus(run, 'sq-ch1-01')).toBe('offered');
    expect(P.questStatus(run, 'nope')).toBeNull();
    expect(P.activeQuests(run, QUESTS)).toEqual([]);

    const r2 = P.offerQuest(run, Q_ZHOU, 60);
    expect(r2).toEqual({ ok: false, questId: 'sq-ch1-01', status: 'offered', reason: 'already-offered' });
    expect(run.sideQuests['sq-ch1-01']).toEqual({ status: 'offered', step: 0, acceptedAt: 0 });
  });

  it('radio-auto quests activate immediately on offer', () => {
    const run = newRun(3);
    const r = P.offerQuest(run, Q_RADIO, 30);
    expect(r).toEqual({ ok: true, questId: 'sq-ch3-03', status: 'active', autoAccepted: true });
    expect(run.sideQuests['sq-ch3-03']).toEqual({ status: 'active', step: 0, acceptedAt: 30 });
    expect(P.activeQuests(run, QUESTS)).toEqual([Q_RADIO]);
    expect(P.offerQuest(run, Q_RADIO, 40)).toMatchObject({ ok: false, reason: 'already-active' });
  });

  it('accepts an offered quest, records acceptedAt, and is idempotent when already active', () => {
    const run = newRun();
    P.offerQuest(run, Q_ZHOU, 10);
    const r = P.acceptQuest(run, Q_ZHOU, 25);
    expect(r).toEqual({ ok: true, questId: 'sq-ch1-01', status: 'active' });
    expect(run.sideQuests['sq-ch1-01']).toEqual({ status: 'active', step: 0, acceptedAt: 25 });
    // Idempotent: acceptedAt unchanged.
    const r2 = P.acceptQuest(run, Q_ZHOU, 99);
    expect(r2).toEqual({ ok: true, questId: 'sq-ch1-01', status: 'active' });
    expect(run.sideQuests['sq-ch1-01'].acceptedAt).toBe(25);
    expect(P.activeQuests(run, QUESTS)).toEqual([Q_ZHOU]);
  });

  it('acceptQuest starts a quest directly when it has no state yet', () => {
    const run = newRun();
    const r = P.acceptQuest(run, Q_ZHOU, 12);
    expect(r).toEqual({ ok: true, questId: 'sq-ch1-01', status: 'active' });
    expect(run.sideQuests['sq-ch1-01']).toEqual({ status: 'active', step: 0, acceptedAt: 12 });
  });

  it('declines an offered quest, sets finishedAt, and blocks later acceptance', () => {
    const run = newRun();
    P.offerQuest(run, Q_XIAOMAN, 10);
    const r = P.declineQuest(run, Q_XIAOMAN, 20);
    expect(r).toEqual({ ok: true, questId: 'sq-ch1-02', status: 'declined' });
    expect(run.sideQuests['sq-ch1-02']).toEqual({ status: 'declined', step: 0, acceptedAt: 0, finishedAt: 20 });
    // Idempotent decline.
    expect(P.declineQuest(run, Q_XIAOMAN, 30)).toEqual({ ok: true, questId: 'sq-ch1-02', status: 'declined' });
    expect(run.sideQuests['sq-ch1-02'].finishedAt).toBe(20);
    // Cannot accept after declining.
    expect(P.acceptQuest(run, Q_XIAOMAN, 40)).toEqual({
      ok: false, questId: 'sq-ch1-02', status: 'declined', reason: 'quest-declined',
    });
    expect(run.sideQuests['sq-ch1-02'].status).toBe('declined');
    // Cannot re-offer after declining.
    expect(P.offerQuest(run, Q_XIAOMAN, 50)).toMatchObject({ ok: false, reason: 'already-declined' });
  });

  it('declineQuest starts a declined record when no offer existed; declineQuest refuses active quests', () => {
    const run = newRun();
    const r = P.declineQuest(run, Q_RELIC, 5);
    expect(r).toEqual({ ok: true, questId: 'sq-ch1-03', status: 'declined' });
    expect(run.sideQuests['sq-ch1-03']).toEqual({ status: 'declined', step: 0, acceptedAt: 0, finishedAt: 5 });

    accept(run, Q_ZHOU, 10);
    const activeDecline = P.declineQuest(run, Q_ZHOU, 20);
    expect(activeDecline).toEqual({
      ok: false, questId: 'sq-ch1-01', status: 'active', reason: 'quest-active',
    });
    expect(run.sideQuests['sq-ch1-01'].status).toBe('active');
  });

  it('cannot accept done/failed/missed quests', () => {
    const run = newRun();
    run.sideQuests['sq-ch1-01'] = { status: 'failed', step: 1, acceptedAt: 1, finishedAt: 2 };
    run.sideQuests['sq-ch1-02'] = { status: 'missed', step: 0, acceptedAt: 0, finishedAt: 2 };
    run.sideQuests['sq-ch1-03'] = { status: 'done', step: 3, acceptedAt: 1, finishedAt: 2 };
    expect(P.acceptQuest(run, Q_ZHOU, 10)).toMatchObject({ ok: false, reason: 'quest-failed' });
    expect(P.acceptQuest(run, Q_XIAOMAN, 10)).toMatchObject({ ok: false, reason: 'quest-missed' });
    expect(P.acceptQuest(run, Q_RELIC, 10)).toMatchObject({ ok: false, reason: 'quest-done' });
  });
});

/* ========================================================================== */
/*  recordEvent / advanceQuests                                               */
/* ========================================================================== */

describe('recordEvent / advanceQuests', () => {
  it('advances steps on matching interact / collect / talk events in order', () => {
    const run = newRun();
    accept(run, Q_ZHOU, 10);
    // Wrong target → nothing.
    expect(P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-01:b' }, 20)).toEqual({ advanced: [], completed: [] });
    expect(run.sideQuests['sq-ch1-01'].step).toBe(0);

    // Step 1: interact a.
    const r1 = P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-01:a' }, 21);
    expect(r1.completed).toEqual([]);
    expect(r1.advanced).toEqual([{
      questId: 'sq-ch1-01', step: 1, totalSteps: 3, stepId: 's1', stepText: '检查围栏 A', completed: false,
    }]);
    expect(run.sideQuests['sq-ch1-01'].step).toBe(1);

    // Step 2 is a `collect` step; an interact event also satisfies it.
    const r2 = P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-01:b' }, 22);
    expect(r2.advanced[0]).toMatchObject({ step: 2, stepId: 's2', stepText: '检查围栏 B', completed: false });
    expect(run.sideQuests['sq-ch1-01'].step).toBe(2);

    // Step 3: talk to zhou (wrong NPC ignored).
    expect(P.recordEvent(run, QUESTS, { type: 'talk', npc: 'xiaoman' }, 23).advanced).toEqual([]);
    const r3 = P.recordEvent(run, QUESTS, { type: 'talk', npc: 'zhou' }, 24);
    expect(r3.advanced).toHaveLength(1);
    expect(r3.advanced[0]).toMatchObject({ questId: 'sq-ch1-01', step: 3, totalSteps: 3, stepId: 's3', completed: true });
    expect(run.sideQuests['sq-ch1-01']).toMatchObject({ status: 'done', step: 3, acceptedAt: 11, finishedAt: 24 });
    expect(r3.completed).toHaveLength(1);
    expect(r3.completed[0].questId).toBe('sq-ch1-01');
    expect(r3.completed[0].title).toBe('围栏巡检');
    expect(r3.completed[0].npcRescued).toBe('zhou');

    // Completed quest does not advance again.
    expect(P.recordEvent(run, QUESTS, { type: 'talk', npc: 'zhou' }, 30)).toEqual({ advanced: [], completed: [] });
    expect(run.sideQuests['sq-ch1-01'].finishedAt).toBe(24);
  });

  it('applies quest rewards, rescues the NPC, and syncs stats on completion', () => {
    const run = newRun(); // grant: materials metal 2, cloth 1; ammo_pistol 36; medkit 1
    accept(run, Q_ZHOU, 10);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-01:a' }, 11);
    P.recordEvent(run, QUESTS, { type: 'collect', target: 'sq:ch1-01:b' }, 12);
    const res = P.recordEvent(run, QUESTS, { type: 'talk', npc: 'zhou' }, 13);
    const rewards = res.completed[0].rewards;
    expect(rewards.materials).toEqual({ metal: 2, cloth: 1 });
    expect(rewards.ammo).toEqual({ ammo_pistol: 6 });
    expect(rewards.items).toEqual({ medkit: 1 });
    expect(rewards.blueprints).toEqual(['recipe:trap']);
    expect(rewards.logs).toEqual(['log:ch1:1']);
    expect(rewards.capped).toEqual([]);

    expect(run.materials.metal).toBe(4);
    expect(run.materials.cloth).toBe(2);
    expect(run.reserve.ammo_pistol).toBe(42);
    expect(run.inventory.medkit).toBe(2);
    expect(run.blueprints).toEqual(['recipe:trap']);
    expect(run.logs).toEqual(['log:ch1:1']);
    expect(run.npcs.zhou).toEqual({ status: 'rescued', met: true });
    expect(run.stats.sideQuestsDone).toBe(1);
    expect(run.stats.npcsRescued).toBe(1);
  });

  it('matches talk steps whose target is written as `talk:<npc>` or `kill:<species>`', () => {
    const run = newRun();
    accept(run, Q_RELIC, 1);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-03:cache' }, 2);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-03:radio' }, 3);
    // talk step target is 'talk:zhou' → matches {type:'talk', npc:'zhou'} and {type:'interact', target:'talk:zhou'}.
    const r = P.recordEvent(run, QUESTS, { type: 'talk', npc: 'zhou' }, 4);
    expect(r.completed).toHaveLength(1);
    expect(r.completed[0].npcRescued).toBeUndefined(); // Q_RELIC does not rescue zhou (rescue quest is sq-ch1-01)
    expect(run.npcs.zhou.status).toBe('unknown');
    expect(run.materials.metal).toBe(3);
    expect(run.reserve.ammo_pistol).toBe(48);

    // Prefixed kill target.
    const run2 = newRun();
    accept(run2, Q_KILL_PREFIXED, 1);
    expect(P.recordEvent(run2, [Q_KILL_PREFIXED], { type: 'kill', species: 'raptor' }, 2).advanced).toEqual([]);
    const killRes = P.recordEvent(run2, [Q_KILL_PREFIXED], { type: 'kill', species: 'trex' }, 3);
    expect(killRes.completed).toHaveLength(1);
    expect(run2.sideQuests['sq-ch1-kill'].status).toBe('done');
  });

  it('auto-radio quest completes on its last step (kill), with no talk/turn-in step', () => {
    const run = newRun(3);
    P.offerQuest(run, Q_RADIO, 100); // auto-accepted
    expect(run.sideQuests['sq-ch3-03'].status).toBe('active');
    const a = P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch3-03:core' }, 101);
    expect(a.advanced[0]).toMatchObject({ step: 1, completed: false });
    const b = P.recordEvent(run, QUESTS, { type: 'collect', target: 'sq:ch3-03:uplink' }, 102);
    expect(b.advanced[0]).toMatchObject({ step: 2, completed: false });
    const c = P.recordEvent(run, QUESTS, { type: 'kill', species: 'raptor' }, 103);
    expect(c.completed).toHaveLength(1);
    expect(c.completed[0]).toMatchObject({ questId: 'sq-ch3-03', npcRescued: undefined });
    expect(c.completed[0].rewards.blueprints).toEqual(['recipe:syringe']);
    expect(c.completed[0].rewards.logs).toEqual(['log:ch3:1']);
    expect(run.blueprints).toEqual(['recipe:syringe']);
    expect(run.logs).toEqual(['log:ch3:1']);
    expect(run.materials.metal).toBe(3);
    expect(run.sideQuests['sq-ch3-03']).toMatchObject({ status: 'done', step: 3, finishedAt: 103 });
    expect(run.stats.sideQuestsDone).toBe(1);
    expect(run.stats.npcsRescued).toBe(0); // sq-ch3-03 is not lanlan's rescue quest
  });

  it('does not advance offered/declined/done/failed quests', () => {
    const run = newRun();
    P.offerQuest(run, Q_XIAOMAN, 1); // offered, not accepted
    expect(P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-02:med' }, 2).advanced).toEqual([]);
    expect(run.sideQuests['sq-ch1-02'].step).toBe(0);
    P.acceptQuest(run, Q_XIAOMAN, 3);
    expect(P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-02:med' }, 4).advanced[0].step).toBe(1);

    P.offerQuest(run, Q_RELIC, 1);
    P.declineQuest(run, Q_RELIC, 2);
    expect(P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-03:cache' }, 5).advanced).toEqual([]);

    run.sideQuests['sq-ch1-99'] = { status: 'failed', step: 0, acceptedAt: 1, finishedAt: 2 };
    expect(P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-99:x' }, 6).advanced).toEqual([]);
  });

  it('advances multiple matching active quests with one event', () => {
    const run = newRun();
    accept(run, Q_EXTRA, 1);
    accept(run, Q_EXTRA_2, 2);
    expect(run.materials.wood).toBe(1);
    expect(run.materials.cloth).toBe(1);
    const res = P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-99:x' }, 5);
    expect(res.completed.map((c) => c.questId)).toEqual(['sq-ch1-99', 'sq-ch1-98']);
    expect(res.completed[0].rewards.materials).toEqual({ wood: 1 });
    expect(res.completed[1].rewards.materials).toEqual({ cloth: 1 });
    expect(run.materials.wood).toBe(2);
    expect(run.materials.cloth).toBe(2);
    expect(run.stats.sideQuestsDone).toBe(2);
  });

  it('completes a rescue quest that grants a weapon (shotgun) and fills primary2', () => {
    const run = newRun();
    accept(run, Q_XIAOMAN, 1);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-02:med' }, 2);
    P.recordEvent(run, QUESTS, { type: 'collect', target: 'sq:ch1-02:kit' }, 3);
    const res = P.recordEvent(run, QUESTS, { type: 'talk', npc: 'xiaoman' }, 4);
    expect(res.completed[0].npcRescued).toBe('xiaoman');
    expect(res.completed[0].rewards.weapons).toHaveLength(1);
    expect(res.completed[0].rewards.weapons[0]).toMatchObject({ id: 'shotgun', slot: 'primary2' });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
    expect(run.npcs.xiaoman).toEqual({ status: 'rescued', met: true });
    expect(run.stats.npcsRescued).toBe(1);
    expect(run.materials.chemicals).toBe(3);
  });

  it('advanceQuests is an alias of recordEvent', () => {
    expect(P.advanceQuests).toBe(P.recordEvent);
    const run = newRun();
    accept(run, Q_EXTRA, 1);
    const res = P.advanceQuests(run, QUESTS, { type: 'interact', target: 'sq:ch1-99:x' }, 2);
    expect(res.completed).toHaveLength(1);
  });

  it('stepMatchesEvent handles kind/target normalization directly', () => {
    const interactStep = Q_ZHOU.steps[0];
    const talkStep = Q_ZHOU.steps[2];
    const killStep = Q_RADIO.steps[2];
    expect(P.stepMatchesEvent(interactStep, { type: 'interact', target: 'sq:ch1-01:a' })).toBe(true);
    expect(P.stepMatchesEvent(interactStep, { type: 'collect', target: 'sq:ch1-01:a' })).toBe(true);
    expect(P.stepMatchesEvent(interactStep, { type: 'talk', npc: 'zhou' })).toBe(false);
    expect(P.stepMatchesEvent(interactStep, { type: 'interact', target: 'other' })).toBe(false);
    expect(P.stepMatchesEvent(talkStep, { type: 'talk', npc: 'zhou' })).toBe(true);
    expect(P.stepMatchesEvent(talkStep, { type: 'interact', target: 'zhou' })).toBe(true);
    expect(P.stepMatchesEvent(talkStep, { type: 'interact', target: 'talk:zhou' })).toBe(true);
    expect(P.stepMatchesEvent(talkStep, { type: 'talk', npc: 'xiaoman' })).toBe(false);
    expect(P.stepMatchesEvent(killStep, { type: 'kill', species: 'raptor' })).toBe(true);
    expect(P.stepMatchesEvent(killStep, { type: 'kill', species: 'kill:raptor' })).toBe(true);
    expect(P.stepMatchesEvent(killStep, { type: 'kill', species: 'trex' })).toBe(false);
    expect(P.stepMatchesEvent(killStep, { type: 'interact', target: 'raptor' })).toBe(false);
  });

  it('defaults nowSec to run.timeSec for timestamps', () => {
    const run = newRun();
    run.timeSec = 77;
    accept(run, Q_EXTRA, 60);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-99:x' });
    expect(run.sideQuests['sq-ch1-99'].finishedAt).toBe(77);
  });
});

/* ========================================================================== */
/*  resolveChapterEnd                                                         */
/* ========================================================================== */

describe('resolveChapterEnd', () => {
  function setupChapter1(): RunSave {
    const run = newRun();
    run.npcs.zhou = { status: 'met', met: true };
    run.npcs.xiaoman = { status: 'met', met: true };
    accept(run, Q_ZHOU, 10); // active, unfinished
    P.offerQuest(run, Q_XIAOMAN, 12); // offered
    P.offerQuest(run, Q_RELIC, 14);
    P.declineQuest(run, Q_RELIC, 15); // declined
    accept(run, Q_EXTRA, 16);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-99:x' }, 17); // done
    accept(run, Q_LINLAN, 18); // chapter 2 quest stays active
    return run;
  }

  it('marks active→failed, offered/declined→missed, leaves done and other-chapter quests alone', () => {
    const run = setupChapter1();
    const sum = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 100);
    expect(sum.chapter).toBe(1);
    expect(sum.failed).toEqual(['sq-ch1-01']);
    expect(sum.missed).toEqual(['sq-ch1-02', 'sq-ch1-03']);
    expect(sum.changed).toEqual([
      { questId: 'sq-ch1-01', from: 'active', to: 'failed' },
      { questId: 'sq-ch1-02', from: 'offered', to: 'missed' },
      { questId: 'sq-ch1-03', from: 'declined', to: 'missed' },
    ]);
    expect(run.sideQuests['sq-ch1-01']).toMatchObject({ status: 'failed', finishedAt: 100 });
    expect(run.sideQuests['sq-ch1-02']).toMatchObject({ status: 'missed', finishedAt: 100 });
    expect(run.sideQuests['sq-ch1-03']).toMatchObject({ status: 'missed', finishedAt: 15 }); // declined at 15 → missed, keeps finishedAt
    expect(run.sideQuests['sq-ch1-99'].status).toBe('done');
    expect(run.sideQuests['sq-ch1-98']).toBeUndefined(); // never offered → untouched
    // Other chapter's active quest untouched.
    expect(run.sideQuests['sq-ch2-01'].status).toBe('active');
    expect(sum.sideQuestsDone).toBe(1);
  });

  it('met-but-not-rescued NPCs end `left`, unmet NPCs end `missing`, rescued quests end `rescued`', () => {
    const run = setupChapter1();
    const sum = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 100);
    expect(sum.rescued).toEqual([]);
    expect(sum.lost).toEqual([
      { id: 'zhou', status: 'left' },
      { id: 'xiaoman', status: 'left' },
    ]);
    expect(sum.npcs).toEqual([
      {
        id: 'zhou', status: 'left', previous: 'met', changed: true, rescued: false,
        rescueQuest: 'sq-ch1-01', rescueQuestDone: false,
      },
      {
        id: 'xiaoman', status: 'left', previous: 'met', changed: true, rescued: false,
        rescueQuest: 'sq-ch1-02', rescueQuestDone: false,
      },
    ]);
    expect(run.npcs.zhou).toEqual({ status: 'left', met: true });
    expect(run.npcs.xiaoman).toEqual({ status: 'left', met: true });
    // Other-chapter NPCs untouched.
    expect(run.npcs.linlan).toEqual({ status: 'unknown', met: false });
    expect(run.npcs.ahai).toEqual({ status: 'unknown', met: false });
    expect(sum.newlyRescued).toEqual([]);
    expect(sum.npcsRescued).toBe(0);
    expect(run.stats.npcsRescued).toBe(0);
    expect(run.stats.sideQuestsDone).toBe(1);
  });

  it('an unmet NPC ends `missing`', () => {
    const run = newRun();
    run.npcs.zhou = { status: 'met', met: true };
    // xiaoman never met → unknown
    const sum = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 50);
    expect(sum.lost).toEqual([
      { id: 'zhou', status: 'left' },
      { id: 'xiaoman', status: 'missing' },
    ]);
    expect(run.npcs.xiaoman).toEqual({ status: 'missing', met: false });
  });

  it('rescues the NPC whose rescue quest is done (resolve-time detection) and increments stats', () => {
    const run = newRun();
    run.npcs.zhou = { status: 'met', met: true };
    run.sideQuests['sq-ch1-01'] = { status: 'done', step: 3, acceptedAt: 10, finishedAt: 20 };
    const sum = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 100);
    expect(sum.failed).toEqual([]);
    expect(sum.missed).toEqual([]);
    expect(sum.rescued).toEqual(['zhou']);
    expect(sum.newlyRescued).toEqual(['zhou']);
    expect(sum.lost).toEqual([{ id: 'xiaoman', status: 'missing' }]);
    expect(sum.npcs[0]).toEqual({
      id: 'zhou', status: 'rescued', previous: 'met', changed: true, rescued: true,
      rescueQuest: 'sq-ch1-01', rescueQuestDone: true,
    });
    expect(run.npcs.zhou).toEqual({ status: 'rescued', met: true });
    expect(run.npcs.xiaoman).toEqual({ status: 'missing', met: false });
    expect(sum.npcsRescued).toBe(1);
    expect(run.stats.npcsRescued).toBe(1);
    expect(run.stats.sideQuestsDone).toBe(1);
  });

  it('does not double count an NPC already rescued when the quest completed via recordEvent', () => {
    const run = newRun();
    accept(run, Q_ZHOU, 1);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-01:a' }, 2);
    P.recordEvent(run, QUESTS, { type: 'collect', target: 'sq:ch1-01:b' }, 3);
    P.recordEvent(run, QUESTS, { type: 'talk', npc: 'zhou' }, 4);
    expect(run.stats.npcsRescued).toBe(1);
    expect(run.stats.sideQuestsDone).toBe(1);
    const sum = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 100);
    expect(sum.newlyRescued).toEqual([]);
    expect(sum.rescued).toEqual(['zhou']);
    expect(sum.npcs[0]).toMatchObject({ id: 'zhou', status: 'rescued', previous: 'rescued', changed: false });
    expect(sum.npcsRescued).toBe(1);
    expect(run.stats.npcsRescued).toBe(1);
  });

  it('respects an NPC rescueQuest override from the npcs content lookup', () => {
    const run = newRun();
    run.npcs.zhou = { status: 'met', met: true };
    accept(run, Q_ZHOU, 1); // will fail
    accept(run, Q_EXTRA, 2);
    P.recordEvent(run, QUESTS, { type: 'interact', target: 'sq:ch1-99:x' }, 3); // done
    const customNpcs: Record<NpcId, NpcDef> = {
      ...NPCS,
      zhou: { ...NPCS.zhou, rescueQuest: 'sq-ch1-99' },
    };
    const sum = P.resolveChapterEnd(run, QUESTS, customNpcs, 1, 100);
    expect(sum.failed).toEqual(['sq-ch1-01']);
    expect(sum.rescued).toEqual(['zhou']);
    expect(sum.newlyRescued).toEqual(['zhou']);
    expect(sum.npcs[0]).toMatchObject({ id: 'zhou', status: 'rescued', rescueQuest: 'sq-ch1-99', rescueQuestDone: true });
    // xiaoman: quest never offered, not met → missing.
    expect(run.npcs.xiaoman).toEqual({ status: 'missing', met: false });
  });

  it('is idempotent: a second resolution changes nothing and returns stable summaries', () => {
    const run = setupChapter1();
    const first = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 100);
    const snapshot = JSON.stringify(run.npcs);
    const second = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 200);
    expect(second.failed).toEqual(first.failed);
    expect(second.missed).toEqual(first.missed);
    expect(second.changed).toEqual([]);
    expect(second.newlyRescued).toEqual([]);
    expect(second.npcs.every((n) => n.changed === false)).toBe(true);
    expect(JSON.stringify(run.npcs)).toBe(snapshot);
    // finishedAt is not overwritten on the second pass.
    expect(run.sideQuests['sq-ch1-01'].finishedAt).toBe(100);
  });

  it('keeps already-rescued / already-left / already-missing NPC statuses', () => {
    const run = newRun();
    run.npcs.zhou = { status: 'rescued', met: true };
    run.npcs.xiaoman = { status: 'left', met: true };
    const sum = P.resolveChapterEnd(run, QUESTS, NPCS, 1, 100);
    expect(sum.rescued).toEqual(['zhou']);
    expect(sum.newlyRescued).toEqual([]);
    expect(sum.lost).toEqual([{ id: 'xiaoman', status: 'left' }]);
    expect(sum.npcs[1]).toMatchObject({ id: 'xiaoman', previous: 'left', status: 'left', changed: false });
    expect(run.npcs.zhou).toEqual({ status: 'rescued', met: true });
    expect(run.npcs.xiaoman).toEqual({ status: 'left', met: true });
  });

  it('handles chapter 2 (linlan) and chapter 3 (ahai) resolution', () => {
    const run = newRun(2);
    run.npcs.linlan = { status: 'met', met: true };
    accept(run, Q_LINLAN, 10); // active
    expect(P.resolveChapterEnd(run, QUESTS, NPCS, 2, 50)).toMatchObject({
      failed: ['sq-ch2-01'], missed: [], rescued: [], lost: [{ id: 'linlan', status: 'left' }],
    });
    expect(run.npcs.linlan.status).toBe('left');
    // ch1 NPCs untouched.
    expect(run.npcs.zhou.status).toBe('unknown');
    expect(run.npcs.xiaoman.status).toBe('unknown');

    const run3 = newRun(3);
    run3.npcs.ahai = { status: 'met', met: true };
    accept(run3, Q_AHAI, 1);
    P.recordEvent(run3, QUESTS, { type: 'interact', target: 'sq:ch3-01:fuel' }, 2);
    P.recordEvent(run3, QUESTS, { type: 'interact', target: 'sq:ch3-01:fuse' }, 3);
    P.recordEvent(run3, QUESTS, { type: 'talk', npc: 'ahai' }, 4);
    const sum3 = P.resolveChapterEnd(run3, QUESTS, NPCS, 3, 99);
    expect(sum3.rescued).toEqual(['ahai']);
    expect(sum3.newlyRescued).toEqual([]); // already rescued on quest completion
    expect(sum3.failed).toEqual([]);
    expect(sum3.missed).toEqual([]);
    expect(sum3.npcsRescued).toBe(1);
  });

  it('accepts npcs as record, NpcDef array, NpcId array, or undefined', () => {
    for (const arg of [NPCS, Object.values(NPCS), ['zhou', 'xiaoman', 'linlan', 'ahai'] as NpcId[], undefined]) {
      const run = newRun();
      run.npcs.zhou = { status: 'met', met: true };
      run.sideQuests['sq-ch1-01'] = { status: 'done', step: 3, acceptedAt: 1, finishedAt: 2 };
      const sum = P.resolveChapterEnd(run, QUESTS, arg, 1, 100);
      expect(sum.rescued).toEqual(['zhou']);
      expect(sum.lost).toEqual([{ id: 'xiaoman', status: 'missing' }]);
    }
  });

  it('marks an active quest with a missing/unknown definition untouched and still resolves NPCs', () => {
    const run = newRun();
    run.npcs.zhou = { status: 'met', met: true };
    // No quests passed → no quest status changes; NPCs of chapter still resolved.
    const sum = P.resolveChapterEnd(run, [], NPCS, 1, 100);
    expect(sum.failed).toEqual([]);
    expect(sum.missed).toEqual([]);
    expect(sum.newlyRescued).toEqual([]);
    expect(run.npcs.zhou.status).toBe('left');
    expect(run.npcs.xiaoman.status).toBe('missing');
  });

  it('npcsRescued mirrors rescueCount', () => {
    const run = newRun();
    run.npcs.zhou.status = 'rescued';
    run.npcs.linlan.status = 'rescued';
    expect(P.npcsRescued(run)).toBe(2);
    expect(P.npcsRescued(run)).toBe(E.rescueCount(run));
    expect(P.rescueNpcForQuest(Q_ZHOU)).toBe('zhou');
    expect(P.rescueNpcForQuest(Q_RELIC)).toBeUndefined();
    expect(P.rescueQuestForNpc('zhou')).toBe('sq-ch1-01');
    expect(P.rescueQuestForNpc('ahai')).toBe('sq-ch3-01');
  });
});

/* ========================================================================== */
/*  Dynamic events: pick / start / finish / expiry                            */
/* ========================================================================== */

const EVENTS: DynamicEventDef[] = [
  // ch1
  { id: 'ev:ch1:storm', chapter: 1, type: 'storm_front', title: '风暴', textKey: 'k', weight: 2, cooldownSec: 60, durationSec: 30, scripted: true },
  { id: 'ev:ch1:pack', chapter: 1, type: 'pack_hunt', title: '猛龙群', textKey: 'k', weight: 3, cooldownSec: 45, durationSec: 40, phases: ['dusk', 'night'] },
  { id: 'ev:ch1:supply', chapter: 1, type: 'supply_drop', title: '空投', textKey: 'k', weight: 1, cooldownSec: 30, durationSec: 20 },
  { id: 'ev:ch1:camp', chapter: 1, type: 'camp_attack', title: '营地袭击', textKey: 'k', weight: 2, cooldownSec: 90, durationSec: 25, phases: ['night'], anchor: 'camp' },
  { id: 'ev:ch1:zero', chapter: 1, type: 'radio_signal', title: '零权重', textKey: 'k', weight: 0, cooldownSec: 10, durationSec: 10 },
  // ch2
  { id: 'ev:ch2:power', chapter: 2, type: 'power_out', title: '断电', textKey: 'k', weight: 5, cooldownSec: 40, durationSec: 30 },
  { id: 'ev:ch2:fence', chapter: 2, type: 'fence_fault', title: '围栏故障', textKey: 'k', weight: 2, cooldownSec: 50, durationSec: 20, phases: ['night'] },
];

describe('pickEvent', () => {
  it('only considers non-scripted, chapter-matching, phase-matching, weighted events', () => {
    const run = newRun(1); // phase day
    // Day: storm is scripted, pack/camp are night/dusk only, zero has weight 0 → only supply_drop.
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)?.id).toBe('ev:ch1:supply');
    // Night: pack (3), supply (1), camp (2).
    run.phase = 'night';
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)?.id).toBe('ev:ch1:pack');
    // Dusk: pack (3) + supply (1) (camp is night only); 0.8*4=3.2 → supply.
    run.phase = 'dusk';
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0.8)?.id).toBe('ev:ch1:supply');
    // Scripted storm is never randomly picked; at night with rng 0.99 the last candidate (camp) wins.
    run.phase = 'night';
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0.99)?.id).toBe('ev:ch1:camp');
    // Chapter 2 events only.
    const run2 = newRun(2); // phase night
    expect(P.pickEvent(run2, 2, EVENTS, 0, () => 0.9)?.id).toBe('ev:ch2:fence');
    expect(P.pickEvent(run2, 2, EVENTS, 0, () => 0)?.id).toBe('ev:ch2:power');
    // Chapter mismatch / empty event list.
    expect(P.pickEvent(run2, 3, EVENTS, 0)).toBeNull();
    expect(P.pickEvent(run2, 2, [], 0)).toBeNull();
  });

  it('honours weights with deterministic rng', () => {
    const run = newRun(1);
    run.phase = 'night'; // pack w3, supply w1, camp w2 → total 6
    const at = (r: number) => P.pickEvent(run, 1, EVENTS, 0, () => r)?.id;
    expect(at(0)).toBe('ev:ch1:pack');
    expect(at(0.49)).toBe('ev:ch1:pack');
    expect(at(0.5)).toBe('ev:ch1:supply');
    expect(at(0.66)).toBe('ev:ch1:supply');
    expect(at(0.67)).toBe('ev:ch1:camp');
    expect(at(0.999)).toBe('ev:ch1:camp');
    // Out-of-range / invalid rng is clamped defensively.
    expect(at(1)).toBe('ev:ch1:camp');
    expect(at(-1)).toBe('ev:ch1:pack');
    expect(P.pickEvent(run, 1, EVENTS, 0, () => Number.NaN)?.id).toBe('ev:ch1:pack');
  });

  it('excludes events in done or resolved', () => {
    const run = newRun(1);
    run.phase = 'night';
    run.events.done = ['ev:ch1:pack'];
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)?.id).toBe('ev:ch1:supply');
    run.events.resolved = ['ev:ch1:supply'];
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)?.id).toBe('ev:ch1:camp');
    run.events.done.push('ev:ch1:camp');
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)).toBeNull();
  });

  it('returns null while an active event is unexpired, and treats an expired active as inactive', () => {
    const run = newRun(1);
    run.phase = 'night';
    expect(P.startEvent(run, EVENTS[1], 100).ok).toBe(true); // pack, until 140
    expect(P.pickEvent(run, 1, EVENTS, 110, () => 0)).toBeNull();
    expect(P.pickEvent(run, 1, EVENTS, 139.9, () => 0)).toBeNull();
    // At 140 the active event is expired → eligible again; last=pack so supply (w1) comes first.
    const picked = P.pickEvent(run, 1, EVENTS, 140, () => 0);
    expect(picked?.id).toBe('ev:ch1:supply');
  });

  it('respects the global cooldown nextAt (inclusive at boundary)', () => {
    const run = newRun(1);
    run.phase = 'night';
    run.events.nextAt = 200;
    expect(P.pickEvent(run, 1, EVENTS, 199.9, () => 0)).toBeNull();
    expect(P.pickEvent(run, 1, EVENTS, 200, () => 0)).not.toBeNull();
  });

  it('avoids immediately repeating the last event when alternatives exist, but allows it when it is the only candidate', () => {
    const run = newRun(1);
    run.phase = 'night';
    run.flags[P.EVENT_FLAG_LAST] = 'ev:ch1:pack';
    // pack excluded while supply/camp remain → rng 0 → supply.
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)?.id).toBe('ev:ch1:supply');
    // If only pack remains, it may repeat after cooldown.
    run.events.done = ['ev:ch1:supply', 'ev:ch1:camp'];
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)?.id).toBe('ev:ch1:pack');
  });

  it('a finished event is avoided as an immediate repeat after expiry (non-terminal outcome)', () => {
    const run = newRun(1);
    run.phase = 'night';
    P.startEvent(run, EVENTS[2], 100); // supply, until 120, cooldown 30
    const fin = P.finishEvent(run, 'ev:ch1:supply', 'expired', 120);
    expect(fin).toMatchObject({ ok: true, terminal: false, nextAt: 150 });
    expect(run.events.done).toEqual([]);
    expect(run.events.resolved).toEqual([]);
    expect(P.pickEvent(run, 1, EVENTS, 149, () => 0)).toBeNull(); // cooldown
    expect(P.pickEvent(run, 1, EVENTS, 150, () => 0)?.id).toBe('ev:ch1:pack'); // supply avoided as last
    // Only supply left → it can return after cooldown.
    run.events.done = ['ev:ch1:pack', 'ev:ch1:camp'];
    expect(P.pickEvent(run, 1, EVENTS, 150, () => 0)?.id).toBe('ev:ch1:supply');
  });

  it('supports an explicit phase override argument', () => {
    const run = newRun(1); // run.phase = day
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0, 'night')?.id).toBe('ev:ch1:pack');
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0, 'day')?.id).toBe('ev:ch1:supply');
  });

  it('eligibleEvents returns the candidate list without mutating', () => {
    const run = newRun(1);
    run.phase = 'night';
    const ids = P.eligibleEvents(run, 1, EVENTS, 0).map((e) => e.id);
    expect(ids).toEqual(['ev:ch1:pack', 'ev:ch1:supply', 'ev:ch1:camp']);
    expect(run.events).toEqual({ done: [], resolved: [] });
  });
});

describe('startEvent / finishEvent / expiry / state', () => {
  it('startEvent sets active, activeUntil, last flag and cooldown; one event at a time', () => {
    const run = newRun(1);
    const r = P.startEvent(run, EVENTS[1], 100); // pack: duration 40, cooldown 45
    expect(r).toEqual({ ok: true, eventId: 'ev:ch1:pack', activeUntil: 140 });
    expect(run.events.active).toBe('ev:ch1:pack');
    expect(run.events.activeUntil).toBe(140);
    expect(run.flags[P.EVENT_FLAG_LAST]).toBe('ev:ch1:pack');
    expect(run.flags[P.EVENT_FLAG_ACTIVE_COOLDOWN]).toBe(45);

    // Another event is blocked while pack is unexpired.
    const blocked = P.startEvent(run, EVENTS[3], 110);
    expect(blocked).toMatchObject({ ok: false, code: 'active', active: 'ev:ch1:pack', activeUntilExisting: 140 });
    expect(run.events.active).toBe('ev:ch1:pack');
    expect(run.events.activeUntil).toBe(140);

    // Starting the same event again refreshes its expiry.
    expect(P.startEvent(run, EVENTS[1], 120)).toEqual({ ok: true, eventId: 'ev:ch1:pack', activeUntil: 160 });
    expect(run.events.activeUntil).toBe(160);

    // After expiry, a different event may start.
    expect(P.startEvent(run, EVENTS[3], 160)).toEqual({ ok: true, eventId: 'ev:ch1:camp', activeUntil: 185 });
    expect(run.events.active).toBe('ev:ch1:camp');
  });

  it('startEvent allows scripted events and inherits a default duration of 0 when missing', () => {
    const run = newRun(1);
    const storm = EVENTS[0];
    expect(P.startEvent(run, storm, 50)).toEqual({ ok: true, eventId: 'ev:ch1:storm', activeUntil: 80 });
    const noDur: DynamicEventDef = { ...EVENTS[2], id: 'ev:no-dur', durationSec: 0 };
    expect(P.startEvent(run, noDur, 200)).toEqual({ ok: true, eventId: 'ev:no-dur', activeUntil: 200 });
  });

  it('finishEvent resolved: terminal, adds to resolved, clears active, sets cooldown from the event', () => {
    const run = newRun(1);
    P.startEvent(run, EVENTS[1], 100); // pack cooldown 45
    const fin = P.finishEvent(run, 'ev:ch1:pack', 'resolved', 110);
    expect(fin).toEqual({
      ok: true, eventId: 'ev:ch1:pack', outcome: 'resolved', terminal: true,
      nextAt: 155, activeCleared: true,
    });
    expect(run.events.active).toBeUndefined();
    expect(run.events.activeUntil).toBeUndefined();
    expect(run.events.resolved).toEqual(['ev:ch1:pack']);
    expect(run.events.done).toEqual([]);
    expect(run.events.nextAt).toBe(155);
    expect(run.flags[P.EVENT_FLAG_LAST]).toBe('ev:ch1:pack');
    expect(run.flags[P.EVENT_FLAG_ACTIVE_COOLDOWN]).toBeUndefined();
    // Resolved event never fires again.
    run.phase = 'night';
    expect(P.pickEvent(run, 1, EVENTS, 200, () => 0)?.id).toBe('ev:ch1:supply');
  });

  it('finishEvent done: terminal, adds to done, uses the event cooldown', () => {
    const run = newRun(1);
    P.startEvent(run, EVENTS[3], 200); // camp cooldown 90
    const fin = P.finishEvent(run, 'ev:ch1:camp', 'done', 210);
    expect(fin).toEqual({
      ok: true, eventId: 'ev:ch1:camp', outcome: 'done', terminal: true,
      nextAt: 300, activeCleared: true,
    });
    expect(run.events.done).toEqual(['ev:ch1:camp']);
    expect(run.events.resolved).toEqual([]);
    expect(run.events.nextAt).toBe(300);
  });

  it('finishEvent expired/failed/skipped is non-terminal and records cooldown + last', () => {
    for (const outcome of ['expired', 'failed', 'skipped'] as const) {
      const run = newRun(1);
      P.startEvent(run, EVENTS[2], 100); // supply cooldown 30
      const fin = P.finishEvent(run, 'ev:ch1:supply', outcome, 110);
      expect(fin, outcome).toMatchObject({ ok: true, outcome, terminal: false, nextAt: 140, activeCleared: true });
      expect(run.events.done, outcome).toEqual([]);
      expect(run.events.resolved, outcome).toEqual([]);
      expect(run.events.active, outcome).toBeUndefined();
      expect(run.flags[P.EVENT_FLAG_LAST], outcome).toBe('ev:ch1:supply');
    }
  });

  it('finishEvent cooldown resolution: opts override → event/events → recorded → default 45s', () => {
    // No active event, no opts → default 45.
    expect(P.finishEvent(newRun(1), 'ev:unknown', 'expired', 100).nextAt).toBe(145);
    // Explicit cooldown override.
    expect(
      P.finishEvent(newRun(1), 'ev:unknown', 'expired', { nowSec: 100, cooldownSec: 10 }).nextAt,
    ).toBe(110);
    // Lookup via event object.
    expect(
      P.finishEvent(newRun(1), 'ev:x', 'done', { nowSec: 100, event: { cooldownSec: 20 } }).nextAt,
    ).toBe(120);
    // Lookup via events list.
    expect(
      P.finishEvent(newRun(1), 'ev:ch1:supply', 'done', { nowSec: 100, events: EVENTS }).nextAt,
    ).toBe(130);
    // Recorded by startEvent.
    const run2 = newRun(1);
    P.startEvent(run2, EVENTS[1], 100); // pack cooldown 45
    expect(P.finishEvent(run2, 'ev:ch1:pack', 'done', 120).nextAt).toBe(165);
    // Number shorthand for nowSec.
    const run3 = newRun(1);
    P.startEvent(run3, EVENTS[2], 100); // supply cooldown 30
    expect(P.finishEvent(run3, 'ev:ch1:supply', 'expired', 120).nextAt).toBe(150);
  });

  it('finishEvent never shortens an existing cooldown window', () => {
    const run = newRun(1);
    run.events.nextAt = 500;
    P.startEvent(run, EVENTS[2], 100);
    const fin = P.finishEvent(run, 'ev:ch1:supply', 'resolved', 120);
    expect(fin.nextAt).toBe(500);
    expect(run.events.nextAt).toBe(500);
  });

  it('finishEvent refuses to clobber a different active event', () => {
    const run = newRun(1);
    P.startEvent(run, EVENTS[1], 100); // pack active
    const fin = P.finishEvent(run, 'ev:ch1:supply', 'resolved', 105);
    expect(fin).toMatchObject({ ok: false, reason: 'active-mismatch', activeCleared: false, terminal: true });
    expect(run.events.active).toBe('ev:ch1:pack');
    expect(run.events.resolved).toEqual([]);
    expect(run.events.nextAt).toBeUndefined();
    expect(run.flags[P.EVENT_FLAG_LAST]).toBe('ev:ch1:pack');
  });

  it('finishEvent allows finishing an event whose active state was already cleared', () => {
    const run = newRun(1);
    P.startEvent(run, EVENTS[2], 100); // supply, cooldown 30
    // Simulate the engine clearing active itself (or a prior expiry clear) before finishing.
    delete run.events.active;
    delete run.events.activeUntil;
    delete run.flags[P.EVENT_FLAG_ACTIVE_COOLDOWN];
    const fin = P.finishEvent(run, 'ev:ch1:supply', 'done', { nowSec: 120, events: EVENTS });
    expect(fin).toMatchObject({ ok: true, terminal: true, activeCleared: false, nextAt: 150 });
    expect(run.events.done).toEqual(['ev:ch1:supply']);
  });

  it('finishEvent default outcome is done; duplicate terminal records are deduplicated', () => {
    const run = newRun(1);
    P.startEvent(run, EVENTS[2], 100);
    const fin = P.finishEvent(run, 'ev:ch1:supply');
    expect(fin.outcome).toBe('done');
    expect(fin.terminal).toBe(true);
    expect(run.events.done).toEqual(['ev:ch1:supply']);
    // Re-finishing the same id does not duplicate.
    P.finishEvent(run, 'ev:ch1:supply', 'done', 200);
    expect(run.events.done).toEqual(['ev:ch1:supply']);
    P.startEvent(run, EVENTS[3], 300);
    P.finishEvent(run, 'ev:ch1:camp', 'resolved', 310);
    expect(run.events.resolved).toEqual(['ev:ch1:camp']);
    P.finishEvent(run, 'ev:ch1:camp', 'resolved', 320);
    expect(run.events.resolved).toEqual(['ev:ch1:camp']);
  });

  it('expireActiveEvent finishes an expired active event as `expired`, only once', () => {
    const run = newRun(1);
    P.startEvent(run, EVENTS[1], 100); // until 140, cooldown 45
    expect(P.expireActiveEvent(run, 139)).toBeNull();
    expect(run.events.active).toBe('ev:ch1:pack');
    const fin = P.expireActiveEvent(run, 140);
    expect(fin).toMatchObject({ ok: true, eventId: 'ev:ch1:pack', outcome: 'expired', terminal: false, nextAt: 185 });
    expect(run.events.active).toBeUndefined();
    expect(P.expireActiveEvent(run, 150)).toBeNull();
    // Active without activeUntil never expires.
    run.events.active = 'ev:manual';
    delete run.events.activeUntil;
    expect(P.expireActiveEvent(run, 99999)).toBeNull();
    expect(P.activeEventState(run, 99999)).toMatchObject({ active: true, expired: false, remainingSec: Infinity });
  });

  it('activeEventState reports inactive / active / expired with remaining seconds', () => {
    const run = newRun(1);
    expect(P.activeEventState(run, 0)).toEqual({ active: false, expired: false, remainingSec: 0 });
    P.startEvent(run, EVENTS[1], 100); // until 140
    expect(P.activeEventState(run, 100)).toMatchObject({ id: 'ev:ch1:pack', active: true, expired: false, remainingSec: 40 });
    expect(P.activeEventState(run, 120)).toMatchObject({ active: true, expired: false, remainingSec: 20, activeUntil: 140 });
    expect(P.activeEventState(run, 140)).toMatchObject({ id: 'ev:ch1:pack', active: false, expired: true, remainingSec: 0 });
    expect(P.activeEventState(run, 200)).toMatchObject({ active: false, expired: true, remainingSec: 0 });
  });

  it('an active event with no activeUntil blocks both pickEvent and startEvent until finished', () => {
    const run = newRun(1);
    run.events.active = 'ev:manual';
    expect(P.pickEvent(run, 1, EVENTS, 0, () => 0)).toBeNull();
    expect(P.startEvent(run, EVENTS[2], 10)).toMatchObject({ ok: false, code: 'active', active: 'ev:manual' });
    const fin = P.finishEvent(run, 'ev:manual', 'done', 20);
    expect(fin).toMatchObject({ ok: true, activeCleared: true });
    expect(run.events.active).toBeUndefined();
  });
});

/* ========================================================================== */
/*  Event safety & camp attack                                                */
/* ========================================================================== */

describe('event safety & camp attack', () => {
  it('eventSafety guarantees no permanent base destruction / forced death / upgrade removal', () => {
    const policy = P.eventSafety();
    expect(policy).toBe(P.EVENT_SAFETY);
    expect(policy).toEqual({
      maxConcurrent: 1,
      permanentBaseDestruction: false,
      removeUpgrades: false,
      forceDeath: false,
      permanentResupplyLoss: false,
      temporarySetbackOnly: true,
    });
    expect(Object.isFrozen(P.EVENT_SAFETY)).toBe(true);
  });

  it('campAttackImpact reflects barricade levels: L1 protects resupply, L3 helps repulse, base always intact', () => {
    const run = newRun(1);
    expect(P.campAttackImpact(run, 'ch1-ranger')).toEqual({
      safehouseId: 'ch1-ranger', baseIntact: true, barricadeLevel: 0,
      resupplyProtected: false, reducesResupply: true, repulseBonus: false,
    });
    E.ensureBase(run, 'ch1-ranger').upgrades.barricade = 1;
    expect(P.campAttackImpact(run, 'ch1-ranger')).toMatchObject({
      barricadeLevel: 1, resupplyProtected: true, reducesResupply: false, repulseBonus: false,
    });
    E.ensureBase(run, 'ch1-ranger').upgrades.barricade = 2;
    expect(P.campAttackImpact(run, 'ch1-ranger')).toMatchObject({
      barricadeLevel: 2, resupplyProtected: true, reducesResupply: false, repulseBonus: false,
    });
    E.ensureBase(run, 'ch1-ranger').upgrades.barricade = 3;
    expect(P.campAttackImpact(run, 'ch1-ranger')).toMatchObject({
      barricadeLevel: 3, resupplyProtected: true, reducesResupply: false, repulseBonus: true,
    });
  });

  it('applyCampAttackPenalty at barricade L0 costs only the current phase resupply and never removes upgrades', () => {
    const run = newRun(1);
    E.ensureBase(run, 'ch1-ranger').upgrades = { lights: 2, radio: 1 };
    expect(E.isResupplied(run, 'ch1-ranger')).toBe(false);
    const res = P.applyCampAttackPenalty(run, 'ch1-ranger', { nowSec: 50 });
    expect(res).toMatchObject({
      ok: true, safehouseId: 'ch1-ranger', key: '1:day', resupplyBlocked: true,
      alreadyResupplied: false, changed: true, baseIntact: true,
    });
    expect(res.impact.barricadeLevel).toBe(0);
    // Current phase resupply allowance is consumed; upgrades untouched.
    expect(E.isResupplied(run, 'ch1-ranger')).toBe(true);
    expect(run.bases['ch1-ranger'].upgrades).toEqual({ lights: 2, radio: 1 });
    expect(E.resupplyPlan(run, 'ch1-ranger').available).toBe(false);
    // Next phase refreshes — the penalty is temporary.
    run.phase = 'dusk';
    expect(E.isResupplied(run, 'ch1-ranger')).toBe(false);
    expect(E.applyResupply(run, 'ch1-ranger').ok).toBe(true);
    // Reapplying in the same phase when already resupplied changes nothing.
    const again = P.applyCampAttackPenalty(run, 'ch1-ranger', { nowSec: 60 });
    expect(again).toMatchObject({
      resupplyBlocked: true, alreadyResupplied: true, changed: false, reason: 'already-resupplied',
    });
    expect(run.bases['ch1-ranger'].upgrades).toEqual({ lights: 2, radio: 1 });
  });

  it('barricade L1+ fully protects the current phase resupply from camp attacks', () => {
    const run = newRun(1);
    E.ensureBase(run, 'ch1-ranger').upgrades = { barricade: 1 };
    const res = P.applyCampAttackPenalty(run, 'ch1-ranger', { nowSec: 50 });
    expect(res).toMatchObject({
      ok: true, resupplyBlocked: false, changed: false, alreadyResupplied: false,
      reason: 'barricade-protected', baseIntact: true,
    });
    expect(res.impact.resupplyProtected).toBe(true);
    expect(E.isResupplied(run, 'ch1-ranger')).toBe(false);
    expect(E.applyResupply(run, 'ch1-ranger').ok).toBe(true);
    expect(run.bases['ch1-ranger'].upgrades).toEqual({ barricade: 1 });
  });

  it('campAttackImpact L3 repulse bonus is reported through the penalty result', () => {
    const run = newRun(1);
    E.ensureBase(run, 'ch1-ranger').upgrades = { barricade: 3 };
    const res = P.applyCampAttackPenalty(run, 'ch1-ranger', { nowSec: 50 });
    expect(res.impact.repulseBonus).toBe(true);
    expect(res.resupplyBlocked).toBe(false);
    expect(res.changed).toBe(false);
  });
});

/* ========================================================================== */
/*  Event anchors & dino slow                                                 */
/* ========================================================================== */

describe('getEventAnchor / dinoSlowAt', () => {
  const MAP = {
    anchors: {
      arena: { x: 1000, y: 900 },
      camp: { x: 400, y: 500 },
      storm: { x: 2000, y: 1000 },
    },
    safehouses: [
      { id: 'ch1-ranger', x: 300, y: 300, doorX: 320, doorY: 320 },
      { id: 'ch1-shed', x: 1500, y: 700 },
    ],
    entry: { x: 50, y: 50 },
  };

  function event(type: DynamicEventDef['type'], anchor?: string): Pick<DynamicEventDef, 'type' | 'anchor'> {
    return { type, anchor };
  }

  it('uses an explicit event.anchor from map.anchors first', () => {
    const run = newRun(1);
    run.player.x = 10;
    run.player.y = 10;
    expect(P.getEventAnchor(event('camp_attack', 'camp'), run, MAP)).toEqual({
      x: 400, y: 500, source: 'anchor', id: 'camp',
    });
    // Unknown anchor name falls back to type defaults.
    expect(P.getEventAnchor(event('pack_hunt', 'missing-anchor'), run, MAP)).toEqual({
      x: 10, y: 10, source: 'player',
    });
  });

  it('arena-type events prefer arena/brawl/storm anchors, then nearest safehouse', () => {
    const run = newRun(1);
    run.player.x = 0;
    run.player.y = 0;
    // storm_front has no 'storm_front' anchor → falls back to 'arena'.
    expect(P.getEventAnchor(event('storm_front'), run, MAP)).toEqual({
      x: 1000, y: 900, source: 'anchor', id: 'arena',
    });
    // migration has no own anchor → 'arena'.
    expect(P.getEventAnchor(event('migration'), run, MAP)).toMatchObject({ source: 'anchor', id: 'arena' });
    // If the type-specific anchor exists, it wins over 'arena'.
    const mapWithStorm = { ...MAP, anchors: { ...MAP.anchors, migration: { x: 123, y: 456 } } };
    expect(P.getEventAnchor(event('migration'), run, mapWithStorm)).toEqual({
      x: 123, y: 456, source: 'anchor', id: 'migration',
    });
    // No anchors at all → nearest safehouse.
    const noAnchors = { safehouses: MAP.safehouses };
    expect(P.getEventAnchor(event('storm_front'), run, noAnchors)).toEqual({
      x: 320, y: 320, source: 'safehouse', id: 'ch1-ranger',
    });
  });

  it('base-type events anchor to the nearest safehouse door (or center)', () => {
    const run = newRun(1);
    run.player.x = 0;
    run.player.y = 0;
    expect(P.getEventAnchor(event('camp_attack'), run, MAP)).toEqual({
      x: 320, y: 320, source: 'safehouse', id: 'ch1-ranger',
    });
    expect(P.getEventAnchor(event('power_out'), run, MAP)).toMatchObject({ source: 'safehouse', id: 'ch1-ranger' });
    expect(P.getEventAnchor(event('fence_fault'), run, MAP)).toMatchObject({ source: 'safehouse', id: 'ch1-ranger' });
    expect(P.getEventAnchor(event('radio_signal'), run, MAP)).toMatchObject({ source: 'safehouse', id: 'ch1-ranger' });
    // Near the shed → shed (center point when no door).
    run.player.x = 1400;
    run.player.y = 680;
    expect(P.getEventAnchor(event('camp_attack'), run, MAP)).toEqual({
      x: 1500, y: 700, source: 'safehouse', id: 'ch1-shed',
    });
    // Explicit safehouses argument overrides map.safehouses.
    expect(P.getEventAnchor(event('camp_attack'), run, MAP, [{ id: 'ch3-dock', x: 2000, y: 800 }])).toEqual({
      x: 2000, y: 800, source: 'safehouse', id: 'ch3-dock',
    });
    // No safehouses → player position.
    expect(P.getEventAnchor(event('camp_attack'), run, { anchors: {} })).toEqual({
      x: 1400, y: 680, source: 'player',
    });
  });

  it('player-centric events anchor on the player; no map at all still resolves', () => {
    const run = newRun(1);
    run.player.x = 777;
    run.player.y = 888;
    expect(P.getEventAnchor(event('supply_drop'), run, MAP)).toEqual({ x: 777, y: 888, source: 'player' });
    expect(P.getEventAnchor(event('pack_hunt'), run, MAP)).toEqual({ x: 777, y: 888, source: 'player' });
    expect(P.getEventAnchor(event('distress_call'), run, MAP)).toEqual({ x: 777, y: 888, source: 'player' });
    // Undefined map + safehouses.
    expect(P.getEventAnchor(event('storm_front'), run)).toEqual({ x: 777, y: 888, source: 'player' });
    expect(P.getEventAnchor(event('camp_attack'), run, null)).toEqual({ x: 777, y: 888, source: 'player' });
    // Entry fallback when the player is unset/NaN.
    const weird = newRun(1);
    weird.player.x = Number.NaN;
    weird.player.y = Number.NaN;
    expect(P.getEventAnchor(event('supply_drop'), weird, MAP)).toEqual({ x: 50, y: 50, source: 'player' });
  });

  it('EVENT_ANCHOR_KIND maps every event type', () => {
    expect(P.EVENT_ANCHOR_KIND.camp_attack).toBe('base');
    expect(P.EVENT_ANCHOR_KIND.storm_front).toBe('arena');
    expect(P.EVENT_ANCHOR_KIND.supply_drop).toBe('player');
    expect(Object.keys(P.EVENT_ANCHOR_KIND).sort()).toEqual([
      'camp_attack', 'distress_call', 'fence_fault', 'migration', 'pack_hunt', 'power_out',
      'radio_signal', 'storm_front', 'supply_drop',
    ]);
  });

  it('dinoSlowAt applies 0.35 within 360 of a barricade-L2 safehouse and 0 elsewhere', () => {
    const run = newRun(1);
    const houses = [
      { id: 'ch1-ranger', x: 300, y: 300 },
      { id: 'ch1-shed', x: 1500, y: 700 },
    ];
    expect(P.dinoSlowAt(run, 300, 300, houses)).toBe(0);
    E.ensureBase(run, 'ch1-ranger').upgrades.barricade = 2;
    expect(P.dinoSlowAt(run, 300, 300, houses)).toBe(0.35);
    expect(P.dinoSlowAt(run, 600, 300, houses)).toBe(0.35); // distance 300
    expect(P.dinoSlowAt(run, 660, 300, houses)).toBe(0.35); // distance 360 (boundary inclusive)
    expect(P.dinoSlowAt(run, 661, 300, houses)).toBe(0);
    // Shed has no barricade → no slow there.
    expect(P.dinoSlowAt(run, 1500, 700, houses)).toBe(0);
    expect(P.dinoSlowAt(run, 300, 300, null)).toBe(0);
    expect(P.dinoSlowAt(run, 300, 300, [])).toBe(0);
    // Barricade L3 also slows.
    E.ensureBase(run, 'ch1-shed').upgrades.barricade = 3;
    expect(P.dinoSlowAt(run, 1500, 700, houses)).toBe(0.35);
  });
});

/* ========================================================================== */
/*  Day / night phases & wait rules                                           */
/* ========================================================================== */

describe('day/night phases and wait rules', () => {
  it('phaseOrder / nextPhase follow day → dusk → night → predawn → dawn', () => {
    expect(P.phaseOrder).toEqual(['day', 'dusk', 'night', 'predawn', 'dawn']);
    expect(P.nextPhase('day')).toBe('dusk');
    expect(P.nextPhase('dusk')).toBe('night');
    expect(P.nextPhase('night')).toBe('predawn');
    expect(P.nextPhase('predawn')).toBe('dawn');
    expect(P.nextPhase('dawn')).toBeNull();
    expect(P.nextPhase('bogus' as never)).toBeNull();
  });

  it('waitOptionsFor: ch1 day→dusk, ch2 none, ch3 predawn→dawn', () => {
    expect(P.waitOptionsFor(1, 'day')).toEqual([{ to: 'dusk', label: '等到黄昏', available: true }]);
    expect(P.waitOptionsFor(1, 'dusk')).toEqual([]);
    expect(P.waitOptionsFor(1, 'night')).toEqual([]);
    expect(P.waitOptionsFor(1, 'predawn')).toEqual([]);
    expect(P.waitOptionsFor(1, 'dawn')).toEqual([]);
    for (const ph of ['day', 'dusk', 'night', 'predawn', 'dawn'] as const) {
      expect(P.waitOptionsFor(2, ph), ph).toEqual([]);
    }
    expect(P.waitOptionsFor(3, 'predawn')).toEqual([{ to: 'dawn', label: '等到天亮', available: true }]);
    expect(P.waitOptionsFor(3, 'dawn')).toEqual([]);
    expect(P.waitOptionsFor(3, 'night')).toEqual([]);
    expect(P.waitOptionsFor(3, 'day')).toEqual([]);
  });

  it('waitOptionsFor gates availability on bed level / canWait and returns reasons', () => {
    expect(P.waitOptionsFor(1, 'day', { bedLevel: 1 })).toEqual([
      { to: 'dusk', label: '等到黄昏', available: false, reason: '需要床铺 L2' },
    ]);
    expect(P.waitOptionsFor(1, 'day', { bedLevel: 2 })).toEqual([
      { to: 'dusk', label: '等到黄昏', available: true },
    ]);
    expect(P.waitOptionsFor(1, 'day', { bedLevel: 0, canWait: false })).toEqual([
      { to: 'dusk', label: '等到黄昏', available: false, reason: '当前无法等待' },
    ]);
    expect(P.waitOptionsFor(3, 'predawn', { bedLevel: 1 })).toEqual([
      { to: 'dawn', label: '等到天亮', available: false, reason: '需要床铺 L2' },
    ]);
    // No options at all → empty regardless of opts.
    expect(P.waitOptionsFor(2, 'night', { bedLevel: 0 })).toEqual([]);
    // Integrates with bedCanWait: bed L2 at the safehouse.
    const run = newRun(1);
    expect(P.bedCanWait(run, 'ch1-ranger')).toBe(false);
    E.ensureBase(run, 'ch1-ranger').upgrades.bed = 2;
    const opts = { bedLevel: E.baseUpgradeLevel(run, 'ch1-ranger', 'bed'), canWait: P.bedCanWait(run, 'ch1-ranger') };
    expect(P.waitOptionsFor(1, run.phase, opts)).toEqual([{ to: 'dusk', label: '等到黄昏', available: true }]);
  });

  it('canWaitTo validates the pure phase rule', () => {
    expect(P.canWaitTo(1, 'day', 'dusk')).toBe(true);
    expect(P.canWaitTo(1, 'day', 'dawn')).toBe(false);
    expect(P.canWaitTo(1, 'day', 'night')).toBe(false);
    expect(P.canWaitTo(1, 'dusk', 'night')).toBe(false);
    expect(P.canWaitTo(2, 'night', 'dawn')).toBe(false);
    expect(P.canWaitTo(3, 'predawn', 'dawn')).toBe(true);
    expect(P.canWaitTo(3, 'predawn', 'dusk')).toBe(false);
    expect(P.canWaitTo(3, 'dawn', 'dawn')).toBe(false);
  });

  it('WAIT_RULES is data-driven and exported', () => {
    expect(P.WAIT_RULES[1].day).toEqual([{ to: 'dusk', label: '等到黄昏' }]);
    expect(P.WAIT_RULES[2]).toEqual({});
    expect(P.WAIT_RULES[3].predawn).toEqual([{ to: 'dawn', label: '等到天亮' }]);
    expect(P.chapterDefaultPhase(1)).toBe('day');
    expect(P.chapterDefaultPhase(2)).toBe('night');
    expect(P.chapterDefaultPhase(3)).toBe('predawn');
  });

  it('phaseForClock maps 24h clock ranges and matches chapters.ts PHASE_INFO clockBase', () => {
    // Boundaries.
    expect(P.phaseForClock(0)).toBe('night');
    expect(P.phaseForClock(269)).toBe('night');
    expect(P.phaseForClock(270)).toBe('predawn'); // 04:30
    expect(P.phaseForClock(344)).toBe('predawn'); // 05:44
    expect(P.phaseForClock(345)).toBe('dawn'); // 05:45
    expect(P.phaseForClock(389)).toBe('dawn'); // 06:29
    expect(P.phaseForClock(390)).toBe('day'); // 06:30
    expect(P.phaseForClock(1049)).toBe('day'); // 17:29
    expect(P.phaseForClock(1050)).toBe('dusk'); // 17:30
    expect(P.phaseForClock(1169)).toBe('dusk'); // 19:29
    expect(P.phaseForClock(1170)).toBe('night'); // 19:30
    expect(P.phaseForClock(1439)).toBe('night');
    // Wraps modulo a day.
    expect(P.phaseForClock(1440)).toBe('night');
    expect(P.phaseForClock(1440 + 400)).toBe('day');
    expect(P.phaseForClock(-60)).toBe('night');
    // String input.
    expect(P.phaseForClock('04:30')).toBe('predawn');
    expect(P.phaseForClock('05:45')).toBe('dawn');
    expect(P.phaseForClock('06:30')).toBe('day');
    expect(P.phaseForClock('17:30')).toBe('dusk');
    expect(P.phaseForClock('19:30')).toBe('night');
    expect(P.phaseForClock('23:59')).toBe('night');
    expect(P.phaseForClock('00:00')).toBe('night');
    expect(P.phaseForClock('6:30')).toBe('day');
    expect(P.phaseForClock(' 18:40 ')).toBe('dusk');
    // Defensive fallbacks for invalid input.
    expect(P.phaseForClock('not-a-time')).toBe('day');
    expect(P.phaseForClock('25:00')).toBe('day');
    expect(P.phaseForClock('12:60')).toBe('day');
    expect(P.phaseForClock(Number.NaN)).toBe('day');
    // Consistency with the lead's HUD clock bases in chapters.ts.
    const clockBases: Array<[number, string]> = [
      [16 * 60 + 20, 'day'], [18 * 60 + 40, 'dusk'], [22 * 60 + 10, 'night'],
      [4 * 60 + 30, 'predawn'], [5 * 60 + 50, 'dawn'],
    ];
    for (const [minutes, expected] of clockBases) {
      expect(P.phaseForClock(minutes), `${minutes}`).toBe(expected);
    }
  });
});

/* ========================================================================== */
/*  Base effect getters re-exported from progression                          */
/* ========================================================================== */

describe('base effect getters re-exported from progression', () => {
  function upgradedRun(): RunSave {
    const run = newRun(1);
    E.ensureBase(run, 'ch1-ranger').upgrades = {
      lights: 3, barricade: 2, medical: 2, workbench: 3, storage: 2, radio: 3, bed: 2,
    };
    E.syncDerived(run);
    return run;
  }

  it('exposes the required base effect getters', () => {
    const run = newRun(1);
    expect(P.baseUpgradeLevel(run, 'ch1-ranger', 'lights')).toBe(0);
    expect(P.workbenchLevel(run, 'ch1-ranger')).toBe(0);
    expect(P.nightVisionRadiusMul(run)).toBe(1);
    expect(P.safehouseLightRadius(run, 'ch1-ranger')).toBe(0);
    expect(P.dinoSlowNearSafehouse(run, 'ch1-ranger')).toBe(0);
    expect(P.radioIntelLevel(run)).toBe(0);
    expect(P.bedCanWait(run, 'ch1-ranger')).toBe(false);
    expect(P.medicalSyringeCap(run)).toBe(2);
    expect(P.barricadeResupplyBonus(run, 'ch1-ranger')).toBe(0);
    expect(P.storageResupply(run, 'ch1-ranger')).toEqual({ ammoPacks: 0, medkits: 0, materials: {}, level: 0 });
  });

  it('returns upgraded values through the progression facade', () => {
    const run = upgradedRun();
    expect(P.baseUpgradeLevel(run, 'ch1-ranger', 'lights')).toBe(3);
    expect(P.workbenchLevel(run, 'ch1-ranger')).toBe(3);
    expect(P.workbenchDiscount(run, 'ch1-ranger')).toBe(0.15);
    expect(P.nightVisionRadiusMul(run)).toBe(1.15);
    expect(P.lightsNestMarkers(run)).toBe(true);
    expect(P.safehouseLightRadius(run, 'ch1-ranger')).toBeCloseTo(811.2, 5);
    expect(P.dinoSlowNearSafehouse(run, 'ch1-ranger')).toBe(0.35);
    expect(P.dinoSlowRadius(run, 'ch1-ranger')).toBe(360);
    expect(P.radioIntelLevel(run)).toBe(3);
    expect(P.trexCompassEnabled(run)).toBe(true);
    expect(P.bedCanWait(run, 'ch1-ranger')).toBe(true);
    expect(P.medicalSyringeCap(run)).toBe(3);
    expect(P.medicalReviveBonus(run)).toBe(15);
    expect(P.barricadeResupplyBonus(run, 'ch1-ranger')).toBe(0); // barricade 2 < 3
    expect(P.storageResupply(run, 'ch1-ranger')).toEqual({
      ammoPacks: 2, medkits: 1, materials: { metal: 1, cloth: 1 }, level: 2,
    });
    expect(P.campAttackResupplyProtected(run, 'ch1-ranger')).toBe(true);
    expect(P.restEffect(run, 'ch1-ranger')).toMatchObject({ canRest: true, hpAmount: 45, autoSave: true });
    expect(P.upgradeEffect(run, 'ch1-ranger', 'lights')).toBe(
      'L3：夜间手电视野半径 +15%，照明范围再 +20%。',
    );
    expect(P.upgradeNextEffect(run, 'ch1-ranger', 'lights')).toBeUndefined();
    const eff = P.baseEffects(run, 'ch1-ranger');
    expect(eff).toMatchObject({
      canRest: true, restHp: 45, bedCanWait: true, safehouseLightRadius: 811.2,
      dinoSlow: 0.35, radioIntelLevel: 3, medicalSyringeCap: 3,
      resupplyAmmoPacks: 3, resupplyMedkits: 2,
    });
    const bonuses = P.applyBaseBonuses(run);
    expect(bonuses).toMatchObject({
      syringeCap: 3, medicalReviveBonusHp: 15, nightVisionRadiusMul: 1.15,
      radioIntelLevel: 3, dinoSlow: 0.35, campAttackResupplyProtected: true,
    });
    expect(P.applyRest(run, 'ch1-ranger').ok).toBe(true);
    expect(P.refillSyringes(run)).toBe(1); // started at 2/3 after medical L2 → +1
  });

  it('refillSyringes through progression tops up to the medical-raised cap', () => {
    const run = newRun(1);
    E.ensureBase(run, 'ch1-ranger').upgrades.medical = 2;
    E.syncDerived(run);
    expect(run.syringes).toBe(2);
    expect(P.refillSyringes(run)).toBe(1);
    expect(run.syringes).toBe(3);
  });
});
