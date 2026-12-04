package com.smartcart;

import com.fasterxml.jackson.databind.*;
import com.smartcart.dto.Models.Login;
import com.smartcart.service.*;
import com.smartcart.integration.QuickCommerceProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.*;
import org.springframework.test.context.ActiveProfiles;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties="spring.datasource.url=jdbc:h2:mem:rs_test;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class RsStoreHttpTest {
    @Autowired AuthService auth;
    @Autowired TestRestTemplate http;
    @Autowired ObjectMapper json;
    @Autowired SavedRetailerSearches savedPrices;
    @Autowired com.smartcart.repository.Db db;
    @Test void overviewShowsPurchasedPacksAndRecordedExpensesOnTheirIndianCalendarDay(){
        String pin="641087",buyer=shopper(),sku=stock(staff("store_admin"),"Daily purchase",pin);
        add(sku,pin,buyer);
        var orderId=call("POST","rs/orders",buyer,order(sku,pin,"COD")).getBody().path("id").asText();
        when(gateway.enabled()).thenReturn(true);
        add(sku,pin,buyer);
        assertEquals(200,call("POST","rs/orders",buyer,order(sku,pin,"RAZORPAY")).getStatusCode().value());
        var day=java.time.LocalDate.now(BudgetService.ZONE).minusDays(2);
        var instant=day.atStartOfDay(BudgetService.ZONE).plusMinutes(1).toInstant();
        db.run("UPDATE rs_orders SET created_at=? WHERE id=?",instant,orderId);
        db.run("""
            INSERT INTO budget_transactions(id,user_id,category_id,amount_minor,occurred_at,note)
            SELECT ?,o.user_id,(SELECT MIN(id) FROM product_categories),?,?,? FROM rs_orders o WHERE o.id=?
            """,UUID.randomUUID().toString(),750,instant,"receipt",orderId);
        var path="me/overview?locationId=blr-indiranagar";
        var overview=call("GET",path,buyer,null);
        assertEquals(200,overview.getStatusCode().value());
        var rows=overview.getBody().path("shoppingDays");
        assertEquals(1,rows.size());
        var row=rows.get(0);
        assertEquals(day.toString(),row.path("day").asText());
        assertEquals(6750,row.path("amountMinor").asInt());
        assertEquals(1,row.path("packs").asInt());
        assertEquals(1,row.path("purchases").asInt());
        assertEquals(1,row.path("expenses").asInt());
        assertEquals(0,call("GET",path,shopper(),null).getBody().path("shoppingDays").size());
    }
    @Test void providerKeySettingsRequireSuperAdminForReadingAndWriting(){
        String owner=staff("super_admin"),admin=staff("store_admin"),customer=shopper();
        for(String provider:List.of("quickcommerce","gemini")){
            var path="rs/super/credentials/"+provider;
            for(String method:List.of("GET","PUT")){
                var body=method.equals("PUT")?Map.of("key","short"):null;
                assertEquals(401,call(method,path,null,body).getStatusCode().value());
                for(String other:List.of(admin,customer))
                    assertEquals(403,call(method,path,other,body).getStatusCode().value());
            }
            assertEquals(400,call("PUT",path,owner,Map.of("key","short")).getStatusCode().value());
        }
    }
    @Test void savedSearchesRespectDeliveryLocationMidnightAndNewerResults(){
        var p=new QuickCommerceProvider.Product("apples","Royal apples","Orchard","500 g","INR",4200L,null,true,2,null,null,null,null,null,null,null,null,null,null,null);
        String pin="641098";
        var old=Instant.parse("2025-12-20T18:29:59Z");
        savedPrices.save(pin,10,76," Fruits ","zepto",old,List.of(p));
        var snapshot=savedPrices.read(pin,10,76,"apple").get(0);
        assertEquals(Instant.parse("2025-12-20T18:30:00Z"),snapshot.refreshAfter());
        assertFalse(snapshot.exactQuery());assertEquals(4200L,snapshot.products().get(0).priceMinor());
        assertTrue(savedPrices.read(pin,10,76.01,"fruits").isEmpty());
        assertFalse(savedPrices.reusedToday(pin,10,76,"fruits","zepto"));
        savedPrices.save(pin,10,76,"fruits","zepto",Instant.now(),List.of());
        savedPrices.save(pin,10,76,"fruits","zepto",old,List.of(p));
        assertTrue(savedPrices.reusedToday(pin,10,76,"FRUITS","zepto"));
        assertTrue(savedPrices.read(pin,10,76,"fruits").get(0).products().isEmpty());
    }
    @MockBean RsPayments gateway;
    @Test void customerDairyComparisonUsesAllSavedShopsAndTheStoreAtTheRequestedLocation(){
        String pin="641091";
        String sku=stock(staff("store_admin"),"Toned milk",pin);
        Instant now=Instant.now();
        for(String retailer:QuickCommerceProvider.RETAILERS){
            boolean blinkit=retailer.equals("blinkit");
            var p=new QuickCommerceProvider.Product(retailer,"Test Dairy Milk Toned","Test Dairy","1000 ml","INR",
                blinkit?3500L:5800L,null,!blinkit,blinkit?0:1,null,null,null,null,null,null,null,null,null,null,null);
            savedPrices.save(pin,10,76,"milk",retailer,now,List.of(p));
        }
        var place=Map.of("pin",pin,"latitude",10,"longitude",76,"query","dairy");
        var response=call("POST","rs/comparison",null,place);
        assertEquals(200,response.getStatusCode().value());
        var cards=response.getBody().path("cards");assertEquals(1,cards.size());
        var card=cards.get(0);
        assertEquals(sku,card.path("product").path("id").asText());
        assertEquals(3,card.path("offers").size());
        assertEquals(Set.of("zepto","instamart"),Set.copyOf(json.convertValue(card.path("lowestRetailers"),List.class)));
        var different=call("POST","rs/comparison",null,Map.of("pin",pin,"latitude",11,"longitude",76,"query","dairy")).getBody();
        assertEquals(1,different.path("cards").size());
        assertEquals(sku,different.at("/cards/0/product/id").asText());
        assertTrue(different.at("/cards/0/offers").isEmpty());
    }
    @Test void refreshingAfterAnAdminEditComparesTheNewStorePriceWithSavedRetailerPrices(){
        String pin="641092",clerk=staff("store_admin"),sku=stock(clerk,"Toned milk",pin);
        var place=Map.of("pin",pin,"latitude",10,"longitude",76,"query","milk");
        Instant yesterday=Instant.now().minusSeconds(86400);
        for(String retailer:List.of("instamart","blinkit")){
            long price=retailer.equals("instamart")?3200:5000;
            var item=new QuickCommerceProvider.Product(retailer,"Test Dairy Milk Toned","Test Dairy","1000 ml","INR",
                price,null,true,1,null,null,null,null,null,null,null,null,null,null,null);
            savedPrices.save(pin,10,76,"milk",retailer,yesterday,List.of(item));
        }
        var first=call("POST","rs/comparison",null,place).getBody().at("/cards/0");
        assertEquals(List.of("instamart"),json.convertValue(first.path("lowestRetailers"),List.class));
        int revision=0;
        for(int amount:List.of(2500,3200,4000)){
            var update=Map.of("title","Toned milk","brand","Test dairy","category","Dairy","pack","1 litre",
                "pin",pin,"priceMinor",amount,"stock",3,"revision",revision++);
            assertEquals(200,call("PUT","rs/staff/products/"+sku,clerk,update).getStatusCode().value());
            var refreshed=call("POST","rs/comparison",null,place).getBody().at("/cards/0");
            assertEquals(amount,refreshed.at("/product/priceMinor").asInt());
            assertTrue(refreshed.path("historical").asBoolean());
            var winners=Set.copyOf(json.convertValue(refreshed.path("lowestRetailers"),List.class));
            assertEquals(amount<3200?Set.of("rs"):amount==3200?Set.of("rs","instamart"):Set.of("instamart"),winners);
        }
    }
    private String shopper(){return auth.create("Buyer",UUID.randomUUID()+"@example.invalid",UUID.randomUUID().toString(),null,false).session().token();}
    private String staff(String role){
        String email=UUID.randomUUID()+"@example.invalid",pass=UUID.randomUUID().toString();
        auth.createStaff("Staff",email,pass,role);
        return auth.login(new Login(email,pass)).session().token();
    }
    private ResponseEntity<JsonNode> call(String verb,String path,String token,Object body){
        var h=new HttpHeaders();h.setContentType(MediaType.APPLICATION_JSON);if(token!=null)h.setBearerAuth(token);
        return http.exchange("/api/"+path,HttpMethod.valueOf(verb),new HttpEntity<>(body,h),JsonNode.class);
    }
    private String stock(String token,String name,String pin){
        String id=UUID.randomUUID().toString();
        assertEquals(200,call("PUT","rs/staff/products/"+id,token,Map.of("title",name,"brand","Test dairy","category","Dairy","pack","1 litre","pin",pin,"priceMinor",6000,"stock",3,"revision",-1)).getStatusCode().value());
        return id;
    }
    private Map<String,Object> order(String sku,String pin,String method){
        return Map.of("requestKey",UUID.randomUUID(),"pin",pin,"method",method,"address","12 Test Street","phone","9000000000","lines",List.of(Map.of("id",sku,"priceMinor",6000,"quantity",1)));
    }
    private void add(String sku,String pin,String token){
        assertEquals(200,call("PUT","rs/cart",token,Map.of("productId",sku,"previous",0,"quantity",1,"pin",pin)).getStatusCode().value());
    }
    @Test void adminCanPublishPreserveAndRemoveAProductPhoto() throws Exception {
        String clerk=staff("store_admin"), pin="641081", sku=UUID.randomUUID().toString();
        String path="rs/staff/products/"+sku;
        var input=new HashMap<String,Object>(Map.of("title","Photo test","brand","Test dairy","pack","1 litre",
            "category","Dairy","pin",pin,"priceMinor",6000,"stock",3,"revision",-1));
        var bytes=new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(2,3,java.awt.image.BufferedImage.TYPE_INT_RGB),"jpeg",bytes);
        input.put("photoBase64",Base64.getEncoder().encodeToString(bytes.toByteArray()));
        assertEquals(200,call("PUT",path,clerk,input).getStatusCode().value());
        var version=call("GET","rs/products?pin="+pin,null,null).getBody().get(0).get("photoVersion").asText();
        var url="/api/rs/products/"+sku+"/photo/"+UUID.fromString(version);
        var photo=http.getForEntity(url,byte[].class);
        assertEquals(MediaType.IMAGE_JPEG,photo.getHeaders().getContentType());
        assertEquals(3,javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(photo.getBody())).getHeight());
        input.put("revision",0);
        input.put("priceMinor",5900);
        input.remove("photoBase64");
        assertEquals(200,call("PUT",path,clerk,input).getStatusCode().value());
        assertEquals(version,call("GET","rs/products?pin="+pin,null,null).getBody().get(0).get("photoVersion").asText());
        input.put("revision",1);
        input.put("photoBase64","broken");
        assertEquals(400,call("PUT",path,clerk,input).getStatusCode().value());
        input.remove("photoBase64");
        String link="https://cdn.zeptonow.com/production///tr:w-400,ar-1600-1600,pr-true,f-auto,q-80/cms/product_variant/160d217f-5f1d-4b78-b0a9-741bfa54c045.jpeg";
        input.put("photoUrl",link);
        assertEquals(200,call("PUT",path,clerk,input).getStatusCode().value());
        assertEquals(404,http.getForEntity(url,byte[].class).getStatusCode().value());
        var listing=call("GET","rs/products?pin="+pin,null,null).getBody().get(0);
        assertEquals(link,listing.get("photoUrl").asText());
        assertTrue(listing.get("photoVersion").isNull());
        input.remove("photoUrl");
        input.put("revision",2);
        input.put("stock",4);
        assertEquals(200,call("PUT",path,clerk,input).getStatusCode().value());
        assertEquals(link,call("GET","rs/products?pin="+pin,null,null).getBody().get(0).get("photoUrl").asText());
        input.put("revision",3);
        input.put("photoUrl","file:///photos/example.jpg");
        assertEquals(400,call("PUT",path,clerk,input).getStatusCode().value());
        input.remove("photoUrl");
        input.put("photoBase64",Base64.getEncoder().encodeToString(bytes.toByteArray()));
        assertEquals(200,call("PUT",path,clerk,input).getStatusCode().value());
        listing=call("GET","rs/products?pin="+pin,null,null).getBody().get(0);
        assertTrue(listing.get("photoUrl").isNull());
        assertFalse(listing.get("photoVersion").isNull());
        input.put("revision",4);
        input.put("photoBase64","");
        assertEquals(200,call("PUT",path,clerk,input).getStatusCode().value());
        assertTrue(call("GET","rs/products?pin="+pin,null,null).getBody().get(0).get("photoVersion").isNull());
    }
    @Test void cartControlsReturnSavedQuantitiesAndDecrementToZero(){
        String owner=staff("store_admin"),buyer=shopper(),pin="641085",sku=stock(owner,"Apples",pin);
        for(int[] step:new int[][]{{0,1},{1,2},{2,1},{1,0}}){
            var result=call("PUT","rs/cart",buyer,Map.of("productId",sku,"pin",pin,"previous",step[0],"quantity",step[1]));
            assertEquals(200,result.getStatusCode().value());
            var lines=result.getBody();
            assertEquals(call("GET","rs/cart?pin="+pin,buyer,null).getBody(),lines);
            if(step[1]==0)assertEquals(0,lines.size());
            else{
                assertEquals(sku,lines.get(0).get("id").asText());
                assertEquals(step[1],lines.get(0).get("quantity").asInt());
                assertTrue(lines.get(0).has("photoUrl"));
            }
        }
    }
    @Test void onlySuperAdminCreatesStaffAndAdminCanListProducts(){
        var owner=staff("super_admin");var customer=shopper();String email=UUID.randomUUID()+"@example.invalid";
        var body=Map.of("name","Clerk","email",email,"password","FixturePassword123");
        assertEquals(403,call("POST","rs/super/admins",customer,body).getStatusCode().value());
        assertEquals(200,call("POST","rs/super/admins",owner,body).getStatusCode().value());
        var clerk=auth.login(new Login(email,"FixturePassword123")).session();
        assertEquals("store_admin",clerk.user().role());
        assertEquals(403,call("POST","rs/super/admins",clerk.token(),body).getStatusCode().value());
        stock(clerk.token(),"Whole milk","641001");
        assertEquals(403,call("GET","rs/staff/orders",customer,null).getStatusCode().value());
    }
    @Test void ownerDashboardSeparatesBookedSalesAndPendingPayments(){
        String owner=staff("super_admin"),clerk=staff("store_admin"),buyer=shopper(),pin="641019";
        assertEquals(403,call("GET","rs/super/overview",clerk,null).getStatusCode().value());
        assertEquals(403,call("GET","rs/super/overview",buyer,null).getStatusCode().value());
        assertEquals(403,call("PUT","rs/staff/products/"+UUID.randomUUID(),owner,Map.of()).getStatusCode().value());
        JsonNode before=call("GET","rs/super/overview",owner,null).getBody();
        String sku=stock(clerk,"Owner dashboard test pack",pin);
        add(sku,pin,buyer);call("POST","rs/orders",buyer,order(sku,pin,"COD"));
        when(gateway.enabled()).thenReturn(true);
        add(sku,pin,buyer);call("POST","rs/orders",buyer,order(sku,pin,"RAZORPAY"));
        var after=call("GET","rs/super/overview",owner,null).getBody();
        assertEquals(before.path("confirmed").asInt()+1,after.path("confirmed").asInt());
        assertEquals(before.path("units").asInt()+1,after.path("units").asInt());
        assertEquals(before.path("codMinor").asLong()+6000,after.path("codMinor").asLong());
        assertEquals(before.path("paidMinor"),after.path("paidMinor"));
        assertEquals(before.path("pending").asInt()+1,after.path("pending").asInt());
        assertTrue(after.path("best").findValuesAsText("title").contains("Owner dashboard test pack"));
    }
    @Test void cashCheckoutUsesOnlyStoreInventoryRechecksPricesAndIsIdempotent(){
        String uid=shopper(),peer=shopper(),pin="641002",sku=stock(staff("store_admin"),"Toned milk",pin);
        assertEquals(403,call("PUT","me/cart",uid,Map.of()).getStatusCode().value());
        assertEquals(404,call("PUT","rs/cart",uid,Map.of("productId",UUID.randomUUID(),"pin",pin,"quantity",1,"previous",0)).getStatusCode().value());
        add(sku,pin,uid);assertEquals(0,call("GET","rs/cart?pin="+pin,peer,null).getBody().size());
        var input=order(sku,pin,"COD");var tampered=new HashMap<>(input);
        tampered.put("lines",List.of(Map.of("id",sku,"quantity",1,"priceMinor",1)));
        assertEquals(409,call("POST","rs/orders",uid,tampered).getStatusCode().value());
        var response=call("POST","rs/orders",uid,input).getBody();
        assertEquals("PAY_ON_DELIVERY",response.path("stage").asText());assertEquals(6000,response.path("totalMinor").asInt());
        assertEquals(response.path("id"),call("POST","rs/orders",uid,input).getBody().path("id"));
        assertEquals(2,call("GET","rs/products?pin="+pin,null,null).getBody().get(0).path("stock").asInt());
        assertEquals(0,call("GET","rs/orders",peer,null).getBody().size());
    }
    @Test void razorpayRequiresProviderConfirmationAndPreventsDoublePayment(){
        String buyer=shopper(),pin="641003",sku=stock(staff("store_admin"),"Skim milk",pin);
        add(sku,pin,buyer);var input=order(sku,pin,"RAZORPAY");
        assertEquals(409,call("POST","rs/orders",buyer,input).getStatusCode().value());
        when(gateway.enabled()).thenReturn(true);
        var id=call("POST","rs/orders",buyer,input).getBody().path("id").asText();String endpoint="rs/orders/"+id+"/payment";
        var link=json.createObjectNode().put("id","plink_abc").put("reference_id",id).put("currency","INR").put("amount",6000).put("status","created").put("short_url","https://rzp.io/i/fixture");
        when(gateway.create(id,6000)).thenReturn(link);
        assertEquals("CHECK_PAYMENT",call("POST",endpoint,buyer,null).getBody().path("stage").asText());
        when(gateway.get("plink_abc")).thenReturn(link.deepCopy().put("status","paid").put("amount_paid",1));
        assertEquals("CHECK_PAYMENT",call("POST",endpoint,buyer,null).getBody().path("stage").asText());
        when(gateway.get("plink_abc")).thenReturn(link.deepCopy().put("status","paid").put("amount_paid",6000));
        assertEquals("PAID",call("POST",endpoint,buyer,null).getBody().path("stage").asText());
        verify(gateway,times(1)).create(id,6000);
    }
    @Test void expiredPaymentRestoresStockExactlyOnceAndIsPrivate(){
        String pin="641005",buyer=shopper(),sku=stock(staff("store_admin"),"Fresh milk",pin);
        add(sku,pin,buyer);when(gateway.enabled()).thenReturn(true);
        String id=call("POST","rs/orders",buyer,order(sku,pin,"RAZORPAY")).getBody().path("id").asText();
        var expired=json.createObjectNode().put("reference_id",id).put("id","plink_expired").put("status","expired")
            .put("amount",6000).put("currency","INR").put("amount_paid",0);
        when(gateway.create(id,6000)).thenReturn(expired);
        String endpoint="rs/orders/"+id+"/payment";
        assertEquals(404,call("POST",endpoint,shopper(),null).getStatusCode().value());
        assertEquals("CANCELLED",call("POST",endpoint,buyer,null).getBody().path("stage").asText());
        assertEquals("CANCELLED",call("POST",endpoint,buyer,null).getBody().path("stage").asText());
        assertEquals(3,call("GET","rs/products?pin="+pin,null,null).getBody().get(0).path("stock").asInt());
    }
    @Test void comparesProduceAtTheSameWeightAndKeepsDifferentPacksSeparate(){
        String pin="641026",sku=UUID.randomUUID().toString(),staffToken=staff("store_admin");
        assertEquals(200,call("PUT","rs/staff/products/"+sku,staffToken,Map.of("title","Orange Nagpur","brand","Unbranded",
            "category","Fruits","pack","500 g (4 - 5 pcs)","pin",pin,"priceMinor",6700,"stock",5,"revision",-1)).getStatusCode().value());
        var half=new QuickCommerceProvider.Product("a","Nagpur Orange","Fruits and Vegetables","500 g","INR",5700L,null,true,1,null,null,null,null,null,null,null,null,null,null,null);
        var piece=new QuickCommerceProvider.Product("b","Nagpur Orange","Fruits and Vegetables","1 pc","INR",2000L,null,true,1,null,null,null,null,null,null,null,null,null,null,null);
        var result=new QuickCommerceProvider.Result("instamart",10,200,new QuickCommerceProvider.Location(10,76,pin,pin),List.of(half,piece),Instant.now(),"receipt");
        savedPrices.saveResult(pin,10,76,"orange","instamart",result);
        var offers=call("GET","rs/products?pin="+pin,null,null).getBody().get(0).path("offers");
        assertEquals(1,offers.size());
        assertEquals("a",offers.get(0).path("nativeId").asText());
    }
    @Test void comparableRetailerOfferIsVisibleToShopperAndStaffOnlyAtMatchingPin(){
        var owner=staff("super_admin");var clerk=staff("store_admin");String pin="641004",sku=stock(clerk,"Organic curd",pin);
        var item=new QuickCommerceProvider.Product("item","Organic curd","Test dairy","1000 ml","INR",5500L,null,true,3,null,null,null,null,null,null,null,null,null,null,null);
        var result=new QuickCommerceProvider.Result("zepto",10,200,new QuickCommerceProvider.Location(10,76,pin,pin),List.of(item),Instant.now(),"receipt");
        savedPrices.saveResult(pin,10,76,"curd","zepto",result);
        var p=call("GET","rs/products?pin="+pin,null,null).getBody().get(0);
        assertEquals(5500,p.path("offers").get(0).path("priceMinor").asInt());
        assertTrue(p.path("priceMinor").asInt()>5500);
        assertEquals("item",p.path("offers").get(0).path("nativeId").asText());
        assertEquals("1000 ml",p.path("offers").get(0).path("pack").asText());
        assertTrue(call("GET","rs/super/overview",owner,null).getBody().path("alerts").findValuesAsText("id").contains(sku));
        for(String recipient:List.of(owner,clerk)){
            assertTrue(call("GET","me/notifications",recipient,null).getBody().findValuesAsText("kind").contains("RS_STORE_PRICE"));
        }
        assertFalse(call("GET","rs/staff/products",clerk,null).getBody().findValuesAsText("id").isEmpty());
        assertFalse(call("GET","rs/products?pin=641099",null,null).getBody().findValuesAsText("id").contains(sku));
    }
    @Test void bothDashboardsShowTheSameDatedAlertAndClearItOnAPriceCorrection(){
        String pin="641083",admin=staff("store_admin"),owner=staff("super_admin"),sku=stock(admin,"Plain curd",pin);
        var item=new QuickCommerceProvider.Product("curd","Plain curd","Test dairy","1 litre","INR",4800L,null,true,2,null,null,null,null,null,null,null,null,null,null,null);
        Instant yesterday=Instant.now().minusSeconds(86400);
        savedPrices.save(pin,10,76,"curd","blinkit",yesterday,List.of(item));
        var inventory=call("GET","rs/staff/products",admin,null).getBody();
        var row=java.util.stream.StreamSupport.stream(inventory.spliterator(),false).filter(p->sku.equals(p.path("id").asText())).findFirst().orElseThrow();
        var alert=row.path("priceAlert");
        assertEquals(4800,alert.path("otherMinor").asInt());
        assertTrue(Instant.parse(alert.path("freshUntil").asText()).isBefore(Instant.now()));
        assertEquals(0,row.path("offers").size());
        assertTrue(call("GET","rs/super/overview",owner,null).getBody().path("alerts").findValues("id").contains(alert.get("id")));
        var updated=new java.util.HashMap<String,Object>();
        for(String field:List.of("title","brand","pack","category","pin"))updated.put(field,row.path(field).asText());
        updated.put("priceMinor",4800);updated.put("stock",3);updated.put("revision",row.path("revision").asLong());
        assertEquals(200,call("PUT","rs/staff/products/"+sku,admin,updated).getStatusCode().value());
        assertFalse(call("GET","rs/super/overview",owner,null).getBody().path("alerts").findValuesAsText("id").contains(sku));
        assertFalse(call("GET","rs/staff/products",admin,null).getBody().findValues("priceAlert").contains(alert));
    }
}

