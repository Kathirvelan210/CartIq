package com.smartcart.service;

import com.smartcart.integration.QuickCommerceProvider.Product;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class GroceryComparisonTest {
    private static final Instant NOW=Instant.parse("2026-11-25T08:00:00Z");
    private static SavedRetailerSearches.Snapshot milk(String retailer,String title){
        var item=new Product(retailer,title,"Test Dairy","500 ml","INR",3000L,null,true,3,
            null,null,null,null,null,null,null,null,null,null,null);
        return new SavedRetailerSearches.Snapshot(retailer,NOW,NOW.plusSeconds(300),true,List.of(item));
    }

    @Test void anUnspecifiedPackCannotBreakATieBetweenIncompatibleContainers(){
        var bare=milk("blinkit","Toned Milk");
        var pouch=milk("zepto","Toned Milk Pouch");
        var carton=milk("instamart","Toned Milk Tetra Pack");
        for(var order:List.of(List.of(bare,pouch,carton),List.of(carton,pouch,bare),List.of(pouch,bare,carton))){
            var cards=GroceryComparison.compare("milk",List.of(),order,NOW).cards();
            assertEquals(3,cards.size());
            assertTrue(cards.stream().allMatch(c->c.offers().size()==1&&c.lowestRetailers().isEmpty()));
        }
        var unambiguous=GroceryComparison.compare("milk",List.of(),List.of(bare,pouch),NOW).cards();
        assertEquals(1,unambiguous.size());
        assertEquals(2,unambiguous.get(0).lowestRetailers().size());
    }

    @Test void grocerySearchUsesWholeWordsAndPantryAliases(){
        assertTrue(new GroceryQuery("arhar dal").matches("Toor Dhall","Udhaiyam",null,"500 g"));
        assertTrue(new GroceryQuery("apples").matches("Shimla Apple",null,null,null));
        assertTrue(new GroceryQuery("milk 1L").matches("Milk","Amul",null,"1 pack (1 litre)"));
        assertFalse(new GroceryQuery("apple").matches("Pineapple",null,null,null));
        assertFalse(new GroceryQuery("milk").matches("Buttermilk",null,null,null));
    }
    @Test void retailerCoverageComesBeforeStoreAvailabilityAndSearchOrder(){
        var snapshots=new java.util.ArrayList<SavedRetailerSearches.Snapshot>();
        for(var shop:List.of("instamart","blinkit","zepto")){
            snapshots.add(milk(shop,"Toned Milk"));
            snapshots.add(milk(shop,"Chocolate Milk"));
        }
        snapshots.add(milk("blinkit","Skimmed Milk"));
        snapshots.add(milk("zepto","Soy Milk"));
        var inventory=List.of(storeMilk("Almond Milk"),storeMilk("Skimmed Milk"),storeMilk("Toned Milk"),storeMilk("Rice"));
        var cards=GroceryComparison.compare("milk",inventory,snapshots,NOW).cards();
        assertTrue(cards.stream().anyMatch(c->c.product()!=null&&"Almond Milk".equals(c.product().get("title"))&&c.offers().isEmpty()));
        assertEquals(List.of(4,3,2,1,1),cards.stream().map(c->c.offers().size()+(c.product()==null?0:1)).toList());
    }
    private static Map<String,Object> storeMilk(String title){
        return Map.of("id",title,"title",title,"brand","Test Dairy","pack","500 ml","stock",1,"priceMinor",2900);
    }
    @Test void duplicateLocalPacksDisplayOnceWithTheCorrectPurchasableSku(){
        Map<String,Object> sold=Map.of("id","sold","title","Gooseberry (Amla)","brand","Unbranded","pack","250 g","stock",0,"priceMinor",3500);
        Map<String,Object> dear=Map.of("id","dear","title","Gooseberry (Nellikai)","brand","Unbranded","pack","250 g","stock",3,"priceMinor",3900);
        Map<String,Object> best=Map.of("id","best","title","Gooseberry (Nellikaai)","brand","Unbranded","pack","250 g","stock",1,"priceMinor",3800);
        var offer=new Product("g","Gooseberry (Amla)","Fruits","250 g","INR",4000L,null,true,2,null,null,null,null,null,null,null,null,null,null,null);
        var snapshot=new SavedRetailerSearches.Snapshot("blinkit",NOW,NOW.plusSeconds(300),true,List.of(offer));
        var cards=GroceryComparison.compare("gooseberry",List.of(dear,sold,best),List.of(snapshot),NOW).cards();
        assertEquals(1,cards.size());
        assertEquals("best",cards.get(0).product().get("id"));
        assertEquals(1,cards.get(0).product().get("stock"));
    }
}
