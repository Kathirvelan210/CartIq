package com.smartcart.service;

import com.smartcart.catalogimport.ProductMatching;
import com.smartcart.catalogimport.ProductAliases;
import com.smartcart.catalogimport.RetailPackIdentity;
import java.util.*;

/** Shares department vocabulary between inventory discovery and previously fetched retailer searches. */
final class GroceryQuery {
    private static final Map<String,String> DEPARTMENTS=Map.ofEntries(
        Map.entry("fruits","fruit|fruits|apple|banana|orange|grapes|mango|guava|pomegranate"),
        Map.entry("vegetables","vegetable|vegetables|onion|potato|tomato|carrot|brinjal|spinach|okra|beans"),
        Map.entry("dairy","dairy|milk|curd|dahi|paneer|butter|cheese|yogurt|yoghurt"),
        Map.entry("rice","rice|basmati|ponni"),Map.entry("dal","dal|daal|dhal|lentils|pulses"),
        Map.entry("flour","flour|atta|besan|maida"),Map.entry("cooking oil","cooking oil|sunflower oil|mustard oil|groundnut oil|rice bran oil"),
        Map.entry("snacks","snack|snacks|chips|namkeen|chocolate"),Map.entry("biscuits","biscuits|biscuit|cookies|cookie|bakery|bread"),
        Map.entry("beverages","beverage|beverages|juice|tea|coffee|coconut water|soft drink"),
        Map.entry("cereals","cereal|cereals|oats|corn flakes|muesli"),
        Map.entry("personal care","personal care|soap|shampoo|toothpaste|conditioner|deodorant"),
        Map.entry("household","household|detergent|dishwashing|cleaner|dishwash"),
        Map.entry("baby care","baby|diapers|nappies"),Map.entry("frozen food","frozen|ice cream"));
    private final List<String> words,departmentTerms;
    private final Set<String> referenceIds;
    private final boolean produce;
    GroceryQuery(String query){
        referenceIds=ProductAliases.searchIds(query);
        String clean=searchWords(query);
        words=List.of(clean.split(" "));
        produce=clean.equals("fruits")||clean.equals("vegetables");
        departmentTerms=DEPARTMENTS.containsKey(clean)?List.of(DEPARTMENTS.get(clean).split("\\|")):List.of();
    }
    boolean matches(String title,String brand,String category,String pack){
        if(produce){
            if(mixedProduceLabel(brand))brand="";
            if(mixedProduceLabel(category))category="";
        }
        String text=" "+searchWords(String.join(" ",Objects.toString(title,""),Objects.toString(brand,""),
            Objects.toString(category,""),Objects.toString(pack,"")))+" ";
        if(words.stream().allMatch(word->containsWord(text,word))||departmentTerms.stream().anyMatch(term->text.contains(" "+term+" ")))return true;
        if(referenceIds.isEmpty())return false;
        String id=RetailPackIdentity.of(brand,title,pack,category).acceptedReference();
        return id!=null&&referenceIds.contains(id);
    }
    private static boolean containsWord(String text,String word){
        if(text.contains(" "+word+" "))return true;
        if(word.length()<3||!Character.isLetter(word.charAt(word.length()-1)))return false;
        if(word.endsWith("ies"))return text.contains(" "+word.substring(0,word.length()-3)+"y ");
        if(word.endsWith("s"))return text.contains(" "+word.substring(0,word.length()-1)+" ");
        return text.contains(" "+word+"s ")||(word.endsWith("y")&&text.contains(" "+word.substring(0,word.length()-1)+"ies "));
    }
    private static final java.util.regex.Pattern DAL=java.util.regex.Pattern.compile("\\b(?:dhall|dhal|daal)\\b");
    private static final java.util.regex.Pattern TOOR=java.util.regex.Pattern.compile("\\b(?:tur|arhar)\\b");
    private static final java.util.regex.Pattern MEASURE=java.util.regex.Pattern.compile("(?<=\\d)\\s*(kilograms?|kg|grams?|g|litres?|liters?|ltrs?|l|millilitres?|milliliters?|ml|pieces?|pcs?)\\b");
    private static String searchWords(String value){
        String text=DAL.matcher(ProductMatching.normalized(value)).replaceAll("dal");
        text=TOOR.matcher(text).replaceAll("toor");
        return MEASURE.matcher(text).replaceAll(m->" "+switch(m.group(1)){
            case "kg","kilogram","kilograms"->"kg";
            case "g","gram","grams"->"g";
            case "ml","millilitre","millilitres","milliliter","milliliters"->"ml";
            case "pc","pcs","piece","pieces"->"pcs";
            default->"l";
        });
    }
    private static boolean mixedProduceLabel(String label){
        String s=ProductMatching.normalized(label);
        return s.contains("fruit")&&s.contains("vegetable");
    }
}
