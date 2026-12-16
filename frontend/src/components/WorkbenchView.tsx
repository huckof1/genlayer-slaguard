import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wallet,
} from 'lucide-react';
import {
  CONTRACT_ADDRESS, TEST_REVIEW,
  STUDIO_EXPLORER_URL,
  quoteCliArg,
  validateUrlAgainstDomain,
  type Agreement,
  type IncidentClaim,
} from '../data/slaguard';
import type { TxExecutionProgress, WalletSession } from '../lib/genlayer';

export type WorkbenchMode = 'claim' | 'agreement' | 'appeal' | 'toggle';

interface WorkbenchViewProps {
  agreements: Agreement[];
  claims: IncidentClaim[];
  blockNumber: number;
  fresh: boolean;
  ownerAddress: string;
  wallet: WalletSession | null;
  onConnectStudio: () => void;
  onConnectMetaMask: () => void;
  initialMode: WorkbenchMode;
  prefillClaimId?: number;
  prefillAgreementId?: number;
  prefillToggleActive?: boolean;
  onCopyCommand: (cmd: string) => void;
  onExecuteOnChain: (
    fn: 'submit_claim' | 'create_agreement' | 'appeal_claim' | 'set_agreement_active',
    args: Array<string | number | boolean>
  ) => Promise<void>;
  txProgress: TxExecutionProgress | null;
  isExecuting: boolean;
  onViewResult:()=>void;
}

