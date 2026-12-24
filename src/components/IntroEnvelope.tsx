import { Snowflake, ArrowRight } from 'lucide-react';
export function IntroEnvelope({stage,onOpen,onSkip,ready}:{stage:'envelope'|'opening'|'ready';onOpen:()=>void;onSkip:()=>void;ready:boolean}){
 if(stage==='ready')return null;
 return <section className={`intro ${stage==='opening'?'opening':'intro-waiting'}`} aria-label="开启圣诞礼物">
  <div className="intro-stars" aria-hidden="true">{Array.from({length:32},(_,i)=><i key={i} style={{left:`${i*79%100}%`,top:`${i*31%97}%`,animationDelay:`${-i*.37}s`}} />)}</div>
  <div className="intro-heading"><span className="eyebrow">CHRISTMAS · 2026</span><h1>A little Christmas<br/>gift for you.</h1><span className="intro-rule"/></div>
  <button className="envelope-button" onClick={onOpen} disabled={!ready||stage==='opening'} aria-label="打开圣诞信封">
   <span className="envelope"><span className="envelope-letter">Our Little Christmas<span>With love, Lan</span></span><span className="envelope-flap"/><span className="envelope-pocket"/><span className="wax-seal"><Snowflake size={30} strokeWidth={1}/></span><span className="envelope-address">To my dearest friends</span></span>
  </button>
  <div className="intro-prompt"><span>{ready?'Tap to open':'Preparing a little magic…'}</span><small>{ready?'轻触开启':'正在点亮圣诞灯'}</small></div>
  <span className="intro-signature">With love, Lan ♡</span>
  <button className="skip-intro" onClick={onSkip} disabled={!ready}>Skip <ArrowRight size={13}/></button>
 </section>;
}
