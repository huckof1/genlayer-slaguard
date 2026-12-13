// Offline fixtures. No RPC, wallet, or public writes.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { encodeEventTopics, encodeAbiParameters, parseEther } from 'viem'
import { testnetBradbury } from 'genlayer-js/chains'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}})
try {
  const {changesInRoster,changesInStudio,newVotes,decodeStaking}=await server.ssrLoadModule('/src/lib/activity.ts')
  const {validateUrlAgainstDomain:check}=await server.ssrLoadModule('/src/data/slaguard.ts')
  const row=i=>({address:'0x'+i.toString(16).padStart(40,'0'),moniker:'Node '+i,
    status:'active',vStakeGen:100,dStakeGen:20,totalStakeGen:120})
  const roster=Array.from({length:49},(_,i)=>row(i+1))
  const diff=next=>changesInRoster(roster,next,123)
  assert.deepEqual(changesInRoster(null,roster,1),[])
  assert.deepEqual(diff(roster.slice().reverse()),[])
  assert.match(diff([...roster,row(50)])[0].text,/Node 50 joined/)
  assert.match(diff(roster.slice(1))[0].text,/Node 1 left/)
  const update=fields=>diff([{...roster[0],...fields},...roster.slice(1)])
  assert.match(update({status:'quarantined'})[0].text,/active → quarantined/)
  assert.match(update({status:'inactive'})[0].text,/active → inactive/)
  assert.match(update({vStakeGen:100.5})[0].text,/\+0\.5 GEN/)
  assert.match(update({dStakeGen:10})[0].text,/−10 GEN/)
  assert.deepEqual(update({dStakeGen:NaN,vStakeGen:NaN}),[])
  console.log('PASS roster 49 → 50, exit, reorder, quarantine, inactive, fractional stake, delegation, partial RPC')
  const abi=testnetBradbury.stakingContract.abi
  const log={topics:encodeEventTopics({abi,eventName:'ValidatorDeposit'}),
    data:encodeAbiParameters([{type:'address'},{type:'uint256'}],[row(1).address,parseEther('12.5')]),
    transactionHash:'0x'+'ab'.repeat(32),blockNumber:123n,logIndex:0,removed:false}
  const decoded=decodeStaking([log],abi)
  assert.equal(decoded.refresh,true)
  assert.match(decoded.changes[0].text,/Validator Deposit.*12.5 GEN/)
  assert.deepEqual(decodeStaking([{...log,removed:true}],abi).changes,[])
  const old={events:[{key:'a',action:'Commit',address:'a',block:122}],height:122}
  assert.deepEqual(newVotes(old,old),[])
  assert.match(newVotes(old,{events:[...old.events,{key:'b',action:'Reveal',address:'a',block:123}],height:123})[0].text,/Commit 0 · Reveal 1/)
  console.log('PASS staking ABI, refresh trigger, removed log, overlapping vote windows')
  const before={contractTxs:[{hash:'test',status:'ACCEPTED'}],agreements:[{agreement_id:1,active:true}],claims:[]}
  const next={blockNumber:123,contractTxs:[{hash:'test',status:'FINALIZED',label:'submit_claim'}],
    agreements:[{agreement_id:1,active:false},{agreement_id:2,active:true}],
    claims:[{claim_id:1,verdict:'NO_BREACH',credit_awarded:0,appealed:false}]}
  assert.deepEqual(changesInStudio(null,next),[])
  assert.deepEqual(changesInStudio(next,next),[])
  assert.equal(changesInStudio(before,next).length,4)
  assert.match(changesInStudio(next,{...next,claims:[{...next.claims[0],appealed:true}]})[0].text,/Appeal/)
  console.log('PASS Studio status, pause, registration, claim, appeal')
  for (const url of ['https://user:pass@example.org/','https://example.org.invalid/','https:example.org','https:///example.org','ftp://example.org','https://example.org@other.org'])
    assert(!check(url,'example.org').valid,url)
  assert(check('https://status.example.org/incidents/1','example.org').valid)
  globalThis.window={location:{origin:'http://localhost',search:'?review=lifecycle'}}
  server.moduleGraph.invalidateAll()
  const api=await server.ssrLoadModule('/src/lib/genlayer.ts')
  await assert.rejects(api.executeContractWrite(null,'submit_claim',[],()=>{},()=>{}),/Read-only/)
  console.log('PASS URL validation and archive write guard')
} finally {
  await server.close()
}
