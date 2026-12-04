import type {RetailerComparison,RetailerLookup,RetailerProduct} from './api';
import {comparisonKey,listingMatch,packAffinity,retailerIds} from './live-retailers';
import {produceIdentity,listingTitle} from './grocery-identity';
type Row=RetailerComparison['retailers'][number];
export type Offer={retailer:RetailerLookup;item:RetailerProduct;at:string;fresh:boolean};
export function productGroups(rows:Row[],now:number){
 const groups:Offer[][]=[];
 const buckets=new Map<string,Offer[][]>();
 for(const row of rows){
  const data=row.result;if(!data)continue;
  const fresh=(data.freshUntil?Date.parse(data.freshUntil):Date.parse(data.fetchedAt)+900000)>now;
  const keys=data.products.map(comparisonKey);
  const counts=new Map<string,number>();
  for(const key of keys)if(key)counts.set(key,(counts.get(key)??0)+1);
  data.products.forEach((item,i)=>{
   const offer={retailer:row.retailer,item,at:data.fetchedAt,fresh},key=keys[i];
   if(!key){groups.push([offer]);return;}
   const bucket=buckets.get(key)??[];
   const candidates=bucket.filter(g=>g.every(o=>listingMatch(o.item,item).decision==='confirmed'));
   if(counts.get(key)===1&&candidates.length===1&&!candidates[0]!.some(o=>o.retailer===row.retailer)){
    candidates[0]!.push(offer);
   }else{
    const group=[offer];groups.push(group);bucket.push(group);buckets.set(key,bucket);
   }
  });
 }
 return groups;
}

// Fit the local TF-IDF index to the returned listings for any search.
const synonyms:Record<string,string>={biscuits:'biscuit',cookies:'cookie',noodles:'noodle',oats:'oat',
 sooji:'semolina',suji:'semolina',rava:'semolina',dahi:'curd',dals:'dal',dhall:'dal'};
// Missing descriptive detail is common in fresh produce. Keep known preparation,
// organic status and seed treatment strict even when retrieving alternatives.
const minorProduceDetails=new Set(('small medium large big baby regular red green yellow white pink black blue brown indian imported nashik nasik bhagwa kandhari semiripe ripe raw thai daily premium '+
 'nagpur mandarin kiran namdhari striped hill poovan robusta yelakki karpooravalli nendran bangalore panner shimla kashmir washington new zealand italy poland royal gala').split(' '));
