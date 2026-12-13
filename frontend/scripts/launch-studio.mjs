// Windows-only Studio deployment. No private key is logged or written to the repository.
import {execFileSync} from 'node:child_process'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {createClient,createAccount,generatePrivateKey} from 'genlayer-js'
import {studionet} from 'genlayer-js/chains'
const endpoint='http://127.0.0.1:5173/api/genlayer'
const dir=join(process.env.LOCALAPPDATA,'SLAGuard','Studio')
const file=join(dir,'release-v2.json')
const keyFile=join(dir,'release-v2.dpapi')
const protect=(input,script)=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{input,windowsHide:true,encoding:'utf8'}).trim()
const dpapi='[void][System.Reflection.Assembly]::LoadWithPartialName("System.Security"); $s=[Console]::In.ReadToEnd(); '
const encrypt=k=>protect(k,dpapi+'[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($s),$null,0))')
const decrypt=v=>protect(v,dpapi+'[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($s),$null,0))')
async function run(){
  const flag=process.argv[2]
  assert(['--deploy','--check','--test-scope','--exercise','--resume'].includes(flag))
  const code=await readFile(new URL('../../contracts/slaguard.py',import.meta.url))
  const digest=createHash('sha256').update(code).digest('hex')
  await mkdir(dir,{recursive:true})
  if(flag==='--deploy'){
    const key=generatePrivateKey()
    const encrypted=encrypt(key)
    if(decrypt(encrypted)!==key)throw Error('Key verification failed')
    await writeFile(keyFile,encrypted,{flag:'wx'})
    await writeFile(file,JSON.stringify({digest}),{flag:'wx'})
  }
  const release=JSON.parse(await readFile(file,'utf8'))
  assert.equal(release.digest,digest)
  const save=async()=>writeFile(file,JSON.stringify(release,null,2))
  const privateKey=decrypt(await readFile(keyFile,'utf8'))
  const account=createAccount(privateKey)
  const client=createClient({chain:studionet,endpoint,account})
  assert.equal(await client.getChainId(),61999)
  console.log('Studio owner',account.address)
  if(!release.hash){
    assert(['--deploy','--resume'].includes(flag))
    if(release.submitting)throw Error('Check existing broadcast before retrying')
    if(await client.getBalance({address:account.address})<200000000000000000n){
      await client.request({method:'sim_fundAccount',params:[account.address,1e18]})
      await sleep(4000)
    }
    const {distribution,feeValue}=await client.estimateTransactionFees({})
    release.submitting=true
    await save()
    release.hash=await client.deployContract({fees:{distribution,feeValue},code:new Uint8Array(code),args:[]})
    await save()
  }
  console.log('Deployment',release.hash)
  for(let i=0;i<50;i++){
    const tx=await client.getTransaction({hash:release.hash})
    console.log(tx.statusName,tx.txExecutionResultName)
    if(['ACCEPTED','FINALIZED'].includes(tx.statusName)){
      assert.equal(tx.txExecutionResultName,'FINISHED_WITH_RETURN')
      release.address=tx.to_address
      await save()
      break
    }
    await sleep(6000)
  }
  assert.match(release.address,/^0x[0-9a-f]{40}$/i)
  const read=functionName=>client.readContract({address:release.address,functionName,args:[],jsonSafeReturn:true})
  const overview=await read('get_overview')
  assert.equal(overview.owner.toLowerCase(),account.address.toLowerCase())
  console.log('Verified',release.address,overview.agreements_count,overview.claims_count,digest)
  if(!['--exercise','--test-scope'].includes(flag))return
  const {createServer}=await import('vite')
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}})
  globalThis.window={location:{origin:'http://127.0.0.1:5173',search:''}}
  try{
    const config=await server.ssrLoadModule('/src/data/slaguard.ts')
    assert.equal(config.CONTRACT_ADDRESS,release.address)
    const api=await server.ssrLoadModule('/src/lib/genlayer.ts')
    const wallet={kind:'studio',privateKey,address:account.address,label:'Studio',balanceGen:'—'}
    async function send(method,args){
      if(release[method]){
        const tx=await client.getTransaction({hash:release[method]})
        console.log(method,tx.statusName,tx.txExecutionResultName)
        assert.equal(tx.txExecutionResultName,'FINISHED_WITH_RETURN')
        assert(['ACCEPTED','FINALIZED'].includes(tx.statusName))
        return
      }
      await sleep(8000)
      const result=await api.executeContractWrite(wallet,method,args,()=>{},p=>{
        console.log(method,p.phase,p.txHash||'')
        if(p.txHash&&!release[method]){
          release[method]=p.txHash
          save().catch(()=>console.error('Journal write failed'))
        }
      })
      await save()
      assert(['ACCEPTED','FINALIZED'].includes(result.status))
    }
    if(flag==='--test-scope'){
      assert.equal(release.address,'0x44854147CfD941f0973c2CD6009A1Bc122eDb549')
      const before=(await read('list_claims')).find(c=>Number(c.claim_id)===1)
      assert.equal(before.claimant.toLowerCase(),account.address.toLowerCase())
      assert(!before.appealed)
      assert(!release.scopeTest)
      const result=await api.executeContractWrite(wallet,'appeal_claim',[1,'https://www.githubstatus.com/history',
        'Check the resolved incident of December 10, 2026, 17:04 to 17:17 UTC against the original current-status claim.'],()=>{},p=>{
        console.log('scope',p.phase,p.txHash||'')
        if(p.txHash&&!release.scopeTest){release.scopeTest=p.txHash;save().catch(()=>console.error('Journal write failed'))}
      })
      await save()
      await sleep(4500)
      const after=(await read('list_claims')).find(c=>Number(c.claim_id)===1)
      console.log('After appeal',after.appealed,after.verdict,after.credit_awarded,result.status)
      assert.deepEqual(after,before)
      return
    }
    const name='SLAGuard · Studio verification'
    await send('create_agreement',[name,account.address,'githubstatus.com','Test only. An ongoing unscheduled GitHub API outage qualifies for credits. Exclude maintenance and past incidents.',10000])
    const agreement=(await read('list_agreements')).find(a=>a.provider_name===name&&a.client_address.toLowerCase()===account.address.toLowerCase())
    assert(agreement)
    await send('submit_claim',[Number(agreement.agreement_id),'https://www.githubstatus.com/','Check current GitHub API availability at the time of submission. Exclude all past incidents.'])
    const claims=await read('list_claims')
    console.log('Verified claims',claims.map(c=>[c.claim_id,c.verdict,c.credit_awarded]))
    assert(claims.some(c=>Number(c.agreement_id)===Number(agreement.agreement_id)))
  }finally{await server.close()}
}
run().catch(e=>{console.error((e.shortMessage||e.message).slice(0,300).replace(/0x[0-9a-f]{64}/gi,'[redacted]'));process.exitCode=1})
