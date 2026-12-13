import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { NetworkStatus } from './components/NetworkStatus'
import { changesInRoster, changesInStudio, newVotes, type Change } from './lib/activity'
import { Toaster, toast } from 'sonner';
import {
  ArrowUpRight,
  ShieldCheck,
  Activity,
  Scale,
  Cpu,
} from 'lucide-react';
import {
  CONTRACT_ADDRESS, TEST_REVIEW,
  type Agreement,
  type IncidentClaim,
  type TabId,
} from './data/slaguard';
import {
  readBalance,
  connectMetaMaskWallet,
  connectStudioSigner,
  executeContractWrite,
  fetchLiveOnChainState,
  loadSavedStudioSigner,
  type RealChainOp,
  type RealContractTx,
  type TxExecutionProgress,
  type WalletSession,
} from './lib/genlayer';
import {
  readVotes, readStakingEvents, type Votes,
  fetchBradburyBlockTick,
  fetchBradburyRoster,loadStake,
  type BradburyValidator,
} from './lib/bradbury';
import { playTick, playPulse, setAudioEnabled } from './utils/sound';
import { RESEND_THEMES, buildTintMatrix } from './lib/resendTheme';
import { TopNav } from './components/TopNav';
import { AnimatedNumber } from './components/AnimatedNumber';
import { ValidatorGlobe } from './components/ValidatorGlobe';
import { GlobeValidatorsModal } from './components/GlobeValidatorsModal';
import { RealConsensusStage } from './components/RealConsensusStage';
import { VerdictHeroCard, type PayoutPreviewMode } from './components/VerdictHeroCard';
import { PayoutTiersDonut } from './components/PayoutTiersDonut';
import { RadialHealthGauge } from './components/RadialHealthGauge';
import { BlockchainLiveBar } from './components/BlockchainLiveBar';
import { ClaimsView } from './components/ClaimsView';
import { AgreementsView } from './components/AgreementsView';
import { WorkbenchView, type WorkbenchMode } from './components/WorkbenchView';

async function bounded<T>(task:Promise<T>,ms=22000){
 let id:number|undefined
 try{return await Promise.race([task,new Promise<never>((_,reject)=>{id=window.setTimeout(()=>reject(Error('RPC timeout')),ms)})])}
 finally{clearTimeout(id)}
}
const stamp=()=>new Date().toLocaleTimeString('en-GB')

