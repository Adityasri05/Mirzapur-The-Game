import { AlertTriangle, ArrowRight, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import { MISSIONS } from '../../data/missions';
import { CAMPAIGN_ENDINGS } from '../../systems/missionEngine';
import { DISTRICTS } from '../../world/worldConfig';
import { useGameStore } from '../../store/useGameStore';

export function MissionBriefing() {
  const phase = useGameStore((s) => s.phase);
  const activeMissionId = useGameStore((s) => s.activeMissionId);
  const choices = useGameStore((s) => s.choices);
  const money = useGameStore((s) => s.money);
  const endingId = useGameStore((s) => s.endingId);
  const failedReason = useGameStore((s) => s.failedReason);
  const setPhase = useGameStore((s) => s.setPhase);
  const startMission = useGameStore((s) => s.startMission);
  const abandonMission = useGameStore((s) => s.abandonMission);
  const returnToTitle = useGameStore((s) => s.returnToTitle);

  const mission = MISSIONS[activeMissionId];
  if (!mission) return null;

  const districtLabel =
    DISTRICTS.find((d) => d.id === mission.districtId)?.shortLabel ?? 'Mirzapur';
  const firstStepTitle = mission.steps[0]?.title ?? 'Check Active Objective';

  if (phase === 'briefing') {
    return (
      <div role="dialog" aria-label="Mission" className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-6">
        <div className="w-full max-w-lg bg-[#161311]/96 border border-[#d9a441]/50 rounded-md p-6 sm:p-7 space-y-5">
          <div>
            <div className="text-xs font-mono tracking-[0.2em] text-[#d9a441] mb-1.5">
              {mission.act ? `ACT ${mission.act} · ` : ''}
              {mission.category.toUpperCase()} MISSION · {districtLabel.toUpperCase()}
            </div>
            <h2 className="font-display text-4xl font-semibold tracking-wide text-[#f2e8d5]">
              {mission.title}
            </h2>
          </div>

          <p className="text-sm text-[#e0d5c1] leading-relaxed">{mission.summary}</p>

          <div className="border-t border-white/10 pt-4 space-y-2 text-xs text-[#c7baa5]">
            <div className="flex justify-between">
              <span>Completion Reward</span>
              <span className="font-mono text-[#d9a441]">
                ₹{mission.rewardMoney.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span>First Objective</span>
              <span className="text-[#f2e8d5]">{firstStepTitle}</span>
            </div>
            {mission.rewardNote && (
              <div className="flex justify-between gap-4">
                <span>Unlocks</span>
                <span className="text-right text-[#d8ccb8]">{mission.rewardNote}</span>
              </div>
            )}
          </div>

          {mission.disclaimer && (
            <p className="text-[11px] text-[#9e927f]">{mission.disclaimer}</p>
          )}

          <button
            type="button"
            onClick={() => setPhase('playing')}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-5 bg-[#c8372d] hover:bg-[#b52f26] text-white font-semibold tracking-wide text-sm rounded transition-colors cursor-pointer"
          >
            Start Mission
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'missionFailed') {
    return (
      <div role="dialog" aria-label="Mission" className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 p-6">
        <div className="w-full max-w-lg bg-[#181211]/96 border border-[#c8372d]/65 rounded-md p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-8 h-8 text-[#e05347] shrink-0" />
            <div>
              <div className="text-xs font-mono tracking-[0.2em] text-[#e05347]">
                MISSION FAILED
              </div>
              <h2 className="font-display text-3xl font-semibold tracking-wide text-[#f2e8d5]">
                {mission.title}
              </h2>
            </div>
          </div>

          <p className="text-sm text-[#f2d0cc] leading-relaxed">
            {failedReason ?? mission.failureNote ?? 'Return to the checkpoint to try again.'}
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => startMission(mission.id, false)}
              className="flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-[#c8372d] hover:bg-[#b52f26] text-white font-semibold text-sm rounded transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retry Mission
            </button>
            <button
              type="button"
              onClick={abandonMission}
              className="flex-1 py-3 px-4 border border-white/15 bg-[#201c18] hover:bg-[#2a241f] text-[#f2e8d5] font-medium text-sm rounded transition-colors cursor-pointer"
            >
              Return to Free Roam
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'missionComplete') {
    const choiceEntries = Object.entries(choices);
    const ending = mission.isEndingMission && endingId ? CAMPAIGN_ENDINGS[endingId] : null;
    return (
      <div role="dialog" aria-label="Mission" className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 p-6">
        <div
          className="w-full max-w-lg bg-[#161311]/96 border rounded-md p-6 sm:p-7 space-y-5"
          style={{ borderColor: ending ? `${ending.accentColor}99` : 'rgba(217,164,65,0.6)' }}
        >
          <div className="flex items-center gap-3">
            {ending ? (
              <Sparkles className="w-8 h-8 shrink-0" style={{ color: ending.accentColor }} />
            ) : (
              <CheckCircle2 className="w-8 h-8 text-[#d9a441] shrink-0" />
            )}
            <div>
              <div
                className="text-xs font-mono tracking-[0.2em]"
                style={{ color: ending ? ending.accentColor : '#d9a441' }}
              >
                {ending ? ending.subtitle.toUpperCase() : 'MISSION COMPLETE'}
              </div>
              <h2 className="font-display text-3xl font-semibold tracking-wide text-[#f2e8d5]">
                {ending ? ending.title : mission.title}
              </h2>
            </div>
          </div>

          {ending && (
            <p className="text-sm text-[#e6dcc8] leading-relaxed border-l-2 pl-3" style={{ borderColor: ending.accentColor }}>
              {ending.epilogue}
            </p>
          )}

          <div className="border-y border-white/10 py-4 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-[#c7baa5]">Mission Reward</span>
              <span className="font-mono text-[#d9a441] font-semibold">
                +₹{mission.rewardMoney.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#c7baa5]">Current Cash</span>
              <span className="font-mono text-[#f2e8d5]">₹{money.toLocaleString('en-IN')}</span>
            </div>
            {mission.unlocksActivity && (
              <div className="flex justify-between text-xs">
                <span className="text-[#c7baa5]">Activity Unlocked</span>
                <span className="font-mono text-[#5ec2b7] capitalize">
                  {mission.unlocksActivity.replace(/_/g, ' ')}
                </span>
              </div>
            )}
            {choiceEntries.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs">
                <div className="text-[#b8ab95]">Decisions Recorded</div>
                {choiceEntries.slice(-5).map(([k, v]) => (
                  <div key={k} className="flex justify-between text-[#e6dcc8]">
                    <span className="capitalize">{k.replace(/_/g, ' ')}</span>
                    <span className="font-mono text-[#d9a441] capitalize">{v.replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => setPhase('playing')}
              className="flex-1 py-3 px-4 bg-[#c8372d] hover:bg-[#b52f26] text-white font-semibold text-sm rounded transition-colors cursor-pointer"
            >
              Continue Free Roam
            </button>
            <button
              type="button"
              onClick={returnToTitle}
              className="flex-1 py-3 px-4 border border-white/15 bg-[#201c18] hover:bg-[#2a241f] text-[#f2e8d5] font-medium text-sm rounded transition-colors cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
