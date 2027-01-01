import { useEffect } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { DIALOGUE_TREES } from '../../data/missions';
import { getVisibleDialogueChoices } from '../../data/dialogueDb';
import { useGameStore } from '../../store/useGameStore';
import { isVoiceOverEnabled, setVoiceOverEnabled } from '../../systems/voiceHook';
import { useState } from 'react';

const MOOD_COLORS: Record<string, string> = {
  warm: 'text-[#f0c76a] border-[#d9a441]/40',
  stern: 'text-[#e59d8d] border-[#c8372d]/45',
  tense: 'text-[#f29f85] border-[#c8372d]/55',
  amused: 'text-[#a3d9a5] border-emerald-500/40',
  wary: 'text-[#d9c18c] border-[#d9a441]/35',
  neutral: 'text-[#c4b7a1] border-white/15',
};

export function DialoguePanel() {
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const activeDialogueNodeId = useGameStore((s) => s.activeDialogueNodeId);
  const relationships = useGameStore((s) => s.relationships);
  const missionStepId = useGameStore((s) => s.missionStepId);
  const completedMissions = useGameStore((s) => s.completedMissions);
  const choices = useGameStore((s) => s.choices);
  const money = useGameStore((s) => s.money);
  const wantedLevel = useGameStore((s) => s.wantedLevel);
  const timeOfDay = useGameStore((s) => s.settings.timeOfDay);
  const conversationCounts = useGameStore((s) => s.conversationCounts);
  const selectDialogueChoice = useGameStore((s) => s.selectDialogueChoice);
  const closeDialogue = useGameStore((s) => s.closeDialogue);
  const [voiceOn, setVoiceOn] = useState(() => isVoiceOverEnabled());

  const tree = activeDialogueId ? DIALOGUE_TREES[activeDialogueId] : null;
  const node = tree && activeDialogueNodeId ? tree.nodes[activeDialogueNodeId] : null;

  const visibleChoices = node
    ? getVisibleDialogueChoices(
        node.choices,
        {
          relationships,
          missionStepId,
          completedMissions,
          choices,
          money,
          wantedLevel,
          timeOfDay,
          repeatCount: activeDialogueId ? (conversationCounts[activeDialogueId] ?? 1) : 1,
        },
        tree?.relationshipKey,
      )
    : [];

  useEffect(() => {
    if (!visibleChoices.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < visibleChoices.length) {
        e.preventDefault();
        selectDialogueChoice(visibleChoices[idx].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visibleChoices, selectDialogueChoice]);

  if (!tree || !node) return null;

  const relScore = tree.relationshipKey ? (relationships[tree.relationshipKey] ?? 0) : null;
  const visitCount = activeDialogueId ? (conversationCounts[activeDialogueId] ?? 1) : 1;
  const moodCls = MOOD_COLORS[node.mood ?? 'neutral'] ?? MOOD_COLORS.neutral;

  return (
    <div role="dialog" aria-label="Conversation" className="fixed inset-x-0 bottom-0 z-30 flex justify-center p-4 sm:p-6 pointer-events-none">
      <div className="w-full max-w-3xl bg-[#14110f]/95 border border-[#d9a441]/45 rounded-md p-5 sm:p-6 pointer-events-auto shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="font-display text-2xl tracking-wide text-[#f2e8d5] leading-none">
                {node.speaker}
              </div>
              {node.mood && node.mood !== 'neutral' && (
                <span className={`text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border ${moodCls}`}>
                  {node.mood}
                </span>
              )}
              {visitCount > 1 && (
                <span className="text-[10px] font-mono text-[#a39682]">
                  Visit #{visitCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-xs text-[#d9a441] tracking-wide">{node.role}</span>
              {relScore !== null && (
                <span className="text-[11px] font-mono text-[#bfb39d]">
                  Trust:{' '}
                  <span className={relScore > 0 ? 'text-emerald-300' : relScore < 0 ? 'text-[#e5887c]' : 'text-[#e8decb]'}>
                    {relScore > 0 ? `+${relScore}` : relScore}
                  </span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !voiceOn;
                setVoiceOverEnabled(next);
                setVoiceOn(next);
              }}
              title={voiceOn ? 'Disable optional voice narration' : 'Enable optional voice narration'}
              className={`h-8 w-8 flex items-center justify-center rounded border transition-colors cursor-pointer ${
                voiceOn
                  ? 'border-[#d9a441] text-[#d9a441]'
                  : 'border-white/15 text-[#bfb39d] hover:text-white'
              }`}
            >
              {voiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={closeDialogue}
              aria-label="Close dialogue"
              className="h-8 w-8 flex items-center justify-center rounded border border-white/15 text-[#bfb39d] hover:text-white hover:border-white/40 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-[15px] text-[#ebe1cd] leading-relaxed mb-5">{node.text}</p>

        {visibleChoices.length > 0 && (
          <div className="flex flex-col gap-2">
            {visibleChoices.map((choice, idx) => (
              <button
                key={choice.id}
                type="button"
                onClick={() => selectDialogueChoice(choice.id)}
                className="group w-full text-left flex items-center justify-between gap-4 px-4 py-3 rounded border border-white/12 bg-[#1f1a17] hover:border-[#d9a441] hover:bg-[#2a231e] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-[#d9a441] w-5 shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="text-sm font-medium text-[#f2e8d5]">{choice.label}</span>
                </div>
                {choice.sublabel && (
                  <span className="text-xs font-mono text-[#c4b7a1] shrink-0 whitespace-nowrap">
                    {choice.sublabel}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
