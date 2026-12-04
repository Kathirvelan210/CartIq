import test from 'node:test';
import assert from 'node:assert/strict';
import {canBuy,comparisonColumns,offerKey,productGroups,relatedOffers} from '../src/services/comparison-products';
import {matchingPrices,listingUnitPrice} from '../src/services/live-retailers';
import type {RetailerComparison,RetailerLookup,RetailerProduct} from '../src/services/api';
const item:RetailerProduct={nativeId:'test-a',title:'Test toned milk',brand:'Test',currency:'INR',pack:'1 L',priceMinor:7700,mrpMinor:null,
 available:true,inventory:null,storeId:null,providerFetchedAt:null,discountPercent:null,imageUrl:null,productUrl:null,normalizedPack:{count:1,each:{amount:1000,unit:'ml'}}};
const now=Date.now();
test('receipt formats compare fixed weight with a supplementary piece range and prefer the single coconut pack',()=>{
 const orange={...item,title:'Orange Nagpur',brand:'Unbranded',pack:'500 g (4 - 5 pcs)',normalizedPack:null,priceMinor:5700};
 const other={...orange,title:'Nagpur Orange',brand:'Fruits and Vegetables',pack:'500 g',priceMinor:9000};
 const groups=productGroups([row('zepto',[orange]),row('instamart',[other])],now);
 assert.equal(groups.length,1);assert.equal(comparisonColumns(groups[0]!,relatedOffers(groups)[0]!).lowestEquivalent,5700);
 assert.equal(productGroups([row('zepto',[orange]),row('blinkit',[{...other,pack:'500 g (1 - 2 pcs)'}])],now).length,2);
 const single={...orange,title:'Tender Coconut (Elaneer)',pack:'1 Piece',priceMinor:7500};
 const packs=productGroups([row('blinkit',[{...single,brand:'Freshbury',pack:'1 pc'}]),row('instamart',[{...single,pack:'1 Piece x 3',priceMinor:21900},single])],now);
 assert.equal(relatedOffers(packs)[0]!.get('instamart')![0]!.offer.item,single);
});
test('retailer fruit names across the three receipts retrieve related products across pack sizes',()=>{
 for(const [a,b] of [['Mosambi','Sweet Lime (Sathukkudi)'],['Papaya (Papaali)','Papaya Semi Ripe'],['Pineapple Cut (Annachi Pazham)','Pineapple Chunks'],
  ['Sapota (Chicko) Semi Ripe','Chikoo (Sapota) - Semi Ripe'],['Grapes Paneer','Grapes Panner (Thiraatchai)'],
  ['Dragon Fruit (Dragon Fruti)','Dragon Fruit Red'],['Banana Elaichi (Yelakki)','Yelakki Banana (Vaazhapazham)'],
  ['Coconut Water','1 Ingredient Coconut Water - No Preservative']] as const){
  const base={...item,title:a,brand:null,normalizedPack:null,pack:'500 g'};
  const groups=productGroups([row('blinkit',[base]),row('zepto',[{...base,title:b,pack:'200 g'}])],now);
  assert.equal(groups.length,2);assert.equal(relatedOffers(groups)[0]!.get('zepto')?.length,1,a);
 }
});
test('labelled qualifier reordering confirms same-brand packs across departments while preserving product type, formulation and pack',()=>{
 for(const [base,qualifier] of [['Dishwashing Liquid','Lemon'],['Baby Wipes','Unscented'],['Frozen Peas','Garden'],
  ['Oat Cereal','Original'],['Hand Wash','Lavender'],['Rice Crackers','Sea Salt']] as const){
  const a={...item,title:base+' - '+qualifier,brand:'Fixture'};
  const b={...a,title:qualifier+' '+base};
  assert.equal(productGroups([row('blinkit',[a]),row('instamart',[b])],now).length,1,base);
  assert.equal(productGroups([row('blinkit',[a]),row('instamart',[{...b,brand:'Other'}])],now).length,2);
 }
 const packaged={...item,title:'Milk Chocolate'};
 assert.equal(productGroups([row('blinkit',[packaged]),row('zepto',[{...packaged,title:'Chocolate Milk'}])],now).length,2);
 const fruit={...item,title:'Guava'};
 for(const title of ['Guava Juice','Guava Shampoo','Guava Flavoured Coconut Water']){
  const groups=productGroups([row('blinkit',[fruit]),row('instamart',[{...fruit,title}])],now);
  assert.equal(relatedOffers(groups)[0]!.size,0);
 }
});
test('Kiran watermelon compares displayed sticker prices and preserves the chosen Zepto pack for the cart',()=>{
 const melon={...item,title:'Kiran Watermelon',brand:'HP',pack:'1.7 kg',normalizedPack:null,priceMinor:6600};
 const zepto={...melon,nativeId:'z1',title:'Watermelon Kiran (Dharboosani)',brand:'Unbranded',pack:'1 pc',priceMinor:5800};
 const swiggy={...melon,nativeId:'s1',title:'Kiran Watermelon (Dharboosani)',brand:'Fruits and Vegetables',pack:'1 Medium x 2',priceMinor:19200};
 const groups=productGroups([row('blinkit',[melon]),row('zepto',[zepto]),row('instamart',[swiggy])],now);
 const view=comparisonColumns(groups[0]!,relatedOffers(groups)[0]!);
 assert.equal(view.mixed,true);assert.equal(view.lowest,5800);
 assert.deepEqual(view.columns.map(c=>c.current?.item.pack),['1.7 kg','1 pc','1 Medium x 2']);
 const winner=view.columns.find(c=>c.current?.item.priceMinor===view.lowest)!.current!;
 assert.equal(offerKey(winner),JSON.stringify(['zepto','z1','1 pc']));
 assert.equal(listingUnitPrice(swiggy),null);
 assert.equal(canBuy({...winner,fresh:false}),false);
});
test('white semi-ripe guava matches equivalent wording and retrieves Indian guava as a distinct option',()=>{
 const guava={...item,title:'Guava White (Koiya Pazham) Semi Ripe',brand:'Unbranded',pack:'500 g',normalizedPack:null};
 const b={...guava,title:'Semi-ripe White Guava',brand:'Fruits',pack:'0.5 kg'};
 const s={...guava,title:'Guava Indian (Koiya Pazham)',brand:'Fruits and Vegetables'};
 const groups=productGroups([row('zepto',[guava]),row('blinkit',[b]),row('instamart',[s])],now);
 assert.deepEqual(groups.map(g=>g.length),[2,1]);
 assert.equal(relatedOffers(groups)[0]?.get('instamart')?.[0]?.offer.item,s);
});
test('packaged matches accept reversed formulation labels and multipacks with documented quantities on either side',()=>{
 const milk={...item,title:'Milk Double Toned',pack:'500 ml x 2',normalizedPack:null};
 const same={...milk,title:'Double Toned Milk',pack:'2 × 500 ml'};
 const other={...same,title:'Full Cream Milk'};
 const groups=productGroups([row('zepto',[milk]),row('blinkit',[same,other])],now);
 assert.deepEqual(groups.map(g=>g.length),[2,1]);
});
test('three retailers share one row for equivalent seedless grape packs, including the Tamil label',()=>{
 const grape={...item,title:'Green Grapes (Seedless) (Thiraatchai)',brand:'Fruits and Vegetables',pack:'200 g',normalizedPack:null};
 const groups=productGroups([row('blinkit',[{...grape,title:'Seedless Green Grapes',brand:null,priceMinor:7900}]),
  row('zepto',[{...grape,title:'Green Seedless Grapes',brand:'Fruits',priceMinor:7500}]),
  row('instamart',[{...grape,priceMinor:7100},{...grape,pack:'200 g x 2',priceMinor:14000}])],now);
 assert.deepEqual(groups.map(g=>g.length),[3,1]);
 const best=matchingPrices(groups[0]!.map(o=>({retailer:o.retailer,products:[o.item]})))[0]!;
 assert.deepEqual(best.retailers,['instamart']);assert.equal(best.lowest,7100);
});
function row(retailer:RetailerLookup,products:RetailerProduct[],fresh=true):RetailerComparison['retailers'][number]{
 return {retailer,status:'success',outcome:'SUCCESS',message:null,result:{retailer,products,creditsRemaining:null,fetchedAt:new Date(now-1500).toISOString(),freshUntil:new Date(now+(fresh?5000:-5)).toISOString()}};
}
test('horizontal product row keeps the actual retailer IDs and lists distinct packs independently',()=>{
 const other={...item,nativeId:'test-z'};const smaller={...item,nativeId:'half',pack:'500 ml',normalizedPack:{count:1,each:{amount:500,unit:'ml'}}};
 const groups=productGroups([row('blinkit',[item]),row('zepto',[other,smaller])],now);
 assert.deepEqual(groups.map(g=>g.map(o=>[o.retailer,o.item.nativeId])),[[['blinkit','test-a'],['zepto','test-z']],[['zepto','half']]]);
});
test('ambiguous duplicates remain individual; expired or absent retailers cannot manufacture current offers',()=>{
 const groups=productGroups([row('blinkit',[item,{...item,nativeId:'second'}]),row('zepto',[item],false),
 {retailer:'instamart',status:'error',outcome:'PROVIDER_ERROR',result:null,message:'failure'}],now);
 assert.deepEqual(groups.map(g=>g.length),[1,1,1]);assert.equal(groups[2]?.[0]?.fresh,false);
});

