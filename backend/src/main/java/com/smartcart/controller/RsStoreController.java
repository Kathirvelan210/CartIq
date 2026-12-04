package com.smartcart.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.smartcart.catalogimport.RsProducePack;
import com.smartcart.exception.ApiException;
import com.smartcart.repository.Db;
import com.smartcart.service.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.*;
import static com.smartcart.repository.Db.*;

@RestController
@RequestMapping("/api/rs")
public class RsStoreController {
    private final Db db;
    private final RsPayments payments;
    private final RsPriceComparison comparison;
    private final AuthService auth;
    private final RsProductPhotos photos;
    @org.springframework.beans.factory.annotation.Autowired private SavedRetailerSearches savedSearches;
    public record PriceLocation(@NotBlank String pin,@NotNull Double latitude,@NotNull Double longitude,@NotBlank @Size(max=150) String query){}
    @PostMapping("/saved-prices")
    public List<SavedRetailerSearches.Snapshot> savedPrices(@Valid @RequestBody PriceLocation location){
        return savedSearches.read(location.pin(),location.latitude(),location.longitude(),location.query());
    }
    @PostMapping("/comparison")
    public GroceryComparison.Result groceryComparison(@Valid @RequestBody PriceLocation location){
        var snapshots=savedPrices(location);
        var inventory=db.rows(PRODUCT_LIST+" WHERE p.pin=? ORDER BY p.title,p.brand,p.pack,p.id",location.pin())
            .stream().map(this::productFields).toList();
        return GroceryComparison.compare(location.query(),inventory,snapshots,java.time.Instant.now());
    }
    public RsStoreController(Db db,RsPayments payments,RsPriceComparison comparison,AuthService auth,RsProductPhotos photos){
        this.db=db;this.payments=payments;this.comparison=comparison;this.auth=auth;this.photos=photos;
    }
    public record ProductInput(@NotBlank @Size(max=150) String title,@NotBlank @Size(max=100) String brand,
        @NotBlank @Size(max=60) String pack,@NotBlank @Size(max=80) String category,
        @NotNull @Pattern(regexp="[1-9][0-9]{5}") String pin,@Min(1) @Max(100000000) long priceMinor,
        @Min(0) @Max(1000000) int stock,long revision,@Size(max=700000) String photoBase64,@Size(max=2048) String photoUrl){}
    private static final String PRODUCT_LIST="SELECT p.*, f.version_id AS photo_version FROM rs_products p LEFT JOIN rs_product_photos f ON f.product_id=p.id";
    @GetMapping(value="/products/{sku}/photo/{version}", produces="image/jpeg")
    public byte[] photo(@PathVariable UUID sku,@PathVariable UUID version){return photos.read(sku,version);}