const cutForms=new Set(['chunks','cut','diced','cubes','sliced']);
function document(item:RetailerProduct){
 const produce=produceIdentity(item);
 const title=produce?.title??listingTitle(item)
  .replace(/\b(?:no added preservatives?|no preservatives?|\d+ ingredients?)\b/g,'');
 const words=title.split(' ').filter(Boolean).map(word=>Object.prototype.hasOwnProperty.call(synonyms,word)?synonyms[word]!:word);
 const tokens=new Set(words);
 return {produce,tokens,ending:words.slice(-2).join(' '),brand:item.brand?.trim().toLowerCase(),category:item.category?.trim().toLowerCase()};
}
type Document=ReturnType<typeof document>;
function similarity(a:Document,b:Document,weights:Map<string,number>){
 if(a.produce||b.produce){
  if(!a.produce||!b.produce||a.produce.family!==b.produce.family)return 0;
  for(const word of new Set([...a.produce.details,...b.produce.details])){
   if(cutForms.has(word)&&[...a.produce.details].some(w=>cutForms.has(w))&&[...b.produce.details].some(w=>cutForms.has(w)))continue;
   if(!minorProduceDetails.has(word)&&a.produce.details.has(word)!==b.produce.details.has(word))return 0;
  }
 }else if(a.category&&b.category&&a.category!==b.category)return 0;
 let dot=0,left=0,right=0,shared=0;
 for(const token of a.tokens){
  const square=weights.get(token)!**2;
  left+=square;
  if(b.tokens.has(token)){dot+=square;shared++;}
 }
 for(const token of b.tokens)right+=weights.get(token)!**2;
 if(!shared)return 0;
 const cosine=dot/Math.sqrt(left*right);
 if(a.produce)return 0.65+0.35*cosine;
 const contained=shared===Math.min(a.tokens.size,b.tokens.size)&&(shared>=2||a.tokens.size===b.tokens.size);
 if(contained&&cosine>=0.72)return cosine;
 // Additional qualifiers on both titles are common outside produce. Require
 // independent brand and department evidence plus the same descriptive ending.
 const corroborated=a.brand&&a.brand===b.brand&&a.category&&a.category===b.category;
 return corroborated&&shared>=3&&a.ending===b.ending&&cosine>=0.6?cosine:0;
}
export function relatedOffers(groups:Offer[][]){
 const offers=groups.flat().filter(o=>o.fresh);
 const documents=new Map(offers.map(o=>[o.item,document(o.item)]));
 const index=new Map<string,Offer[]>(),weights=new Map<string,number>();
 for(const offer of offers)for(const word of documents.get(offer.item)!.tokens){
  const bucket=index.get(word)??[];bucket.push(offer);index.set(word,bucket);
 }
 for(const [word,bucket] of index)weights.set(word,1+Math.log((1+offers.length)/(1+bucket.length)));
 return groups.map(group=>{
  const alternatives=new Map<RetailerLookup,{offer:Offer;score:number}[]>();
  const ranks=new Map<Offer,{score:number;affinity:number}>();
  for(const base of group.filter(o=>o.fresh)){
   const source=documents.get(base.item)!;
   const candidates=new Set<Offer>();
   for(const word of source.tokens)for(const offer of index.get(word)??[])candidates.add(offer);
   for(const offer of candidates){
    if(group.includes(offer)||base.retailer===offer.retailer)continue;
    if((['variant','flavour','formulation'] as const).some(key=>
     (base.item[key]??'').trim().toLowerCase()!==(offer.item[key]??'').trim().toLowerCase()))continue;
    const score=similarity(source,documents.get(offer.item)!,weights);
    if(!score)continue;
    const match=listingMatch(base.item,offer.item);
    if(match.reason.includes('invalid barcode')||match.reason.startsWith('Shared barcode conflicts'))continue;
    const affinity=packAffinity(base.item,offer.item),prior=ranks.get(offer);
    if(!prior||score>prior.score||(score===prior.score&&affinity>prior.affinity))ranks.set(offer,{score,affinity});
   }
  }
  const ordered=[...ranks].sort(([a,x],[b,y])=>y.score-x.score||y.affinity-x.affinity||
   Number(canBuy(b))-Number(canBuy(a))||(a.item.priceMinor??Infinity)-(b.item.priceMinor??Infinity)||
   offerKey(a).localeCompare(offerKey(b)));
  for(const [offer,{score}] of ordered){
   const rows=alternatives.get(offer.retailer)??[];
   rows.push({offer,score});alternatives.set(offer.retailer,rows);
  }
  return alternatives;
 });
}

export function offerKey(o:Offer){return JSON.stringify([o.retailer,o.item.nativeId,o.item.pack]);}
export function canBuy(o:Offer){
 const p=o.item;
 return o.fresh&&p.currency==='INR'&&p.available===true&&p.inventory!==0&&p.priceMinor!=null&&Number.isSafeInteger(p.priceMinor)&&p.priceMinor>=0;
}
// Rank the packs actually visible in the retailer columns. Other pack sizes
// remain selectable and carry their own ID, price and cart source.
export function comparisonColumns(offers:Offer[],related:ReturnType<typeof relatedOffers>[number],
 picks:Partial<Record<RetailerLookup,string>>={},retailers:readonly RetailerLookup[]=retailerIds){
 const columns=retailers.map(retailer=>{
  const exact=offers.find(o=>o.retailer===retailer);
  const others=related.get(retailer)??[];
  const options=[...(exact?[exact]:[]),...others.map(entry=>entry.offer)];
  const current=options.find(o=>offerKey(o)===picks[retailer])??exact??options.find(canBuy)??options[0];
  return {retailer,options,current,exact:!!current&&current===exact};
 });
 const eligible=columns.flatMap(c=>c.current&&canBuy(c.current)?[c.current]:[]);
 const lowest=eligible.length>=2?Math.min(...eligible.map(o=>o.item.priceMinor!)):null;
 const exactPrices=columns.flatMap(c=>c.exact&&c.current&&canBuy(c.current)?[c.current.item.priceMinor!]:[]);
 const lowestEquivalent=exactPrices.length>=2?Math.min(...exactPrices):null;
 return {columns,lowest,lowestEquivalent,mixed:columns.some(c=>c.current&&!c.exact)};
}
