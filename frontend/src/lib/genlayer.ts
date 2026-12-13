import { abi, createAccount, createClient, generatePrivateKey } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';
import type { Address } from 'viem';
import {
  CONTRACT_ADDRESS, TEST_REVIEW,
  STUDIO_RPC,
  type Agreement,
  type IncidentClaim,
  type Severity,
  type Verdict,
} from '../data/slaguard';

export interface RealChainOp {
  uid: string;
  ts: string;
  node: string;
  operation: string;
  latencyMs: number;
  status: string;
  tone: 'ok' | 'violet' | 'breach' | 'muted';
  txHash?: string;
}


export interface RealConsensusVote {
  address: string;
  model: string;
  vote: 'agree' | 'disagree' | 'idle' | string;
  isLeader: boolean;
  stake: number;
}

export interface RealContractTx {
  hash: string;
  status: string;
  type: number;
  created_at: string;
  from_address: string;
  votesCount: number;
  executionError?: string;
  votes: RealConsensusVote[];
  proof?: {method:string; id:number; verdict?:string; credit?:number};
  label: string;
}

export type WalletKind = 'studio' | 'metamask';

export interface WalletSession {
  kind: WalletKind;
  address: `0x${string}`;
  privateKey?: `0x${string}`;
  label: string;
  balanceGen: string;
}

export interface LiveChainSnapshot {
  chainIdHex: string;
  blockNumber: number;
  ownerAddress: string;
  contractTxs: RealContractTx[];
  agreements: Agreement[];
  claims: IncidentClaim[];
  reliabilityBps: number;
  ops: RealChainOp[];
  totalLatencyMs: number;
}

let opSeq = 0;
function nextOpId(prefix: string): string {
  opSeq += 1;
  return `${prefix}-${Date.now()}-${opSeq}`;
}

const STUDIO_PK_STORAGE_KEY = 'slaguard_studio_signer_pk';

export function getRpcEndpoint(): string {
  if (typeof window !== 'undefined' && import.meta.env.DEV) {
    return `${window.location.origin}/api/genlayer`;
  }
  return STUDIO_RPC;
}

