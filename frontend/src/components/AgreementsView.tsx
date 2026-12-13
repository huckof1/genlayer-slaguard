import {TEST_REVIEW} from '../data/slaguard'
import { ArrowUpRight, Globe, PauseCircle, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import type { Agreement } from '../data/slaguard';

interface AgreementsViewProps {
  agreements: Agreement[];
  blockNumber: number;
  isSyncing: boolean;
  onSyncNow: () => void;
  onSubmitClaimFor: (agreementId: number) => void;
  onToggleAgreement: (agreementId: number, nextActive: boolean) => void;
  onCreateAgreement: () => void;
}

function formatUtc(ts: string): string {
  if (!ts) return 'Time unavailable';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function AgreementsView({
  agreements,
  blockNumber,
  isSyncing,
  onSyncNow,
  onSubmitClaimFor,
  onToggleAgreement,
  onCreateAgreement,
}: AgreementsViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[16px] font-medium text-white">
              Registered SLA Agreements ({blockNumber?agreements.length:'—'})
            </h2>
            <span className="rounded-full border border-[#8BE832]/25 bg-[#8BE832]/10 px-2 py-0.5 font-mono-tech text-[10px] text-[#8BE832]">
              list_agreements() · #{blockNumber > 0 ? blockNumber.toLocaleString('en-US') : '…'}
            </span>
          </div>
          <p className="mt-0.5 text-[12.5px] text-zinc-400">
            Natural-language policies bound to immutable whitelisted status domains in contract TreeMap storage.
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
            disabled={TEST_REVIEW} onClick={onCreateAgreement}
            className="btn-violet-glow inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-medium text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Register SLA</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {agreements.map((ag) => {
          const pctUsed =
            ag.credit_budget > 0
              ? Math.min(100, Math.round((ag.credits_paid / ag.credit_budget) * 100))
              : 0;
          const remaining = ag.remaining_budget ?? Math.max(0, ag.credit_budget - ag.credits_paid);

          return (
            <div key={ag.agreement_id} className="bento-card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech text-[12px] text-[#A38BFF]">
                      SLA #{ag.agreement_id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tech text-[10.5px] ${
                        ag.active
                          ? 'bg-[#8BE832]/15 text-[#8BE832]'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {ag.active ? 'ACTIVE ON-CHAIN' : 'PAUSED'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 font-mono-tech text-[10.5px] text-zinc-300">
                      <Globe className="h-3 w-3 text-[#A38BFF]" />
                      {ag.allowed_domain}
                    </span>
                  </div>
                  <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-white">
                    {ag.provider_name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tech text-[11px] text-zinc-500">
                    <span>Provider: {ag.provider_address.slice(0, 10)}…{ag.provider_address.slice(-6)}</span>
                    <span>Client: {ag.client_address.slice(0, 10)}…{ag.client_address.slice(-6)}</span>
                    <span>Created: {formatUtc(ag.created_at)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={TEST_REVIEW} onClick={() => onToggleAgreement(ag.agreement_id, !ag.active)}
                    className="pressable inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-[12px] font-medium text-zinc-300 hover:border-white/[0.2] hover:text-white"
                  >
                    <PauseCircle className="h-3.5 w-3.5" />
                    <span>{ag.active ? 'Prepare Pause Tx' : 'Prepare Resume Tx'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={TEST_REVIEW||!ag.active} onClick={() => onSubmitClaimFor(ag.agreement_id)}
                    className="btn-violet-glow inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-medium text-white"
                  >
                    <span>File Claim</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Natural-Language SLA Policy Block */}
              <div className="callout-inset mt-5 p-4">
                <div className="mb-1.5 font-mono-tech text-[10.5px] uppercase tracking-wider text-zinc-500">
                  Natural-Language SLA Policy (Evaluated by Validator LLMs)
                </div>
                <p className="m-0 text-[13.5px] leading-relaxed text-zinc-200">
                  {ag.sla_policy}
                </p>
              </div>

              {/* Credit Budget Utilization */}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-[14px] border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <div className="text-[11.5px] text-zinc-400">Credit Budget Remaining</div>
                  <div className="mt-1 font-mono-tech text-[20px] font-medium text-white">
                    {remaining.toLocaleString('en-US')} cr
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      style={{ width: `${100 - pctUsed}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#8BE832]"
                    />
                  </div>
                </div>

                <div className="rounded-[14px] border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <div className="text-[11.5px] text-zinc-400">Claims Adjudicated</div>
                  <div className="mt-1 font-mono-tech text-[20px] font-medium text-white">
                    {ag.total_claims}
                  </div>
                  <div className="mt-1 font-mono-tech text-[11px] text-zinc-500">
                    {ag.breach_claims} confirmed breaches
                  </div>
                </div>

                <div className="rounded-[14px] border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <div className="text-[11.5px] text-zinc-400">Deterministic Tiers</div>
                  <div className="mt-1 font-mono-tech text-[13px] text-zinc-200">
                    10% / 25% / 50%
                  </div>
                  <div className="mt-1 font-mono-tech text-[11px] text-zinc-500">
                    1,000 · 2,500 · 5,000 bps cap
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