export function WorkbenchView({
  agreements,
  claims,
  blockNumber,
  ownerAddress, fresh,
  wallet,
  onConnectStudio,
  onConnectMetaMask,
  initialMode,
  prefillClaimId = 1,
  prefillAgreementId = 1,
  prefillToggleActive = false,
  onCopyCommand,
  onExecuteOnChain,
  txProgress,
  isExecuting, onViewResult,
}: WorkbenchViewProps) {
  const [mode, setMode] = useState<WorkbenchMode>(initialMode);

  // submit_claim fields
  const [claimAgId, setClaimAgId] = useState<number>(prefillAgreementId);
  const [evidenceUrl, setEvidenceUrl] = useState<string>('');
  const [incidentId, setIncidentId] = useState<string>('');
  const [timeWindow, setTimeWindow] = useState<string>('');
  const [claimNote, setClaimNote] = useState<string>('');

  // create_agreement fields
  const [provName, setProvName] = useState<string>('');
  const [provAddr, setProvAddr] = useState<string>('');
  const [allowedDomain, setAllowedDomain] = useState<string>('');
  const [creditBudget, setCreditBudget] = useState<number>(0);
  const [slaPolicy, setSlaPolicy] = useState<string>('');

  // appeal_claim fields
  const [appealClaimId, setAppealClaimId] = useState<number>(prefillClaimId);
  const [appealUrl, setAppealUrl] = useState<string>('');
  const [appealNote, setAppealNote] = useState<string>('');

  // set_agreement_active fields
  const [toggleAgId, setToggleAgId] = useState<number>(prefillAgreementId);
  const [toggleActive, setToggleActive] = useState<boolean>(prefillToggleActive);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setAppealClaimId(prefillClaimId);
  }, [prefillClaimId]);

  useEffect(() => {
    setClaimAgId(prefillAgreementId);
    setToggleAgId(prefillAgreementId);
  }, [prefillAgreementId]);

  useEffect(() => {
    setToggleActive(prefillToggleActive);
  }, [prefillToggleActive]);

  useEffect(()=>{
    if(!isExecuting&&txProgress?.phase&&['ACCEPTED','FINALIZED'].includes(txProgress.phase)){
      if(txProgress.detail.startsWith('SLA #')&&txProgress.detail.includes('registered'))setMode('claim')
      if(txProgress.detail.startsWith('Claim #')){setEvidenceUrl('');setIncidentId('');setTimeWindow('');setClaimNote('');setAppealUrl('');setAppealNote('')}
    }
  },[isExecuting,txProgress?.txHash,txProgress?.detail])

  const targetAppealClaim = claims.find((c) => c.claim_id === appealClaimId);
  const effectiveAgId =
    mode === 'appeal' ? targetAppealClaim?.agreement_id : mode==='toggle'?toggleAgId:claimAgId;
  const currentAg =
    agreements.find((a) => a.agreement_id === effectiveAgId);

  const urlCheck = !currentAg?{valid:false,message:'Select a known record.'}:validateUrlAgainstDomain(
    mode === 'appeal' ? appealUrl : evidenceUrl,
    currentAg?.allowed_domain ?? ''
  );

  const isAgreementValid =
    provName.trim().length > 0 &&
    /^0x[0-9a-fA-F]{40}$/.test(provAddr.trim()) &&
    /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(allowedDomain.trim()) &&
    provName.trim().length<=80 && slaPolicy.trim().length<=2000 && Number.isSafeInteger(creditBudget) &&
    creditBudget > 0 &&
    slaPolicy.trim().length > 0;

  let cliCommand = '';
  let isReady = false;
  let fnName: 'submit_claim' | 'create_agreement' | 'appeal_claim' | 'set_agreement_active' =
    'submit_claim';
  let fnArgs: Array<string | number | boolean> = [];

  if (mode === 'claim') {
    const normIncidentId = incidentId.trim();
    const normTimeWindow = timeWindow.trim();
    isReady =
      !!currentAg?.active &&
      urlCheck.valid &&
      normIncidentId.length > 0 &&
      normIncidentId.length <= 120 &&
      normTimeWindow.length > 0 &&
      normTimeWindow.length <= 120 &&
      claimNote.trim().length <= 600;
    fnName = 'submit_claim';
    fnArgs = [
      claimAgId,
      evidenceUrl.trim(),
      claimNote.trim() || 'SLA availability verification',
      normIncidentId,
      normTimeWindow,
    ];
    cliCommand = `genlayer write ${CONTRACT_ADDRESS} submit_claim --args ${claimAgId} ${quoteCliArg(
      evidenceUrl.trim()
    )} ${quoteCliArg(claimNote.trim() || 'SLA availability verification')} ${quoteCliArg(
      normIncidentId
    )} ${quoteCliArg(normTimeWindow)}`;
  } else if (mode === 'agreement') {
    isReady = isAgreementValid;
    fnName = 'create_agreement';
    fnArgs = [
      provName.trim(),
      provAddr.trim(),
      allowedDomain.trim().toLowerCase(),
      slaPolicy.trim(),
      creditBudget,
    ];
    cliCommand = `genlayer write ${CONTRACT_ADDRESS} create_agreement --args ${quoteCliArg(
      provName.trim()
    )} ${quoteCliArg(provAddr.trim())} ${quoteCliArg(
      allowedDomain.trim().toLowerCase()
    )} ${quoteCliArg(slaPolicy.trim())} ${creditBudget}`;
  } else if (mode === 'appeal') {
    isReady = !!currentAg && !!targetAppealClaim && !targetAppealClaim.appealed && urlCheck.valid && appealNote.trim().length<=600;
    fnName = 'appeal_claim';
    fnArgs = [
      appealClaimId,
      appealUrl.trim(),
      appealNote.trim() || 'Supplementary post-mortem evidence',
    ];
    cliCommand = `genlayer write ${CONTRACT_ADDRESS} appeal_claim --args ${appealClaimId} ${quoteCliArg(
      appealUrl.trim()
    )} ${quoteCliArg(appealNote.trim() || 'Supplementary post-mortem evidence')}`;
  } else {
    isReady = !!currentAg && currentAg.active!==toggleActive;
    fnName = 'set_agreement_active';
    fnArgs = [toggleAgId, toggleActive];
    cliCommand = `genlayer write ${CONTRACT_ADDRESS} set_agreement_active --args ${toggleAgId} ${
      toggleActive ? 'true' : 'false'
    }`;
  }

  const restricted=mode==='appeal'||mode==='toggle'
  const allowed=[currentAg?.client_address,currentAg?.provider_address,mode==='appeal'?targetAppealClaim?.claimant:ownerAddress]
  const denied=restricted&&!!wallet&&!allowed.some(a=>a?.toLowerCase()===wallet.address.toLowerCase())
  const reason=TEST_REVIEW?'Archive · read only. Return to the active contract to prepare transactions.':!fresh?'Resume polling and refresh Studio before preparing a transaction.':
    mode!=='agreement'&&!currentAg?'Record unavailable. Check the ID.':
    mode==='claim'&&!currentAg?.active?'Agreement paused.':
    mode==='appeal'&&targetAppealClaim?.appealed?'Already appealed.':
    mode==='toggle'&&currentAg?.active===toggleActive?'Agreement already has this status.':
    denied?'Signer lacks permission for this action.':mode==='agreement'&&!isAgreementValid?'Enter a provider, a bare domain, a 0x address, a whole credit budget and the SLA policy.':''
  isReady=isReady&&!reason

  const MODES: Array<{ id: WorkbenchMode; label: string }> = [
    { id: 'claim', label: 'Submit Claim' },
    { id: 'agreement', label: 'New Agreement' },
    { id: 'appeal', label: 'Appeal Claim' },
    { id: 'toggle', label: 'Active Status' },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_0.95fr]">
      {/* Left: Interactive Contract Form */}
      <div className="bento-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-medium text-white">
              Execute On-Chain Transaction
            </h2>
            <p className="mt-0.5 text-[12.5px] text-zinc-400">
              Studio snapshot near block #{blockNumber > 0 ? blockNumber.toLocaleString('en-US') : '…'} · Owner{' '}
              <span className="font-mono-tech text-zinc-300">
                {ownerAddress.slice(0, 8)}…{ownerAddress.slice(-4)}
              </span>{' '}
              · {agreements.length} SLA · {claims.length} Claim(s)
            </p>
          </div>
          <span className="rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-2.5 py-1 font-mono-tech text-[10.5px] text-[#C4B5FD]">
            genlayer-js SDK
          </span>
        </div>

        {/* Mode Segmented Pills */}
        <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.08] bg-[#0B0C10] p-1 sm:grid-cols-4">
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={isExecuting} onClick={() => setMode(m.id)}
                className={`pressable relative z-10 rounded-xl px-2.5 py-2 text-[12px] font-medium transition-colors duration-150 ${
                  active ? 'text-[#0B0B0F]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="workbenchModePill"
                    transition={{ type: 'spring', duration: 0.32, bounce: 0.12 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-white"
                  />
                )}
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Dynamic Form Body */}
        <div className="mt-5 space-y-4">
          {mode === 'claim' && (
            <>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Target SLA Agreement
                </label>
                <select
                  value={claimAgId}
                  onChange={(e) => setClaimAgId(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                >
                  {!agreements.some(a=>a.agreement_id===claimAgId)&&<option value={claimAgId}>Select agreement</option>}
                  {agreements.map((a) => (
                    <option key={a.agreement_id} value={a.agreement_id}>
                      #{a.agreement_id} — {a.provider_name} ({a.allowed_domain}) {a.active?'':'· paused'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Evidence Permalink (must match whitelisted domain)
                </label>
                <input
                  type="url"
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  placeholder="https://…"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[12.5px] text-white outline-none focus:border-[#8B5CF6]"
                />
                <div
                  className={`mt-2 flex items-center gap-1.5 font-mono-tech text-[11px] ${
                    urlCheck.valid ? 'text-[#8BE832]' : 'text-[#FF7A59]'
                  }`}
                >
                  {urlCheck.valid ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{urlCheck.message}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                    Incident ID (required, unique per agreement)
                  </label>
                  <input
                    type="text"
                    value={incidentId}
                    onChange={(e) => setIncidentId(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. inc-2026-12-16-api"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[12.5px] text-white outline-none focus:border-[#8B5CF6]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                    Time Window (UTC, required)
                  </label>
                  <input
                    type="text"
                    value={timeWindow}
                    onChange={(e) => setTimeWindow(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. 2026-12-16T10:00Z/10:45Z"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[12.5px] text-white outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Claimant note (optional context)
                </label>
                <textarea
                  rows={3}
                  placeholder="Which service failed, and when? Include the date and UTC time." maxLength={600} value={claimNote}
                  onChange={(e) => setClaimNote(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </>
          )}

          {mode === 'agreement' && (
            <>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                    Provider Name
                  </label>
                  <input
                    type="text"
                    placeholder="Service provider" maxLength={80} value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                    Whitelisted Status Domain
                  </label>
                  <input
                    type="text"
                    placeholder="example.org" value={allowedDomain}
                    onChange={(e) => setAllowedDomain(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[12.5px] text-white outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[1.4fr_0.6fr]">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                    Provider EVM Address
                    {wallet&&<button type="button" className="ml-2 underline" onClick={()=>setProvAddr(wallet.address)}>Use my address for testing</button>}
                  </label>
                  <input
                    type="text"
                    value={provAddr}
                    onChange={(e) => setProvAddr(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[12px] text-white outline-none focus:border-[#8B5CF6]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                    Credit Budget
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="10000" value={creditBudget||''}
                    onChange={(e) => setCreditBudget(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Natural-Language SLA Policy
                </label>
                <textarea
                  rows={3}
                  maxLength={2000} value={slaPolicy}
                  onChange={(e) => setSlaPolicy(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </>
          )}

          {mode === 'appeal' && (
            <>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Claim ID to Appeal
                </label>
                <input
                  type="number"
                  min={1}
                  value={appealClaimId}
                  onChange={(e) => setAppealClaimId(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Evidence for the same incident and UTC window
                </label>
                <input
                  type="url"
                  value={appealUrl}
                  onChange={(e) => setAppealUrl(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[12.5px] text-white outline-none focus:border-[#8B5CF6]"
                />
                <div
                  className={`mt-2 flex items-center gap-1.5 font-mono-tech text-[11px] ${
                    urlCheck.valid ? 'text-[#8BE832]' : 'text-[#FF7A59]'
                  }`}
                >
                  {urlCheck.valid ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{urlCheck.message}</span>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Appeal Justification
                </label>
                <textarea
                  rows={3}
                  maxLength={600} value={appealNote}
                  onChange={(e) => setAppealNote(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </>
          )}

          {mode === 'toggle' && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-zinc-300">
                  Agreement ID
                </label>
                <input
                  type="number"
                  min={1}
                  value={toggleAgId}
                  onChange={(e) => setToggleAgId(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono-tech text-[13px] text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0B0C10] p-4">
                <div>
                  <div className="text-[13px] font-medium text-white">Target Active Flag</div>
                  <div className="text-[11.5px] text-zinc-400">
                    Client, provider or owner · Current {currentAg?currentAg.active?'active':'paused':'—'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setToggleActive((v) => !v)}
                  className={`pressable rounded-full px-4 py-1.5 font-mono-tech text-[12px] font-semibold ${
                    toggleActive ? 'bg-[#8BE832] text-[#0B0B0F]' : 'bg-zinc-800 text-zinc-200'
                  }`}
                >
                  {toggleActive ? 'active = true' : 'active = false'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Real On-Chain Execution Panel + CLI Fallback */}
      <div className="flex flex-col gap-4">
        <div className="bento-card flex flex-1 flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Send className="h-4 w-4 text-[#A38BFF]" />
                <h3 className="text-[15px] font-medium text-white">
                  Studio transaction
                </h3>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10.5px] ${
                  isReady
                    ? 'bg-[#8BE832]/15 text-[#8BE832]'
                    : 'bg-[#F04D29]/15 text-[#FF7A59]'
                }`}
              >
                {isExecuting?'IN PROGRESS':isReady ? wallet?'READY TO SIGN':'INPUT VALID' : 'GUARD BLOCKED'}
              </span>
            </div>

            {/* Wallet Signer Box */}
            <div className="callout-inset mt-4 p-4">
              {!isExecuting&&reason&&<p role="status" className="text-xs text-amber-300">{reason}</p>}
              {TEST_REVIEW?null:wallet ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono-tech text-[10px] uppercase tracking-wider text-zinc-500">
                      Active Signer ({wallet.label})
                    </div>
                    <div className="mt-0.5 font-mono-tech text-[12px] text-[#8BE832]">
                      {wallet.address.slice(0, 12)}…{wallet.address.slice(-8)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!isReady || isExecuting}
                    onClick={() => onExecuteOnChain(fnName, fnArgs)}
                    className="btn-violet-glow inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-medium text-white disabled:opacity-40"
                  >
                    {isExecuting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Validating…</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        <span>{{create_agreement:'Register SLA',submit_claim:'Submit claim',appeal_claim:'Submit appeal',set_agreement_active:toggleActive?'Resume SLA':'Pause SLA'}[fnName]}</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-[12.5px] text-zinc-300">
                    Reading chain data needs no wallet. Connect a testnet signer to broadcast real write transactions to GenLayer Studio:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onConnectStudio}
                      className="btn-violet-glow inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-medium text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Testnet Burner Key (Faucet)</span>
                    </button>
                    <button
                      type="button"
                      onClick={onConnectMetaMask}
                      className="pressable inline-flex items-center justify-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-[12px] font-medium text-zinc-200 hover:border-white/[0.22]"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>MetaMask</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Live Consensus Lifecycle Progress */}
            {txProgress && (
              <div className="mt-3 rounded-[14px] border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 p-3.5 font-mono-tech text-[11px]">
                <div className="flex items-center justify-between text-[#C4B5FD]">
                  <span>PHASE: {txProgress.phase}</span>
                  {txProgress.txHash && (
                    <span>
                      {txProgress.txHash.slice(0, 10)}…{txProgress.txHash.slice(-6)}
                    </span>
                  )}
                </div>
                <p className="mt-1 m-0 text-zinc-200" role="status">{txProgress.detail}</p>
                {txProgress.txHash&&<code className="block break-all mt-2 select-all">{txProgress.txHash}</code>}
                {!isExecuting&&['ACCEPTED','FINALIZED'].includes(txProgress.phase)&&<button onClick={onViewResult} className="mt-2 underline">View on-chain record ↗</button>}
              </div>
            )}

            {/* Developer CLI Command (secondary) */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10.5px] uppercase tracking-wider text-zinc-500">
                  <Terminal className="h-3 w-3" />
                  PowerShell · GenLayer CLI preview
                </span>
                <button
                  type="button"
                  disabled={!isReady||TEST_REVIEW||isExecuting}
                  onClick={() => onCopyCommand(cliCommand)}
                  className="pressable inline-flex items-center gap-1 font-mono-tech text-[10.5px] text-[#B59CFF] hover:text-white disabled:opacity-40"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy CLI</span>
                </button>
              </div>
              <pre className="overflow-x-auto rounded-[12px] border border-white/[0.08] bg-[#07080B] p-3 font-mono-tech text-[11px] leading-relaxed text-zinc-300 whitespace-pre-wrap break-words">
                {TEST_REVIEW?'Read-only contract':cliCommand}
              </pre>
            </div>
          </div>

          <div className="callout-inset mt-5 space-y-2 p-3.5 text-[11.5px] text-zinc-400">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-100">
                <ShieldCheck className="h-3.5 w-3.5 text-[#8BE832]" />
                Contract checks
              </span>
              <a
                href={STUDIO_EXPLORER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] text-[#B59CFF] hover:underline"
              >
                <span>Explorer</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>
            <p className="m-0 leading-relaxed">
              URLs outside <code className="font-mono-tech text-zinc-200">allowed_domain</code>{' '}
              revert with <code className="font-mono-tech text-[#FF7A59]">[EXPECTED]</code> before
              LLM execution. Payouts compute deterministically on-chain.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
