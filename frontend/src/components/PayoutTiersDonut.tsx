import { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { AnimatedNumber } from './AnimatedNumber';
import type { PayoutPreviewMode } from './VerdictHeroCard';

interface PayoutTiersDonutProps {
  mode: PayoutPreviewMode;
  onSelectMode: (mode: PayoutPreviewMode) => void;
  budget: number;
  onBudgetChange: (budget: number) => void;
  liveCredit:number;
  livePayoutBps: number;
}

const BUDGET_PRESETS = [5000, 10000, 25000, 100000];

const TIER_ROWS: Array<{
  mode: PayoutPreviewMode;
  label: string;
  pct: number;
  bps: number;
  dotClass: string;
}> = [
  { mode: 'critical', label: 'CRITICAL', pct: 50, bps: 5000, dotClass: 'bg-[#A78BFA]' },
  { mode: 'major', label: 'MAJOR', pct: 25, bps: 2500, dotClass: 'bg-[#8B5CF6]' },
  { mode: 'minor', label: 'MINOR', pct: 10, bps: 1000, dotClass: 'bg-[#6D3BFF]' },
  { mode: 'live', label: 'CLAIM', pct: 0, bps: 0, dotClass: 'bg-[#8BE832]' },
];

export function PayoutTiersDonut({
  mode,
  onSelectMode,
  budget,
  onBudgetChange,
  livePayoutBps,liveCredit,
}: PayoutTiersDonutProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const activeBps =
    mode === 'critical'
      ? 5000
      : mode === 'major'
        ? 2500
        : mode === 'minor'
          ? 1000
          : mode === 'exempt'
            ? 0
            : livePayoutBps;

  const payoutShare = Math.min(1, Math.max(0, mode==="live"?liveCredit/budget:activeBps / 10000));
  const computedCredit = mode==="live"?liveCredit:Math.floor((budget * activeBps) / 10000);

  const size = 108;
  const cx = size / 2;
  const cy = size / 2;
  const r = 40;
  const circ = 2 * Math.PI * r;

  const payoutArcLen = payoutShare > 0 ? Math.max(8, payoutShare * circ - 5) : 0;
  const remainingArcLen = payoutShare > 0 ? Math.max(8, (1 - payoutShare) * circ - 5) : circ;

  return (
    <div className="bento-card flex flex-col justify-between p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13.5px] font-medium tracking-[-0.01em] text-zinc-100">
          {mode==='live'?'Awarded credits':'Simulation · full budget'}
        </h3>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="pressable inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#16171E] px-2.5 py-0.5 font-mono-tech text-[10.5px] text-zinc-200 hover:border-white/[0.2]"
          >
            <span>{budget.toLocaleString('en-US')} cr</span>
            <ChevronDown className="h-3 w-3 text-zinc-400" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-7 z-30 w-32 rounded-xl border border-white/[0.12] bg-[#13141B] p-1 shadow-2xl">
              {BUDGET_PRESETS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    onBudgetChange(val);
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1 font-mono-tech text-[11px] transition-colors ${
                    budget === val
                      ? 'bg-white font-semibold text-[#0B0B0F]'
                      : 'text-zinc-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <span>{val.toLocaleString('en-US')} cr</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* True Proportional Donut: Exact payout % in violet vs remaining protected budget in diagonal hatch */}
      <div className="my-2.5 grid grid-cols-[108px_minmax(0,1fr)] items-center gap-3">
        <div className="relative flex h-[108px] w-[108px] items-center justify-center">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90"
            role="img"
            aria-label={`Payout ${activeBps / 100}% (${computedCredit} credits) of ${budget} credit budget`}
          >
            <defs>
              <pattern
                id="donutHatch"
                width="5"
                height="5"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="5" height="5" fill="#1A1B23" />
                <line x1="0" y1="0" x2="0" y2="5" stroke="rgba(255,255,255,0.22)" strokeWidth="1.8" />
              </pattern>
            </defs>

            {/* Remaining Protected Budget Ring (Diagonal Hatch) */}
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke="url(#donutHatch)"
              strokeWidth={12}
              strokeDasharray={`${remainingArcLen} ${circ - remainingArcLen}`}
              strokeDashoffset={payoutShare > 0 ? -(payoutShare * circ) : 0}
            />

            {/* Active Payout Share Arc (Exact mathematical proportion: 10% / 25% / 50%!) */}
            {payoutShare > 0 ? (
              <motion.circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={mode === 'critical' ? '#A78BFA' : mode === 'major' ? '#8B5CF6' : '#6D3BFF'}
                strokeWidth={13}
                initial={false}
                animate={{
                  strokeDasharray: `${payoutArcLen} ${circ - payoutArcLen}`,
                }}
                transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
              />
            ) : (
              /* 0% payout = subtle lime protected ring */
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="#8BE832"
                strokeOpacity="0.45"
                strokeWidth={2}
              />
            )}
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[16px] font-medium tracking-[-0.03em] text-white">
              <AnimatedNumber value={computedCredit} />
            </span>
            <span className="font-mono-tech text-[9px] text-zinc-400">
              {activeBps} bps
            </span>
          </div>
        </div>

        {/* Clickable Tier Rows synced 1:1 with Verdict Card */}
        <div className="min-w-0 space-y-1">
          {TIER_ROWS.map((row) => {
            const isSelected =
              row.mode === mode;
            const cr = Math.floor((budget * row.bps) / 10000);
            return (
              <button
                key={row.mode}
                type="button"
                onClick={() => onSelectMode(row.mode)}
                className={`pressable flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[11px] transition-colors ${
                  isSelected
                    ? 'bg-white/[0.1] font-medium text-white'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${row.dotClass}`} />
                <span className="shrink-0 whitespace-nowrap">{row.label}</span>
                <span className="mx-0.5 min-w-[6px] flex-1 border-b border-dashed border-white/[0.12]" />
                <span className="shrink-0 whitespace-nowrap font-mono-tech text-[10.5px] text-zinc-200">
                  {row.mode==='live'?`${livePayoutBps/100}% · ${liveCredit.toLocaleString('en-US')}`:row.pct > 0 ? `${row.pct}% · ${cr.toLocaleString('en-US')}` : '0% · 0'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-white/[0.06] pt-2 font-mono-tech text-[10px] text-zinc-400">
        {mode==='live'?'Contract · credit_awarded':`Preview · ${budget.toLocaleString('en-US')} × ${activeBps} // 10000`}
        <span className="text-zinc-100">{computedCredit.toLocaleString('en-US')} cr</span>
      </div>
    </div>
  );
}
