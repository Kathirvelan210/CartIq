package com.smartcart.service;

import com.smartcart.catalogimport.RetailPackIdentity;
import com.smartcart.notification.NotificationService;
import com.smartcart.repository.Db;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import static com.smartcart.repository.Db.*;

@Service
public class RsPriceComparison {
    private final Db db;
    private final NotificationService notices;
    private final SavedRetailerSearches searches;
    public RsPriceComparison(Db db,NotificationService notices,SavedRetailerSearches searches){
        this.db=db;this.notices=notices;this.searches=searches;
    }
    public record Price(String retailer,String nativeId,String pack,long priceMinor,Instant fetchedAt,Instant freshUntil) {}
    private record Listing(RetailPackIdentity identity,Price price) {}
    private static final Comparator<Price> BEST=Comparator.comparing(Price::freshUntil).reversed()
        .thenComparingLong(Price::priceMinor).thenComparing(Price::retailer).thenComparing(Price::nativeId);

    public Map<String,List<Price>> offersFor(List<Map<String,Object>> products){
        var results=new HashMap<String,List<Price>>();
        var byPin=products.stream().collect(Collectors.groupingBy(p->text(p,"pin")));
        byPin.forEach((pin,inventory)->{
            var byPack=new HashMap<String,List<Listing>>();
            for(var snapshot:searches.readForStaff(pin))for(var item:snapshot.products()){
                if(!GroceryComparison.pricedInStock(item))continue;
                var identity=RetailPackIdentity.of(item);
                if(!identity.comparable())continue;
                var price=new Price(snapshot.retailer(),item.nativeId(),item.pack(),item.priceMinor(),snapshot.savedAt(),snapshot.refreshAfter());
                byPack.computeIfAbsent(identity.pack(),k->new ArrayList<>()).add(new Listing(identity,price));
            }
            for(var product:inventory){
                var id=RetailPackIdentity.of(text(product,"brand"),text(product,"title"),text(product,"pack"),text(product,"category"));
                if(!id.comparable())continue;
                var matches=byPack.getOrDefault(id.pack(),List.of()).stream().filter(l->id.matches(l.identity())).toList();
                if(matches.isEmpty()||matches.stream().anyMatch(a->matches.stream().anyMatch(b->!a.identity().matches(b.identity()))))continue;
                var best=new TreeMap<String,Price>();
                for(var l:matches)best.merge(l.price().retailer(),l.price(),(a,b)->BEST.compare(a,b)<=0?a:b);
                results.put(text(product,"id"),List.copyOf(best.values()));
            }
        });
        return results;
    }
    public static Optional<Map<String,Object>> alert(Map<String,Object> p,List<Price> offers){
        if(num(p,"stock")<=0)return Optional.empty();
        return offers.stream().filter(o->o.priceMinor()<num(p,"price_minor")).min(BEST)
            .map(o->fields("id",text(p,"id"),"title",text(p,"title"),"pack",text(p,"pack"),"pin",text(p,"pin"),
                "priceMinor",num(p,"price_minor"),"retailer",o.retailer(),"otherMinor",o.priceMinor(),"freshUntil",o.freshUntil(),"fetchedAt",o.fetchedAt()));
    }
    @TransactionalEventListener
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void onPricesSaved(SavedRetailerSearches.PricesSaved event){
        var inventory=db.rows("SELECT * FROM rs_products WHERE pin=? AND stock>0",event.pin());
        var prices=offersFor(inventory);
        for(var p:inventory)notifyStaff(p,prices.getOrDefault(text(p,"id"),List.of()));
    }
    public void notifyStaff(Map<String,Object> p){
        notifyStaff(p,offersFor(List.of(p)).getOrDefault(text(p,"id"),List.of()));
    }
    private void notifyStaff(Map<String,Object> p,List<Price> offers){
        if(num(p,"stock")==0)return;
        for(var offer:offers){
            long price=num(p,"price_minor");
            if(!offer.freshUntil().isAfter(Instant.now())||offer.priceMinor()>=price)continue;
            String sku=text(p,"id");
            for(var staff:db.rows("SELECT id FROM users WHERE role IN ('super_admin','store_admin')")){
                String user=text(staff,"id");
                String key=String.join(":",user,sku,offer.retailer(),String.valueOf(price),String.valueOf(offer.priceMinor()),offer.fetchedAt().toString());
                notices.emit(user,"RS Store price is higher",text(p,"title")+" · "+text(p,"pack")+" in PIN "+text(p,"pin")
                    +" was cheaper at "+offer.retailer()+". Review the current comparison in RS Store management.","RS_STORE_PRICE",key,false);
            }
        }
    }
}
