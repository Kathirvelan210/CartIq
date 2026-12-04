package com.smartcart.catalogimport;

import com.smartcart.exception.ApiException;
import com.smartcart.integration.QuickCommerceProvider.Product;
import java.util.*;
import java.util.regex.Pattern;
import static com.smartcart.catalogimport.ProductMatching.normalized;

/** Identity evidence for matching grocery listings, independent of the shopping query. */
public record RetailPackIdentity(String brand, Set<String> titles, String pack, String pieceEstimate,
                                 String container,String barcode, String variant,String flavour,String formulation,
                                 ProductAliases.Reference reference,boolean comparable) {
    private record Label(String brand,String title,String pack,String category,String variant,String flavour,String formulation,String gtin,String barcode){}
    // These are pure functions of label text. Reuse their parsed form across repeated shopper searches.
    private static final Map<Label,RetailPackIdentity> parsed=Collections.synchronizedMap(new LinkedHashMap<>(256,0.75f,true){
        @Override protected boolean removeEldestEntry(Map.Entry<Label,RetailPackIdentity> eldest){return size()>4096;}
    });
    private static final Set<String> GENERIC = Set.of("", "unknown", "na", "n a", "generic", "unbranded",
        "fruit", "fruits", "fresh fruit", "fresh fruits", "fresh vegetables", "vegetable", "vegetables",
        "fruits vegetables", "fruits and vegetables");
    private static final Pattern PIECE_ESTIMATE = Pattern.compile("(?i)^(.+?)\\s*\\(\\s*(\\d+)\\s*[-–]\\s*(\\d+)\\s*(?:pcs?|pieces?)\\s*\\)$");
    private static final Pattern SINGLE_WRAPPER=Pattern.compile("(?i)^1\\s*(?:pc|piece|pack)\\s*\\(([^()]+)\\)$");
    private static final Pattern CONTAINER=Pattern.compile("\\b(tetra pack|fino pouch|pouch|pet bottle|pet|glass bottle|can|bottle)\\b");
    private static final Pattern MANUFACTURER_SUFFIX=Pattern.compile("(?i)\\s*\\|\\s*the [\\p{L}\\p{N}& .'-]+ company\\s*$");
    private static final Pattern TRAILING_SIZE=Pattern.compile("(?i)(?:\\s+[-–,]?\\s*|\\s*\\()(\\d[^()]{0,40})\\)?$");
    private static final Pattern PACK_COUNT=Pattern.compile("(?i)\\s*[-–(]?\\s*pack of (\\d+)\\)?$");
    private static final Pattern WEIGHT_BAND=Pattern.compile("(?i)(\\d+)\\s*(g|kg)?\\s*[-–]\\s*(\\d+)\\s*(g|kg)");
    private static final Pattern MILK_GRADE=Pattern.compile("\\b(full cream|double toned|toned|skimmed|standardised) fresh milk\\b");
    private static final Pattern PACKAGED_TYPE=Pattern.compile("\\b(?:laundry detergent|dishwashing liquid|hand wash|body wash|"+
        "toilet cleaner|dishwasher tablet|shampoo|conditioner|toothpaste|sunscreen|diaper|rolled oats|instant noodle)\\b");
    private static final Pattern DIACRITICS=Pattern.compile("\\p{M}+");
    private static final Map<String,String> ALIASES = aliases(
        "onion onions pyaz pyaaz kanda vengayam;potato potatoes aloo urulaikizhangu;tomato tomatoes tamatar thakkali;" +
        "carrot carrots;okra bhindi vendakkai;eggplant brinjal brinjals baingan;spinach palak;cucumber cucumbers kheera;" +
        "banana bananas vaazhapazham;guava guavas;grape grapes thiraatchai;apple apples;orange oranges;" +
        "pomegranate pomegranates anar anaar madhulai mathulai;watermelon dharboosani tarbooz;fig figs anjeer;" +
        "pineapple;papaya papaali;mango mangoes maangai;kiwi kiwis;pear pears;strawberry strawberries;" +
        "blueberry blueberries;gooseberry gooseberries amla nellikaai nellikai;coconut thengai;sapota chikoo chicko;muskmelon;" +
        "sweetlime mosambi sathukkudi;dragonfruit;litchi;persimmon ramphal;beetroot beetroots;cabbage;cauliflower;" +
        "garlic;ginger;capsicum;broccoli;radish");
    private static final Map<String,String> PACKAGED = aliases("curd dahi;semolina suji sooji;biscuit biscuits;cookie cookies;" +
        "diaper diapers nappy nappies;wipe wipes;noodle noodles;chickpea chickpeas;dal dhal daal dhall;detergent detergents;" +
        "yogurt yoghurt;standardised standardized;homogenised homogenized;moisturising moisturizing;flavoured flavored;"+
        "pasteurised pasteurized;mayonnaise mayo;turmeric haldi;sambar sambhar");
    private static final Pattern PROCESSED = Pattern.compile("\\b(?:water|flavou?red|chips|wafers|shampoo|soap|cream|powder|sauce|ketchup|jam|juice|oil|drink|syrup|puree|dried|frozen|candy|biscuit|vinegar|yogurt|milk|paste|tea|cleaner)\\b");

    private static Map<String,String> aliases(String groups) {
        var result=new HashMap<String,String>();
        for(String group:groups.split(";")){
            var words=group.split(" ");
            for(String word:words)result.put(word,words[0]);
        }
        return Map.copyOf(result);
    }
    public static RetailPackIdentity of(Product p){
        return of(p.brand(),p.title(),p.pack(),p.category(),p.variant(),p.flavour(),p.formulation(),p.gtin(),p.barcode());
    }
    public static RetailPackIdentity of(String brand,String title,String pack,String category){
        return of(brand,title,pack,category,null,null,null,null,null);
    }
    static String packKey(String label){
        if(label==null)return null;
        var wrapper=SINGLE_WRAPPER.matcher(label);
        if(wrapper.matches()&&!WEIGHT_BAND.matcher(wrapper.group(1).strip()).matches())label=wrapper.group(1).strip();
        var size=ProductMatching.pack(label.replaceAll("(?i)(?<=\\d)\\s*(?:grams?|grms?)\\b"," g")
            .replaceAll("(?i)\\bkilograms?\\b","kg").replaceAll("(?i)\\bmillilit(?:er|re)s?\\b","ml")
            .replaceAll("(?i)(?<=\\d)\\s*(?:units?|counts?|diapers?|pads?)$"," pcs"));
        if(size!=null)return size.count()+"x"+size.each().amount().stripTrailingZeros().toPlainString()+size.each().unit();
        if(!RsProducePack.valid(label))return null;
        int open=label.indexOf('(');
        String bounds=open<0?label:label.substring(open+1,label.length()-1).strip();
        var band=WEIGHT_BAND.matcher(bounds);
        if(band.matches()){
            long scale=band.group(4).equalsIgnoreCase("kg")?1000:1;
            String grams=Long.parseLong(band.group(1))*scale+"-"+Long.parseLong(band.group(3))*scale+"g";
            return open<0?grams:packKey(label.substring(0,open).strip())+"("+grams+")";
        }
        return label.toLowerCase(Locale.ROOT).replace('–','-').replace('×','x')
            .replaceAll("\\bpc\\b","pcs").replaceAll("\\s+","");
    }
    private static RetailPackIdentity of(String maker,String raw,String size,String category,String variant,String flavour,String formulation,String gtin,String alternate){
        var key=new Label(maker,raw,size,category,variant,flavour,formulation,gtin,alternate);
        var existing=parsed.get(key);
        if(existing!=null)return existing;
        var result=parse(maker,raw,size,category,variant,flavour,formulation,gtin,alternate);
        parsed.put(key,result);
        return result;
    }
    private static RetailPackIdentity parse(String maker,String raw,String size,String category,String variant,String flavour,String formulation,String gtin,String alternate){
        String brand=brandSpelling(labelWords(maker)),label=Objects.toString(size,"").strip(),estimate="";
        var count=PIECE_ESTIMATE.matcher(label);
        if(count.matches() && count.group(1).matches("(?i).*\\d\\s*(?:g|kg|gm|gms)$")&&RsProducePack.valid(label)){
            estimate=count.group(2)+"-"+count.group(3);
            label=count.group(1);
        }
        String pack=packKey(label);
        var ref=ProductAliases.lookup(maker,raw,pack);
        String code=null;boolean valid=true;
        for(String supplied:new String[]{gtin,alternate}){
            if(supplied==null||supplied.isBlank())continue;
            try{
                String checked=ImportNormalizer.gtin(supplied.strip());
                if(checked.startsWith("0200")||checked.matches("0+")||(code!=null&&!code.equals(checked)))valid=false;
                code=checked;
            }catch(ApiException e){valid=false;}
        }
        String base=MANUFACTURER_SUFFIX.matcher(Objects.toString(raw,"").strip()).replaceFirst("");
        // Strip a retailer's trailing quantity only when it equals the declared pack.
        var packCount=PACK_COUNT.matcher(base);
        if(pack!=null&&packCount.find()&&pack.startsWith(packCount.group(1)+"x"))
            base=base.substring(0,packCount.start()).strip();
        var suffix=TRAILING_SIZE.matcher(base);
        if(pack!=null&&suffix.find()&&pack.equals(packKey(suffix.group(1).strip())))base=base.substring(0,suffix.start()).strip();
        String title=brandSpelling(labelWords(base));
        if(!brand.isEmpty()&&title.endsWith(" by "+brand))title=title.substring(0,title.length()-brand.length()-4);
        if(!brand.isEmpty()&&title.startsWith(brand+" "))title=title.substring(brand.length()+1);
        String container="";
        var packaging=CONTAINER.matcher(title);
        if(title.matches(".*\\b(milk|curd|juice|cola|soda|soft drink)\\b.*")&&packaging.find()&&!packaging.group().equals(title)){
            container=packaging.group();
            if(container.equals("pet"))container="pet bottle";
            title=packaging.replaceFirst("").replaceAll("\\s+"," ").strip();
        }
        title=title.replaceAll("\\bcola (?:sparkling|carbonated) soft drink\\b","cola soft drink");
        if(Arrays.asList(brand.split(" ")).contains("cola"))
            title=title.replaceAll("\\bcola soft drink\\b","soft drink");
        String produce=produceTitle(title,category);
        Set<String> titles=new LinkedHashSet<>();
        if(produce!=null)titles.add(produce);
        else {
            titles.add(packagedTitle(title));
            var parts=base.split("\\s+[-–—]\\s+|,\\s+|\\s+\\(",2);
            if(parts.length==2){
                String last=labelWords(parts[1]);
                if(!last.isEmpty()&&title.endsWith(" "+last))titles.add(packagedTitle(last+" "+title.substring(0,title.length()-last.length()-1)));
            }
        }
        var qualified=new LinkedHashSet<String>();
        for(String name:titles){
            String full=" "+name+" ";
            for(String extra:new String[]{variant,flavour,formulation}){
                String value=labelWords(extra);
                if(!value.isEmpty()&&!value.equals("standard")&&!full.contains(" "+value+" "))full+=value+" ";
            }
            qualified.add(full.strip());
        }
        boolean generic=GENERIC.contains(brand);
        String family=brand;
        // A retailer may put a sub-brand in the brand field or at the start of the title.
        // Preserve all sub-brand words in the identity in either representation.
        if(!generic&&produce==null&&brand.contains(" ")){
            int space=brand.indexOf(' ');
            String line=brand.substring(space+1);
            family=brand.substring(0,space);
            var full=new LinkedHashSet<String>();
            for(String name:qualified)full.add(name.startsWith(line+" ")?name:line+" "+name);
            qualified=full;
        }
        if(family.equals("cadbury")){
            var lineTitles=new LinkedHashSet<String>();
            for(String name:qualified){
                // Both shops name the Dairy Milk line. Some repeat its milk-chocolate type and pack label.
                if(name.startsWith("dairy milk ")&&name.contains("chocolate bar")){
                    String description=name.substring("dairy milk ".length())
                        .replaceAll("\\bmilk chocolate bar\\b","chocolate bar")
                        .replaceFirst("(?<=chocolate bar) pack$","");
                    name="dairy milk "+description;
                }
                lineTitles.add(name);
            }
            qualified=lineTitles;
        }
        return new RetailPackIdentity(generic?"":family,Set.copyOf(qualified),pack,estimate,container,code,
            labelWords(variant),labelWords(flavour),labelWords(formulation),
            ref,valid&&!title.isBlank()&&pack!=null&&(!generic||produce!=null||code!=null||(ref!=null&&ref.status()==ProductAliases.Status.MATCHED)));
    }
    static String labelWords(String value){
        String latin=java.text.Normalizer.normalize(Objects.toString(value,""),java.text.Normalizer.Form.NFC);
        // Fold Latin accents while retaining meaningful vowel marks in Indian scripts.
        StringBuilder text=new StringBuilder();
        latin.codePoints().forEach(cp->{
            if(cp>127 && Character.UnicodeScript.of(cp)==Character.UnicodeScript.LATIN){
                String decomposed=java.text.Normalizer.normalize(Character.toString(cp),java.text.Normalizer.Form.NFD);
                text.append(DIACRITICS.matcher(decomposed).replaceAll(""));
            }else text.appendCodePoint(cp);
        });
        return normalized(text.toString().replace("+"," plus ").replace("%"," percent ").replace("&"," and "));
    }
    private static String brandSpelling(String words){
        return words.replaceAll("\\b(?:h and s|head shoulders)\\b","head and shoulders")
            .replaceAll("\\bm d h\\b","mdh").replaceAll("\\bkit kat\\b","kitkat");
    }
    private static String packagedTitle(String title){
        var words=title.split(" ");
        for(int i=0;i<words.length;i++)words[i]=PACKAGED.getOrDefault(words[i],words[i]);
        String name=MILK_GRADE.matcher(String.join(" ",words)).replaceAll("$1 milk");
        name=name.replaceAll("\\begg free\\b","eggless").replaceAll("\\b(?:bengal gram flour|chana besan|gram flour)\\b","besan")
            .replaceAll("\\blal mirch\\b","red chilli");
        if(name.matches(".*\\bdal\\b.*")){
            name=name.replaceAll("\\b(?:tur|arhar)\\b","toor")
                .replaceAll("\\btoor(?: toor)+ dal\\b","toor dal")
                .replaceAll("\\btoor dal(?: toor dal)+\\b","toor dal");
        }
        // Move a single leading product type to the end, preserving every modifier and its order.
        var type=PACKAGED_TYPE.matcher(name);
        if(type.find()&&type.start()==0&&type.end()<name.length()){
            String leading=type.group();
            int end=type.end();
            if(!type.find())name=name.substring(end).strip()+" "+leading;
        }
        return name.replaceAll("^milk (full cream|double toned|toned|skimmed)$","$1 milk")
            .replaceAll("^rice (basmati|sona masoori|ponni)$","$1 rice").replaceAll("^dal (toor|moong|chana|urad|masoor)$","$1 dal");
    }
    private static String produceTitle(String title,String category){
        if(PROCESSED.matcher(title).find()||normalized(category).matches(".*\\b(dried|frozen|beverages?|juices?|canned|powders?)\\b.*"))return null;
        String text=title.replaceAll("\\b(?:madhulai|mathulai) pazham\\b","pomegranate")
            .replace("koiya pazham","guava").replace("vazhai pazham","banana").replace("annachi pazham","pineapple")
            .replaceAll("\\b(?:mulam|kirni) pazham\\b","muskmelon").replace("sweet lime","sweetlime").replaceAll("dragon (fruit|fruti)","dragonfruit")
            .replace("semi ripe","semiripe");
        if(text.contains("banana"))text=text.replace("elaichi","yelakki");
        if(text.contains("grapes"))text=text.replace("paneer","panner");
        var kinds=new HashSet<String>();var details=new TreeSet<String>();
        for(String word:text.split(" ")){
            if(ALIASES.containsKey(word))kinds.add(ALIASES.get(word));
            else if(!word.equals("fresh"))details.add(word.equals("slices")?"sliced":word);
        }
        return kinds.size()==1?kinds.iterator().next()+" "+String.join(" ",details):null;
    }
    public boolean matches(RetailPackIdentity other){
        boolean sharedReference=acceptedReference()!=null&&acceptedReference().equals(other.acceptedReference());
        boolean sameCode=barcode!=null&&barcode.equals(other.barcode);
        if(reference!=null&&other.reference!=null&&reference.id().equals(other.reference.id())
            &&!sharedReference&&!(sameCode&&reference.status()!=ProductAliases.Status.REJECTED
                &&other.reference.status()!=ProductAliases.Status.REJECTED))return false;
        if(reference!=null&&other.reference!=null&&!reference.id().equals(other.reference.id()))return false;
        return comparable&&other.comparable&&(sharedReference||brand.equals(other.brand))&&pack.equals(other.pack)
            &&(barcode==null||other.barcode==null||barcode.equals(other.barcode))
            &&(container.isEmpty()||other.container.isEmpty()||container.equals(other.container))
            &&(pieceEstimate.isEmpty()||other.pieceEstimate.isEmpty()||pieceEstimate.equals(other.pieceEstimate))
            &&compatible(variant,other.variant)&&compatible(flavour,other.flavour)&&compatible(formulation,other.formulation)
            &&(sameCode||(sharedReference&&variant.equals(other.variant)&&flavour.equals(other.flavour)&&formulation.equals(other.formulation))
                ||(brand.equals(other.brand)&&!Collections.disjoint(titles,other.titles)));
    }
    public String acceptedReference(){
        return reference!=null&&reference.status()==ProductAliases.Status.MATCHED?reference.id():null;
    }
    private static boolean compatible(String a,String b){return a.isEmpty()||b.isEmpty()||a.equals(b);}
}
