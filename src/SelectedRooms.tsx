import {ArrowLeftRight,X} from 'lucide-react';
import {type Room,money} from '../shared/model';
import {housingCost} from '../shared/cost';
import {COLORS,LETTERS} from './Map';

export default function SelectedRooms({slots,rooms,selected,onRemove,onDetail,onCompare}:{slots:(string|null)[];rooms:Room[];selected:Record<string,string[]>;onRemove:(id:string)=>void;onDetail:(id:string)=>void;onCompare:()=>void}){
 const count=slots.filter(Boolean).length;
 return <section className="selection-panel" aria-label="Selected rooms for comparison">
  <div className="selection-heading"><div><strong>Your selected rooms <span>({count}/3)</span></strong><p>Keep up to three rooms here while you browse.</p></div><button className="primary" disabled={count<2} onClick={onCompare}><ArrowLeftRight size={18}/>{count<2?'Select two rooms to compare':`Compare ${count} rooms`}</button></div>
  <div className="selection-slots">{slots.map((id,i)=>{const room=rooms.find(r=>r.id===id);return <div key={LETTERS[i]} className={`selection-slot ${id?'filled':''}`} style={{'--slot-color':COLORS[i]} as React.CSSProperties}>
   <span className="selection-letter" style={{background:COLORS[i],color:i===0?'#13243e':'white'}}>{LETTERS[i]}</span>
   {id?<><button className="selection-open" onClick={()=>onDetail(id)} aria-label={`View selected room ${LETTERS[i]}: ${room?.property.name||id}`}><strong>{room?.property.name||'Selected room'}</strong><span>{room?`${room.label} · ${room.property.area}`:id}</span>{room?<small>{money(housingCost(room.rent_per_person_pkr,room.charges,selected[id]||[]).total)} / month · View room</small>:null}</button><button className="icon-button selection-remove" onClick={()=>onRemove(id)} aria-label={`Remove room ${LETTERS[i]} from selection`}><X size={18}/></button></>:<span className="selection-empty">Choose room {LETTERS[i]} from a card or map pin</span>}
  </div>;})}</div>
 </section>;
}
