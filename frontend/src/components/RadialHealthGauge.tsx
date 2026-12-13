import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { AnimatedNumber } from './AnimatedNumber';

interface RadialHealthGaugeProps {
  scorePct: number;
  subtitle: string;
  verdict: string;
  txRef: string;
  isLive: boolean;
  onInspectProof: () => void;
}

const TOTAL_TICKS = 16;

export function RadialHealthGauge({
  scorePct,
  subtitle,
  verdict,
  txRef,
  isLive,
  onInspectProof,
}: RadialHealthGaugeProps) {
  const activeTicks = Math.round((Math.max(0, Math.min(100, scorePct)) / 100) * TOTAL_TICKS);
  const startAngle = -100;
  const endAngle = 100;
  const step = (endAngle - startAngle) / (TOTAL_TICKS - 1);

  return (
    <div className="bento-card flex flex-col justify-between p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-medium tracking-[-0.01em] text-zinc-100">
            Claims without breach
          </h3>
          <p className="m-0 font-mono-tech text-[10px] text-zinc-500">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={onInspectProof}
          title="Inspect live on-chain proof"
          aria-label="Inspect live on-chain proof"
          className="circle-action !h-7 !w-7"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="relative mx-auto flex w-full max-w-[215px] flex-col items-center justify-center">
        <svg
          viewBox="0 0 240 132"
          className="h-[118px] w-full overflow-visible"
          role="img"
          aria-label={`On-chain provider reliability ${scorePct}%`}
        >
          <defs>
            <linearGradient id="violetTickGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B8A1FF" />
              <stop offset="100%" stopColor="#7C4DFF" />
            </linearGradient>
            <linearGradient id="coralTickGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF7A59" />
              <stop offset="100%" stopColor="#E63E1A" />
            </linearGradient>
          </defs>

          <g transform="translate(120, 112)">
            {Array.from({ length: TOTAL_TICKS }).map((_, idx) => {
              const deg = startAngle + idx * step;
              const isActive = idx < activeTicks;
              const isDanger = scorePct < 60;
              return (
                <g key={idx} transform={`rotate(${deg}) translate(0, -78)`}>
                  <motion.rect
                    x={-5.5}
                    y={-12}
                    width={11}
                    height={25}
                    rx={4}
                    initial={false}
                    animate={{ opacity: isActive ? 1 : 0.22 }}
                    transition={{ duration: 0.22, delay: idx * 0.015 }}
                    fill={
                      isActive
                        ? isDanger
                          ? 'url(#coralTickGrad)'
                          : 'url(#violetTickGrad)'
                        : '#3A3B47'
                    }
                  />
                </g>
              );
            })}
          </g>
        </svg>

        <div className="pointer-events-none absolute bottom-1 flex flex-col items-center text-center">
          <div className="text-[28px] font-normal leading-none tracking-[-0.04em] text-white">
            <AnimatedNumber value={scorePct} decimals={2} suffix="%" />
          </div>
          <div className="mt-0.5 font-mono-tech text-[9.5px] text-zinc-400">
            {verdict}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2 font-mono-tech text-[10px] text-zinc-400">
        <span className="truncate whitespace-nowrap">Tx: {txRef}</span>
        <span className={`shrink-0 whitespace-nowrap ${isLive ? 'text-[#8BE832]' : 'text-[#C4B5FD]'}`}>
          {isLive ? 'get_overview()' : 'tier preview'}
        </span>
      </div>
    </div>
  );
}