    @GetMapping("/products")
    public List<Map<String,Object>> products(@RequestParam String pin,@RequestParam(defaultValue="") String q){
        if(!pin.matches("[1-9][0-9]{5}"))throw ApiException.bad("Select a six-digit delivery PIN.");
        var terms=q.toLowerCase(Locale.ROOT).strip().split("\\s+");
        var rows=db.rows(PRODUCT_LIST+" WHERE p.pin=? ORDER BY p.title,p.brand,p.pack",pin).stream().filter(p->{
            var words=String.join(" ",text(p,"brand"),text(p,"title"),text(p,"category"),text(p,"pack")).toLowerCase(Locale.ROOT);
            return Arrays.stream(terms).allMatch(words::contains);
        }).toList();
        return withPrices(rows,false);
    }
    private List<Map<String,Object>> withPrices(List<Map<String,Object>> rows,boolean staff){
        var prices=comparison.offersFor(rows);
        var now=java.time.Instant.now();
        return rows.stream().map(p->{
            var result=productFields(p);
            var offers=prices.getOrDefault(text(p,"id"),List.of());
            result.put("offers",offers.stream().filter(o->o.freshUntil().isAfter(now)).toList());
            if(staff)result.put("priceAlert",RsPriceComparison.alert(p,offers).orElse(null));
            return result;
        }).toList();
    }
    private Map<String,Object> productFields(Map<String,Object> p){
        return fields("id",text(p,"id"),"title",text(p,"title"),"brand",text(p,"brand"),"pack",text(p,"pack"),
            "category",text(p,"category"),"pin",text(p,"pin"),"stock",num(p,"stock"),"priceMinor",num(p,"price_minor"),
            "photoVersion",text(p,"photo_version"),"photoUrl",text(p,"photo_url"),"revision",num(p,"revision"));
    }
    @GetMapping("/staff/products")
    public List<Map<String,Object>> inventory(){return withPrices(db.rows(PRODUCT_LIST+" ORDER BY p.title,p.pin"),true);}
    @PutMapping("/staff/products/{sku}") @Transactional
    public void save(@PathVariable UUID sku,@Valid @RequestBody ProductInput p){
        if(!RsProducePack.valid(p.pack()))throw ApiException.bad("Enter a measured pack such as 500 g, 450–550 g or 2 pcs.");
        if(p.revision()<0){
            db.run("INSERT INTO rs_products(id,title,brand,pack,category,pin,price_minor,stock) VALUES(?,?,?,?,?,?,?,?)",
                sku.toString(),p.title().trim(),p.brand().trim(),p.pack().trim(),p.category().trim(),p.pin(),p.priceMinor(),p.stock());
        }else if(db.run("UPDATE rs_products SET price_minor=?,stock=?,revision=revision+1 WHERE id=? AND revision=? AND title=? AND brand=? AND pack=? AND category=? AND pin=?",
            p.priceMinor(),p.stock(),sku.toString(),p.revision(),p.title(),p.brand(),p.pack(),p.category(),p.pin())==0)
            throw conflict("Inventory changed. Reload before editing. A different pack or PIN needs a new product.");
        photos.change(sku,p.photoBase64(),p.photoUrl());
        comparison.notifyStaff(db.one("SELECT * FROM rs_products WHERE id=?",sku.toString()));
    }
    public record Staff(@NotBlank @Size(max=80) String name,@NotBlank @Email @Size(max=254) String email,
                        @NotBlank @Size(min=12,max=72) String password){}
    @PostMapping("/super/admins")
    public void provision(@Valid @RequestBody Staff staff){auth.createStaff(staff.name(),staff.email(),staff.password(),"store_admin");}
    private static ApiException conflict(String message){return new ApiException(HttpStatus.CONFLICT,message);}
    private void lockOwner(String user){db.one("SELECT id FROM users WHERE id=? FOR UPDATE",user);}
    @GetMapping("/cart")
    public List<Map<String,Object>> cart(@AuthenticationPrincipal Jwt jwt,@RequestParam String pin){return lines(jwt.getSubject(),pin);}
    private List<Map<String,Object>> lines(String user,String pin){
        return db.rows("SELECT p.id,p.title,p.brand,p.pack,p.price_minor,p.stock,c.quantity,p.photo_url,f.version_id AS photo_version FROM rs_cart c JOIN rs_products p ON p.id=c.product_id LEFT JOIN rs_product_photos f ON f.product_id=p.id WHERE c.user_id=? AND p.pin=? ORDER BY p.id",user,pin)
            .stream().map(r->fields("id",text(r,"id"),"title",text(r,"title"),"brand",text(r,"brand"),"pack",text(r,"pack"),
                "photoUrl",text(r,"photo_url"),"photoVersion",text(r,"photo_version"),"priceMinor",num(r,"price_minor"),"quantity",num(r,"quantity"),"stock",num(r,"stock"))).toList();
    }
    public record Change(@NotNull UUID productId,@NotNull @Pattern(regexp="[1-9][0-9]{5}") String pin,@Min(0) @Max(99) int quantity,
                         @Min(0) @Max(99) int previous){}
    @PutMapping("/cart") @Transactional
    public List<Map<String,Object>> change(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Change change){
        String uid=jwt.getSubject(),sku=change.productId().toString();
        lockOwner(uid);
        var product=db.one("SELECT stock FROM rs_products WHERE id=? AND pin=? FOR UPDATE",sku,change.pin());
        int previous=db.maybe("SELECT quantity FROM rs_cart WHERE user_id=? AND product_id=?",uid,sku).map(r->(int)num(r,"quantity")).orElse(0);
        if(previous!=change.previous())throw conflict("Your cart changed. Refresh your cart.");
        if(change.quantity()>previous && change.quantity()>num(product,"stock"))throw conflict("There is insufficient stock for this quantity.");
        if(change.quantity()==0)db.run("DELETE FROM rs_cart WHERE user_id=? AND product_id=?",uid,sku);
        else if(previous==0)db.run("INSERT INTO rs_cart(user_id,product_id,quantity) VALUES(?,?,?)",uid,sku,change.quantity());
        else db.run("UPDATE rs_cart SET quantity=? WHERE user_id=? AND product_id=?",change.quantity(),uid,sku);
        return lines(uid,change.pin());
    }
    public record QuoteLine(@NotNull UUID id,@Min(1) @Max(99) int quantity,@Min(1) long priceMinor){}
    public record Checkout(@NotNull UUID requestKey,@NotNull @Pattern(regexp="[1-9][0-9]{5}") String pin,
        @NotBlank @Size(min=8,max=400) String address,@NotNull @Pattern(regexp="[6-9][0-9]{9}") String phone,
        @NotNull @Pattern(regexp="COD|RAZORPAY") String method,@NotEmpty List<@Valid QuoteLine> lines){}
    @GetMapping("/methods") public Map<String,Boolean> methods(){return Map.of("razorpay",payments.enabled(),"cod",true);}
    @PostMapping("/orders") @Transactional
    public Map<String,Object> checkout(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Checkout c){
        String uid=jwt.getSubject();
        lockOwner(uid);
        var old=db.maybe("SELECT * FROM rs_orders WHERE user_id=? AND request_key=?",uid,c.requestKey().toString());
        if(old.isPresent())return orderView(old.get());
        if(c.method().equals("RAZORPAY")&&!payments.enabled())throw conflict("Online payments are unavailable.");
        var current=lines(uid,c.pin());
        if(current.isEmpty()||current.size()!=c.lines().size())throw conflict("Your cart changed. Review it before ordering.");
        long total=0;
        for(var line:current){
            String sku=text(line,"id");
            long price=num(line,"priceMinor"),qty=num(line,"quantity");
            if(c.lines().stream().noneMatch(l->l.id().toString().equals(sku)&&l.priceMinor()==price&&l.quantity()==qty) ||
                db.run("UPDATE rs_products SET stock=stock-?,revision=revision+1 WHERE id=? AND stock>=? AND price_minor=?",qty,sku,qty,price)!=1)
                throw conflict("A price or quantity changed. Review your cart before ordering.");
            total=Math.addExact(total,Math.multiplyExact(qty,price));
        }
        String id=id();
        db.insert("rs_orders",fields("id",id,"user_id",uid,"request_key",c.requestKey().toString(),"pin",c.pin(),"address",c.address().strip(),
            "phone",c.phone(),"method",c.method(),"stage",c.method().equals("COD")?"PAY_ON_DELIVERY":"AWAITING_PAYMENT","total_minor",total));
        for(var line:current){
            db.insert("rs_order_lines",fields("order_id",id,"product_id",text(line,"id"),"title",text(line,"title"),"brand",text(line,"brand"),
                "pack",text(line,"pack"),"quantity",num(line,"quantity"),"price_minor",num(line,"priceMinor")));
            db.run("DELETE FROM rs_cart WHERE user_id=? AND product_id=?",uid,text(line,"id"));
        }
        return orderView(db.one("SELECT * FROM rs_orders WHERE id=?",id));
    }
    private Map<String,Object> orderView(Map<String,Object> r){
        return fields("id",text(r,"id"),"stage",text(r,"stage"),"totalMinor",num(r,"total_minor"),"payUrl",text(r,"pay_url"),
            "pin",text(r,"pin"),"method",text(r,"method"),"address",text(r,"address"),"phone",text(r,"phone"),
            "lines",db.rows("SELECT title,brand,pack,quantity FROM rs_order_lines WHERE order_id=? ORDER BY title",text(r,"id"))
                .stream().map(l->text(l,"title")+" · "+text(l,"pack")+" × "+num(l,"quantity")).toList());
    }
    @GetMapping("/orders") public List<Map<String,Object>> orders(@AuthenticationPrincipal Jwt jwt){
        return db.rows("SELECT * FROM rs_orders WHERE user_id=? ORDER BY created_at DESC LIMIT 50",jwt.getSubject()).stream().map(this::orderView).toList();
    }
    @GetMapping("/staff/orders") public List<Map<String,Object>> staffOrders(){
        return db.rows("SELECT * FROM rs_orders ORDER BY created_at DESC LIMIT 100").stream().map(this::orderView).toList();
    }
    private void release(String order){
        for(var l:db.rows("SELECT * FROM rs_order_lines WHERE order_id=? ORDER BY product_id",order))
            db.run("UPDATE rs_products SET stock=stock+?,revision=revision+1 WHERE id=?",num(l,"quantity"),text(l,"product_id"));
        db.run("UPDATE rs_orders SET stage='CANCELLED',pay_url=NULL WHERE id=?",order);
    }
    @PostMapping("/orders/{id}/cancel") @Transactional
    public void cancel(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id){
        var order=db.one("SELECT stage FROM rs_orders WHERE id=? AND user_id=? FOR UPDATE",id.toString(),jwt.getSubject());
        if(!"AWAITING_PAYMENT".equals(text(order,"stage")))throw conflict("This order cannot be cancelled here.");
        release(id.toString());
    }
    @PostMapping("/orders/{id}/payment") @Transactional
    public Map<String,Object> payment(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id){
        String key=id.toString();
        var order=db.one("SELECT * FROM rs_orders WHERE id=? AND user_id=? FOR UPDATE",key,jwt.getSubject());
        var stage=text(order,"stage");
        long amount=num(order,"total_minor");
        JsonNode link;
        if("AWAITING_PAYMENT".equals(stage)){
            // Record uncertain creation so a later status check never creates a second payable link.
            db.run("UPDATE rs_orders SET stage='CHECK_PAYMENT' WHERE id=?",key);
            try{link=payments.create(key,amount);}catch(ApiException uncertain){return orderView(db.one("SELECT * FROM rs_orders WHERE id=?",key));}
        }else if("CHECK_PAYMENT".equals(stage)){
            String linkId=text(order,"link_id");
            if(linkId==null){
                var links=payments.find(key);
                link=links.isArray()&&links.size()==1?links.get(0):null;
            }else link=payments.get(linkId);
        }else return orderView(order);
        applyLink(key,amount,link);
        return orderView(db.one("SELECT * FROM rs_orders WHERE id=?",key));
    }
    @PostMapping("/payments/webhook") @Transactional
    public void webhook(@RequestHeader(name="X-Razorpay-Signature",defaultValue="") String signature,@RequestBody byte[] body){
        var event=payments.verifyEvent(body,signature);
        if(!Set.of("payment_link.paid","payment_link.expired","payment_link.cancelled").contains(event.path("event").asText()))return;
        var link=event.path("payload").path("payment_link").path("entity");
        String key=link.path("reference_id").asText();
        var order=db.maybe("SELECT * FROM rs_orders WHERE id=? FOR UPDATE",key);
        if(order.isEmpty() || !text(order.get(),"stage").equals("CHECK_PAYMENT"))return;
        String known=text(order.get(),"link_id");
        if(known!=null && !known.equals(link.path("id").asText()))return;
        applyLink(key,num(order.get(),"total_minor"),link);
    }
    private void applyLink(String key,long amount,JsonNode link){
        if(link!=null && key.equals(link.path("reference_id").asText()) && amount==link.path("amount").asLong(-1) && "INR".equals(link.path("currency").asText())){
            String status=link.path("status").asText(),linkId=link.path("id").asText();
            if(linkId.matches("plink_[A-Za-z0-9]+")){
                if(status.equals("paid") && amount==link.path("amount_paid").asLong(-1))
                    db.run("UPDATE rs_orders SET stage='PAID',link_id=?,pay_url=NULL WHERE id=?",linkId,key);
                else if(Set.of("expired","cancelled").contains(status)&&link.path("amount_paid").asLong(-1)==0)release(key);
                else if(status.equals("created")){
                    URI url;
                    try{url=URI.create(link.path("short_url").asText(""));}catch(IllegalArgumentException malformed){return;}
                    if("https".equals(url.getScheme()) && url.getHost()!=null && Set.of("rzp.io","rzp.ioi","razorpay.com").contains(url.getHost()) && url.getUserInfo()==null)
                        db.run("UPDATE rs_orders SET link_id=?,pay_url=? WHERE id=?",linkId,url.toString(),key);
                }
            }
        }
    }
}

