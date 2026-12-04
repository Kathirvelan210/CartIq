type Listing={title:string;brand:string|null;pack?:string|null;category?:string|null};

const aliases:Record<string,string>={
 fig:'fig',figs:'fig',anjeer:'fig',watermelon:'watermelon',dharboosani:'watermelon',tarbooz:'watermelon',
 banana:'banana',bananas:'banana',apple:'apple',apples:'apple',orange:'orange',oranges:'orange',
 mango:'mango',mangoes:'mango',grape:'grape',grapes:'grape',guava:'guava',guavas:'guava',
 pineapple:'pineapple',papaya:'papaya',pomegranate:'pomegranate',kiwi:'kiwi',kiwis:'kiwi',
 onion:'onion',onions:'onion',pyaz:'onion',pyaaz:'onion',kanda:'onion',vengayam:'onion',
 potato:'potato',potatoes:'potato',aloo:'potato',urulaikizhangu:'potato',
 tomato:'tomato',tomatoes:'tomato',tamatar:'tomato',thakkali:'tomato',
 carrot:'carrot',carrots:'carrot',cucumber:'cucumber',cucumbers:'cucumber',kheera:'cucumber',
 okra:'okra',bhindi:'okra',vendakkai:'okra',brinjal:'eggplant',brinjals:'eggplant',eggplant:'eggplant',baingan:'eggplant',
 beetroot:'beetroot',beetroots:'beetroot',cabbage:'cabbage',cauliflower:'cauliflower',spinach:'spinach',palak:'spinach',
 garlic:'garlic',ginger:'ginger',capsicum:'capsicum',broccoli:'broccoli',radish:'radish',
 pomegranates:'pomegranate',anar:'pomegranate',anaar:'pomegranate',mathulai:'pomegranate',madhulai:'pomegranate',
 strawberry:'strawberry',strawberries:'strawberry',pear:'pear',pears:'pear',muskmelon:'muskmelon',
 sweetlime:'sweetlime',mosambi:'sweetlime',sathukkudi:'sweetlime',dragonfruit:'dragonfruit',
 blueberry:'blueberry',blueberries:'blueberry',gooseberry:'gooseberry',amla:'gooseberry',nellikaai:'gooseberry',
 coconut:'coconut',elaneer:'coconut',thengai:'coconut',sapota:'sapota',chikoo:'sapota',chicko:'sapota',
 litchi:'litchi',persimmon:'persimmon',ramphal:'persimmon',papaali:'papaya',maangai:'mango',
};
const words=(s:string)=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)??[];
const identityCache=new WeakMap<Listing,ReturnType<typeof parseProduce>>();
// Strip only an explicitly reported brand and pack. Preserve all other title evidence.
export function listingTitle(item:Listing){
 let title=words(item.title).join(' ');
 const brand=words(item.brand??'').join(' ');
 if(brand&&!Object.prototype.hasOwnProperty.call(aliases,brand)&&title.startsWith(brand+' '))title=title.slice(brand.length+1);
 const pack=words(item.pack??'').join(' ');
 if(pack&&title.endsWith(' '+pack))title=title.slice(0,-pack.length-1);
 title=title.replace(/\b(?:sooji|suji)\b/g,'semolina').replace(/\bdahi\b/g,'curd')
  .replace(/\bbiscuits\b/g,'biscuit').replace(/\bcookies\b/g,'cookie');
 // Retailers sometimes put the product type before its formulation or variety.
 return title.replace(/^milk (full cream|double toned|toned|skimmed)$/,'$1 milk')
  .replace(/^rice (basmati|sona masoori|ponni)$/,'$1 rice')
  .replace(/^dal (toor|moong|chana|urad|masoor)$/,'$1 dal');
}

// A labelled suffix often appears before the product name in another store.
// Keep word order within both phrases: "milk chocolate" and "chocolate milk"
// alone are insufficient evidence of the same packaged product.
export function packagedTitlesMatch(left:Listing,right:Listing){
 const a=listingTitle(left),b=listingTitle(right);
 if(a===b)return true;
 function rotated(item:Listing,title:string){
  const chunks=item.title.split(/\s+[-–—]\s+|,\s+|\s*\(/);
  if(chunks.length!==2)return null;
  const suffix=listingTitle({...item,title:chunks[1]!,brand:null});
  if(!suffix||!title.endsWith(' '+suffix))return null;
  return suffix+' '+title.slice(0,-suffix.length-1);
 }
 return rotated(left,a)===b||rotated(right,b)===a;
}
function parseProduce(item:Listing){
 if(/\b(dry|dried|frozen|candied|juices?|preserves?|beverages?|powders?|canned)\b/i.test(item.category??''))return null;
 const title=listingTitle(item)
  .replace(/\b(madhulai|mathulai|maadhulai) pazham\b/g,'pomegranate')
  .replace(/\b(?:vaazhapazham|vazhai pazham)\b/g,'banana')
  .replace(/\bkoiya pazham\b/g,'guava').replace(/\bthiraatchai\b/g,'grape')
  .replace(/\b(?:mulam|kirni) pazham\b/g,'muskmelon')
  .replace(/\bannachi pazham\b/g,'pineapple')
  .replace(/\bdragon (?:fruit|fruti)\b/g,'dragonfruit')
  .replace(/\bsweet lime\b/g,'sweetlime')
  .replace(/\belaichi\b/g,word=>/\bbananas?\b/i.test(item.title)?'yelakki':word)
  .replace(/\bpaneer\b/g,word=>/\bgrapes?\b/i.test(item.title)?'panner':word)
  .replace(/\bsemi\s*ripe\b/g,'semiripe');
 // Keep processed goods in the general product matcher. For example, coconut
 // water, potato chips and fruit shampoo must retain their product type.
 if(/\b(?:water|flavou?red|chips|wafers|shampoo|soap|cream|powder|sauce|ketchup|jam|juice|oil|drink|syrup|puree|dried|frozen|candy|biscuit|vinegar|yogurt|milk)\b/.test(title))return null;
 const brand=words(item.brand??'').join(' ');
 const names=new Set<string>(),details=new Set<string>();
 for(const token of title.split(' ')){
  if(Object.prototype.hasOwnProperty.call(aliases,token))names.add(aliases[token]!);
  else if(token&&token!=='fresh')details.add(token==='slices'?'sliced':token);
 }
 if(names.size!==1)return null;
 return {family:[...names][0]!,details, title:[...names,...Array.from(details).sort()].join(' '),
  brand:['','fruit','fruits','fresh fruits','fresh fruit','fruits vegetables','fruits and vegetables','vegetable','vegetables','fresh vegetables','unbranded','generic'].includes(brand)?'':brand};
}
export function produceIdentity(item:Listing){
 if(!identityCache.has(item))identityCache.set(item,parseProduce(item));
 return identityCache.get(item)??null;
}

/** A weight range is its own pack: never substitute its midpoint or upper bound. */
export function weightBounds(text:string|null|undefined){
 const match=text?.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(kg|g)?\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?)\s*(kg|g)$/);
 if(!match)return null;
 const low=Number(match[1])*((match[2]??match[4])==='kg'?1000:1);
 const high=Number(match[3])*(match[4]==='kg'?1000:1);
 return low>0&&high>=low?{low,high}:null;
}
export function weightRange(text:string|null|undefined){
 const range=weightBounds(text);
 return range?JSON.stringify(['range-g',range.low,range.high]):null;
}
