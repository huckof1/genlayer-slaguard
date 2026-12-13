import { parseEventLogs, formatEther, type Abi, type Log } from 'viem'
import type { BradburyValidator, Votes } from './bradbury'
import type { LiveChainSnapshot } from './genlayer'

export type Change = {
  source: 'Bradbury' | 'Studio'
  block: number
  text: string
  hash?: string
}

export function changesInRoster(before: BradburyValidator[] | null, rows: BradburyValidator[], block: number) {
  if (!before) return []
  const known = new Map(before.map(v => [v.address.toLowerCase(), v]))
  const out: Change[] = []
  const add = (text: string) => out.push({source:'Bradbury', block, text})
  for (const row of rows) {
    const key = row.address.toLowerCase()
    const prev = known.get(key)
    known.delete(key)
    if (!prev) {
      add(row.moniker + ' joined the roster · ' + row.status)
      continue
    }
    if (prev.status !== row.status) add(row.moniker + ' · ' + prev.status + ' → ' + row.status)
    for (const field of ['vStakeGen','dStakeGen'] as const) {
      const delta = row[field] - prev[field]
      if (Number.isFinite(delta) && delta !== 0) {
        const size = Math.abs(delta).toLocaleString('en-US',{maximumSignificantDigits:10})
        add(row.moniker + (field==='vStakeGen'?' · validator stake ':' · delegated stake ') + (delta>0?'+':'−') + size + ' GEN')
      }
    }
  }
  for (const old of known.values()) add(old.moniker + ' left the roster')
  return out
}

export function changesInStudio(before: LiveChainSnapshot | null, next: LiveChainSnapshot) {
  if (!before) return []
  const out: Change[] = []
  const add = (text:string, hash?:string) => out.push({source:'Studio', block:next.blockNumber, text, hash})
  const txs = new Map(before.contractTxs.map(t=>[t.hash,t.status]))
  for (const tx of next.contractTxs) {
    if (txs.get(tx.hash)!==tx.status) add(tx.label+' · '+tx.status,tx.hash)
  }
  const agreements = new Map(before.agreements.map(a=>[a.agreement_id,a]))
  for (const a of next.agreements) {
    const old = agreements.get(a.agreement_id)
    const name = 'SLA #'+a.agreement_id+' · '+a.provider_name
    if (!old) add(name+' registered',a.tx_hash)
    else if (old.active!==a.active) add(name+(a.active?' resumed':' paused'))
  }
  const claims = new Map(before.claims.map(c=>[c.claim_id,c]))
  for (const c of next.claims) {
    const old = claims.get(c.claim_id)
    if (!old || old.appealed!==c.appealed || old.verdict!==c.verdict || old.credit_awarded!==c.credit_awarded)
      add((c.appealed?'Appeal':'Claim')+' #'+c.claim_id+' · '+c.verdict+' · '+c.credit_awarded+' cr',c.tx_hash)
  }
  return out
}

export function newVotes(previous: Votes|undefined, current: Votes): Change[] {
  if (!previous || current.height < previous.height) return []
  const seen = new Set(previous.events.map(e=>e.key))
  const fresh = current.events.filter(e=>!seen.has(e.key))
  if (!fresh.length) return []
  const commits = fresh.filter(e=>e.action==='Commit').length
  const n = new Set(fresh.map(e=>e.address)).size
  return [{source:'Bradbury',block:Math.max(...fresh.map(e=>e.block)),
    text:n+' voting address'+(n===1?'':'es')+' · Commit '+commits+' · Reveal '+(fresh.length-commits)}]
}

export function decodeStaking(logs:Log[], abi:Abi) {
  const changes:Change[] = []
  let refresh = false
  for (const log of parseEventLogs({abi,logs,strict:true})) {
    if (log.removed || log.blockNumber===null || !log.transactionHash) continue
    const {validator, amount, epoch} = log.args as {validator?:string;amount?:bigint;epoch?:bigint}
    const parts = [log.eventName.replace(/([a-z])([A-Z])/g,'$1 $2')]
    if (validator) parts.push(validator.slice(0,8)+'…'+validator.slice(-4))
    if (amount!==undefined) parts.push(formatEther(amount)+' GEN')
    if (epoch!==undefined) parts.push('epoch '+epoch)
    changes.push({source:'Bradbury',block:Number(log.blockNumber),text:parts.join(' · '),hash:log.transactionHash})
    if (/^(Validator|Delegator|Epoch|AllValidator|Quarantines)/.test(log.eventName)) refresh = true
  }
  return {changes,refresh}
}
