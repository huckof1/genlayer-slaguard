import {useEffect,useState} from 'react'
import type {Votes,BradburyValidator} from '../lib/bradbury'

type Props={
 votes?:Votes
 validators:BradburyValidator[]
 selected?:string|null
 stale?:boolean
 paused:boolean
}

export function VoteOrbit({votes,validators,selected,stale,paused}:Props){
 const events=votes?.events.filter(e=>!selected||e.address===selected.toLowerCase())??[]
 const [step,advance]=useState(0)
 const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
 useEffect(()=>{
   const query=matchMedia('(prefers-reduced-motion: reduce)')
   const change=()=>setReduced(query.matches)
   query.addEventListener('change',change)
   return ()=>query.removeEventListener('change',change)
 },[])
 useEffect(()=>{
   if(paused||reduced||!events.length)return
   const timer=setInterval(()=>{if(!document.hidden)advance(i=>i+1)},2700)
   return ()=>clearInterval(timer)
 },[events.length,paused,reduced])
 if(!events.length)return null
 // Play from oldest to newest. Paired events for an address share a symbolic track.
 const event=events[events.length-1-step%events.length]
 const node=validators.find(v=>v.address.toLowerCase()===event.address)
 const reveal=event.action==='Reveal'
 const angle=(event.address.charCodeAt(4)%7-3)*13
 return <div className={'voteOrbit '+(reveal?'revealing ':'')+(paused?'halted':'')} aria-hidden="true">
   <svg viewBox="0 0 500 500" key={event.key+'-'+step}>
     <g transform={'rotate('+angle+' 250 250)'}>
       <ellipse cx="250" cy="250" rx="222" ry="81" strokeDasharray="2 5" opacity=".38"/>
       <path className="orbitTrack" d="M28 250 A222 81 0 0 0 472 250" opacity=".48"/>
       <g transform={reveal?'translate(500 0) scale(-1 1)':undefined}>
         <path className="orbitTrace" pathLength="1" d="M28 250 A222 81 0 0 0 472 250"/>
         <path className="orbitSpark" pathLength="1" d="M28 250 A222 81 0 0 0 472 250"/>
         <circle cx="472" cy="250" r="4" fill="currentColor" className="orbitImpact"/>
         <circle cx="472" cy="250" r="5" className="orbitRipple"/>
       </g>
     </g>
   </svg>
   <div className="orbitCaption">
     <span>{stale?'Cached replay':'Replay'} · {event.action} · #{event.block}</span>
     <strong>{node?.moniker||event.address.slice(0,10)}</strong>
   </div>
 </div>
}
