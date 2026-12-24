import { Snowflake } from 'lucide-react';
import { letter } from '../data/letter';
export function ChristmasLetter(){return <article className="letter-paper"><div className="letter-topline"><span>THE CHRISTMAS POST</span><Snowflake size={26} strokeWidth={1}/><span>DECEMBER 2026</span></div><span className="letter-label">A LETTER, JUST FOR YOU</span><div className="letter-body">{letter.split('\n\n').map((p,i)=><p key={i} className={i===0?'dear':p.startsWith('With love')?'letter-sign':p.startsWith('Merry')?'letter-merry':''}>{p}</p>)}</div></article>;}
