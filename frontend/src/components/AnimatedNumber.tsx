interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export function AnimatedNumber({value,decimals=0,prefix='',suffix='',className=''}:AnimatedNumberProps){
 const formatted=Number.isFinite(value)?value.toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}):null
 if(formatted===null)return <span className={className}>—</span>
 return <span className={'digits '+className}>
   <span className="sr-only">{prefix+formatted+suffix}</span>
   <span aria-hidden="true">{prefix}{Array.from(formatted,(character,i)=>{
     const position=formatted.length-i
     return <span key={position+'-'+character} className={/\d/.test(character)?'rolling-digit':undefined}
       style={{animationDelay:Math.min(position-1,7)*18+'ms'}}>{character}</span>
   })}{suffix}</span>
 </span>
}
