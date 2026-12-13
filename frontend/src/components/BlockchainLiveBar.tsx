import { Pause, Play, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { CONTRACT_ADDRESS } from '../data/slaguard';
import type { RealChainOp } from '../lib/genlayer';
import { AnimatedNumber } from './AnimatedNumber';

interface BlockchainLiveBarProps {
  bradburyBlock: number;
  currentEpoch: number;
  activeValidators: number;
  totalValidators: number;
  totalStakedGen: number;
  studioLoaded:boolean;
  txsCount: number;
  agreementsCount: number;
  claimsCount: number;
  lastLatencyMs: number | null;
  rpcStatus: 'idle' | 'checking' | 'online' | 'fallback';
  realOps: RealChainOp[];
  livePolling: boolean;
  onTogglePolling: () => void;
  onSyncNow: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onCopyContract: () => void;
  themeName?: string;
  onCycleTheme?: () => void;
}

export function BlockchainLiveBar({
  bradburyBlock,
  currentEpoch,
  activeValidators,
  totalValidators,
  totalStakedGen,
  studioLoaded, txsCount,
  agreementsCount,
  claimsCount,
  lastLatencyMs,
  rpcStatus,
  realOps,
  livePolling,
  onTogglePolling,
  onSyncNow,
  soundEnabled,
  onToggleSound,
  onCopyContract,
  themeName = 'Classic',
  onCycleTheme,
}: BlockchainLiveBarProps) {
  const barSlots = 36;
  const bars = Array.from({ length: barSlots }, (_, idx) => {
    const op = realOps[barSlots - 1 - idx];
    if (op) {
      const h = Math.min(100, Math.max(24, Math.round((op.latencyMs / 1600) * 100)));
      return { height: h, isReal: true, isHead: idx === barSlots - 1, tone: op.tone };
    }
    return { height: 14, isReal: false, isHead: false, tone: 'muted' as const };
  });

  return (
    <div className="resend-live-bar shrink-0 border-t px-4 py-2 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 font-mono-tech text-[10.5px]">
        {/* Left: Real Live GenLayer Bradbury + SLAGuard Synced Counters */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <div className="flex items-center gap-1.5">
            <span className="opacity-55">BRADBURY</span>
            <span className="font-semibold">
              {bradburyBlock > 0 ? <AnimatedNumber value={bradburyBlock} prefix="#" /> : '#…'}
            </span>
          </div>

          <span className="opacity-25">|</span>

          <div className="flex items-center gap-1.5">
            <span className="opacity-55">VALIDATORS</span>
            <span className="font-semibold">
              {totalValidators > 0 ? `${activeValidators}/${totalValidators}` : '…'}
            </span>
          </div>

          <span className="hidden opacity-25 sm:inline">|</span>

          <div className="hidden items-center gap-1.5 sm:flex">
            <span className="opacity-55">STAKED</span>
            <span className="font-semibold">
              {Number.isFinite(totalStakedGen) ? (
                <AnimatedNumber value={totalStakedGen} suffix=" GEN" />
              ) : (
                '—'
              )}
            </span>
          </div>

          <span className="hidden opacity-25 md:inline">|</span>

          <div className="hidden items-center gap-1.5 md:flex">
            <span className="opacity-55">EPOCH</span>
            <span className="font-semibold">#{currentEpoch || '…'}</span>
          </div>

          <span className="hidden opacity-25 lg:inline">|</span>

          <div className="hidden items-center gap-1.5 lg:flex">
            <span className="opacity-55">SLAGUARD</span>
            <span className="font-semibold">
              {studioLoaded?`${agreementsCount} SLA · ${claimsCount} CL · ${txsCount} TX`:'—'}
            </span>
          </div>
        </div>

        {/* Right: Resend-Style Micro-Bar Timeline + Live Playhead + Controls */}
        <div className="flex items-center gap-3">
          <div
            className="hidden h-5 w-32 items-end gap-[2px] md:flex"
            title="Real completed GenLayer Bradbury & Studio RPC sync bars"
            aria-hidden="true"
          >
            {bars.map((b, i) => (
              <span
                key={i}
                style={{ height: `${b.height}%` }}
                className={`flex-1 transition-[height] duration-300 ${
                  b.isHead && b.isReal
                    ? 'bg-[var(--color-white)]'
                    : b.isReal
                      ? 'bg-[color:color-mix(in_srgb,var(--color-white)_55%,transparent)]'
                      : 'bg-[color:color-mix(in_srgb,var(--color-white)_16%,transparent)]'
                }`}
              />
            ))}
          </div>

          {onCycleTheme && (
            <button
              type="button"
              onClick={onCycleTheme}
              title="Switch Resend phosphor theme ([T])"
              className="pressable inline-flex items-center gap-1 border border-[color:color-mix(in_srgb,var(--color-white)_32%,transparent)] px-2 py-0.5 text-[10px] hover:bg-[var(--color-white)] hover:text-[var(--color-black)]"
            >
              <span>[T] {themeName}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePolling}
            title={livePolling ? 'Pause automatic network refresh' : 'Resume automatic network refresh'}
            className="pressable inline-flex items-center gap-1.5 border border-[color:color-mix(in_srgb,var(--color-white)_26%,transparent)] px-2 py-0.5 text-[10px] hover:bg-[var(--color-white)] hover:text-[var(--color-black)]"
          >
            <span
              className={`h-1.5 w-1.5 ${
                livePolling && rpcStatus === 'online'
                  ? 'bg-current animate-live-pulse'
                  : 'bg-current opacity-35'
              }`}
            />
            <span>{livePolling ? rpcStatus==='online'?'LIVE':rpcStatus==='fallback'?'PARTIAL':'SYNC' : 'PAUSED'}</span>
            {livePolling ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
          </button>

          <button
            type="button"
            aria-label="Refresh both networks" onClick={onSyncNow}
            disabled={rpcStatus === 'checking'}
            title="Sync Bradbury Testnet + SLAGuard Studio contract now"
            className="pressable inline-flex items-center gap-1 opacity-75 hover:opacity-100 disabled:opacity-35"
          >
            <RefreshCw className={`h-3 w-3 ${rpcStatus === 'checking' ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {lastLatencyMs ? `${lastLatencyMs}ms` : 'Sync'}
            </span>
          </button>

          <button
            type="button"
            aria-label={soundEnabled?"Mute interface sounds":"Enable interface sounds"} onClick={onToggleSound}
            className={`pressable inline-flex items-center gap-1 ${
              soundEnabled ? 'opacity-100' : 'opacity-55 hover:opacity-100'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
            <span className="hidden sm:inline">{soundEnabled ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={onCopyContract}
            title={`Copy contract ${CONTRACT_ADDRESS}`}
            className="hidden opacity-60 transition-opacity hover:opacity-100 xl:inline"
          >
            {CONTRACT_ADDRESS.slice(0, 8)}…{CONTRACT_ADDRESS.slice(-4)}
          </button>
        </div>
      </div>
    </div>
  );
}