export function formatOpTimestamp(date = new Date()): string {
  const pad = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(
    date.getMilliseconds(),
    3
  )}`;
}

export function shortModelName(rawModel: string | undefined): string {
  if (!rawModel) return 'Model unknown';
  return rawModel
    .replace(/^policy:prd-/, '')
    .replace(/^openai\//, '')
    .replace(/^anthropic\//, '')
    .replace(/^google\//, '');
}

async function rawRpc<T = unknown>(method: string, params: unknown[] = []): Promise<{ result: T; latencyMs: number }> {
  const t0 = performance.now();
  const res = await fetch(getRpcEndpoint(), {
    method: 'POST', signal:AbortSignal.timeout(15000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const json = (await res.json()) as { result?: T; error?: { message?: string } };
  const latencyMs = Math.max(1, Math.round(performance.now() - t0));
  if (!res.ok || json.error || json.result==null) {
    throw new Error(json.error?.message || `RPC ${method} failed`);
  }
  return { result: json.result as T, latencyMs };
}

export async function readBalance(address:string){
 try{return formatWeiToGen((await rawRpc<string>('eth_getBalance',[address,'latest'])).result)}catch{return '—'}
}

function formatWeiToGen(hexWei: string | undefined): string {
  if (!hexWei) return '—';
  try {
    const wei = BigInt(hexWei);
    const whole = wei / 10n ** 18n;
    const frac = (wei % 10n ** 18n) / 10n ** 16n;
    return `${whole}.${String(frac).padStart(2, '0')}`;
  } catch {
    return '—';
  }
}

function toPlain(value: unknown): unknown {
  if (value instanceof Map) {
    const obj: Record<string, unknown> = {};
    value.forEach((v, k) => {
      obj[String(k)] = toPlain(v);
    });
    return obj;
  }
  if (Array.isArray(value)) {
    return value.map(toPlain);
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = toPlain(v);
    }
    return out;
  }
  return value;
}

function getReadClient() {
  return createClient({
    chain: studionet,
    endpoint: getRpcEndpoint(),
  });
}

async function verifyWallet(address:string){
  const provider=(window as unknown as {ethereum?:{request:(args:{method:string})=>Promise<unknown>}}).ethereum
  if(!provider)throw Error('Wallet unavailable')
  const [chain,accounts]=await Promise.all(['eth_chainId','eth_accounts'].map(method=>provider.request({method})))
  if(Number(chain)!==61999||!Array.isArray(accounts)||accounts[0]?.toLowerCase()!==address.toLowerCase())
    throw Error('Reconnect the selected account on Studio 61999')
}

function getWriteClient(wallet: WalletSession) {
  const endpoint = getRpcEndpoint();
  if (wallet.kind === 'studio' && wallet.privateKey) {
    const account = createAccount(wallet.privateKey);
    return createClient({
      chain: studionet,
      endpoint,
      account,
    });
  }

  const eth = (window as unknown as { ethereum?: unknown }).ethereum;
  if (!eth) {
    throw new Error('Browser wallet provider not available. Connect Studio Test Wallet instead.');
  }
  return createClient({
    chain: studionet,
    endpoint,
    account: wallet.address as Address,
    provider: eth as Parameters<typeof createClient>[0] extends { provider?: infer P } ? P : never,
  });
}

export async function ensureStudioFunding(
  address: `0x${string}`,
  onOp?: (op: RealChainOp) => void,
  minimum=10n**16n
): Promise<string> {
  if(TEST_REVIEW)throw Error('Read-only Studio test copy')
  const balRes = await rawRpc<string>('eth_getBalance', [address, 'latest']);
  const wei=BigInt(balRes.result)
  if (wei < minimum) {
    const fundRes = await rawRpc<string>('sim_fundAccount', [address, 1_000_000_000_000_000_000]);
    onOp?.({
      uid: nextOpId('op-fund'),
      ts: formatOpTimestamp(),
      node: 'FAUCET',
      operation: `sim_fundAccount(${address.slice(0, 8)}…)`,
      latencyMs: fundRes.latencyMs,
      status: '+1.00 GEN',
      tone: 'ok',
    });
    const afterBal = await rawRpc<string>('eth_getBalance', [address, 'latest']);
    if(BigInt(afterBal.result)<minimum)throw Error('Insufficient Studio test GEN for this fee')
    return formatWeiToGen(afterBal.result);
  }
  return formatWeiToGen(balRes.result);
}

export async function connectStudioSigner(
  onOp?: (op: RealChainOp) => void
): Promise<WalletSession> {
  let pk = typeof window !== 'undefined' ? window.localStorage.getItem(STUDIO_PK_STORAGE_KEY) : null;
  if (!pk || !pk.startsWith('0x') || pk.length !== 66) {
    pk = generatePrivateKey();
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STUDIO_PK_STORAGE_KEY, pk);
    }
  }
  const account = createAccount(pk as `0x${string}`);
  window.localStorage.removeItem('slaguard_disconnected')
  let balanceGen = '—';
  try {
    balanceGen = await ensureStudioFunding(account.address, onOp);
  } catch {
    balanceGen = '—';
  }
  return {
    kind: 'studio',
    address: account.address,
    privateKey: pk as `0x${string}`,
    label: 'Studio Account',
    balanceGen,
  };
}

export function loadSavedStudioSigner(): WalletSession | null {
  if (typeof window === 'undefined') return null;
  if(window.localStorage.getItem('slaguard_disconnected'))return null
  const pk = window.localStorage.getItem(STUDIO_PK_STORAGE_KEY);
  if (!pk || !pk.startsWith('0x') || pk.length !== 66) return null;
  try {
    const account = createAccount(pk as `0x${string}`);
    return {
      kind: 'studio',
      address: account.address,
      privateKey: pk as `0x${string}`,
      label: 'Studio Account',
      balanceGen: '—',
    };
  } catch {
    return null;
  }
}

export async function connectMetaMaskWallet(
  onOp?: (op: RealChainOp) => void
): Promise<WalletSession> {
  const eth = (window as unknown as {
    ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
  }).ethereum;

  if (!eth) {
    throw new Error(
      'No MetaMask extension detected in this browser. Click "Studio Account (Auto-Funded)" to connect instantly on GenLayer Studio.'
    );
  }

  const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error('Wallet request rejected — no account selected.');
  }

  // Try switching or adding GenLayer Studio chain (61999 / 0xf22f)
  try {
    await eth.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0xf22f' }],
    });
  } catch (err) {
    if((err as {code?:number}).code!==4902)throw err
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: '0xf22f',
            chainName: 'GenLayer Studio',
            nativeCurrency: { name: 'GEN', symbol: 'GEN', decimals: 18 },
            rpcUrls: [STUDIO_RPC],
          },
        ],
      });

  }

  const address = accounts[0] as `0x${string}`;
  await verifyWallet(address)
  window.localStorage.setItem('slaguard_disconnected','1')
  let balanceGen = '—';
  try {
    balanceGen = await ensureStudioFunding(address, onOp);
  } catch {
    balanceGen = '—';
  }

  return {
    kind: 'metamask',
    address,
    label: 'MetaMask',
    balanceGen,
  };
}

export async function fetchLiveBlockTick(): Promise<{
  blockNumber: number;
  latencyMs: number;
  op: RealChainOp;
}> {
  const res = await rawRpc<string>('eth_blockNumber');
  const blockNumber = res.result ? parseInt(res.result, 16) : 0;
  return {
    blockNumber,
    latencyMs: res.latencyMs,
    op: {
      uid: nextOpId('op-tick'),
      ts: formatOpTimestamp(),
      node: 'BLOCK',
      operation: 'eth_blockNumber()',
      latencyMs: res.latencyMs,
      status: `#${blockNumber.toLocaleString('en-US')}`,
      tone: 'ok',
    },
  };
}

