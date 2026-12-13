// Explicit opt-in. Only deploys to Studio, never accepts an existing contract or key.
import {readFile} from 'node:fs/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {createAccount,createClient,generatePrivateKey} from 'genlayer-js'
import {createServer} from 'vite'
import {studionet} from 'genlayer-js/chains'
if(!process.argv.includes('--deploy-test-copy'))throw Error('Requires --deploy-test-copy (public Studio writes)')
const endpoint='http://127.0.0.1:5173/api/genlayer'
const privateKey=generatePrivateKey()
const account=createAccount(privateKey)
const provider=createAccount().address
const client=createClient({chain:studionet,endpoint,account})
assert.equal(await client.getChainId(),61999)
const code=await readFile(new URL('../../contracts/slaguard.py',import.meta.url))
// A rolling home page without an identifiable outage cannot establish a matching appeal.
const url='https://www.githubstatus.com/incidents/53t083fsgv4t'
const incident='GitHub Actions and Pages, incident 53t083fsgv4t, 2026-12-07 19:11–19:59 UTC.'
async function settle(name,hash){
  console.log(name,hash)
  for(let i=0;i<50;i++){
    await sleep(5500)
    let tx
    try{tx=await client.getTransaction({hash})}
    catch(e){console.log('Read retry',e.shortMessage||e.name);continue}
    if(i%4===0)console.log(name,tx.statusName,tx.txExecutionResultName)
    if(['ACCEPTED','FINALIZED'].includes(tx.statusName)){
      console.log('receipt',tx.statusName,tx.txExecutionResultName)
      return tx
    }
    if(['CANCELED','UNDETERMINED','FAILED'].includes(tx.statusName))throw Error(tx.statusName)
  }
  throw Error('Polling timeout')
}
let server
async function run(){
  console.log('Temporary Studio address',account.address)
  await client.request({method:'sim_fundAccount',params:[account.address,1e18]})
  await sleep(4500)
  const {distribution,feeValue}=await client.estimateTransactionFees({})
  const fees={distribution,feeValue}
  const deploy=await settle('deploy',await client.deployContract({fees,code:new Uint8Array(code),args:[]}))
  const address=deploy.to_address
  assert.match(address,/^0x[a-f0-9]{40}$/i)
  assert.equal(deploy.txExecutionResultName,'FINISHED_WITH_RETURN')
  console.log('Test contract',address)
  const read=async(functionName,...args)=>{
    await sleep(2500)
    return client.readContract({address,functionName,args,jsonSafeReturn:true})
  }
  const overview=await read('get_overview')
  assert.equal(overview.owner.toLowerCase(),account.address.toLowerCase())
  assert.equal(Number(overview.agreements_count),0)
  // Substitute only the test deployment address in this isolated module graph.
  // No browser, file or production configuration is changed.
  globalThis.window={location:{origin:new URL(endpoint).origin,search:''}}
  server=await createServer({
    configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',
    optimizeDeps:{noDiscovery:true,include:[]},
    plugins:[{
      name:'ephemeral-studio-address',enforce:'pre',
      resolveId(id){if(id==='../data/slaguard')return 'virtual:studio-test'},
      load(id){
        if(id==='virtual:studio-test')return `export * from '/src/data/slaguard.ts'; export const CONTRACT_ADDRESS='${address}'`
      }
    }]
  })
  const {executeContractWrite,fetchLiveOnChainState}=await server.ssrLoadModule('/src/lib/genlayer.ts')
  const initial=await fetchLiveOnChainState()
  assert.equal(initial.ownerAddress.toLowerCase(),account.address.toLowerCase())
  assert.equal(initial.agreements.length,0)
  const wallet={kind:'studio',address:account.address,privateKey}
  const writes=[]
  async function write(functionName,...args){
    await sleep(7000)
    let tx
    for(let attempt=1;attempt<=3;attempt++){
      let signing=false
      try{
        tx=await executeContractWrite(wallet,functionName,args,()=>{},p=>{
          signing=true
          console.log(functionName,p.phase,p.txHash||'')
        })
        break
      }catch(e){
        // Retry only the fee read, never signing or broadcasting.
        if(signing||attempt===3||!String(e).includes('sim_getFeeConfig'))throw e
        await sleep(12000)
      }
    }
    assert(['ACCEPTED','FINALIZED'].includes(tx.status),functionName+' '+tx.status)
    writes.push(tx.txHash)
  }
  await write('create_agreement','SLAGuard integration test',provider,'githubstatus.com',
    'Unscheduled GitHub Actions or Pages disruption qualifies for service credits, including resolved incidents. Planned maintenance is exempt.',10000)
  const ag=()=>read('get_agreement',1)
  assert.equal(Number((await ag()).credit_budget),10000)
  for(const enabled of [false,true]){
    await write('set_agreement_active',1,enabled)
    assert.equal((await ag()).active,enabled)
    console.log('Verified active',enabled)
  }
  await write('submit_claim',1,url,'Assess the disruption described in this report. '+incident)
  const claim=await read('get_claim',1)
  console.log('First ruling',claim.verdict,claim.severity,claim.credit_awarded)
  assert.equal(Number((await ag()).credits_paid),Number(claim.credit_awarded))
  await write('appeal_claim',1,url,'Review the post-mortem and the impact on queued workflows during this same disruption. '+incident)
  const appeal=await read('get_claim',1)
  console.log('Appeal',appeal.appealed,appeal.verdict,appeal.appeal_verdict,appeal.credit_awarded)
  assert.equal(appeal.appealed,true)
  const final=await ag()
  assert.equal(Number(final.credits_paid),Number(appeal.credit_awarded))
  assert.equal(Number(final.remaining_budget)+Number(final.credits_paid),10000)
  const stats=await read('get_provider_stats','SLAGuard integration test')
  assert.equal(Number(stats.claims_evaluated),1)
  assert.equal(Number(stats.total_credits_issued),Number(final.credits_paid))
  const snapshot=await fetchLiveOnChainState()
  assert.equal(snapshot.agreements[0]?.tx_hash,writes[0])
  assert.equal(snapshot.claims[0]?.tx_hash,writes.at(-1))
  assert.equal(snapshot.claims[0]?.credit_awarded,Number(appeal.credit_awarded))
  assert(writes.every(hash=>snapshot.contractTxs.some(t=>t.hash===hash)))
  console.log('PASS',stats)
}
run().catch(e=>{console.error(String(e.shortMessage||e.message).replaceAll(privateKey,'[redacted]').slice(0,380));process.exitCode=1})
  .finally(()=>server?.close())
