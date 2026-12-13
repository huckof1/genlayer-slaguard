import { parseEventLogs, createPublicClient, http, formatEther, type Abi } from 'viem'
import { createClient, abi } from 'genlayer-js';
import { testnetBradbury } from 'genlayer-js/chains';
import type { Address } from 'viem';
import { formatOpTimestamp, type RealChainOp } from './genlayer';
import { decodeStaking } from './activity'

export const BRADBURY_RPC = 'https://rpc.bradbury.genlayer.com';
export const BRADBURY_EXPLORER = 'https://scan.testnet-chain.genlayer.com';

export interface BradburyValidator {
  address: string;
  moniker: string;
  status: 'active' | 'quarantined' | 'inactive';
  vStakeGen: number;
  dStakeGen: number;
  totalStakeGen: number;
}

export interface BradburyNetworkSnapshot {
  blockNumber: number;
  currentEpoch: number;
  totalValidators: number;
  activeCount: number;
  quarantinedCount: number;
  inactiveCount: number;
  totalStakedGen: number;
  validatorMinStake: string;
  validators: BradburyValidator[];
  ops: RealChainOp[];
  latencyMs: number;
}

let brSeq = 0;
function nextBrId(prefix: string): string {
  brSeq += 1;
  return `${prefix}-${Date.now()}-${brSeq}`;
}

function getBradburyEndpoint(): string {
  // Both Vite modes serve this route. Static deployments need the same reverse proxy.
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/api/bradbury`;
  }
  return BRADBURY_RPC;
}

function getBradburyClient() {
  return createClient({
    chain: testnetBradbury,
    endpoint: getBradburyEndpoint(),
  });
}

export async function fetchBradburyBlockTick(): Promise<{
  blockNumber: number;
  latencyMs: number;
  op: RealChainOp;
}> {
  const client = getBradburyClient();
  const t0 = performance.now();
  const [bn,chain]=await Promise.all([client.getBlockNumber(),client.getChainId()])
  if(Number(chain)!==4221)throw Error('Wrong Bradbury network')
  const latencyMs = Math.max(1, Math.round(performance.now() - t0));
  const blockNumber = Number(bn);
  return {
    blockNumber,
    latencyMs,
    op: {
      uid: nextBrId('br-block'),
      ts: formatOpTimestamp(),
      node: 'BRADBURY',
      operation: 'getBlockNumber() · chain 4221',
      latencyMs,
      status: `#${blockNumber.toLocaleString('en-US')}`,
      tone: 'ok',
    },
  };
}

/**
 * Fetches 100% REAL validator counts, real monikers, real GEN stake, and real epoch info
 * directly from GenLayer Bradbury Testnet (chain 4221, rpc.bradbury.genlayer.com).
 */
export async function fetchBradburyRoster() {
  const client = getBradburyClient();
  const ops: RealChainOp[] = [];

  const t0 = performance.now();
  const [blockBig, epochInfo, joinedList, activeList, quarantinedList,chain] = await Promise.all([
    client.getBlockNumber(),
    client.getEpochInfo(),
    client.getJoinedValidators(),
    client.getActiveValidators(),
    client.getQuarantinedValidators(),client.getChainId(),
  ]);
  if(Number(chain)!==4221)throw Error('Wrong Bradbury network')
  const coreMs = Math.max(1, Math.round(performance.now() - t0));

  const blockNumber = Number(blockBig);
  const activeSet = new Set(activeList.map((a) => a.toLowerCase()));
  const quarSet = new Set(quarantinedList.map((a) => a.toLowerCase()));

  // Combine joined + active + quarantined cleanly without duplicates
  const uniqueMap = new Map<string, Address>();
  for (const a of [...activeList, ...quarantinedList, ...joinedList]) {
    const key = a.toLowerCase();
    if (!uniqueMap.has(key)) uniqueMap.set(key, a);
  }
  const allAddresses = Array.from(uniqueMap.values());

  ops.push({
    uid: nextBrId('br-core'),
    ts: formatOpTimestamp(),
    node: 'BRADBURY',
    operation: 'getActiveValidators() + getEpochInfo()',
    latencyMs: coreMs,
    status: `${activeList.length}/${allAddresses.length} active`,
    tone: 'ok',
  });

  // Fetch real on-chain validator metadata (moniker, vStake, dStake) in parallel chunks of 10
  const roster=allAddresses.map((address):BradburyValidator=>({
    address, moniker:address.slice(0,8)+'…'+address.slice(-4),
    status:quarSet.has(address.toLowerCase())?'quarantined':activeSet.has(address.toLowerCase())?'active':'inactive',
    vStakeGen:NaN,dStakeGen:NaN,totalStakeGen:NaN
  }))
  return {roster,epochInfo,blockNumber,ops,coreMs}
}