const melon={...item,title:'Watermelon (Sliced) (Dharboosani)',brand:'Freshbury',pack:'200 g',normalizedPack:null};
const figs:RetailerProduct={...item,title:'Fig',brand:'Fruits',pack:'200 - 220 g',normalizedPack:null};
test('fruit aliases, plurals, reordered descriptors and equivalent labelled pack group across stores',()=>{
 const other={...melon,nativeId:'z-melon',title:'Freshbury sliced watermelon',pack:'0.2 kg',priceMinor:4000};
 const groups=productGroups([row('blinkit',[melon]),row('zepto',[other])],now);
 assert.equal(groups.length,1);
 const result=matchingPrices([{retailer:'blinkit',products:[melon]},{retailer:'zepto',products:[other]}])[0];
 assert.equal(result?.lowest,4000);assert.equal(result?.score,90);
 assert.deepEqual(result?.retailers,['zepto']);
});
test('matching weight ranges compare without invented per-kilo estimates; overlapping ranges remain alternatives',()=>{
 const same={...figs,title:'Fresh figs (Anjeer)',brand:null,pack:'0.2 kg – 0.22 kg'};
 const different={...same,nativeId:'other',pack:'200–250 g'};
 const fixed={...same,pack:'220 g'};
 assert.equal(productGroups([row('blinkit',[figs]),row('zepto',[same])],now).length,1);
 for(const item of [fixed,different]){
  const groups=productGroups([row('blinkit',[figs]),row('zepto',[item])],now);
  assert.equal(groups.length,2);
  assert.equal(relatedOffers(groups)[0]?.get('zepto')?.[0]?.offer.item,item);
  assert.equal(matchingPrices([{retailer:'blinkit',products:[figs]},{retailer:'zepto',products:[item]}]).length,0);
 }
 assert.equal(listingUnitPrice({...figs,normalizedPack:{count:1,each:{amount:220,unit:'g'}}}),null);
});
test('different brands are labelled alternatives; whole, organic and processed fruit never stand in for sliced fruit',()=>{
 for(const title of ['Whole watermelon','Organic sliced watermelon','Watermelon juice','Watermelon sliced seedless']){
  const groups=productGroups([row('blinkit',[melon]),row('zepto',[{...melon,title}])],now);
  assert.equal(groups.length,2);assert.equal(relatedOffers(groups)[0]?.size,0);
 }
 const alt={...melon,brand:'Other Orchard'};
 const groups=productGroups([row('blinkit',[melon]),row('zepto',[alt])],now);
 assert.equal(groups.length,2);
 assert.equal(relatedOffers(groups)[0]?.get('zepto')?.[0]?.offer.item,alt);
 assert.equal(relatedOffers(productGroups([row('blinkit',[melon]),row('zepto',[alt],false)],now))[0]?.size,0);
});
test('Coimbatore pomegranate alias and generic produce labels compare on an exact piece count',()=>{
 const left={...item,title:'Pomegranate (Madhulai Pazham)',brand:'Unbranded',pack:'2 pcs',normalizedPack:null};
 const right={...left,title:'Fresh Pomegranates (Anaar)',nativeId:'b-anar',brand:'Fruits',pack:'2 pieces',priceMinor:6500};
 const groups=productGroups([row('zepto',[left]),row('blinkit',[right])],now);
 assert.equal(groups.length,1);
 assert.equal(matchingPrices(groups[0]!.map(o=>({retailer:o.retailer,products:[o.item]})))[0]?.lowest,6500);
 assert.deepEqual(listingUnitPrice(right),{minor:3250,unit:'piece'});
});
test('onion comparison ranks identical packs and exposes other retailer sizes and varieties separately',()=>{
 const onion={...item,title:'Onions (Vengayam)',brand:null,pack:'1 kg',normalizedPack:null};
 const other={...onion,nativeId:'z-onion',title:'Fresh Onion (Pyaaz)',brand:'Vegetables',pack:'1000 g'};
 const small={...other,nativeId:'z-500',pack:'500 g'};
 const red={...other,nativeId:'z-red',title:'Red Onion'};
 const powder={...other,nativeId:'z-powder',title:'Onion powder'};
 const groups=productGroups([row('blinkit',[onion]),row('zepto',[other,small,red,powder])],now);
 assert.deepEqual(groups[0]!.map(o=>o.item.nativeId),[onion.nativeId,other.nativeId]);
 assert.deepEqual(relatedOffers(groups)[0]!.get('zepto')!.map(r=>r.offer.item.nativeId),['z-500','z-red']);
 assert.deepEqual(listingUnitPrice(small),{minor:15400,unit:'kg'});
});
test('local text retrieval works on packaged products across departments without promoting suggestions to winners',()=>{
 for(const [brand,title,otherTitle] of [['Mill','Roasted Semolina','Roasted Sooji'],['Kitchen','Tomato Ketchup','Ketchup Tomato'],['Care','Liquid Handwash','Handwash Liquid']] as const){
  const base={...item,brand,title,pack:'500 ml'};
  const alt={...base,nativeId:'alternative',title:otherTitle,pack:'250 ml',normalizedPack:null};
  const groups=productGroups([row('blinkit',[base]),row('zepto',[alt])],now);
  assert.equal(groups.length,2);
  assert.equal(relatedOffers(groups)[0]!.get('zepto')?.[0]?.offer.item.nativeId,'alternative');
  assert.equal(matchingPrices(groups.flat().map(o=>({retailer:o.retailer,products:[o.item]}))).length,0);
 }
});
test('branded listings with an optional brand prefix and pack suffix can share an exact price row',()=>{
 const base={...item,title:'Test Toned Milk 1 L'};
 const alt={...item,title:'Toned Milk',nativeId:'z-milk'};
 assert.equal(productGroups([row('blinkit',[base]),row('zepto',[alt])],now).length,1);
 const conflict={...alt,pack:'500 ml'};
 assert.equal(productGroups([row('blinkit',[base]),row('zepto',[conflict])],now).length,2);
});
