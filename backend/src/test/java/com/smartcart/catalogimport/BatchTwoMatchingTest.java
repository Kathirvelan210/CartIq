package com.smartcart.catalogimport;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcart.integration.QuickCommerceProvider.Product;
import com.smartcart.service.GroceryComparison;
import com.smartcart.service.SavedRetailerSearches.Snapshot;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class BatchTwoMatchingTest {
    private static List<String> rows(String resource)throws IOException{
        try(var reader=new BufferedReader(new InputStreamReader(Objects.requireNonNull(
                BatchTwoMatchingTest.class.getResourceAsStream(resource)),StandardCharsets.UTF_8))){
            return reader.lines().toList();
        }
    }
    record Evidence(String canonical_product_id,String retailer_product_id,String retailer_name,String retailer_listing_name,
                    String brand,String variant,java.math.BigDecimal net_quantity,String unit,String barcode,String match_status,
                    String match_confidence,String match_basis,String dataset_type){}
    @Test void replayAllRetailerTitlesAndKeepUnrelatedFamiliesSeparate()throws Exception{
        var audit=new ArrayList<Evidence>();
        var previous=new ArrayList<RetailPackIdentity>();
        var sources=List.of("canonical","blinkit","zepto","instamart");
        for(String row:rows("/catalogue/product-aliases-batch2.tsv").stream().skip(1).toList()){
            var f=row.split("\t",-1);
            var confirmed=new ArrayList<RetailPackIdentity>();
            var held=new ArrayList<RetailPackIdentity>();
            for(int i=0;i<sources.size();i++){
                String source=sources.get(i),raw=f[i+2];
                var label=ProductAliases.split(raw);
                String brand=Arrays.stream(f[1].split("\\|"))
                    .filter(b->RetailPackIdentity.labelWords(label.title()).startsWith(RetailPackIdentity.labelWords(b)+" ")
                        ||RetailPackIdentity.labelWords(label.title()).endsWith(" by "+RetailPackIdentity.labelWords(b)))
                    .findFirst().orElse("");
                var id=RetailPackIdentity.of(brand,raw,label.quantity(),"");
                var expected=List.of(f[7].split(" ")).contains(source)?"REJECTED":
                    List.of(f[6].split(" ")).contains(source)?"REVIEW_REQUIRED":"MATCHED";
                assertNotNull(id.reference(),raw);
                assertEquals(f[0],id.reference().id(),raw);
                assertEquals(expected,id.reference().status().name(),raw);
                if(expected.equals("MATCHED"))confirmed.add(id);else held.add(id);
                if(i>0){
                    String quantity=id.pack().substring(2);
                    audit.add(new Evidence(f[0],null,source,raw,brand.isEmpty()?null:brand,null,
                        new java.math.BigDecimal(quantity.replaceAll("[a-z]+$","")),quantity.replaceAll("^[0-9.]+",""),null,expected,
                        expected.equals("REVIEW_REQUIRED")?"INSUFFICIENT":"HIGH",
                        switch(expected){
                            case "MATCHED"->"Brand-scoped reference name and equivalent pack";
                            case "REJECTED"->"Conflicting product type in reference name";
                            default->"Product line or variant is underspecified";
                        },"TEST_DATA"));
                }
            }
            for(var a:confirmed){
                for(var b:confirmed)assertTrue(a.matches(b),row);
                for(var b:held)assertFalse(a.matches(b),row);
                for(var b:previous)assertFalse(a.matches(b),row);
            }
            previous.addAll(confirmed);
        }
        assertEquals(180,audit.size());
        var output=Path.of("target","batch2-matching-results.json");
        new ObjectMapper().writerWithDefaultPrettyPrinter().writeValue(output.toFile(),audit);
    }
    @Test void rejectEverySuppliedHardNegative()throws Exception{
        var negatives=rows("/batch2-hard-negatives.tsv");
        assertEquals(8,negatives.size());
        for(String row:negatives){
            var f=row.split("\t");
            String brand=f[0].split(" ")[0];
            var left=RetailPackIdentity.of(brand,f[0],ProductAliases.split(f[0]).quantity(),"");
            var right=RetailPackIdentity.of(brand,f[1],ProductAliases.split(f[1]).quantity(),"");
            assertTrue(left.comparable()&&right.comparable(),row);
            assertFalse(left.matches(right),row);
        }
    }
    @Test void alternativeBrandsReachTheCustomerCardWithoutInventingAPrice(){
        var time=Instant.parse("2026-11-25T09:00:00Z");
        var snaps=new ArrayList<Snapshot>();
        for(var listing:List.of(List.of("blinkit","H&S","Cool Menthol Anti-Dandruff Shampoo","180 ml"),
            List.of("zepto","Head Shoulders","Menthol Shampoo","1 pack (180 ml)"),
            List.of("instamart","Head & Shoulders","Cool Menthol Hair Shampoo","180 ML"))){
            var p=new Product(listing.get(0),listing.get(2),listing.get(1),listing.get(3),"INR",null,null,
                null,null,null,null,null,null,null,null,null,null,null,null,null);
            snaps.add(new Snapshot(listing.get(0),time,time.plusSeconds(600),true,List.of(p)));
        }
        var cards=GroceryComparison.compare("shampoo",List.of(),snaps,time).cards();
        assertEquals(1,cards.size());
        assertEquals(3,cards.get(0).offers().size());
        assertTrue(cards.get(0).lowestRetailers().isEmpty());
    }
    @Test void unmatchedBrandsPacksAndVariantsDoNotInheritTheReference(){
        var known=RetailPackIdentity.of("Amul","Gold Full Cream Milk","1 L","");
        for(var other:List.of(RetailPackIdentity.of("Competitor","Amul Full Cream Gold","1 L",""),
                    RetailPackIdentity.of("Amul","Full Cream Gold","500 ml",""),
                    RetailPackIdentity.of("Amul","Full Cream Gold Strawberry","1 L","")))
            assertFalse(known.matches(other));
        assertNull(RetailPackIdentity.of("Amul","Amul Full Cream Gold 500 ml","1 L","").acceptedReference());
        assertEquals(Set.of("CQ061"),ProductAliases.searchIds("Amul Gold Milk 1000 ml"));
        assertTrue(ProductAliases.searchIds("Dettol Liquid Bottle 250 ml").isEmpty());
        assertTrue(RetailPackIdentity.of("Other Brand","Organic Haldi Powder by Other Brand","100g","")
            .matches(RetailPackIdentity.of("Other Brand","Organic Turmeric Powder","0.1 kg","")));
        assertTrue(RetailPackIdentity.of("M D H","Haldi Powder","150 g","")
            .matches(RetailPackIdentity.of("MDH","Turmeric Powder","0.15 kg","")));
        assertTrue(RetailPackIdentity.of("H&S","Smooth Shampoo","340 ml","")
            .matches(RetailPackIdentity.of("Head & Shoulders","Shampoo - Smooth","340 ml","")));
    }
}
