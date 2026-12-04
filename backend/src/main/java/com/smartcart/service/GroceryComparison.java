package com.smartcart.service;

import com.smartcart.catalogimport.RetailPackIdentity;
import com.smartcart.integration.QuickCommerceProvider.Product;
import java.time.Instant;
import java.util.*;
import static com.smartcart.repository.Db.*;

/** Builds shopping cards from the store inventory and the retailer snapshots for one delivery place. */
public final class GroceryComparison {
    public record Coverage(String retailer,boolean exactQuery,Instant refreshAfter){}
    public record Offer(String retailer,Product item,Instant savedAt,Instant refreshAfter){}
    public record Card(Map<String,Object> product,List<Offer> offers,Set<String> lowestRetailers,boolean historical){}
    public record Result(List<Coverage> coverage,List<Card> cards){}
    private record Bucket(String brand,String pack,String title){}
    private static List<Bucket> buckets(RetailPackIdentity id){
        if(!id.comparable())return List.of();
        var keys=new ArrayList<Bucket>();
        for(String title:id.titles())keys.add(new Bucket(id.brand(),id.pack(),title));
        if(id.barcode()!=null)keys.add(new Bucket(id.brand(),id.pack(),"#"+id.barcode()));
        if(id.acceptedReference()!=null)keys.add(new Bucket("",id.pack(),"@"+id.acceptedReference()));
        return keys;
    }
    private static final class Group {
        final List<RetailPackIdentity> identities=new ArrayList<>();
        final Map<String,Offer> offers=new LinkedHashMap<>();
        Map<String,Object> storeProduct;
    }
    private static Group match(Map<Bucket,List<Group>> index,RetailPackIdentity id){
        var candidates=new LinkedHashSet<Group>();
        for(var key:buckets(id))candidates.addAll(index.getOrDefault(key,List.of()));
        var possible=candidates.stream().filter(g->g.identities.stream().allMatch(id::matches)).toList();
        if(possible.size()==1)return possible.get(0);
        var identical=possible.stream().filter(g->g.identities.contains(id)).toList();
        return identical.size()==1?identical.get(0):null;
    }
    private record Listing(RetailPackIdentity id,Offer offer,boolean exactQuery){
        int specificity(){
            return (id.barcode()==null?0:8)+(id.container().isEmpty()?0:1)+(id.pieceEstimate().isEmpty()?0:1)
                +(id.variant().isEmpty()?0:1)+(id.flavour().isEmpty()?0:1)+(id.formulation().isEmpty()?0:1);
        }
    }
    static boolean pricedInStock(Product p){
        return Boolean.TRUE.equals(p.available())&&!Objects.equals(0,p.inventory())
            &&"INR".equals(p.currency())&&p.priceMinor()!=null&&p.priceMinor()>0;
    }
    private static Card card(Map<String,Object> product,List<Offer> offers,Instant now){
        Map<String,Long> amounts=new LinkedHashMap<>();
        boolean storeAvailable=product!=null&&num(product,"stock")>0&&num(product,"priceMinor")>0;
        if(storeAvailable)amounts.put("rs",num(product,"priceMinor"));
        boolean historical=false;
        for(var offer:offers){
            if(!pricedInStock(offer.item()))continue;
            boolean fresh=offer.refreshAfter().isAfter(now);
            if(storeAvailable||fresh){
                amounts.put(offer.retailer(),offer.item().priceMinor());
                if(!fresh)historical=true;
            }
        }
        if(!storeAvailable && offers.size()>1 && offers.stream().noneMatch(o->o.refreshAfter().isAfter(now))){
            // Compare historical retailer quotes only within the same most recent India shopping day.
            var latestDay=offers.stream().map(Offer::refreshAfter).max(Comparator.naturalOrder()).orElseThrow();
            for(var o:offers)if(o.refreshAfter().equals(latestDay)&&pricedInStock(o.item()))amounts.put(o.retailer(),o.item().priceMinor());
            historical=amounts.size()>1;
        }
        var winners=new LinkedHashSet<String>();
        if(amounts.size()>1){
            long lowest=Collections.min(amounts.values());
            amounts.forEach((retailer,price)->{if(price==lowest)winners.add(retailer);});
        }
        return new Card(product,offers,winners,historical);
    }
    public static Result compare(String query,List<Map<String,Object>> inventory,List<SavedRetailerSearches.Snapshot> snapshots,Instant now){
        Map<Bucket,List<Group>> index=new HashMap<>();
        List<Group> groups=new ArrayList<>();
        Set<Offer> exactOffers=Collections.newSetFromMap(new IdentityHashMap<>());
        var best=Comparator.comparing(Offer::refreshAfter,Comparator.reverseOrder())
            .thenComparing(o->!pricedInStock(o.item()))
            .thenComparing(o->o.item().priceMinor(),Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Offer::savedAt,Comparator.reverseOrder()).thenComparing(o->o.item().nativeId());
        var listings=new ArrayList<Listing>();
        for(var snapshot:snapshots)for(var product:snapshot.products()){
            var offer=new Offer(snapshot.retailer(),product,snapshot.savedAt(),snapshot.refreshAfter());
            listings.add(new Listing(RetailPackIdentity.of(product),offer,snapshot.exactQuery()));
        }
        // Establish explicit variants first. A bare "milk" cannot decide between a pouch and a carton.
        listings.sort(Comparator.comparingInt(Listing::specificity).reversed()
            .thenComparing(l->l.offer().retailer()).thenComparing(l->l.offer().item().nativeId())
            .thenComparing(l->Objects.toString(l.offer().item().pack(),"")));
        for(var listing:listings){
            var id=listing.id();
            var group=match(index,id);
            if(group==null)group=new Group();
            if(group.identities.isEmpty())groups.add(group);
            if(!group.identities.contains(id)){
                group.identities.add(id);
                for(var key:buckets(id)){
                    var bucket=index.computeIfAbsent(key,ignored->new ArrayList<>());
                    if(!bucket.contains(group))bucket.add(group);
                }
            }
            var offer=listing.offer();
            if(listing.exactQuery())exactOffers.add(offer);
            group.offers.merge(offer.retailer(),offer,(a,b)->best.compare(a,b)<=0?a:b);
        }
        var cards=new ArrayList<Card>();
        var filter=new GroceryQuery(query);
        var preferredStoreSku=Comparator.comparing((Map<String,Object> p)->num(p,"stock")<=0)
            .thenComparingLong(p->num(p,"priceMinor")).thenComparing(p->text(p,"id"));
        for(var p:inventory){
            var id=RetailPackIdentity.of(text(p,"brand"),text(p,"title"),text(p,"pack"),text(p,"category"));
            var group=match(index,id);
            if(group==null&&filter.matches(text(p,"title"),text(p,"brand"),text(p,"category"),text(p,"pack")))
                cards.add(card(p,List.of(),now));
            if(group!=null&&(group.storeProduct==null||preferredStoreSku.compare(p,group.storeProduct)<0))
                group.storeProduct=p;
        }
        for(var group:groups){
            var offers=List.copyOf(group.offers.values());
            cards.add(card(group.storeProduct,offers,now));
        }
        cards.sort(Comparator.comparingInt(GroceryComparison::retailersWithStockAndPrice).reversed()
            .thenComparingInt(c->c.product()==null?2:num(c.product(),"stock")>0?0:1)
            .thenComparing(c->c.offers().stream().noneMatch(exactOffers::contains))
            .thenComparing(c->c.lowestRetailers().isEmpty())
            .thenComparing(Comparator.comparingInt((Card c)->c.offers().size()).reversed()));
        return new Result(snapshots.stream().map(s->new Coverage(s.retailer(),s.exactQuery(),s.refreshAfter())).toList(),cards);
    }
    private static int retailersWithStockAndPrice(Card card){
        int count=card.product()!=null&&num(card.product(),"stock")>0&&num(card.product(),"priceMinor")>0?1:0;
        for(var offer:card.offers())if(pricedInStock(offer.item()))count++;
        return count;
    }
    private GroceryComparison(){}
}