export async function fetchLiveOnChainState(): Promise<LiveChainSnapshot> {
  const ops: RealChainOp[] = [];
  const client = getReadClient();
  const addr = CONTRACT_ADDRESS as Address;

  const [chainRes, blockRes, txsRes] = await Promise.all([
    rawRpc<string>('eth_chainId'),
    rawRpc<string>('eth_blockNumber'),
    rawRpc<Array<Record<string, unknown>>>('sim_getTransactionsForAddress', [CONTRACT_ADDRESS]),
  ]);

  const chainIdHex=chainRes.result
  if(Number(chainIdHex)!==61999||!blockRes.result)throw Error('Invalid Studio snapshot')
  const blockNumber = blockRes.result ? parseInt(blockRes.result, 16) : 0;

  ops.push({
    uid: nextOpId('op-block'),
    ts: formatOpTimestamp(),
    node: 'CHAIN',
    operation: `eth_blockNumber() · ${chainIdHex}`,
    latencyMs: blockRes.latencyMs,
    status: `#${blockNumber.toLocaleString('en-US')}`,
    tone: 'ok',
  });

  if(!Array.isArray(txsRes.result)||!Number.isSafeInteger(blockNumber))throw Error('Invalid Studio response')
  const rawTxs = txsRes.result;
  const contractTxs: RealContractTx[] = rawTxs.map((t) => {
    const hash = String(t.hash ?? '');
    const typeNum = Number(t.type ?? 2);
    const latestVotes: RealConsensusVote[] = [];
    if (t && t.consensus_data) {
      const cd = t.consensus_data as {
        votes?: Record<string, string>;
        leader_receipt?: Array<{ node_config?: { address?: string; model?: string; primary_model?:{model?:string}; stake?: number } }>;
        validators?: Array<{ node_config?: { address?: string; model?: string; primary_model?:{model?:string}; stake?: number }; vote?: string }>;
      };
      const leaderAddr = cd.leader_receipt?.[0]?.node_config?.address?.toLowerCase() ?? '';
      const votesMap = cd.votes ?? {};

      for (const [vAddr, voteVal] of Object.entries(votesMap)) {
        const meta=[...(cd.leader_receipt??[]),...(cd.validators??[])].find(r=>r.node_config?.address?.toLowerCase()===vAddr.toLowerCase())?.node_config;
        latestVotes.push({
          address: vAddr,
          model: shortModelName(meta?.primary_model?.model??meta?.model),
          vote: voteVal,
          isLeader: vAddr.toLowerCase() === leaderAddr,
          stake: meta?.stake ?? NaN,
        });
      }
      // Sort: Leader first, then agree, then idle
      latestVotes.sort((a, b) => {
        if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1;
        if (a.vote === 'agree' && b.vote !== 'agree') return -1;
        if (b.vote === 'agree' && a.vote !== 'agree') return 1;
        return 0;
      });
    }


    const status=String(t.status_name??t.status??'UNKNOWN')
    let executionError:string|undefined
    const failed=['ACCEPTED','FINALIZED'].includes(status)&&t.txExecutionResultName==='FINISHED_WITH_ERROR'
    let proof:RealContractTx['proof']
    let label=typeNum===1?'Deploy SLAGuard':'Contract write'
    try{
      const receipt=(t.consensus_data as {leader_receipt?:{result:string;calldata:string}[]})?.leader_receipt?.[0]
      if(receipt){
        const bytes=(v:string)=>Uint8Array.from(atob(v),c=>c.charCodeAt(0))
        const call=toPlain(abi.calldata.decode(bytes(receipt.calldata))) as Record<string,unknown>
        const method=String(call['']??'')
        if(['create_agreement','submit_claim','appeal_claim','set_agreement_active'].includes(method))label=method
        const raw=bytes(receipt.result)
        if(failed&&raw[0]===1)executionError=new TextDecoder().decode(raw.slice(1)).slice(0,280)
        if(['ACCEPTED','FINALIZED'].includes(status)&&t.txExecutionResultName==='FINISHED_WITH_RETURN'&&raw[0]===0){
          const result=toPlain(abi.calldata.decode(raw.slice(1)))
          const ruling=result as Record<string,unknown>|null
          const id=Number(method==='create_agreement'?result:ruling?.claim_id)
          if(Number.isSafeInteger(id)&&id>0){
            proof={method,id,verdict:String(ruling?.verdict),credit:Number(ruling?.credit_awarded)}
            label+=' (#'+id+')'
          }
        }
      }
    }catch{ /* A malformed receipt must never link votes to a record. */ }
    return {
      hash,
      status:failed?'EXECUTION ERROR':status,
      executionError,
      type: typeNum,
      created_at: String(t.created_at ?? ''),
      from_address: String(t.from_address ?? ''),
      votesCount:latestVotes.length, votes:latestVotes, proof,
      label,
    };
  });

  ops.push({
    uid: nextOpId('op-txs'),
    ts: formatOpTimestamp(),
    node: 'LEDGER',
    operation: `sim_getTransactionsForAddress()`,
    latencyMs: txsRes.latencyMs,
    status: `${contractTxs.length} records`,
    tone: 'ok',
  });

  // 2. Real contract state reads: get_overview, list_agreements, list_claims
  const tRead = performance.now();
  // Only retry idempotent reads when Studio reports occupied execution slots.
  async function readView(functionName:string){
    for(let attempt=0;;attempt++){
      try{
        return await client.readContract({address:addr,functionName,args:[],jsonSafeReturn:true})
      }catch(error){
        const rpc=error as {code?:number;details?:string;cause?:{data?:{retry_after_seconds?:number}}}
        if(attempt>=2||rpc?.code!==-32006||!rpc.details?.includes('Server busy'))throw error
        const delay=Number(rpc.cause?.data?.retry_after_seconds??2)
        if(!Number.isFinite(delay)||delay>6)throw error
        await new Promise(resolve=>setTimeout(resolve,Math.max(2,delay)*1000+Math.random()*300))
      }
    }
  }
  const [rawOverview,rawAgreements,rawClaims]=await Promise.all([
    readView('get_overview'),readView('list_agreements'),readView('list_claims')
  ])
  const readMs = Math.max(1, Math.round(performance.now() - tRead));

  const overviewObj = (toPlain(rawOverview) as Record<string, unknown>) || {};
  const ownerAddress = String(overviewObj.owner ?? '');
  const providersArr = (overviewObj.providers as Array<Record<string, unknown>>) || [];



  const parsedAgList = toPlain(rawAgreements) as Array<Record<string, unknown>>;
  const parsedClList = toPlain(rawClaims) as Array<Record<string,unknown>>
  if(!Array.isArray(parsedClList)||!Array.isArray(parsedAgList)||!ownerAddress||
     parsedClList.length!==Number(overviewObj.claims_count)||parsedAgList.length!==Number(overviewObj.agreements_count))
    throw Error('Incomplete contract snapshot')
  const agreements: Agreement[] = parsedAgList.map((row) => {
    const aid = Number(row.agreement_id ?? 1);
    const agTx=contractTxs.find(t=>t.proof?.method==="create_agreement"&&t.proof.id===aid)
    const budget = Number(row.credit_budget ?? 0);
    const paid = Number(row.credits_paid ?? 0);
    if(!row.agreement_id||!Number.isSafeInteger(budget)||budget<=0||row.credits_paid==null||!Number.isSafeInteger(paid)||paid<0||paid>budget||typeof row.active!=='boolean'||!row.client_address||!row.provider_address)throw Error('Incomplete agreement')
    return {
      agreement_id: aid,
      provider_name: String(row.provider_name ?? 'Unknown Provider'),
      provider_address: String(row.provider_address ?? '0x0000000000000000000000000000000000000000'),
      client_address: String(row.client_address ?? ownerAddress),
      allowed_domain: String(row.allowed_domain ?? ''),
      sla_policy: String(row.sla_policy ?? ''),
      credit_budget: budget,
      credits_paid: paid,
      remaining_budget: Number(row.remaining_budget ?? Math.max(0, budget - paid)),
      active: Boolean(row.active),
      total_claims: Number(row.total_claims ?? 0),
      breach_claims: Number(row.breach_claims ?? 0),
      tx_hash: agTx?.hash??'',
      created_at: agTx?.created_at??'',
    };
  });

  const agById = new Map(agreements.map((a) => [a.agreement_id, a]));

  const claims: IncidentClaim[] = parsedClList.map((row) => {
    const aid = Number(row.agreement_id ?? 1);
    const cid = Number(row.claim_id ?? 1);
    const ag = agById.get(aid);
    const clTx=contractTxs.find(t=>t.proof?.method===(row.appealed?'appeal_claim':'submit_claim')&&
      t.proof.id===cid&&t.proof.verdict===row.verdict&&t.proof.credit===Number(row.credit_awarded))
    if(!row.claim_id||!row.agreement_id||!ag||row.payout_bps==null||row.credit_awarded==null||!row.verdict||typeof row.appealed!=='boolean')throw Error('Incomplete claim')
    return {
      claim_id: cid,
      agreement_id: aid,
      provider_name: ag?.provider_name ?? `Agreement #${aid}`,
      claimant: String(row.claimant ?? ''),
      evidence_url: String(row.evidence_url ?? ''),
      claimant_note: String(row.claimant_note ?? ''),
      verdict: String(row.verdict ?? 'UNKNOWN') as Verdict,
      severity: String(row.severity ?? 'NONE') as Severity,
      payout_bps: Number(row.payout_bps ?? 0),
      credit_awarded: Number(row.credit_awarded ?? 0),
      rationale: String(row.rationale ?? ''),
      appealed: Boolean(row.appealed),
      appeal_url: String(row.appeal_url ?? ''),
      appeal_verdict: String(row.appeal_verdict ?? ''),
      appeal_severity: String(row.appeal_severity ?? ''),
      appeal_rationale: String(row.appeal_rationale ?? ''),
      tx_hash: clTx?.hash??'',
      timestamp: clTx?.created_at??'',
      is_live_onchain: true,
      validators_agreed: clTx?.votes.filter(v=>v.vote==='agree').length??0,
      validators_total: clTx?.votesCount??0,
    };
  });

  ops.push({
    uid: nextOpId('op-read'),
    ts: formatOpTimestamp(),
    node: 'STATE',
    operation: `readContract(overview, slas, claims)`,
    latencyMs: readMs,
    status: `${agreements.length} sla · ${claims.length} cl`,
    tone: 'violet',
  });

  return {
    chainIdHex,
    blockNumber,
    ownerAddress,
    contractTxs,
    agreements,
    claims,
    reliabilityBps:Number(providersArr.find(p=>p.provider_name===claims.at(-1)?.provider_name)?.reliability_bps??NaN),
    ops,
    totalLatencyMs: Math.max(blockRes.latencyMs, txsRes.latencyMs) + readMs,
  };
}

