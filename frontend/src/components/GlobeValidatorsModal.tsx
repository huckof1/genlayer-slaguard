import {AnimatedNumber} from './AnimatedNumber'
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink } from 'lucide-react';
import { BRADBURY_EXPLORER, type BradburyValidator, type Votes } from '../lib/bradbury';
import { ValidatorGlobe } from './ValidatorGlobe';

interface GlobeValidatorsModalProps {
  votes?: Votes;
  voteError: boolean;
  open: boolean;
  status: string;
  onClose: () => void;
  bradburyValidators: BradburyValidator[];
  bradburyBlock: number;
  currentEpoch: number;
  activeCount: number;
  quarantinedCount: number;
  inactiveCount: number;
  totalStakedGen: number;
  isSyncing: boolean;
  onCometSound?: () => void;
  tinted?: boolean;
  latestOpUid?: string | null;
  studioBlock?: number | null;
}

type FilterMode = 'all' | 'active' | 'quarantined';
const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export function GlobeValidatorsModal({
  open,
  status,
  onClose,
  bradburyValidators,
  bradburyBlock,
  currentEpoch,
  activeCount,
  quarantinedCount,
  inactiveCount,
  totalStakedGen,
  isSyncing,
  votes,
  voteError,
  onCometSound,
  tinted = false,
  latestOpUid = null,
  studioBlock = null,
}: GlobeValidatorsModalProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [focusedAddr, setFocusedAddr] = useState<string | null>(null);
  const [maxLabels, setMaxLabels] = useState<20 | "all">(20);
  const [pingTrigger, setPingTrigger] = useState<number>(0);
  const [pingsFired, setPingsFired] = useState<number>(0);

  const selected = bradburyValidators.find((v) => v.address === focusedAddr) ?? null;
  const events =
    votes?.events.filter((e) => !selected || e.address === selected.address.toLowerCase()) ?? [];

  useEffect(() => {
    if (!open) {
      setFocusedAddr(null);
      setFilter('all');
      setPingsFired(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        setPingTrigger((n) => n + 1);
        setPingsFired((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = bradburyValidators.filter((v) => {
    if (filter === 'active') return v.status === 'active';
    if (filter === 'quarantined') return v.status === 'quarantined' || v.status === 'inactive';
    return true;
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="GenLayer Bradbury Testnet Fullscreen 3D Validator Globe"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents:'none' }}
          transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
          className="resend-fs-modal fixed inset-0 z-50 flex flex-col overflow-hidden"
        >
          {/* Exact Resend BFCM Minimal Top Utility Bar */}
          <div className="resend-fs-top">
            <div className="min-w-0">
              <div className="resend-fs-title">
                BRADBURY · VALIDATOR ACTIVITY
              </div>
              <div className="resend-fs-sub">
                {status} · Locations unknown · Simulated routes
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMaxLabels(20)}
                className={`resend-fs-btn ${maxLabels === 20 ? 'active' : ''}`}
              >
                Top 20 Labels
              </button>
              <button
                type="button"
                onClick={() => setMaxLabels("all")}
                className={`resend-fs-btn ${maxLabels === 'all' ? 'active' : ''}`}
              >
                All labels
              </button>
              <button
                type="button"
                onClick={() => {
                  setPingTrigger((n) => n + 1);
                  setPingsFired((n) => n + 1);
                }}
                className="resend-fs-btn"
              >
                [Space] Visual ping
              </button>
              <button
                type="button"
                onClick={onClose}
                className="resend-fs-btn active"
              >
                Esc · Dock Back
              </button>
            </div>
          </div>

          {/* Main Stage: Giant Unobstructed Center Globe + Left Vote Feed + Right 49-Validator Roster */}
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0">
              <ValidatorGlobe
                bradburyValidators={bradburyValidators}
                bradburyBlock={bradburyBlock}
                totalStakedGen={totalStakedGen}
                activeCount={activeCount}
                quarantinedCount={quarantinedCount}
                activePulse={isSyncing}
                isBreachPreview={false}
                expanded
                votes={votes}
                voteError={voteError}
                focusedAddress={selected?.address ?? null}
                maxLabels={maxLabels==='all'?bradburyValidators.length:maxLabels}
                pingTrigger={pingTrigger}
                onCometSound={onCometSound}
                onPingArc={() => setPingsFired((n) => n + 1)}
                tinted={tinted}
                latestOpUid={latestOpUid}
                studioBlock={studioBlock}
              />
            </div>

            <div className="globe-controls-note">Drag to spin · Shift + drag to roll · Click for a visual ping</div>
            {/* Left Minimal Resend-Style Bradbury Vote Log Scope */}
            <aside className="resend-fs-panel resend-fs-left hidden lg:flex">
              <div className="resend-fs-panel-head">
                <span className="truncate font-semibold">
                  {selected ? selected.moniker : 'VOTE LOG'}
                </span>
                {selected ? (
                  <button
                    type="button"
                    onClick={() => setFocusedAddr(null)}
                    className="underline hover:opacity-80"
                  >
                    All ×
                  </button>
                ) : (
                  <span className="opacity-60">
                    {votes ? `#${votes.from}–#${votes.height}` : 'SYNCING'}
                  </span>
                )}
              </div>

              {selected && (
                <div className="border-b border-[color:color-mix(in_srgb,var(--color-white)_16%,transparent)] px-2.5 py-2 text-[10px]">
                  <div className="break-all opacity-75">{selected.address}</div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="uppercase">{selected.status}</span>
                    <span className="font-semibold">
                      {Number.isFinite(selected.totalStakeGen)
                        ? `${Math.round(selected.totalStakeGen).toLocaleString('en-US')} GEN`
                        : 'Stake loading…'}
                    </span>
                  </div>
                </div>
              )}

              <div className="border-b border-[color:color-mix(in_srgb,var(--color-white)_14%,transparent)] px-2.5 py-1.5 text-[10px] opacity-75">
                {voteError
                  ? 'RPC vote logs temporarily unavailable'
                  : votes
                    ? `${events.filter((e) => e.action === 'Commit').length} Commit · ${events.filter((e) => e.action === 'Reveal').length} Reveal`
                    : 'Reading consensusMainContract logs…'}
              </div>

              <div className="flex-1 overflow-y-auto">
                {events.length === 0 ? (
                  <div className="px-2.5 py-4 text-[10.5px] opacity-55">
                    {voteError?'Vote history unavailable.':!votes?'Reading vote history…':'No votes in this 64-block window for this filter.'}
                  </div>
                ) : (
                  events.map((e) => {
                    const node = bradburyValidators.find(
                      (n) => n.address.toLowerCase() === e.address
                    );
                    return (
                      <div key={e.key} className="resend-fs-log-row" data-event="">
                        <button
                          type="button"
                          disabled={!node}
                          onClick={() => node && setFocusedAddr(node.address)}
                          className="truncate text-left hover:underline disabled:opacity-60"
                          title={e.address}
                        >
                          {selected
                            ? `#${e.block}`
                            : node?.moniker ?? `${e.address.slice(0, 8)}…`}
                        </button>
                        <a
                          target="_blank"
                          rel="noreferrer"
                          href={`${BRADBURY_EXPLORER}/tx/${e.hash}`}
                          className="inline-flex shrink-0 items-center gap-0.5 opacity-80 hover:opacity-100 hover:underline"
                          title={e.hash}
                        >
                          <span>{e.action}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right Resend-Style Clickable 49-Validator Roster */}
            <aside className="resend-fs-panel resend-fs-right hidden md:flex">
              <div className="resend-fs-panel-head">
                <span>VALIDATORS ({filtered.length})</span>
                <div className="flex items-center gap-1.5 text-[9.5px]">
                  {(['all', 'active', 'quarantined'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {setFilter(m);setFocusedAddr(null)}}
                      className={`px-1 uppercase ${
                        filter === m
                          ? 'bg-[var(--color-white)] text-[var(--color-black)] font-semibold'
                          : 'opacity-55 hover:opacity-100'
                      }`}
                    >
                      {m === 'all' ? 'ALL' : m === 'active' ? 'ACT' : 'OTHER'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto">
                {filtered.map((v) => {
                  const isSel = focusedAddr?.toLowerCase() === v.address.toLowerCase();
                  const hasVote = votes?.events.some(
                    (e) => e.address === v.address.toLowerCase()
                  );
                  return (
                    <button
                      key={v.address}
                      type="button"
                      onClick={() => setFocusedAddr(isSel ? null : v.address)}
                      className={`resend-roster-row ${isSel ? 'selected' : ''}`}
                      title={`${v.moniker} · ${v.address}`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <span className={`resend-sq ${v.status}`} />
                        <span className="truncate">{v.moniker}</span>
                        {hasVote && (
                          <span className="text-[9px] opacity-65" title="Voted in recent blocks">
                            ●
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 opacity-80">
                        {Number.isFinite(v.totalStakeGen)
                          ? `${COMPACT.format(Math.round(v.totalStakeGen))} GEN`
                          : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-[color:color-mix(in_srgb,var(--color-white)_16%,transparent)] px-2.5 py-1.5 text-[9.5px] opacity-70">
                <span>◯ Recent vote · Click to focus</span>
                <a
                  href={BRADBURY_EXPLORER}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <span>Explorer</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            </aside>
          </div>

          {/* Exact Resend BFCM Bottom Live Synced Telemetry Strip */}
          <div className="resend-fs-bottom">
            <div>
              <div className="resend-fs-k">Bradbury Block (Chain 4221)</div>
              <div className="resend-fs-v">
                {bradburyBlock>0?<AnimatedNumber value={bradburyBlock} prefix="#"/>:"—"}
              </div>
            </div>
            <div>
              <div className="resend-fs-k">Active / total</div>
              <div className="resend-fs-v">
                {bradburyValidators.length > 0
                  ? `${activeCount} / ${bradburyValidators.length}`
                  : '—'}
                <span className="ml-2 text-[10px] font-normal opacity-60">
                  {quarantinedCount} qrn · {inactiveCount} inact
                </span>
              </div>
            </div>
            <div>
              <div className="resend-fs-k">Total Staked GEN</div>
              <div className="resend-fs-v">
                {Number.isFinite(totalStakedGen)
                  ? `${(totalStakedGen / 1_000_000).toFixed(2)}M GEN`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="resend-fs-k">Current Epoch</div>
              <div className="resend-fs-v">Epoch #{currentEpoch || '—'}</div>
            </div>
            <div>
              <div className="resend-fs-k">Visual pings</div>
              <div className="resend-fs-v">
                {pingsFired} {pingsFired === 1 ? 'arc' : 'arcs'}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
