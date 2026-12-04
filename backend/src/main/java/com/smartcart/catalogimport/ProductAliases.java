package com.smartcart.catalogimport;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;

/** Brand- and pack-scoped vocabulary. Entries supply identity evidence only. */
public final class ProductAliases {
    public enum Status { MATCHED, REVIEW_REQUIRED, REJECTED }
    public record Reference(String id,Status status){}
    private record Entry(String pack,Set<String> brands,Reference reference){}
    record Label(String title,String quantity){}
    private static final Pattern SIZE=Pattern.compile("(?i)\\s+(\\d+(?:[.,]\\d+)?\\s*(?:kg|gms?|g|ml|litres?|ltrs?|l|pcs?|pieces?|counts?|diapers?|pads?))\\s*$");
    private static final Map<String,List<Entry>> INDEX=load();

    static Label split(String raw){
        String text=Objects.toString(raw,"").strip();
        var match=SIZE.matcher(text);
        return match.find()?new Label(text.substring(0,match.start()),match.group(1)):new Label(text,null);
    }
    private static Map<String,List<Entry>> load(){
        Map<String,List<Entry>> index=new HashMap<>();
        var stream=Objects.requireNonNull(ProductAliases.class.getResourceAsStream("/catalogue/product-aliases-batch2.tsv"));
        try(var reader=new BufferedReader(new InputStreamReader(stream,StandardCharsets.UTF_8))){
            reader.readLine();
            String row;
            while((row=reader.readLine())!=null){
                var fields=row.split("\t",-1);
                if(fields.length!=8)throw new IllegalStateException("Invalid product vocabulary row");
                Set<String> brands=new HashSet<>();
                for(String brand:fields[1].split("\\|"))brands.add(RetailPackIdentity.labelWords(brand));
                var sources=List.of("canonical","blinkit","zepto","instamart");
                String canonicalPack=RetailPackIdentity.packKey(split(fields[2]).quantity());
                for(int i=0;i<sources.size();i++){
                    var label=split(fields[2+i]);
                    if(label.quantity()==null||!Objects.requireNonNull(canonicalPack).equals(RetailPackIdentity.packKey(label.quantity())))
                        throw new IllegalStateException("Conflicting vocabulary pack for "+fields[0]);
                    Status status=Status.MATCHED;
                    if(List.of(fields[6].split(" ")).contains(sources.get(i)))status=Status.REVIEW_REQUIRED;
                    if(List.of(fields[7].split(" ")).contains(sources.get(i)))status=Status.REJECTED;
                    var entry=new Entry(canonicalPack,Set.copyOf(brands),new Reference(fields[0],status));
                    register(index,RetailPackIdentity.labelWords(label.title()),entry);
                    // Also recognize a retailer that moves the maker to its structured brand field.
                    String[] by=label.title().split("(?i)\\s+by\\s+");
                    if(by.length==2&&brands.contains(RetailPackIdentity.labelWords(by[1])))
                        register(index,RetailPackIdentity.labelWords(by[1]+" "+by[0]),entry);
                }
            }
        }catch(IOException e){throw new UncheckedIOException(e);}
        return index;
    }
    private static void register(Map<String,List<Entry>> index,String title,Entry entry){
        index.computeIfAbsent(title,unused->new ArrayList<>()).add(entry);
    }
    public static Reference lookup(String maker,String raw,String pack){
        if(pack==null)return null;
        var label=split(raw);
        if(label.quantity()!=null&&!pack.equals(RetailPackIdentity.packKey(label.quantity())))return null;
        String title=RetailPackIdentity.labelWords(label.title()),brand=RetailPackIdentity.labelWords(maker);
        var references=new HashSet<Reference>();
        for(String key:List.of(title,brand+" "+title)){
            for(var e:INDEX.getOrDefault(key,List.of())){
                if(pack.equals(e.pack())&&(brand.isEmpty()||e.brands().contains(brand)))references.add(e.reference());
            }
        }
        return references.size()==1?references.iterator().next():null;
    }
    public static Set<String> searchIds(String query){
        var label=split(query);
        String pack=label.quantity()==null?null:RetailPackIdentity.packKey(label.quantity());
        var ids=new HashSet<String>();
        for(var e:INDEX.getOrDefault(RetailPackIdentity.labelWords(label.title()),List.of()))
            if(e.reference().status()==Status.MATCHED&&(pack==null||pack.equals(e.pack())))ids.add(e.reference().id());
        return Set.copyOf(ids);
    }
    private ProductAliases(){}
}
