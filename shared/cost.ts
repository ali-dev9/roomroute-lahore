import {BUDGETS,type Charge,type HousingCost,type BudgetId} from './model.ts';
export function housingCost(rent:number|null,charges:Charge[],selected:string[]=[]):HousingCost {
 const result:HousingCost={rent,knownMonthly:rent??0,estimatedMonthly:0,total:null,complete:false,estimated:false,issues:[],lines:[]};
 if(rent===null)result.issues.push('Rent not confirmed');
 const map=new Map(charges.map(c=>[c.kind,c]));
 for(const kind of ['mess','electricity','water','wifi'] as const)if(!map.has(kind))result.issues.push(`${kind}: billing not confirmed`);
 const active=(c:Charge)=>!['included','not_offered'].includes(c.policy)&&(c.policy!=='optional_extra'||selected.includes(c.kind))&&(c.applies_when!=='on_selection'||selected.includes(c.kind));
 const electricity=map.get('electricity'),ac=map.get('ac_electricity');
 const overlapping=!!(electricity&&ac&&active(ac)&&(electricity.billing_scope==='total_electricity'||active(electricity)&&(electricity.billing_scope==='unknown'||ac.billing_scope==='unknown')));
 if(overlapping)result.issues.push('Electricity / AC billing overlaps or scope is not confirmed');
 for(const c of charges){
  if(c.policy==='included'||c.policy==='not_offered'){result.lines.push({kind:c.kind,amount:0,estimated:false,policy:c.policy});continue;}
  if(c.policy==='optional_extra'&&!selected.includes(c.kind))continue;
  if(c.policy==='variable'&&c.applies_when==='on_selection'&&!selected.includes(c.kind))continue;
  if(c.policy==='unknown'){result.issues.push(`${c.kind}: policy not confirmed`);result.lines.push({kind:c.kind,amount:null,estimated:false,policy:c.policy});continue;}
  if(c.policy==='variable'){
   if(c.applies_when==='unknown')result.issues.push(`${c.kind}: applicability not confirmed`);
   if(c.estimate_monthly_pkr===null||!c.estimate_basis||c.estimate_basis==='unknown')result.issues.push(`${c.kind}: variable bill has no disclosed estimate`);
   else if(!(overlapping&&c.kind==='ac_electricity')){result.estimatedMonthly+=c.estimate_monthly_pkr;result.estimated=true;}
   result.lines.push({kind:c.kind,amount:c.estimate_monthly_pkr,estimated:true,policy:c.policy});
  }else{
   if(c.monthly_amount_pkr===null)result.issues.push(`${c.kind}: amount not confirmed`);
   else if(!(overlapping&&c.kind==='ac_electricity'))result.knownMonthly+=c.monthly_amount_pkr;
   result.lines.push({kind:c.kind,amount:c.monthly_amount_pkr,estimated:false,policy:c.policy});
  }
 }
 result.complete=result.issues.length===0;
 result.total=result.complete?result.knownMonthly+result.estimatedMonthly:null;
 return result;
}
export function matchesBudget(cost:HousingCost,budget:BudgetId){const band=BUDGETS.find(b=>b.id===budget);return !!(band&&cost.total!==null&&cost.total>=band.min&&cost.total<=band.max);}
export function demoFare(roadKm:number){if(!Number.isFinite(roadKm)||roadKm<0)throw Error('Invalid road distance');return Math.ceil(Math.max(100,70+35*roadKm)/10)*10;}
