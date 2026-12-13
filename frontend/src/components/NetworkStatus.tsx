import { useRef } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { ARCHIVE } from '../data/slaguard'
import { BRADBURY_EXPLORER } from '../lib/bradbury'
import type { Change } from '../lib/activity'

type Props = {
  polling:boolean
  bradbury:string
  studio:string
  stake:string
  times:{roster:string;stake:string;studio:string}
  changes:Change[]
  gap:boolean
}

export function NetworkStatus({polling,bradbury,studio,stake,times,changes,gap}:Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const latest = changes[0]
  return <>
    <div className="syncstrip">
      <button className="network-summary" onClick={()=>dialog.current?.showModal()}>
        <strong>{polling?'Bradbury':'Polling paused · Bradbury'}</strong>
        <span>{bradbury}</span>
        <span className="stake-summary">{stake}</span>
        <strong>Studio</strong><span>{studio}</span>
        <span className="network-latest truncate" key={latest?.block+'-'+latest?.text} data-event="">
          {latest ? latest.source+' · '+latest.text : polling?'Watching for changes':'Updates paused'}
        </span>
        <span className="network-details">Activity <ChevronDown size={12}/></span>
      </button>
      {ARCHIVE ? <a href="./">{ARCHIVE} · Read only · Back to active contract</a> :
        <div className="network-archives"><a href="?review=previous">Previous contract</a><a href="?review=lifecycle">Test run</a></div>}
    </div>
    <dialog ref={dialog} className="activity-dialog" aria-label="Network activity"
      onClick={event=>{if(event.target===dialog.current)dialog.current.close()}}>
      <div className="p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-medium">Network activity</h2>
          <button aria-label="Close activity" onClick={()=>dialog.current?.close()}><X size={18}/></button>
        </div>
        <p className="my-3 text-xs opacity-75">
          Last successful reads · local time<br/>
          Bradbury 4221 · roster {times.roster||'—'} · stake {times.stake||'—'}<br/>
          Studio 61999 · SLA contract {times.studio||'—'}
        </p>
        <p className="mb-3 text-xs">Latest 100 changes since opening this page. Blocks identify reads or events. Each network has its own block height.</p>
        {gap && <p role="status">Some events may be missing. Totals come from separate snapshots.</p>}
        {!polling && <p>Automatic updates paused.</p>}
        {!changes.length && <p>No changes observed yet.</p>}
        <ol>
          {changes.map((event,i)=><li key={changes.length-i+'-'+event.block+'-'+event.text} className="activity-item">
            <span>{event.source} #{event.block}</span>
            <span>{event.text}</span>
            {event.hash && (event.source==='Bradbury' ?
              <a className="underline" href={BRADBURY_EXPLORER+'/tx/'+event.hash} target="_blank" rel="noreferrer">Transaction ↗</a> :
              <code className="break-all select-all">{event.hash}</code>)}
          </li>)}
        </ol>
      </div>
    </dialog>
  </>
}
