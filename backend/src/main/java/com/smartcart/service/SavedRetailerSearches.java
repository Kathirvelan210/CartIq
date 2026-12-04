package com.smartcart.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcart.exception.ApiException;
import com.smartcart.integration.QuickCommerceProvider.Product;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.*;
import java.util.*;

@Service
public class SavedRetailerSearches {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final com.fasterxml.jackson.databind.ObjectReader productsReader;
    private final org.springframework.context.ApplicationEventPublisher events;
    public record PricesSaved(String pin){}
    private static final ZoneId INDIA=ZoneId.of("Asia/Kolkata");
    public record Snapshot(String retailer,Instant savedAt,Instant refreshAfter,boolean exactQuery,List<Product> products){}
    public SavedRetailerSearches(JdbcTemplate jdbc,ObjectMapper json,org.springframework.context.ApplicationEventPublisher events){
        this.jdbc=jdbc;this.json=json;this.events=events;
        productsReader=json.readerFor(Product[].class).without(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }
    static Instant midnightAfter(Instant stamp){return stamp.atZone(INDIA).toLocalDate().plusDays(1).atStartOfDay(INDIA).toInstant();}
    private static String place(String pin,double lat,double lon){
        if(pin==null||!pin.matches("[1-9][0-9]{5}")||!Double.isFinite(lat)||Math.abs(lat)>90||!Double.isFinite(lon)||Math.abs(lon)>180)
            throw ApiException.bad("Select a delivery location with coordinates and a PIN.");
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((pin+"/"+lat+"/"+lon).getBytes(StandardCharsets.UTF_8)));}
        catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
    @org.springframework.transaction.annotation.Transactional
    public void saveResult(String pin,double lat,double lon,String query,String retailer,com.smartcart.integration.QuickCommerceProvider.Result result){
        String returned=result.location()==null?null:result.location().responsePincode();
        if(returned!=null&&!returned.isBlank()&&!returned.equals(pin))return;
        save(pin,lat,lon,query,retailer,result.fetchedAt(),result.products());
    }
    @org.springframework.transaction.annotation.Transactional
    public void save(String pin,double lat,double lon,String query,String retailer,Instant stamp,List<Product> products){
        if(pin==null)return;
        String payload;
        try{payload=json.writeValueAsString(products);}catch(JsonProcessingException e){throw new IllegalStateException(e);}
        var key=place(pin,lat,lon);
        jdbc.update("INSERT INTO rs_saved_search(place_key,term,retailer,saved_ms,products_json,pin) VALUES(?,?,?,?,?,?) "+
            "ON DUPLICATE KEY UPDATE pin=VALUES(pin), products_json=CASE WHEN saved_ms<=VALUES(saved_ms) THEN VALUES(products_json) ELSE products_json END, saved_ms=GREATEST(saved_ms,VALUES(saved_ms))",
            key,ControlledPilot.discoveryQuery(query),retailer,stamp.toEpochMilli(),payload,pin);
        associateLegacyRows(key,pin);
        events.publishEvent(new PricesSaved(pin));
    }
    // The previous schema kept only a hash of PIN and coordinates. Associate rows only on an exact hash match.
    private void associateLegacyRows(String key,String pin){
        jdbc.update("UPDATE rs_saved_search SET pin=? WHERE place_key=? AND pin IS NULL",pin,key);
    }
    List<Snapshot> readForStaff(String pin){
        return readSnapshots("pin=?",pin,null);
    }
    public boolean reusedToday(String pin,double lat,double lon,String query,String retailer){
        if(pin==null)return false;
        var start=LocalDate.now(INDIA).atStartOfDay(INDIA).toInstant().toEpochMilli();
        return jdbc.queryForObject("SELECT COUNT(*) FROM rs_saved_search WHERE place_key=? AND term=? AND retailer=? AND saved_ms>=?",
            Long.class,place(pin,lat,lon),ControlledPilot.discoveryQuery(query),retailer,start)>0;
    }
    public List<Snapshot> read(String pin,double lat,double lon,String query){
        var key=place(pin,lat,lon);
        associateLegacyRows(key,pin);
        return readSnapshots("place_key=?",key,ControlledPilot.discoveryQuery(query));
    }
    private List<Snapshot> readSnapshots(String columnFilter,String value,String term){
        var filter=term==null?null:new GroceryQuery(term);
        List<Snapshot> snapshots=new ArrayList<>();
        Set<List<String>> seen=new HashSet<>();
        jdbc.query("SELECT place_key,term,retailer,saved_ms,products_json FROM rs_saved_search WHERE "+columnFilter+" ORDER BY saved_ms DESC,term,place_key,retailer",
            (org.springframework.jdbc.core.RowCallbackHandler)rs->{
                var retailer=rs.getString("retailer");
                boolean exact=term!=null&&term.equals(rs.getString("term"));
                Instant stamp=Instant.ofEpochMilli(rs.getLong("saved_ms"));
                try{
                    var matches=new ArrayList<Product>();
                    Product[] products=productsReader.readValue(rs.getString("products_json"));
                    for(var p:products){
                        if((filter==null||exact||filter.matches(p.title(),p.brand(),p.category(),p.pack()))&&seen.add(Arrays.asList(rs.getString("place_key"),retailer,p.nativeId(),p.pack())))matches.add(p);
                    }
                    if(exact||!matches.isEmpty())snapshots.add(new Snapshot(retailer,stamp,midnightAfter(stamp),exact,matches));
                }catch(JsonProcessingException e){throw new IllegalStateException("Could not read saved retailer listings.",e);}
            },value);
        return snapshots;
    }
}
