import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { CAMPAIGN_MAIN_LIST, SIDE_MISSIONS_LIST, MISSIONS } from '../../data/missions';
import { OPEN_WORLD_ACTIVITIES } from '../../data/activities';
import { CHARACTER_PROFILES } from '../../data/characters';
import { DISTRICTS } from '../../world/worldConfig';
import {
  CAMPAIGN_ENDINGS,
  evaluateMissionStatus,
  resolveCampaignEnding,
} from '../../systems/missionEngine';
import { crimeSystem } from '../../systems/crimeSystem';
import { useGameStore } from '../../store/useGameStore';
import type { MissionDefinition } from '../../types/game';

type JournalTab = 'main' | 'side' | 'activities' | 'completed' | 'decisions';

const ACT_TITLES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Act I — Foothold in Main Chowk',
  2: 'Act II — Expanding the Network',
  3: 'Act III — Fractured Loyalties',
  4: 'Act IV — Crown of Purvanchal',
};

function districtName(id?: string): string {
  if (!id) return 'Mirzapur';
  return DISTRICTS.find((d) => d.id === id)?.shortLabel ?? id;
}

export function MissionJournal() {
  const journalOpen = useGameStore((s) => s.journalOpen);
  const setJournalOpen = useGameStore((s) => s.setJournalOpen);
  const activeMissionId = useGameStore((s) => s.activeMissionId);
  const completedMissions = useGameStore((s) => s.completedMissions);
  const failedMissions = useGameStore((s) => s.failedMissions);
  const choices = useGameStore((s) => s.choices);
  const storyFlags = useGameStore((s) => s.storyFlags);
  const relationships = useGameStore((s) => s.relationships);
  const unlockedActivities = useGameStore((s) => s.unlockedActivities);
  const endingId = useGameStore((s) => s.endingId);
  const rewardsEarned = useGameStore((s) => s.rewardsEarned);
  const startMission = useGameStore((s) => s.startMission);
  const abandonMission = useGameStore((s) => s.abandonMission);
  const completeActivity = useGameStore((s) => s.completeActivity);

  const [tab, setTab] = useState<JournalTab>('main');

  const gangRep = crimeSystem.toSaveState().gangReputation;
  const gateState = useMemo(
    () => ({
      activeMissionId,
      completedMissions,
      failedMissions,
      choices,
      gangReputation: gangRep,
    }),
    [activeMissionId, completedMissions, failedMissions, choices, gangRep],
  );

  const completedList = useMemo(
    () =>
      completedMissions
        .map((id) => MISSIONS[id])
        .filter((m): m is MissionDefinition => Boolean(m && m.id !== 'freeroam')),
    [completedMissions],
  );

  const projectedEnding = useMemo(
    () =>
      endingId
        ? CAMPAIGN_ENDINGS[endingId]
        : resolveCampaignEnding(choices, relationships, gangRep),
    [endingId, choices, relationships, gangRep],
  );

  const mainCompleted = CAMPAIGN_MAIN_LIST.filter((m) => completedMissions.includes(m.id)).length;
  const sideCompleted = SIDE_MISSIONS_LIST.filter((m) => completedMissions.includes(m.id)).length;

  if (!journalOpen) return null;

  const renderMissionCard = (m: MissionDefinition) => {
    const { status, lockReasons } = evaluateMissionStatus(m, gateState);
    const isCurrent = status === 'active';
    const isDone = status === 'completed';
    const isLocked = status === 'locked';
    const isFailed = status === 'failed';

    return (
      <div
        key={m.id}
        className={`rounded border p-3.5 transition-colors ${
          isCurrent
            ? 'bg-[#211c16] border-[#d9a441]/70'
            : isDone
              ? 'bg-[#171614] border-emerald-700/35'
              : isFailed
                ? 'bg-[#211514] border-[#c8372d]/55'
                : isLocked
                  ? 'bg-[#141210] border-white/8 opacity-75'
                  : 'bg-[#191613] border-white/15 hover:border-[#d9a441]/45'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {m.order && (
                <span className="text-[10px] font-mono text-[#a99b84]">
                  {m.category === 'main' ? `M${String(m.order).padStart(2, '0')}` : `S${String(m.order).padStart(2, '0')}`}
                </span>
              )}
              <span
                className={`text-[10px] font-mono tracking-wider px-1.5 py-0.5 rounded ${
                  isCurrent
                    ? 'bg-[#d9a441]/25 text-[#f2b84b]'
                    : isDone
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : isFailed
                        ? 'bg-[#c8372d]/25 text-[#f89c94]'
                        : isLocked
                          ? 'bg-white/5 text-[#918573]'
                          : 'bg-[#5ec2b7]/20 text-[#7ee0d5]'
                }`}
              >
                {status.toUpperCase()}
              </span>
              <span className="text-[10px] font-mono text-[#9e917b]">
                {districtName(m.districtId)}
              </span>
            </div>
            <h4 className="text-sm font-semibold text-[#f2e8d5]">{m.title}</h4>
            <p className="text-xs text-[#bfb29d] leading-relaxed mt-1">{m.summary}</p>
          </div>

          <div className="text-right shrink-0 space-y-1.5">
            <div className="font-mono text-xs text-[#d9a441]">
              ₹{m.rewardMoney.toLocaleString('en-IN')}
            </div>
            {m.isEndingMission && (
              <div className="text-[9px] font-mono tracking-wider text-[#f2b84b]">FINALE</div>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#a79982]">
            {m.involvedCharacters.map((cid) => (
              <span key={cid} className="font-mono bg-white/5 px-1.5 py-0.5 rounded">
                {CHARACTER_PROFILES[cid]?.name.split(' ')[0] ?? cid}
              </span>
            ))}
            <span className="text-[#8e816d]">· {m.steps.filter((s) => s.id !== 'complete').length} steps</span>
          </div>

          {!isLocked && !isDone && !isCurrent && (
            <button
              type="button"
              onClick={() => startMission(m.id, true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#c8372d] hover:bg-[#b52f26] text-white text-[11px] font-mono font-semibold cursor-pointer"
            >
              {isFailed ? <RotateCcw className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
              {isFailed ? 'RETRY' : 'START'}
            </button>
          )}
          {isCurrent && (
            <button
              type="button"
              onClick={() => setJournalOpen(false)}
              className="flex items-center gap-1.5 px-3 py-1 rounded border border-[#d9a441]/60 bg-[#d9a441]/15 text-[#f2e8d5] text-[11px] font-mono cursor-pointer"
            >
              <Compass className="w-3 h-3 text-[#d9a441]" />
              TRACKING
            </button>
          )}
          {isDone && (
            <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              DONE
            </span>
          )}
          {isLocked && lockReasons[0] && (
            <span className="flex items-center gap-1 text-[10px] font-mono text-[#8f8370]">
              <Lock className="w-3 h-3 shrink-0" />
              {lockReasons[0]}
            </span>
          )}
        </div>
      </div>
    );
  };

  const tabs: Array<{ id: JournalTab; label: string }> = [
    { id: 'main', label: `Main Story (${mainCompleted}/${CAMPAIGN_MAIN_LIST.length})` },
    { id: 'side', label: `Side Jobs (${sideCompleted}/${SIDE_MISSIONS_LIST.length})` },
    { id: 'activities', label: `Activities (${unlockedActivities.length}/${OPEN_WORLD_ACTIVITIES.length})` },
    { id: 'completed', label: `Completed (${completedList.length})` },
    { id: 'decisions', label: 'Decisions & Ending' },
  ];

  return (
    <div role="dialog" aria-label="Mission journal" className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 sm:p-6">
      <div className="w-full max-w-4xl h-[86vh] flex flex-col bg-[#141210] border border-[#d9a441]/45 rounded-md overflow-hidden text-[#f2e8d5]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/12 bg-[#191613]">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-[#d9a441]" />
            <div>
              <div className="text-[10px] font-mono tracking-[0.22em] text-[#d9a441]">
                CAMPAIGN LOG · PURVANCHAL
              </div>
              <h2 className="font-display text-2xl sm:text-3xl leading-none tracking-wide">
                Mission Journal
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right text-[10px] font-mono text-[#b8aa94]">
              <div>EARNED: <span className="text-[#d9a441]">₹{rewardsEarned.toLocaleString('en-IN')}</span></div>
              <div>
                ACTIVE:{' '}
                <span className="text-[#f2e8d5]">
                  {MISSIONS[activeMissionId]?.title ?? 'Free Roam'}
                </span>
              </div>
            </div>
            {activeMissionId !== 'freeroam' && (
              <button
                type="button"
                onClick={abandonMission}
                className="h-8 px-2.5 flex items-center gap-1 rounded border border-white/15 hover:border-[#c8372d]/70 text-[10px] font-mono text-[#c7baa5] hover:text-[#ffcbc6] cursor-pointer"
                title="Switch back to open-world free roam"
              >
                <XCircle className="w-3.5 h-3.5" />
                FREE ROAM
              </button>
            )}
            <button
              type="button"
              onClick={() => setJournalOpen(false)}
              className="h-9 px-3 flex items-center gap-1.5 rounded border border-white/15 bg-[#201c18] hover:border-[#d9a441] text-xs font-mono cursor-pointer"
            >
              <X className="w-4 h-4 text-[#d9a441]" />
              CLOSE (L)
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-white/10 bg-[#171411] overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 px-3 py-1.5 rounded text-xs font-mono transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#d9a441]/25 border border-[#d9a441]/60 text-[#f5dfb0]'
                  : 'border border-transparent text-[#a69a86] hover:text-[#f2e8d5] hover:bg-white/5'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'main' &&
            ([1, 2, 3, 4] as const).map((act) => {
              const items = CAMPAIGN_MAIN_LIST.filter((m) => m.act === act);
              if (items.length === 0) return null;
              return (
                <section key={act} className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                    <h3 className="text-xs font-mono tracking-[0.18em] text-[#d9a441] uppercase">
                      {ACT_TITLES[act]}
                    </h3>
                    <span className="text-[10px] font-mono text-[#9e917b]">
                      {items.filter((m) => completedMissions.includes(m.id)).length}/{items.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {items.map(renderMissionCard)}
                  </div>
                </section>
              );
            })}

          {tab === 'side' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SIDE_MISSIONS_LIST.map(renderMissionCard)}
            </div>
          )}

          {tab === 'activities' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {OPEN_WORLD_ACTIVITIES.map((act) => {
                const unlocked = unlockedActivities.includes(act.id);
                return (
                  <div
                    key={act.id}
                    className={`rounded border p-4 space-y-2 ${
                      unlocked
                        ? 'bg-[#191613] border-white/15'
                        : 'bg-[#141210] border-white/8 opacity-65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-[10px] font-mono">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: act.color }}
                          />
                          <span className="text-[#a69a86]">{districtName(act.districtId)}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-[#f2e8d5] mt-0.5">{act.name}</h4>
                      </div>
                      <span className="font-mono text-xs text-[#d9a441]">
                        {act.cost > 0
                          ? `-₹${act.cost}`
                          : act.rewardMoney > 0
                            ? `+₹${act.rewardMoney}`
                            : 'FREE'}
                      </span>
                    </div>
                    <p className="text-xs text-[#bfb29d]">{act.description}</p>
                    <div className="pt-2 border-t border-white/8 flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase text-[#8f8370]">
                        {act.kind} · {unlocked ? 'OPEN' : 'LOCKED'}
                      </span>
                      {unlocked && (
                        <button
                          type="button"
                          onClick={() => completeActivity(act.id)}
                          className="px-3 py-1 rounded border border-[#d9a441]/55 bg-[#241e18] hover:bg-[#31281f] text-[#f5dfb0] text-[11px] font-mono cursor-pointer"
                        >
                          RUN NOW
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'completed' &&
            (completedList.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#9e917b]">
                No missions completed yet. Follow your active objective beacon in Mirzapur.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {completedList.map(renderMissionCard)}
              </div>
            ))}

          {tab === 'decisions' && (
            <div className="space-y-4">
              <div
                className="rounded border p-4 space-y-2"
                style={{
                  borderColor: `${projectedEnding.accentColor}80`,
                  backgroundColor: '#191613',
                }}
              >
                <div className="flex items-center gap-2 text-[10px] font-mono tracking-[0.2em]" style={{ color: projectedEnding.accentColor }}>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{endingId ? 'UNLOCKED ENDING' : 'CURRENT TRAJECTORY'}</span>
                </div>
                <h3 className="font-display text-2xl text-[#f2e8d5]">{projectedEnding.title}</h3>
                <div className="text-xs font-mono text-[#c4b69e]">{projectedEnding.subtitle}</div>
                <p className="text-xs text-[#d6cab6] leading-relaxed">{projectedEnding.epilogue}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded border border-white/12 bg-[#181512] p-4 space-y-2">
                  <div className="text-[11px] font-mono tracking-wider text-[#d9a441]">
                    BRANCHING DECISIONS ({Object.keys(choices).length})
                  </div>
                  {Object.keys(choices).length === 0 ? (
                    <div className="text-xs text-[#918573]">No key story decisions logged yet.</div>
                  ) : (
                    Object.entries(choices).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3 text-xs border-b border-white/6 pb-1">
                        <span className="text-[#c7baa5] capitalize">{k.replace(/_/g, ' ')}</span>
                        <span className="font-mono text-[#f2e8d5] capitalize">{v.replace(/_/g, ' ')}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded border border-white/12 bg-[#181512] p-4 space-y-2">
                  <div className="text-[11px] font-mono tracking-wider text-[#d9a441]">
                    FACTION STANDING & FLAGS
                  </div>
                  {Object.entries(gangRep).map(([faction, val]) => (
                    <div key={faction} className="flex justify-between text-xs border-b border-white/6 pb-1">
                      <span className="text-[#c7baa5] capitalize">{faction.replace(/_/g, ' ')}</span>
                      <span
                        className={`font-mono ${
                          val > 0 ? 'text-emerald-400' : val < 0 ? 'text-[#f89c94]' : 'text-[#d8ccb8]'
                        }`}
                      >
                        {val > 0 ? `+${val}` : val}
                      </span>
                    </div>
                  ))}
                  {Object.keys(storyFlags).length > 0 && (
                    <div className="pt-2 flex flex-wrap gap-1.5">
                      {Object.entries(storyFlags)
                        .filter(([, on]) => on)
                        .map(([flag]) => (
                          <span
                            key={flag}
                            className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#d9a441]/15 border border-[#d9a441]/35 text-[#f5dfb0]"
                          >
                            {flag}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