export async function loadStake({roster,epochInfo,blockNumber,coreMs}:Awaited<ReturnType<typeof fetchBradburyRoster>>):Promise<BradburyNetworkSnapshot>{
  const contract=testnetBradbury.stakingContract
  if(!contract)throw Error('Missing Bradbury staking contract')
  const client=createPublicClient({transport:http(getBradburyEndpoint(),{timeout:12000,retryCount:1})})
  const ops:RealChainOp[]=[]
  const tInfo=performance.now()
  const validators:BradburyValidator[]=[]
  // Read the same two contract views used by getValidatorInfo, without deposit history.
  const height=BigInt(blockNumber)
  for(let i=0;i<roster.length;i+=6){
    const batch=await Promise.all(roster.slice(i,i+6).map(async row=>{
      const address=row.address as Address
      const [stake,identity]=await Promise.allSettled([
        client.readContract({address:contract.address,abi:contract.abi as Abi,
          functionName:'validatorView',args:[address],blockNumber:height}),
        client.readContract({address,abi:abi.VALIDATOR_WALLET_ABI as Abi,
          functionName:'getIdentity',blockNumber:height})
      ])
      const name=identity.status==='fulfilled'?(identity.value as {moniker?:string})?.moniker?.trim():undefined
      const info={...row,moniker:name||row.moniker}
      if(stake.status==='rejected')return info
      const view=stake.value as {vStake:bigint;dStake:bigint}
      return {...info,vStakeGen:Number(formatEther(view.vStake)),dStakeGen:Number(formatEther(view.dStake)),
        totalStakeGen:Number(formatEther(view.vStake+view.dStake))}
    }))
    validators.push(...batch)
  }
  const infoMs = Math.max(1, Math.round(performance.now() - tInfo));

  // Sort by highest real GEN stake descending
  validators.sort((a, b) => b.totalStakeGen - a.totalStakeGen);

  const totalStakedGen = !validators.length?NaN:Math.round(
    validators.reduce((sum, v) => sum + v.totalStakeGen, 0)
  );
  const activeCount = validators.filter((v) => v.status === 'active').length;
  const quarantinedCount = validators.filter((v) => v.status === 'quarantined').length;
  const inactiveCount = validators.filter((v) => v.status === 'inactive').length;

  ops.push({
    uid: nextBrId('br-stake'),
    ts: formatOpTimestamp(),
    node: 'STAKING',
    operation: `validatorView + identity @ #${blockNumber}`,
    latencyMs: infoMs,
    status: !Number.isFinite(totalStakedGen)? "Incomplete stake" : `${(totalStakedGen / 1_000_000).toFixed(2)}M GEN`,
    tone: 'violet',
  });

  return {
    blockNumber,
    currentEpoch: Number(epochInfo.currentEpoch),
    totalValidators: validators.length,
    activeCount,
    quarantinedCount,
    inactiveCount,
    totalStakedGen,
    validatorMinStake: epochInfo.validatorMinStake,
    validators,
    ops,
    latencyMs: coreMs + infoMs,
  };
}

export async function readVotes(height:number) {
  const client=getBradburyClient()
  const contract=testnetBradbury.consensusMainContract
  if(!contract)throw Error('Bradbury consensus unavailable')
  const from=Math.max(0,height-63)
  const logs=await client.getLogs({address:contract.address,fromBlock:BigInt(from),toBlock:BigInt(height)})
  const decoded=parseEventLogs({abi:contract.abi as import("viem").Abi,logs,eventName:['VoteCommitted','VoteRevealed'],strict:true})
  return {from,height,events:decoded.flatMap(log=>{
    const args=log.args as {validator?:string;voteType?:number;txId?:string}
    if(!args.validator||!log.transactionHash||log.blockNumber===null)return []
    return [{key:log.transactionHash+'-'+log.logIndex,address:args.validator.toLowerCase(),
      action:log.eventName==='VoteCommitted'?'Commit':'Reveal',vote:args.voteType,
      hash:log.transactionHash,block:Number(log.blockNumber),id:args.txId}]
  }).reverse()}
}
export type Votes=Awaited<ReturnType<typeof readVotes>>

export async function readStakingEvents(from:number, height:number) {
  const contract=testnetBradbury.stakingContract
  if(!contract)throw Error('Bradbury staking unavailable')
  const logs=await getBradburyClient().getLogs({
    address:contract.address,fromBlock:BigInt(from),toBlock:BigInt(height)
  })
  return decodeStaking(logs,contract.abi as Abi)
}