type Broadcast={hash:string;method:string;args:Array<string|number|boolean>}
const pendingKey='slaguard:pending:'+CONTRACT_ADDRESS
function restoreBroadcast():Broadcast|null{
  try{
    const entry=JSON.parse(sessionStorage.getItem(pendingKey)??'null')
    return !TEST_REVIEW&&/^0x[a-f0-9]{64}$/i.test(entry?.hash)&&Array.isArray(entry.args)?entry:null
  }catch{return null}
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [payoutMode, setPayoutMode] = useState<PayoutPreviewMode>('live');
  const [budgetPreview, setBudgetPreview] = useState<number>(0);
  const [globeModalOpen, setGlobeModalOpen] = useState<boolean>(false);
  const [themeIdx, setThemeIdx] = useState<number>(0);
  const activeTheme = RESEND_THEMES[themeIdx] ?? RESEND_THEMES[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if (k === 't') {
        e.preventDefault();
        setThemeIdx((i) => (i + 1) % RESEND_THEMES.length);
      } else if (k === 'f' && activeTab === 'overview') {
        e.preventDefault();
        setGlobeModalOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab]);

  // 100% REAL GenLayer Bradbury Testnet State (chain 4221 — 49 validators, real GEN stake!)
  const [bradburyValidators, setBradburyValidators] = useState<BradburyValidator[]>([]);
  const [bradburyBlock, setBradburyBlock] = useState<number>(0);
  const [currentEpoch, setCurrentEpoch] = useState<number>(0);
  const [activeValCount, setActiveValCount] = useState<number>(0);
  const [quarantinedValCount, setQuarantinedValCount] = useState<number>(0);
  const [inactiveValCount, setInactiveValCount] = useState<number>(0);

  // 100% REAL SLAGuard Contract State (GenLayer Studio chain 61999)
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [claims, setClaims] = useState<IncidentClaim[]>([]);
  const [contractTxs, setContractTxs] = useState<RealContractTx[]>([]);
  const [ownerAddress, setOwnerAddress] = useState<string>('');
  const [studioBlock,setStudioBlock]=useState<number|null>(null)
  const [networkReady,setNetworkReady]=useState(false)
  const [studioOK,setStudioOK]=useState(false)
  const [headOK,setHeadOK]=useState(false)
  const busy=useRef(false)
  const queued=useRef(false)
  const lastRead=useRef(0)
  const [studioError,setStudioError]=useState('pending')
  const [stakeLoading,setStakeLoading]=useState(false)
  const stakeBusy=useRef(false)
  const [rosterAt,setRosterAt]=useState('')
  const [studioAt,setStudioAt]=useState('')
  const [stakeAt,setStakeAt]=useState('')
  const [rosterOK,setRosterOK]=useState(false)
  const [votes,setVotes]=useState<Votes>()
  const [voteError,setVoteError]=useState(false)
  const [changes,setChanges]=useState<Change[]>([])
  const [eventGap,setEventGap]=useState(false)
  const [stakingError,setStakingError]=useState(false)
  const stakingCursor=useRef<number|undefined>(undefined)
  const refreshNeeded=useRef(false)
  const previousVotes=useRef<Votes|undefined>(undefined)
  const previousRoster=useRef<BradburyValidator[]|null>(null)
  const previousStudio=useRef<Awaited<ReturnType<typeof fetchLiveOnChainState>>|null>(null)
  const record=useCallback((batch:Change[])=>{
    if(batch.length)setChanges(old=>[...batch.slice().reverse(),...old].slice(0,100))
  },[])
  const loadingVotes=useRef(false)
  const refreshVotes=useCallback(async(height:number)=>{
    if(loadingVotes.current)return
    loadingVotes.current=true
    try{
      const next=await bounded(readVotes(height))
      const previous=previousVotes.current
      if(previous && previous.height>height)return
      if(previous && next.from>previous.height+1)setEventGap(true)
      record(newVotes(previous,next))
      previousVotes.current=next
      setVotes(next)
      setVoteError(false)
    }
    catch{setVoteError(true)}
    finally{loadingVotes.current=false}
  },[record])
  const ticking=useRef(false)
  const [reliabilityBps,setReliabilityBps]=useState(NaN)
  const [realOps, setRealOps] = useState<RealChainOp[]>([]);
  const [rpcStatus, setRpcStatus] = useState<'idle' | 'checking' | 'online' | 'fallback'>('idle');
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [livePolling, setLivePolling] = useState<boolean>(true);

  const [wallet, setWallet] = useState<WalletSession | null>(() => TEST_REVIEW?null:loadSavedStudioSigner());
  useEffect(()=>{
    if(!wallet)return
    let valid=true
    const balance=()=>readBalance(wallet.address).then(balanceGen=>{
      if(valid)setWallet(w=>w?.address===wallet.address?{...w,balanceGen}:w)
    })
    void balance()
    const id=setInterval(()=>{if(livePolling&&!document.hidden)void balance()},30000)
    return ()=>{valid=false;clearInterval(id)}
  },[wallet?.address,livePolling])

  const [isConnectingWallet, setIsConnectingWallet] = useState<boolean>(false);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [restored]=useState(restoreBroadcast)
  const [txProgress, setTxProgress] = useState<TxExecutionProgress | null>(restored?{phase:'CHECKING',txHash:restored.hash,detail:'Restoring the last broadcast from Studio.'}:null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [isReplaying, setIsReplaying] = useState<boolean>(false);
  const [selectedClaim, setSelectedClaim] = useState<IncidentClaim | null>(null);

  const [wbMode, setWbMode] = useState<WorkbenchMode>('agreement');
  const myAgreement=[...agreements].reverse().find(a=>a.active&&a.client_address.toLowerCase()===wallet?.address.toLowerCase())
  const pendingWrite=useRef<Broadcast|null>(restored)
  const recordBroadcast=useCallback((entry:Broadcast|null)=>{
    pendingWrite.current=entry
    try{
      if(entry)sessionStorage.setItem(pendingKey,JSON.stringify(entry))
      else sessionStorage.removeItem(pendingKey)
    }catch{ /* Memory tracking remains available for this tab. */ }
  },[])
  const signing=useRef(false)
  useEffect(()=>{
    if(!pendingWrite.current||isExecuting||!livePolling)return
    const timer=setInterval(()=>{
      if(!document.hidden&&pendingWrite.current&&!busy.current)void syncLiveBlockchain(true)
    },25000)
    return ()=>clearInterval(timer)
  },[isExecuting,txProgress?.phase,livePolling])
  const [wbClaimId, setWbClaimId] = useState<number>(1);
  const [wbAgId, setWbAgId] = useState<number>(1);
  const [wbToggleActive, setWbToggleActive] = useState<boolean>(false);

  const didInitialSyncRef = useRef<boolean>(false);

  const pushRealOp = useCallback((op: RealChainOp) => {
    setRealOps((prev) => [op, ...prev].slice(0, 48));
    setLastLatencyMs(op.latencyMs);
  }, []);

  // Sync BOTH real GenLayer chains in parallel:
  // 1) GenLayer Bradbury Testnet (chain 4221) -> real 49 validators, monikers, GEN staking, epoch, block
  // 2) GenLayer Studio (chain 61999) -> real deployed SLAGuard contract (agreements, claims, Claim #1 votes)
  const syncLiveBlockchain = useCallback(
    async (silent = false, afterWrite=false) => {
      if(busy.current){if(afterWrite)queued.current=true;if(!silent)toast.message("Sync in progress");return}
      const seconds=Math.ceil((lastRead.current+20000-Date.now())/1000)
      if(!afterWrite&&seconds>0){
        if(!silent)toast.message('RPC cooldown · retry in '+seconds+'s')
        return
      }
      lastRead.current=Date.now()
      busy.current=true
      setRpcStatus('checking')
      const results=await Promise.allSettled([
        bounded(fetchBradburyRoster()).then(core=>{
          const {roster:rows,blockNumber,epochInfo}=core
          setRosterAt(stamp());setRosterOK(true)
          setCurrentEpoch(Number(epochInfo.currentEpoch))
          setBradburyBlock(old=>Math.max(old,blockNumber))
          setHeadOK(true)
          void refreshVotes(blockNumber)
          stakingCursor.current ??= blockNumber
          const old=previousRoster.current
          const merged=rows.map(r=>{
            const info=old?.find(v=>v.address.toLowerCase()===r.address.toLowerCase())
            return info?{...info,status:r.status}:r
          })
          record(changesInRoster(old,merged,blockNumber))
          previousRoster.current=merged
          setBradburyValidators(merged)
          if(!old || merged.length!==old.length || merged.some(v=>!Number.isFinite(v.totalStakeGen)))setNetworkReady(false)
          setActiveValCount(rows.filter(r=>r.status==='active').length)
          setInactiveValCount(rows.filter(r=>r.status==='inactive').length)
          setQuarantinedValCount(rows.filter(r=>r.status==='quarantined').length)
          core.ops.forEach(pushRealOp)
          if(stakeBusy.current){refreshNeeded.current=true;return}
          stakeBusy.current=true;setStakeLoading(true)
          void bounded(loadStake(core),90000).then(b=>{
            // Slow stake reads may overlap another poll. Keep newer statuses and reject a changed membership.
            const current=previousRoster.current
            const byAddress=new Map(current?.map(r=>[r.address.toLowerCase(),r]))
            if(!current || byAddress.size!==b.validators.length || b.validators.some(v=>!byAddress.has(v.address.toLowerCase())))return
            const updated=b.validators.map(v=>({...v,status:byAddress.get(v.address.toLowerCase())!.status}))
            record(changesInRoster(current,updated,b.blockNumber))
            previousRoster.current=updated
            setBradburyValidators(updated)
            setStakeAt(stamp())
            setNetworkReady(Number.isFinite(b.totalStakedGen))
            b.ops.forEach(pushRealOp)
          }).catch(()=>setNetworkReady(false)).finally(()=>{stakeBusy.current=false;setStakeLoading(false)})
        }).catch(e=>{setRosterOK(false);throw e}),
        bounded(fetchLiveOnChainState()).then(s=>{
          record(changesInStudio(previousStudio.current,s))
          previousStudio.current=s
          setStudioBlock(s.blockNumber)
          setStudioOK(true);setStudioAt(stamp())
          setAgreements(s.agreements)
          setClaims(s.claims)
          setSelectedClaim(old=>s.claims.find(c=>c.claim_id===old?.claim_id)??null)
          setOwnerAddress(s.ownerAddress)
          setContractTxs(s.contractTxs)
          setReliabilityBps(s.reliabilityBps)
          setTxProgress(prev=>{
            if(!prev?.txHash)return prev
            const tx=s.contractTxs.find(t=>t.hash===prev.txHash)
            if(tx?.executionError)return {...prev,phase:tx.status,detail:tx.executionError}
            if(tx?.status==='FINALIZED'&&prev.phase==='ACCEPTED')return {...prev,phase:tx.status}
            return prev
          })
          const pending=pendingWrite.current
          const linked=s.contractTxs.find(t=>t.hash===pending?.hash)
          if(pending&&linked&&!signing.current){
            const ag=s.agreements.find(a=>a.tx_hash===pending.hash)
            const claim=s.claims.find(c=>c.tx_hash===pending.hash)
            const changed=pending.method==='set_agreement_active'&&s.agreements.find(a=>a.agreement_id===pending.args[0]&&a.active===pending.args[1])
            if(/ERROR|FAIL|CANCEL|REVERT|UNDETERMINED/.test(linked.status)){
              recordBroadcast(null)
              setTxProgress({phase:linked.status,txHash:pending.hash,detail:linked.executionError||'The contract did not complete this operation.'})
            }else if(['ACCEPTED','FINALIZED'].includes(linked.status)&&(ag||claim||changed)){
              recordBroadcast(null)
              if(ag){setWbAgId(ag.agreement_id);setWbMode('claim')}
              if(claim){setWbClaimId(claim.claim_id);setPayoutMode('live')}
              const detail=ag?'SLA #'+ag.agreement_id+' registered · '+ag.provider_name:
                claim?'Claim #'+claim.claim_id+' · '+claim.verdict+' · '+claim.credit_awarded+' cr':
                'SLA #'+pending.args[0]+(pending.args[1]?' resumed':' paused')
              setTxProgress({phase:linked.status,txHash:pending.hash,detail})
              toast.success(detail)
            }
          }
          s.ops.forEach(pushRealOp)
        }).catch(e=>{setStudioOK(false);setStudioError(/rate limit|429/i.test(String(e))?'RPC rate limit · stale':'RPC error · stale');throw e})
      ])
      busy.current=false
      if(queued.current){queued.current=false;void syncLiveBlockchain(true,true);return}
      const ok=results.every(r=>r.status==='fulfilled')
      setRpcStatus(ok?'online':'fallback')
      if(!silent)ok?toast.success('Snapshots refreshed'):toast.error('Incomplete sync · check network status')
    },
    [pushRealOp,refreshVotes,record]
  );

  useEffect(() => {
    if (didInitialSyncRef.current) return;
    didInitialSyncRef.current = true;
    syncLiveBlockchain(true);
  }, [syncLiveBlockchain]);

  useEffect(()=>{
    if(!livePolling||!bradburyBlock)return
    const update=()=>{if(!document.hidden&&votes?.height!==bradburyBlock)void refreshVotes(bradburyBlock)}
    void update()
    const timer=setInterval(update,7000)
    return ()=>clearInterval(timer)
  },[livePolling,bradburyBlock,votes?.height])

  // Read new staking logs only. A missed interval falls back to snapshot reconciliation.
  const scanning=useRef(false)
  useEffect(()=>{
    if(!livePolling||document.hidden||!bradburyBlock||scanning.current)return
    const cursor=stakingCursor.current
    if(cursor===undefined||cursor>=bradburyBlock)return
    const from=Math.max(cursor+1,bradburyBlock-63)
    if(from>cursor+1){setEventGap(true);refreshNeeded.current=true}
    scanning.current=true
    void bounded(readStakingEvents(from,bradburyBlock),12000).then(batch=>{
      record(batch.changes)
      stakingCursor.current=bradburyBlock
      setStakingError(false)
      if(batch.refresh)refreshNeeded.current=true
    }).catch(()=>setStakingError(true)).finally(()=>{scanning.current=false})
  },[bradburyBlock,livePolling,record])

  // Real 5-second live Bradbury Testnet block poller
  useEffect(() => {
    if (!livePolling) return;
    const interval = window.setInterval(async () => {
      if(document.hidden||ticking.current)return
      if(refreshNeeded.current&&!busy.current&&!stakeBusy.current&&Date.now()-lastRead.current>=20000){
        refreshNeeded.current=false
        void syncLiveBlockchain(true)
      }
      ticking.current=true
      try {
        const tick = await bounded(fetchBradburyBlockTick(),12500);
        if (tick.blockNumber > 0) {
          setBradburyBlock(old=>Math.max(old,tick.blockNumber));setHeadOK(true)
          pushRealOp(tick.op);
        }
      } catch {
        setHeadOK(false)
      }finally{ticking.current=false
      }
    }, 5000);
    const refresh=()=>{if(!document.hidden)void syncLiveBlockchain(true)}
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(interval);clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  }, [livePolling, pushRealOp,syncLiveBlockchain]);

  const handleSelectPayoutMode = (mode: PayoutPreviewMode) => {
    if(payoutMode==='live')setBudgetPreview(agreements.find(a=>a.agreement_id===latestClaim?.agreement_id)?.credit_budget??0)
    setPayoutMode(mode);
    setIsReplaying(true);
    playTick(soundEnabled, mode === 'major' || mode === 'critical' ? 'alert' : 'soft');
    window.setTimeout(() => setIsReplaying(false), 600);
  };

  const handleTabChange = (tab: TabId) => {
    playTick(soundEnabled, 'soft');
    if(tab!=='claims')setSelectedClaim(null)
    setActiveTab(tab);
  };

  useEffect(()=>{
    if(wallet?.kind!=='metamask')return
    type Provider={on?:(key:string,fn:()=>void)=>void;removeListener?:(key:string,fn:()=>void)=>void}
    const eth=(window as unknown as {ethereum?:Provider}).ethereum
    const disconnect=()=>{setWallet(null);toast.message('Wallet changed · reconnect to Studio')}
    const changes=['accountsChanged','chainChanged','disconnect']
    changes.forEach(key=>eth?.on?.(key,disconnect))
    return ()=>changes.forEach(key=>eth?.removeListener?.(key,disconnect))
  },[wallet?.kind])
  const handleConnectStudio = async () => {
    setIsConnectingWallet(true);
    try {
      const session = await connectStudioSigner(pushRealOp);
      setWallet(session);
      playTick(soundEnabled, 'confirm');
      toast.success('Testnet Burner Wallet connected', {
        description: `${session.address.slice(0, 10)}…${session.address.slice(-6)} · ${session.balanceGen} tGEN`,
      });
    } catch (err) {
      toast.error('Burner Wallet error', {
        description: err instanceof Error ? err.message : 'Failed to initialize Studio account.',
      });
    } finally {
      setIsConnectingWallet(false);
    }
  };

  const handleConnectMetaMask = async () => {
    setIsConnectingWallet(true);
    try {
      const session = await connectMetaMaskWallet(pushRealOp);
      setWallet(session);
      playTick(soundEnabled, 'confirm');
      toast.success('MetaMask connected on GenLayer Studio', {
        description: `${session.address.slice(0, 10)}…${session.address.slice(-6)} · ${session.balanceGen} tGEN`,
      });
    } catch (err) {
      toast.error('MetaMask not available here', {
        description:
          err instanceof Error
            ? err.message
            : 'Open http://127.0.0.1:5173/ in Chrome/Brave with MetaMask, or use Testnet Burner Key.',
      });
    } finally {
      setIsConnectingWallet(false);
    }
  };

  const handleDisconnectWallet = () => {
    try {
      window.localStorage.setItem('slaguard_disconnected','1');
    } catch {
      // ignore
    }
    setWallet(null);
    toast.message('Wallet disconnected');
  };

  const handleExecuteOnChain = async (
    fnName: 'submit_claim' | 'create_agreement' | 'appeal_claim' | 'set_agreement_active',
    args: Array<string | number | boolean>
  ) => {
    if (!wallet) {
      toast.error('Connect a wallet first', {
        description: 'Click Connect Wallet → Testnet Burner Key or MetaMask.',
      });
      return;
    }

    if(TEST_REVIEW||signing.current||pendingWrite.current||!studioOK||!livePolling||busy.current)return
    signing.current=true
    setIsExecuting(true);
    setTxProgress({ phase: 'PREPARING', detail: `Encoding ${fnName} calldata…` });
    playTick(soundEnabled, 'soft');

    try {
      const result = await executeContractWrite(
        wallet,
        fnName,
        args,
        pushRealOp,
        (progress) => {
          if(progress.txHash)recordBroadcast({hash:progress.txHash,method:fnName,args:fnName==='set_agreement_active'?args:[]})
          setTxProgress(progress)
        }
      );

      signing.current=false
      if(!['ACCEPTED','FINALIZED'].includes(result.status)){
        if(/ERROR|FAIL|CANCEL|REVERT|UNDETERMINED/.test(result.status))recordBroadcast(null)
        setTxProgress({phase:result.status,txHash:result.txHash,detail:"Polling stopped · verify the transaction before retrying."})
        toast.warning('Transaction status · '+result.status)
        await syncLiveBlockchain(true,true)
        return
      }
      playTick(soundEnabled,'confirm')
      setTxProgress({phase:result.status,txHash:result.txHash,detail:'Waiting for contract state · do not resubmit.'})
      await syncLiveBlockchain(true,true);
    } catch (err) {
      playTick(soundEnabled, 'alert');
      const msg = err instanceof Error ? err.message : 'Transaction failed.';
      setTxProgress({ phase: 'ERROR', detail: msg });
      toast.error('Transaction error', { description: msg });
    } finally {
      signing.current=false
      setIsExecuting(false);
    }
  };

  const handleCopyAddress = async () => {
    playTick(soundEnabled, 'confirm');
    try {
      await navigator.clipboard.writeText(CONTRACT_ADDRESS);
      toast.success('Contract address copied', { description: CONTRACT_ADDRESS });
    } catch {
      toast.info('Contract', { description: CONTRACT_ADDRESS });
    }
  };

  const handleCopyCommand = async (cmd: string) => {
    playTick(soundEnabled, 'confirm');
    try {
      await navigator.clipboard.writeText(cmd);
      toast.success('CLI command copied');
    } catch {
      toast.info('Command', { description: cmd });
    }
  };

  // Single Source of Truth Real On-Chain Math
  const liveTotalBudget = agreements.reduce((sum, a) => sum + a.credit_budget, 0);
  const liveTotalPaid = agreements.reduce((sum, a) => sum + a.credits_paid, 0);
  const liveReliabilityPct = reliabilityBps / 100;
  const latestClaim = claims[claims.length - 1];
  const claimVotes=contractTxs.find(t=>t.hash===latestClaim?.tx_hash)?.votes??[]
  const agreeCount = claimVotes.filter((v) => v.vote === 'agree').length;
  const totalVotes = claimVotes.length;

  const totalStakedGen=bradburyValidators.length&&networkReady
    ? Math.round(bradburyValidators.reduce((n,v)=>n+v.totalStakeGen,0)) : NaN
  const isLiveMode = payoutMode === 'live';
  const isBreach=latestClaim?.verdict==="BREACH_CONFIRMED"
  const gaugeScore = liveReliabilityPct;

  return (
    <div
      className="resend-skin min-h-screen p-2 sm:p-3 lg:h-screen lg:overflow-hidden"
      style={
        {
          '--color-white': activeTheme.white,
          '--color-black': activeTheme.black,
          '--bfcm-bar': activeTheme.bar ?? `color-mix(in srgb, ${activeTheme.white} 20%, ${activeTheme.black})`,
          '--bfcm-bar-text': activeTheme.barText ?? activeTheme.white,
        } as React.CSSProperties
      }
    >
      {/* Exact Resend BFCM SVG color-matrix tint filter for theme-matched phosphor globe */}
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <filter id="bfcm-globe-tint" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={buildTintMatrix(activeTheme)} />
        </filter>
      </svg>

      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: activeTheme.black,
            border: `1px solid color-mix(in srgb, ${activeTheme.white} 24%, transparent)`,
            color: activeTheme.white,
            borderRadius: '4px',
            fontFamily: 'var(--font-mono)',
          },
        }}
      />

      {/* Resend BFCM-Style Fullscreen Pure-Black 3D Bradbury Globe Experience */}
      <GlobeValidatorsModal
        votes={votes}
        voteError={voteError}
        open={globeModalOpen}
        status={!livePolling?'Paused':!headOK?'Waiting for head':!rosterOK?'Roster pending / stale':voteError||stakingError?'Logs delayed':networkReady?'Roster synced':stakeLoading?'Loading stake':'Partial stake'}
        onClose={() => setGlobeModalOpen(false)}
        bradburyValidators={bradburyValidators}
        bradburyBlock={bradburyBlock}
        currentEpoch={currentEpoch}
        activeCount={activeValCount}
        quarantinedCount={quarantinedValCount}
        inactiveCount={inactiveValCount}
        totalStakedGen={totalStakedGen}
        isSyncing={rpcStatus === 'checking'}
        onCometSound={playPulse}
        tinted={themeIdx !== 0}
        latestOpUid={realOps[0]?.uid ?? null}
        studioBlock={studioBlock}
      />

      {/* Single-Screen Crisp Resend BFCM Studio Shell (Zero Scroll on Desktop!) */}
      <div
        inert={globeModalOpen}
        className="resend-shell mx-auto flex h-full max-w-[1440px] flex-col overflow-hidden"
      >
        <TopNav
          activeTab={activeTab}
          onTabChange={handleTabChange}
          rpcStatus={!livePolling?'idle':!headOK?'fallback':rpcStatus}
          blockNumber={studioBlock??0}
          wallet={wallet}
          isConnectingWallet={isConnectingWallet}
          onConnectStudio={handleConnectStudio}
          onConnectMetaMask={handleConnectMetaMask}
          onDisconnectWallet={handleDisconnectWallet}
          onPingRpc={() => syncLiveBlockchain(false)}
          onCopyAddress={handleCopyAddress}
        />

        <NetworkStatus polling={livePolling} changes={changes} gap={eventGap||stakingError||voteError}
          times={{roster:rosterAt,stake:stakeAt,studio:studioAt}}
          bradbury={!rosterOK||!headOK?rosterAt?'stale':'waiting':stakingError||voteError?'logs delayed':activeValCount+'/'+bradburyValidators.length+' active'}
          stake={Number.isFinite(totalStakedGen)&&networkReady?totalStakedGen.toLocaleString('en-US')+' GEN staked':stakeLoading?'loading stake':'stake unavailable'}
          studio={studioOK?agreements.length+' SLA · '+claims.length+(claims.length===1?' claim':' claims'):studioError}/>
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3.5 sm:px-6 lg:overflow-hidden">
          <AnimatePresence mode="wait">
            {activeTab === 'overview' && (
              <motion.div
                key="overview"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="console grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-[1fr_345px]"
              >
                <div className="contents">
                {/* LEFT MAIN STAGE */}
                <div className="flex min-h-0 flex-col gap-3">
                  {/* Compact Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h1 className="m-0 text-[19px] font-medium tracking-[-0.025em] text-white">
                          Autonomous SLA Arbiter
                        </h1>
                        <span className="rounded-full border border-[#8BE832]/25 bg-[#8BE832]/10 px-2 py-0.5 font-mono-tech text-[10px] text-[#8BE832]">
                          {!livePolling?'PAUSED':rpcStatus==='fallback'?'PARTIAL / STALE':rpcStatus==='online'&&headOK?'BRADBURY + STUDIO':'SYNCING GENLAYER'}
                        </span>
                      </div>
                      <p className="m-0 mt-0.5 truncate text-[12px] text-zinc-400">
                        Register an SLA → submit a status page → review the ruling and credits. Studio records credits only. Bradbury shows separate network activity.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if(TEST_REVIEW){handleTabChange('claims');return}
                        setWbMode(myAgreement?'claim':'agreement');
                        if(myAgreement)setWbAgId(myAgreement.agreement_id);
                        handleTabChange('workbench');
                      }}
                      className="btn-violet-glow inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium text-white"
                    >
                      <span>{TEST_REVIEW?'Inspect claims':myAgreement?'File claim':'Register SLA'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Row 1: 4 Real On-Chain KPI Tiles */}
                  <div className="metrics grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="bento-enter bento-card p-3.5">
                      <div className="flex items-center justify-between text-[11.5px] text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-zinc-500" />
                          Protected Pool
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono-tech text-[9.5px] font-semibold ${
                            isBreach ? 'bg-[#F04D29] text-white' : 'bg-[#8BE832] text-[#091202]'
                          }`}
                        >
                          {liveTotalBudget?((1-liveTotalPaid/liveTotalBudget)*100).toFixed(1)+'%':'—'}
                        </span>
                      </div>
                      <div className="mt-2 text-[24px] font-normal leading-none tracking-[-0.03em] text-white">
                        {studioBlock!==null?<AnimatedNumber value={liveTotalBudget-liveTotalPaid} suffix=" cr" />:'—'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setGlobeModalOpen(true)}
                      className="bento-enter bento-card pressable p-3.5 text-left"
                    >
                      <div className="flex items-center justify-between text-[11.5px] text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Cpu className="h-3.5 w-3.5 text-zinc-500" />
                          Bradbury active / total
                        </span>
                        <span className="rounded-full bg-[#8B5CF6]/20 px-1.5 py-0.5 font-mono-tech text-[9.5px] font-semibold text-[#C4B5FD]">
                          3D View ↗
                        </span>
                      </div>
                      <div className="mt-2 text-[24px] font-normal leading-none tracking-[-0.03em] text-white">
                        {bradburyValidators.length > 0 ? (
                          <span>
                            <AnimatedNumber value={activeValCount} />
                            <span className="text-[16px] text-zinc-500">
                              /{bradburyValidators.length}
                            </span>
                          </span>
                        ) : (
                          '…'
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTabChange('claims')}
                      className="bento-enter bento-card pressable p-3.5 text-left"
                    >
                      <div className="flex items-center justify-between text-[11.5px] text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Scale className="h-3.5 w-3.5 text-zinc-500" />
                          Recorded claims
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono-tech text-[9.5px] font-semibold ${
                            isBreach ? 'bg-[#F04D29] text-white' : 'bg-[#8BE832] text-[#091202]'
                          }`}
                        >
                          {studioBlock!==null?liveTotalPaid.toLocaleString('en-US'):'—'} cr
                        </span>
                      </div>
                      <div className="mt-2 text-[24px] font-normal leading-none tracking-[-0.03em] text-white">
                        {studioBlock!==null?<AnimatedNumber value={claims.length} suffix=" on-chain" />:'—'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTabChange('agreements')}
                      className="bento-enter bento-card pressable p-3.5 text-left"
                    >
                      <div className="flex items-center justify-between text-[11.5px] text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-zinc-500" />
                          Claims without breach
                        </span>
                        <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 font-mono-tech text-[9.5px] text-zinc-300">
                          {agreements.find(a=>a.agreement_id===latestClaim?.agreement_id)?.allowed_domain ?? '—'}
                        </span>
                      </div>
                      <div className="mt-2 text-[24px] font-normal leading-none tracking-[-0.03em] text-white">
                        <AnimatedNumber value={liveReliabilityPct} decimals={2} suffix="%" />
                      </div>
                    </button>
                  </div>

                  {/* Row 2 (Flex-1): Expandable Bradbury 3D Globe + Real Consensus Proof */}
                  <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 md:grid-cols-[0.88fr_1.12fr]">
                    <div className="bento-enter min-h-0">
                      <ValidatorGlobe
                        onCometSound={playPulse}
          votes={votes} voteError={voteError}
                        bradburyValidators={bradburyValidators}
                        bradburyBlock={bradburyBlock}
                        totalStakedGen={totalStakedGen}
                        activeCount={activeValCount}
                        quarantinedCount={quarantinedValCount}
                        activePulse={rpcStatus === 'checking' || isReplaying || isExecuting}
                        isBreachPreview={isBreach}
                        onExpandClick={() => {
                          playTick(soundEnabled, 'soft');
                          setGlobeModalOpen(true);
                        }}
                        tinted={themeIdx !== 0}
                        latestOpUid={realOps[0]?.uid ?? null}
                        studioBlock={studioBlock}
                      />
                    </div>
                    <div className="bento-enter min-h-0">
                      {latestClaim ? <RealConsensusStage
                        latestVotes={claimVotes}
                        contractTxs={contractTxs}
                        bradburyValidators={bradburyValidators}
                        latestClaim={latestClaim}
                        isSyncing={rpcStatus === 'checking' || isExecuting}
                        onInspectClaim={(c) => {
                          setSelectedClaim(c);
                          handleTabChange('claims');
                        }}
                      /> : <div className="p-6">No claim proof available</div>}
                    </div>
                  </div>

                  {/* Row 3: Compact Real RPC Operations Stream */}
                  <div className="bento-enter bento-card shrink-0 px-4 py-2.5">
                    <div className="mb-1.5 flex items-center justify-between font-mono-tech text-[10px]">
                      <span className="font-medium text-zinc-300">
                        RPC ACTIVITY
                      </span>
                      <span className="text-zinc-500">
                        {realOps.length} recent operations · Bradbury chain 4221 + Studio 61999
                      </span>
                    </div>
                    <div className="space-y-0.5 font-mono-tech text-[10.5px]">
                      {realOps.length === 0 ? (
                        <div className="py-1 text-zinc-500">
                          Connecting to GenLayer Bradbury &amp; Studio RPC…
                        </div>
                      ) : (
                        realOps.slice(0, 6).map((op) => (
                          <div
                            key={op.uid} data-event=""
                            className="rpc-row grid grid-cols-[76px_64px_1fr_54px_118px] items-center gap-2 rounded px-1 py-0.5 hover:bg-white/[0.03]"
                          >
                            <span className="truncate text-zinc-500">{op.ts}</span>
                            <span className="truncate text-zinc-300">{op.node}</span>
                            <span className="truncate text-zinc-200">{op.operation}</span>
                            <span className="text-right text-zinc-400">{op.latencyMs}ms</span>
                            <span
                              className={`truncate text-right font-medium ${
                                op.tone === 'ok'
                                  ? 'text-[#8BE832]'
                                  : op.tone === 'breach'
                                    ? 'text-[#FF7A59]'
                                    : 'text-[#B59CFF]'
                              }`}
                            >
                              {op.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                </div>
                {latestClaim && <>
                {/* RIGHT SIDE COLUMN */}
                <div className="flex min-h-0 flex-col justify-between gap-3.5">
                  <div className="bento-enter">
                    <VerdictHeroCard
                      mode={payoutMode}
                      onSelectMode={handleSelectPayoutMode}
                      latestClaim={latestClaim}
                      agreeCount={agreeCount}
                      totalVotes={totalVotes}
                      budget={isLiveMode?agreements.find(a=>a.agreement_id===latestClaim.agreement_id)?.credit_budget??0:budgetPreview}
                    />
                  </div>
                  <div className="bento-enter">
                    <PayoutTiersDonut
                      mode={payoutMode}
                      onSelectMode={handleSelectPayoutMode}
                      budget={isLiveMode?agreements.find(a=>a.agreement_id===latestClaim.agreement_id)?.credit_budget??0:budgetPreview}
                      onBudgetChange={(b) => {
                        playTick(soundEnabled, 'soft');
                        setBudgetPreview(b);if(isLiveMode)setPayoutMode('minor');
                      }}
                      livePayoutBps={latestClaim.payout_bps} liveCredit={latestClaim.credit_awarded}
                    />
                  </div>
                  {Number.isFinite(gaugeScore)&&isLiveMode&&<div className="bento-enter">
                    <RadialHealthGauge
                      scorePct={gaugeScore}
                      subtitle={
                        isLiveMode
                          ? `Provider: ${latestClaim.provider_name}`
                          : `Simulated ${String(payoutMode)} impact`
                      }
                      verdict={
                        isLiveMode
                          ? latestClaim.verdict
                          : payoutMode === 'exempt'
                            ? 'MAINTENANCE_EXEMPT'
                            : 'BREACH_CONFIRMED'
                      }
                      txRef={
                        isLiveMode
                          ? !latestClaim.tx_hash?"Unlinked":`${latestClaim.tx_hash.slice(0, 10)}…${latestClaim.tx_hash.slice(-6)}`
                          : 'Simulator'
                      }
                      isLive={isLiveMode}
                      onInspectProof={() => {
                        setSelectedClaim(latestClaim);
                        handleTabChange('claims');
                      }}
                    />
                  </div>}
                </div>
                </>}
              </motion.div>
            )}

            {activeTab === 'claims' && (
              <motion.div
                key="claims"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="flex-1 overflow-y-auto"
              >
                <ClaimsView
                  originalProof={contractTxs.find(t=>t.proof?.method==='submit_claim'&&t.proof.id===selectedClaim?.claim_id)}
                  claims={claims}
                  latestVotes={contractTxs.find(t=>t.hash===selectedClaim?.tx_hash)?.votes??[]}
                  blockNumber={studioBlock??0}
                  isSyncing={rpcStatus === 'checking'}
                  onSyncNow={() => syncLiveBlockchain(false)}
                  selectedClaim={selectedClaim}
                  onSelectClaim={setSelectedClaim}
                  onAppealClaim={(id) => {
                    setWbMode('appeal');
                    setWbClaimId(id);
                    handleTabChange('workbench');
                  }}
                  onOpenNewClaim={() => {
                    const target=myAgreement??agreements.find(a=>a.active)
                    setWbMode(target?'claim':'agreement')
                    if(target)setWbAgId(target.agreement_id)
                    handleTabChange('workbench');
                  }}
                />
              </motion.div>
            )}

            {activeTab === 'agreements' && (
              <motion.div
                key="agreements"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="flex-1 overflow-y-auto"
              >
                <AgreementsView
                  agreements={agreements}
                  blockNumber={studioBlock??0}
                  isSyncing={rpcStatus === 'checking'}
                  onSyncNow={() => syncLiveBlockchain(false)}
                  onSubmitClaimFor={(agId) => {
                    setWbMode('claim');
                    setWbAgId(agId);
                    handleTabChange('workbench');
                  }}
                  onToggleAgreement={(agId, nextActive) => {
                    setWbMode('toggle');
                    setWbAgId(agId);
                    setWbToggleActive(nextActive);
                    handleTabChange('workbench');
                  }}
                  onCreateAgreement={() => {
                    setWbMode('agreement');
                    handleTabChange('workbench');
                  }}
                />
              </motion.div>
            )}

            {activeTab === 'workbench' && (
              <motion.div
                key="workbench"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="flex-1 overflow-y-auto"
              >
                <WorkbenchView
                  agreements={agreements}
                  claims={claims}
                  blockNumber={studioBlock??0}
                  ownerAddress={ownerAddress} fresh={studioOK&&livePolling&&rpcStatus!=='checking'}
                  wallet={wallet}
                  onConnectStudio={handleConnectStudio}
                  onConnectMetaMask={handleConnectMetaMask}
                  initialMode={wbMode}
                  prefillClaimId={wbClaimId}
                  prefillAgreementId={wbAgId}
                  prefillToggleActive={wbToggleActive}
                  onCopyCommand={handleCopyCommand}
                  onExecuteOnChain={handleExecuteOnChain}
                  txProgress={txProgress}
                  isExecuting={isExecuting||!!pendingWrite.current}
                  onViewResult={()=>{
                    const claim=claims.find(c=>c.tx_hash===txProgress?.txHash)
                    if(claim)setSelectedClaim(claim)
                    handleTabChange(claim?'claims':'agreements')
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Persistent Resend-Style Live Synced Bradbury + SLAGuard Ticker Bar */}
        <BlockchainLiveBar
          bradburyBlock={bradburyBlock}
          currentEpoch={currentEpoch}
          activeValidators={activeValCount}
          totalValidators={bradburyValidators.length}
          totalStakedGen={totalStakedGen}
          studioLoaded={studioBlock!==null}
          txsCount={contractTxs.length}
          agreementsCount={agreements.length}
          claimsCount={claims.length}
          lastLatencyMs={lastLatencyMs}
          rpcStatus={rpcStatus==="online"&&(!headOK||voteError||stakingError||(!networkReady&&!stakeLoading))?"fallback":rpcStatus}
          realOps={realOps}
          livePolling={livePolling}
          onTogglePolling={() => {if(!livePolling)void syncLiveBlockchain(true);setLivePolling(!livePolling)}}
          onSyncNow={() => syncLiveBlockchain(false)}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled(setAudioEnabled(!soundEnabled))}
          onCopyContract={handleCopyAddress}
          themeName={activeTheme.name}
          onCycleTheme={() => {
            playTick(soundEnabled, 'soft');
            setThemeIdx((i) => (i + 1) % RESEND_THEMES.length);
          }}
        />
      </div>
    </div>
  );
}
