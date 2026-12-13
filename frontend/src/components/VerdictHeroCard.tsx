import { AnimatePresence, motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import type { IncidentClaim } from '../data/slaguard';

export type PayoutPreviewMode = 'live' | 'minor' | 'major' | 'critical' | 'exempt';

interface VerdictHeroCardProps {
  mode: PayoutPreviewMode;
  onSelectMode: (mode: PayoutPreviewMode) => void;
  latestClaim: IncidentClaim;
  agreeCount: number;
  totalVotes: number;
  budget: number;
}

const MODE_BUTTONS: Array<{ id: PayoutPreviewMode; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: 'minor', label: '10%' },
  { id: 'major', label: '25%' },
  { id: 'critical', label: '50%' },
];

export function VerdictHeroCard({
  mode,
  onSelectMode,
  latestClaim,
  agreeCount,
  totalVotes,
  budget,
}: VerdictHeroCardProps) {
  const isLive = mode === 'live';

  let verdictTag: string = latestClaim.verdict;
  let bpsBadge = `${latestClaim.payout_bps.toLocaleString('en-US')} bps`;
  let prefix = `Claim #${latestClaim.claim_id} settled at`;
  let suffix = totalVotes > 0
    ? `— ${agreeCount}/${totalVotes} agree · ${latestClaim.provider_name} on-chain.`
    : `· Vote record unavailable.`;
  let payoutBlocks = latestClaim.credit_awarded / budget * 10;

  if (mode === 'minor') {
    verdictTag = 'MINOR · SIM';
    bpsBadge = '1,000 bps';
    prefix = 'MINOR breach releases';
    suffix = `(${Math.floor(budget * 0.1).toLocaleString('en-US')} cr · 10%) for localized unscheduled SLA degradation.`;
    payoutBlocks = 1;
  } else if (mode === 'major') {
    verdictTag = 'MAJOR · SIM';
    bpsBadge = '2,500 bps';
    prefix = 'MAJOR breach releases';
    suffix = `(${Math.floor(budget * 0.25).toLocaleString('en-US')} cr · 25%) for multi-component unscheduled outage.`;
    payoutBlocks = 2.5;
  } else if (mode === 'critical') {
    verdictTag = 'CRITICAL · SIM';
    bpsBadge = '5,000 bps';
    prefix = 'CRITICAL breach releases';
    suffix = `(${Math.floor(budget * 0.5).toLocaleString('en-US')} cr · 50% cap) for total core service outage.`;
    payoutBlocks = 5;
  } else if (mode === 'exempt') {
    verdictTag = 'EXEMPT · SIM';
    bpsBadge = '0 bps';
    prefix = 'Planned maintenance settles at';
    suffix = '— exempted by natural-language SLA clause; 100% budget stays protected.';
    payoutBlocks = 0;
  }

  return (
    <div className="verdict-hero-card flex flex-col justify-between p-4 text-white">
      {/* Top Row — clean spacing with zero overlapping dots */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
          <Sparkles className="h-3 w-3" />
          <span>{isLive ? `Studio Claim #${latestClaim.claim_id}` : 'Rule Simulator'}</span>
        </span>
        <span className="font-mono-tech text-[10px] font-semibold tracking-wide text-white/90">
          {verdictTag}
        </span>
      </div>

      {/* Truthful Verdict Copy */}
      <div className="relative z-10 my-2.5 min-h-[64px]">
        <AnimatePresence mode="wait">
          <motion.p
            key={`${mode}-${latestClaim.claim_id}-${agreeCount}-${budget}`}
            initial={{ opacity: 0, y: 4, filter: 'blur(2px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -3, filter: 'blur(2px)' }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="m-0 text-[14px] font-normal leading-[1.38] tracking-[-0.015em] text-white/95"
          >
            {prefix}{' '}
            <span className="mx-0.5 inline-flex items-center rounded-full bg-white px-2 py-0.5 font-mono-tech text-[11.5px] font-semibold text-[#120F24]">
              {bpsBadge}
            </span>{' '}
            {suffix}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Mode Switcher + Meaningful 10-Block Pool Remaining Bar */}
      <div className="relative z-10 space-y-2">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/22 p-1 backdrop-blur-sm">
          {MODE_BUTTONS.map((btn) => {
            const active = mode === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onSelectMode(btn.id)}
                className={`pressable whitespace-nowrap rounded-lg px-1 py-1 text-[10.5px] font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-white text-[#120F24] shadow-sm'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* 10 blocks = 100% credit pool (bright white = remaining intact, dim = paid out) */}
        <div
          className="grid grid-cols-10 gap-1"
          title={`${(payoutBlocks * 10).toFixed(2)}% of budget for this claim or preview`}
        >
          {Array.from({ length: 10 }).map((_, idx) => {
            const intact = Math.min(1, Math.max(0,10 - payoutBlocks - idx));
            return (
              <motion.span
                key={idx}
                animate={{ opacity: 0.25+0.7*intact }}
                transition={{ duration: 0.18 }}
                className="h-2 rounded-[3px] bg-white"
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
