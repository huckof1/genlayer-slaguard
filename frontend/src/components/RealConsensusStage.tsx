import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2, Cpu, FileCheck2 } from 'lucide-react';
import type { RealConsensusVote, RealContractTx } from '../lib/genlayer';
import type { BradburyValidator } from '../lib/bradbury';
import { STUDIO_EXPLORER_URL, type IncidentClaim } from '../data/slaguard';

interface RealConsensusStageProps {
  latestVotes: RealConsensusVote[];
  contractTxs: RealContractTx[];
  bradburyValidators: BradburyValidator[];
  latestClaim: IncidentClaim;
  isSyncing: boolean;
  onInspectClaim: (claim: IncidentClaim) => void;
}

type SubTab = 'votes' | 'txs' | 'bradbury';

export function RealConsensusStage({
  latestVotes,
  contractTxs,
  bradburyValidators,
  latestClaim,
  isSyncing,
  onInspectClaim,
}: RealConsensusStageProps) {
  const [subTab, setSubTab] = useState<SubTab>('votes');

  return (
    <div className="bento-card flex h-full flex-col justify-between overflow-hidden p-4">
      {/* Header + Real-Data Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-medium text-white">
            On-Chain Consensus Proof
          </span>
          <span className="rounded-full bg-[#8BE832]/12 px-2 py-0.5 font-mono-tech text-[9.5px] text-[#8BE832]">
            {subTab==='bradbury'?'BRADBURY · SEPARATE NETWORK':'STUDIO SNAPSHOT'}
          </span>
        </div>

        <div className="inline-flex rounded-full border border-white/[0.08] bg-[#0B0C10] p-0.5 font-mono-tech text-[10px]">
          <button
            type="button"
            onClick={() => setSubTab('votes')}
            className={`pressable rounded-full px-2.5 py-1 transition-colors ${
              subTab === 'votes' ? 'bg-white font-semibold text-[#0B0B0F]' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Votes ({latestVotes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('txs')}
            className={`pressable rounded-full px-2.5 py-1 transition-colors ${
              subTab === 'txs' ? 'bg-white font-semibold text-[#0B0B0F]' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Txs ({contractTxs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bradbury')}
            className={`pressable rounded-full px-2.5 py-1 transition-colors ${
              subTab === 'bradbury' ? 'bg-white font-semibold text-[#0B0B0F]' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Bradbury ({bradburyValidators.length})
          </button>
        </div>
      </div>

      {/* Sub-Tab Content */}
      <div className="my-3 flex-1 overflow-y-auto pr-1">
        {subTab === 'votes' && (
          <div className="space-y-2">
            {latestVotes.length === 0 ? (
              <div className="py-8 text-center font-mono-tech text-[11px] text-zinc-500">
                No linked vote record for this claim.
              </div>
            ) : (
              latestVotes.map((v, idx) => {
                const isAgree = v.vote === 'agree';
                const speed = isSyncing ? 2.5 : 8 + idx * 1.4;
                const dotColor = isAgree ? '#8BE832' : '#A78BFA';

                return (
                  <motion.div
                    key={v.address}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.03 }}
                    className="flex items-center justify-between gap-2.5 rounded-[12px] border border-white/[0.07] bg-[#0B0C11] px-3 py-2 hover:border-white/[0.15]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
                        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
                          <g transform={`rotate(${idx % 2 === 0 ? -26 : 26} 20 20)`}>
                            <ellipse
                              cx="20"
                              cy="20"
                              rx="15"
                              ry="6.5"
                              fill="none"
                              stroke="rgba(255,255,255,0.22)"
                              strokeWidth="1"
                            />
                          </g>
                          <rect x="17.5" y="17.5" width="5" height="5" rx="1" fill={dotColor} />
                        </svg>
                        <div
                          className="animate-orbit-cw pointer-events-none absolute inset-0"
                          style={{ '--orbit-duration': `${speed}s` } as React.CSSProperties}
                        >
                          <span className="absolute left-1/2 top-[2px] h-[3.5px] w-[3.5px] -translate-x-1/2 rounded-[1px] bg-white" />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono-tech text-[11px]">
                          <span className="font-medium text-zinc-100">
                            {v.address.slice(0, 8)}…{v.address.slice(-4)}
                          </span>
                          {v.isLeader && (
                            <span className="rounded bg-[#8B5CF6]/25 px-1.5 py-0.5 text-[9px] font-semibold text-[#C4B5FD]">
                              LEADER
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono-tech text-[10px] text-zinc-400">
                          {v.model} · Studio consensus
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-semibold uppercase ${
                        isAgree
                          ? 'bg-[#8BE832]/15 text-[#8BE832]'
                          : 'bg-white/[0.06] text-zinc-400'
                      }`}
                    >
                      {v.vote}
                    </span>
                  </motion.div>
                );
              })
            )}
          </div>
        )}

        {subTab === 'txs' && (
          <div className="space-y-2">
            {contractTxs.map((tx) => (
              <div
                key={tx.hash}
                className="flex items-center justify-between gap-2 rounded-[12px] border border-white/[0.07] bg-[#0B0C11] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-100">
                    <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-[#A38BFF]" />
                    <span className="truncate">{tx.label}</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono-tech text-[10px] text-zinc-500">
                    {tx.hash.slice(0, 14)}…{tx.hash.slice(-8)} · {tx.votesCount} votes
                  </div>
                  {tx.executionError&&<p className="text-[11px] text-amber-300">{tx.executionError}</p>}
                </div>
                <span className={'shrink-0 rounded-full px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold '+(['ACCEPTED','FINALIZED'].includes(tx.status)?'text-[#8BE832]':'text-amber-300')}>
                  {tx.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {subTab === 'bradbury' && (
          <div className="space-y-1.5">
            {bradburyValidators.length === 0 ? (
              <div className="py-8 text-center font-mono-tech text-[11px] text-zinc-500">
                Bradbury validator list unavailable.
              </div>
            ) : (
              bradburyValidators.map((v, idx) => (
                <div
                  key={v.address}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-white/[0.06] bg-[#0B0C11] px-2.5 py-1.5 font-mono-tech text-[10.5px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Cpu className="h-3 w-3 shrink-0 text-[#A38BFF]" />
                    <span className="text-zinc-500">#{idx + 1}</span>
                    <span className="truncate text-zinc-100">{v.moniker}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-zinc-300">
                      {Number.isFinite(v.totalStakeGen)?Math.round(v.totalStakeGen).toLocaleString('en-US')+' GEN':'—'}
                    </span>
                    {v.status}<span
                      className={`h-1.5 w-1.5 rounded-full ${
                        v.status === 'active' ? 'bg-[#8BE832]' : v.status==='inactive'?'bg-zinc-500':'bg-amber-400'
                      }`}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Real On-Chain Rationale Footer from Claim #1 */}
      <div className="callout-inset flex items-start justify-between gap-2.5 p-2.5 text-[11px] leading-[1.4] text-zinc-400">
        <div className="flex min-w-0 items-start gap-2">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8BE832]" />
          <p className="m-0 line-clamp-2">
            <strong className="font-semibold text-zinc-100">
              Claim #{latestClaim.claim_id} ({latestClaim.verdict}):
            </strong>{' '}
            {latestClaim.appealed?latestClaim.appeal_rationale:latestClaim.rationale}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onInspectClaim(latestClaim)}
            title="Inspect full on-chain rationale"
            className="pressable rounded-lg border border-white/[0.1] bg-white/[0.05] px-2 py-1 font-mono-tech text-[10px] text-zinc-200 hover:text-white"
          >
            Proof
          </button>
          <a
            href={STUDIO_EXPLORER_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in GenLayer Studio Explorer"
            className="pressable rounded-lg border border-white/[0.1] bg-white/[0.05] p-1 text-zinc-300 hover:text-white"
          >
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