export interface TxExecutionProgress {
  phase: string;
  txHash?: string;
  detail: string;
}

export async function executeContractWrite(
  wallet: WalletSession,
  functionName: 'submit_claim' | 'create_agreement' | 'appeal_claim' | 'set_agreement_active',
  args: Array<string | number | boolean>,
  onOpLog: (op: RealChainOp) => void,
  onProgress: (progress: TxExecutionProgress) => void
): Promise<{ txHash: string; status: string }> {
  if(TEST_REVIEW)throw Error('Read-only Studio test copy')
  if(Number((await rawRpc<string>('eth_chainId')).result)!==61999)throw Error('Wrong Studio network')
  if(wallet.kind!=='studio')await verifyWallet(wallet.address)
  const client = getWriteClient(wallet);
  const {distribution,feeValue}=await client.estimateTransactionFees({})
  if(wallet.kind==='studio')await ensureStudioFunding(wallet.address,onOpLog,feeValue)
  const addr = CONTRACT_ADDRESS as Address;

  onProgress({
    phase: 'SIGNING',
    detail: `Signing ${functionName} with ${wallet.address.slice(0, 8)}…${wallet.address.slice(-4)}`,
  });

  if(wallet.kind!=='studio')await verifyWallet(wallet.address)
  const tSubmit = performance.now();
  const txHash = (await client.writeContract({
    fees:{distribution,feeValue},
    address: addr,
    functionName,
    args,
  })) as `0x${string}`;
  const submitMs = Math.max(1, Math.round(performance.now() - tSubmit));

  onOpLog({
    uid: nextOpId('tx-send'),
    ts: formatOpTimestamp(),
    node: 'WRITE',
    operation: `${functionName}(${txHash.slice(0, 10)}…)`,
    latencyMs: submitMs,
    status: 'tx.broadcast',
    tone: 'violet',
    txHash,
  });

  onProgress({
    phase: 'CONSENSUS',
    txHash,
    detail: `Tx ${txHash.slice(0, 14)}… broadcasted — polling GenLayer validators…`,
  });

  let lastStatus = 'PENDING';
  for (let attempt = 0; attempt < 55; attempt++) {
    await new Promise((r) => setTimeout(r, 5000));
    const tPoll = performance.now();
    try {
      const tx = await client.getTransaction({
        hash: txHash as Parameters<typeof client.getTransaction>[0]['hash'],
      });
      const pollMs = Math.max(1, Math.round(performance.now() - tPoll));
      const receipt=tx as unknown as {statusName?:string;status_name?:string;txExecutionResultName?:string}
      const phase=String(receipt.statusName??receipt.status_name??'PENDING').toUpperCase()
      const terminal=['ACCEPTED','FINALIZED'].includes(phase)
      const statusStr=terminal&&receipt.txExecutionResultName!=='FINISHED_WITH_RETURN'
        ? (receipt.txExecutionResultName||'UNVERIFIED') : phase

      if (statusStr !== lastStatus) {
        lastStatus = statusStr;
        const isDone = statusStr === 'ACCEPTED' || statusStr === 'FINALIZED';
        const isFail =
          terminal&&!isDone || ['CANCELED','CANCELLED','FAILED','REVERTED','ERROR'].includes(statusStr) ||
          statusStr === 'UNDETERMINED' ||
          statusStr.includes('TIMEOUT');

        onOpLog({
          uid: nextOpId('tx-poll'),
          ts: formatOpTimestamp(),
          node: 'QUORUM',
          operation: `consensus(${txHash.slice(0, 10)}…)`,
          latencyMs: pollMs,
          status: statusStr.toLowerCase(),
          tone: isFail ? 'breach' : isDone ? 'ok' : 'violet',
          txHash,
        });

        onProgress({
          phase: statusStr,
          txHash,
          detail: isDone
            ? `Consensus status ${statusStr} · refreshing contract state`
            : `GenLayer consensus phase: ${statusStr}…`,
        });

        if (isDone || isFail) {
          return { txHash, status: statusStr };
        }
      }
    } catch {
      if(attempt%4===0)onProgress({phase:'RECONNECTING',txHash,detail:'Waiting for Studio RPC. The transaction has already been sent.'})
    }
  }

  return { txHash, status: lastStatus };
}
