// Run from frontend with Vite already serving the RPC proxies. Read-only.
import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({
  configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',
  optimizeDeps:{noDiscovery:true,include:[]}
})
const lifecycle=process.argv.includes('--lifecycle')
globalThis.window={location:{origin:'http://127.0.0.1:5173',search:lifecycle?'?review=lifecycle':process.argv.includes('--review')?'?review=studio':''}}
try {
  const br=await server.ssrLoadModule('/src/lib/bradbury.ts')
  const studio=await server.ssrLoadModule('/src/lib/genlayer.ts')
  const {validateUrlAgainstDomain:check}=await server.ssrLoadModule('/src/data/slaguard.ts')
  assert(check('https://www.example.org/status','example.org').valid)
  assert(!check('https://example.org.invalid/','example.org').valid)
  assert(!check('https://example.org@invalid.org/','example.org').valid)
  const [network,contract]=await Promise.allSettled([
    (async()=>{
      const core=await br.fetchBradburyRoster()
      const rows=core.roster
      const addresses=new Set(rows.map(v=>v.address.toLowerCase()))
      assert.equal(addresses.size,rows.length)
      const votes=await br.readVotes(core.blockNumber)
      const staking=await br.readStakingEvents(votes.from,votes.height)
      console.log('Staking logs',staking.changes.length)
      assert(staking.changes.every(e=>e.block>=votes.from&&e.block<=votes.height&&e.hash))
      assert.equal(new Set(votes.events.map(e=>e.key)).size,votes.events.length)
      assert(votes.events.every(e=>e.block>=votes.from&&e.block<=votes.height&&['Commit','Reveal'].includes(e.action)))
      console.log('Bradbury',votes.from,votes.height,rows.length,'addresses',votes.events.length,'events',new Set(votes.events.map(e=>e.address)).size,'participants')
      const data=await br.loadStake(core)
      assert.equal(data.activeCount+data.inactiveCount+data.quarantinedCount,rows.length)
      assert.deepEqual(new Set(data.validators.map(v=>v.address.toLowerCase())),addresses)
      assert.equal(Number.isFinite(data.totalStakedGen),rows.length>0&&data.validators.every(v=>Number.isFinite(v.totalStakeGen)))
      console.log('Active / inactive / quarantine / GEN',data.activeCount,data.inactiveCount,data.quarantinedCount,data.totalStakedGen)
    })(),
    (async()=>{
      const s=await studio.fetchLiveOnChainState()
      assert.equal(Number(s.chainIdHex),61999)
      if(lifecycle){
        const claim=s.claims.find(c=>c.claim_id===1)
        assert.equal(claim?.appealed,true)
        assert.equal(claim?.tx_hash,'0x1ec31940620a1dfbec36f75519aff5f515146f775ad83137cf9f7b580d25a7b7')
        assert.equal(claim.credit_awarded,2500)
        assert.equal(s.contractTxs.find(t=>t.hash===claim.tx_hash)?.proof?.method,'appeal_claim')
        assert.equal(s.contractTxs.find(t=>t.proof?.method==='submit_claim'&&t.proof.id===1)?.proof.credit,2500)
      }
      for(const a of s.agreements){
        assert.equal(a.credit_budget-a.credits_paid,a.remaining_budget)
        const claims=s.claims.filter(c=>c.agreement_id===a.agreement_id)
        assert.equal(a.total_claims,claims.length)
        assert.equal(a.credits_paid,claims.reduce((sum,c)=>sum+c.credit_awarded,0))
      }
      for(const c of s.claims){
        const tx=s.contractTxs.find(t=>t.hash===c.tx_hash)
        if(process.argv.includes('--review')&&c.claim_id===1){
          assert.equal(tx?.proof?.method,'appeal_claim')
          assert.equal(tx.proof.credit,2500)
          assert.equal(s.contractTxs.find(t=>t.proof?.method==='submit_claim'&&t.proof.id===1)?.proof.credit,0)
        }
        assert.equal(c.validators_total,tx?.votesCount??0)
        assert(c.validators_agreed<=c.validators_total)
      }
      console.log('Studio',s.blockNumber,s.agreements.length,'agreements',s.claims.length,'claims',s.contractTxs.length,'transactions')
    })()
  ])
  for(const result of [network,contract])if(result.status==='rejected')throw result.reason
} finally {
  await server.close()
}
