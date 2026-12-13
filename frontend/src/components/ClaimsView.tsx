import {TEST_REVIEW} from '../data/slaguard'
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Scale,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  STUDIO_EXPLORER_URL,
  type IncidentClaim,
} from '../data/slaguard';
import type { RealConsensusVote } from '../lib/genlayer';

interface ClaimsViewProps {
  originalProof?:import('../lib/genlayer').RealContractTx;
  claims: IncidentClaim[];
  latestVotes: RealConsensusVote[];
  blockNumber: number;
  isSyncing: boolean;
  onSyncNow: () => void;
  selectedClaim: IncidentClaim | null;
  onSelectClaim: (claim: IncidentClaim | null) => void;
  onAppealClaim: (claimId: number) => void;
  onOpenNewClaim: () => void;
}

function formatUtc(ts: string): string {
  if (!ts) return 'Time unavailable';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function ClaimsView({
  claims,
  latestVotes, originalProof,
  blockNumber,
  isSyncing,
  onSyncNow,
  selectedClaim,
  onSelectClaim,
  onAppealClaim,
  onOpenNewClaim,
}: ClaimsViewProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedClaim) {
        onSelectClaim(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedClaim, onSelectClaim]);

  return (
    <div className="space-y-4">
      <div className="bento-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-[16px] font-medium text-white">
                Adjudicated Claims Ledger ({blockNumber?claims.length:'—'})
              </h2>
              <span className="rounded-full border border-[#8BE832]/25 bg-[#8BE832]/10 px-2 py-0.5 font-mono-tech text-[10px] text-[#8BE832]">
                list_claims() · #{blockNumber > 0 ? blockNumber.toLocaleString('en-US') : '…'}
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-zinc-400">
              Studio snapshot · Select a claim for its ruling and available vote records.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="pressable inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-2 font-mono-tech text-[11.5px] text-zinc-200 hover:border-white/[0.2]"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#A38BFF] ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync Chain</span>
            </button>
            <button
              type="button"
              disabled={TEST_REVIEW} onClick={onOpenNewClaim}
              className="btn-violet-glow inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-medium text-white"
            >
              <span>Submit new claim</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.06] font-mono-tech text-[10.5px] uppercase tracking-wider text-zinc-500">
                <th className="px-5 py-3 font-medium">Claim</th>
                <th className="px-5 py-3 font-medium">Evidence &amp; Rationale</th>
                <th className="px-5 py-3 font-medium">Verdict</th>
                <th className="px-5 py-3 font-medium">Quorum</th>
                <th className="px-5 py-3 text-right font-medium">Payout Settled</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-[13px]">
              {claims.map((claim) => {
                const isBreach = claim.verdict === 'BREACH_CONFIRMED';
                const isExempt = claim.verdict === 'MAINTENANCE_EXEMPT';
                return (
                  <tr
                    key={claim.claim_id}
                    onClick={() => onSelectClaim(claim)}
                    className="cursor-pointer transition-colors duration-150 hover:bg-white/[0.03]"
                  >
                    <td className="px-5 py-4 align-top">
                      <div className="font-mono-tech font-semibold text-white">
                        #{claim.claim_id}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-zinc-500">
                        SLA #{claim.agreement_id}
                      </div>
                      {claim.is_live_onchain && (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#8BE832]/25 bg-[#8BE832]/10 px-2 py-0.5 font-mono-tech text-[9.5px] text-[#8BE832]">
                          STUDIO
                        </span>
                      )}
                    </td>

                    <td className="max-w-md px-5 py-4 align-top">
                      <div className="font-medium text-zinc-100">{claim.provider_name}</div>
                      <a
                        href={claim.evidence_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-0.5 inline-flex items-center gap-1 font-mono-tech text-[11.5px] text-[#B59CFF] hover:underline"
                      >
                        <span>{claim.evidence_url}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-zinc-400">
                        {claim.appealed?claim.appeal_rationale:claim.rationale}
                      </p>
                      <div className="mt-1.5 font-mono-tech text-[10.5px] text-zinc-500">
                        Claimant: {claim.claimant.slice(0, 8)}…{claim.claimant.slice(-4)} ·{' '}
                        {formatUtc(claim.timestamp)}
                      </div>
                    </td>

                    <td className="px-5 py-4 align-top">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono-tech text-[11px] font-medium ${
                          isBreach
                            ? 'bg-[#F04D29]/15 text-[#FF7A59]'
                            : isExempt
                              ? 'bg-[#8B5CF6]/15 text-[#C4B5FD]'
                              : 'bg-[#8BE832]/15 text-[#8BE832]'
                        }`}
                      >
                        {isBreach ? (
                          <ShieldAlert className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {claim.verdict}
                      </span>
                      <div className="mt-1.5 font-mono-tech text-[11px] text-zinc-500">
                        Severity: {claim.severity}
                      </div>
                    </td>

                    <td className="px-5 py-4 align-top font-mono-tech text-[12px] text-zinc-200">
                      {claim.validators_total?`${claim.validators_agreed}/${claim.validators_total} agreed`:'Votes unavailable'}
                    </td>

                    <td className="px-5 py-4 text-right align-top">
                      <div className="font-mono-tech text-[14px] font-semibold text-white">
                        {claim.credit_awarded.toLocaleString('en-US')} cr
                      </div>
                      <div className="mt-0.5 font-mono-tech text-[11px] text-zinc-500">
                        {claim.payout_bps.toLocaleString('en-US')} bps
                      </div>
                    </td>

                    <td className="px-5 py-4 text-right align-top">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectClaim(claim);
                        }}
                        className="pressable rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[11.5px] font-medium text-zinc-200 hover:border-white/[0.2] hover:text-white"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-Over Consensus Inspector Drawer */}
      <AnimatePresence>
        {selectedClaim && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, pointerEvents:'none' }}
              transition={{ duration: 0.2 }}
              onClick={() => onSelectClaim(null)}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%', pointerEvents:'none' }}
              transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
              role="dialog"
              aria-modal="true"
              aria-label="Claim consensus proof drawer"
              className="fixed bottom-3 right-3 top-3 z-50 flex w-[calc(100%-24px)] max-w-[460px] flex-col justify-between overflow-y-auto rounded-[20px] border border-white/[0.12] bg-[#0D0E13] p-6 shadow-2xl"
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-[12px] text-[#A38BFF]">
                        CLAIM #{selectedClaim.claim_id}
                      </span>
                      <span className="rounded-full bg-[#8BE832]/15 px-2 py-0.5 font-mono-tech text-[10px] text-[#8BE832]">
                        {selectedClaim.verdict}
                      </span>
                    </div>
                    <h3 className="mt-1 text-[18px] font-semibold text-white">
                      {selectedClaim.provider_name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectClaim(null)}
                    aria-label="Close inspector"
                    className="circle-action"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="callout-inset space-y-2.5 p-4 font-mono-tech text-[11.5px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Agreement ID</span>
                    <span className="text-zinc-200">#{selectedClaim.agreement_id}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Claimant EVM</span>
                    <span className="text-zinc-200">
                      {selectedClaim.claimant.slice(0, 10)}…{selectedClaim.claimant.slice(-6)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Ruling tx created</span>
                    <span className="text-zinc-200">{formatUtc(selectedClaim.timestamp)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Severity / Payout</span>
                    <span className="text-zinc-200">
                      {selectedClaim.severity} · {selectedClaim.payout_bps} bps ({selectedClaim.credit_awarded} cr)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Appealed</span>
                    <span className="text-zinc-200">{selectedClaim.appealed ? 'Yes' : 'No'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Validator Quorum</span>
                    <span className="text-[#8BE832]">
                      {selectedClaim.validators_total?`${selectedClaim.validators_agreed}/${selectedClaim.validators_total} agreed`:'Votes unavailable'}
                    </span>
                  </div>
                  {selectedClaim.claimant_note && (
                    <div className="flex flex-col gap-1 border-t border-white/[0.06] pt-2.5">
                      <span className="text-zinc-500">Claimant Note (On-Chain)</span>
                      <span className="text-zinc-200">{selectedClaim.claimant_note}</span>
                    </div>
                  )}
                  <div className="flex flex-col gap-1 border-t border-white/[0.06] pt-2.5">
                    <span className="text-zinc-500">Evidence Permalink</span>
                    <a
                      href={selectedClaim.evidence_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-[#B59CFF] hover:underline"
                    >
                      {selectedClaim.evidence_url}
                    </a>
                  </div>
                  <div className="flex flex-col gap-1 border-t border-white/[0.06] pt-2.5">
                    <span className="text-zinc-500">{selectedClaim.appealed?'Appeal transaction':'Studio transaction'}</span>
                    <span className="break-all text-zinc-300">{selectedClaim.tx_hash||'Unlinked'}</span>
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[12px] font-medium uppercase tracking-wider text-zinc-400">
                    {selectedClaim.appealed?'Original ruling rationale':'On-chain rationale'}
                  </div>
                  <div className="rounded-[14px] border border-white/[0.08] bg-white/[0.025] p-4 text-[13px] leading-relaxed text-zinc-200">
                    “{selectedClaim.rationale}”
                  </div>
                </div>

                {selectedClaim.appealed&&<div className="break-words text-sm">
                  {originalProof?.proof&&<div className="mb-3">
                    <h3>Original · {originalProof.proof.verdict} · {originalProof.proof.credit} cr</h3>
                    <p className="break-all text-xs text-zinc-400">{originalProof.hash}</p>
                  </div>}
                  <h3>Appeal · {selectedClaim.appeal_verdict} · {selectedClaim.appeal_severity}</h3>
                  <p>{selectedClaim.appeal_rationale}</p><p>{selectedClaim.appeal_url}</p>
                </div>}
                {latestVotes.length > 0 && (
                  <div>
                    <div className="mb-2 text-[12px] font-medium uppercase tracking-wider text-zinc-400">
                      {selectedClaim.appealed?'Appeal':'Claim'} votes ({latestVotes.length})
                    </div>
                    <div className="space-y-1.5">
                      {latestVotes.map((v) => (
                        <div
                          key={v.address}
                          className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-black/40 px-3 py-2 font-mono-tech text-[11px]"
                        >
                          <div className="min-w-0">
                            <span className="text-zinc-200">
                              {v.address.slice(0, 8)}…{v.address.slice(-4)}
                            </span>
                            {v.isLeader && (
                              <span className="ml-1.5 rounded bg-[#8B5CF6]/25 px-1.5 py-0.5 text-[9px] text-[#C4B5FD]">
                                LEADER
                              </span>
                            )}
                            <div className="text-[10px] text-zinc-500">{v.model}</div>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              v.vote === 'agree'
                                ? 'bg-[#8BE832]/15 text-[#8BE832]'
                                : 'bg-white/[0.06] text-zinc-400'
                            }`}
                          >
                            {v.vote}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  disabled={TEST_REVIEW||selectedClaim.appealed} onClick={() => {
                    const id = selectedClaim.claim_id;
                    onSelectClaim(null);
                    onAppealClaim(id);
                  }}
                  className="btn-violet-glow inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-medium text-white"
                >
                  <Scale className="h-4 w-4" />
                  <span>{selectedClaim.appealed?'Already appealed':'Prepare appeal'}</span>
                </button>
                <a
                  href={STUDIO_EXPLORER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pressable inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-[12.5px] font-medium text-zinc-200 hover:border-white/[0.22] hover:text-white"
                >
                  <span>Studio</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
