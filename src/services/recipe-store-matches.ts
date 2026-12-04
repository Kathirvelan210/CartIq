import {listingTitle,produceIdentity} from './grocery-identity';

type Pack={id:string;title:string;brand:string;pack:string;category:string;stock:number;priceMinor:number};

export function recipeStoreMatches<T extends Pack>(ingredient:string,products:readonly T[]):T[]{
 const name=ingredient.split(',')[0]!.replace(/\b(?:freshly|finely|roughly|chopped|diced|sliced|peeled|grated|minced|fresh)\b/gi,' ').trim();
 const wanted={title:name,brand:null};
 const title=listingTitle(wanted),produce=produceIdentity(wanted);
 if(!title)return [];
 function score(product:T){
  const label=listingTitle(product);
  if(label===title)return 3;
  if(produce){
   const candidate=produceIdentity(product);
   return candidate?.family===produce.family&&Array.from(produce.details).every(word=>candidate.details.has(word))?2:0;
  }
  if(title==='milk')return /\bmilk\b/.test(label)&&/\bdairy\b/i.test(product.category)&&!/\b(powder|chocolate|flavou?red|condensed|shake|cream biscuits?)\b/.test(label)?1:0;
  return label.endsWith(' '+title)?1:0;
 }
 return products.map(product=>({product,score:score(product)})).filter(match=>match.score>0)
  .sort((a,b)=>Number(b.product.stock>0)-Number(a.product.stock>0)||b.score-a.score||
   a.product.priceMinor-b.product.priceMinor||a.product.title.localeCompare(b.product.title)||a.product.id.localeCompare(b.product.id))
  .map(match=>match.product);
}
