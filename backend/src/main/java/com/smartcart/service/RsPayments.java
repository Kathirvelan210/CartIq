package com.smartcart.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcart.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;

@Service
public class RsPayments {
    private final String basic;
    private final ObjectMapper mapper;
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    public RsPayments(ObjectMapper mapper,@Value("${RAZORPAY_KEY_ID:}") String key,@Value("${RAZORPAY_KEY_SECRET:}") String secret){
        this.mapper=mapper;
        basic=key.isBlank()||secret.isBlank()?null:"Basic "+Base64.getEncoder().encodeToString((key+":"+secret).getBytes(StandardCharsets.UTF_8));
    }
    @Value("${RAZORPAY_WEBHOOK_SECRET:}") private String webhookSecret;
    public JsonNode verifyEvent(byte[] body,String signature){
        if(webhookSecret==null || webhookSecret.isBlank() || !signature.matches("[a-fA-F0-9]{64}"))
            throw new ApiException(HttpStatus.UNAUTHORIZED,"Invalid payment notification.");
        try{
            var mac=javax.crypto.Mac.getInstance("HmacSHA256");
            mac.init(new javax.crypto.spec.SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));
            if(java.security.MessageDigest.isEqual(mac.doFinal(body),HexFormat.of().parseHex(signature)))return mapper.readTree(body);
        }catch(java.security.GeneralSecurityException|java.io.IOException ignored){}
        throw new ApiException(HttpStatus.UNAUTHORIZED,"Invalid payment notification.");
    }
    public boolean enabled(){return basic!=null;}
    public JsonNode create(String order,long amount){
        return call("",Map.of("amount",amount,"currency","INR","reference_id",order,"description","RS Store order",
            "accept_partial",false,"expire_by",Instant.now().plusSeconds(1800).getEpochSecond()));
    }
    public JsonNode find(String id){return call("?reference_id="+UUID.fromString(id),null).path("payment_links");}
    public JsonNode get(String id){
        if(!id.matches("plink_[a-zA-Z0-9]+"))throw ApiException.bad("Invalid payment link.");
        return call("/"+id,null);
    }
    private JsonNode call(String path,Object payload){
        if(!enabled())throw ApiException.bad("Online payments are unavailable. Choose cash on delivery.");
        try {
            var builder=HttpRequest.newBuilder(URI.create("https://api.razorpay.com/v1/payment_links"+path))
                .timeout(Duration.ofSeconds(10)).header("Authorization",basic);
            if(payload!=null)builder.header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)));
            var response=http.send(builder.build(),HttpResponse.BodyHandlers.ofString());
            if(response.statusCode()/100==2)return mapper.readTree(response.body());
        }catch(InterruptedException e){Thread.currentThread().interrupt();}
        catch(java.io.IOException ignored){}
        throw new ApiException(HttpStatus.BAD_GATEWAY,"Payment status is unavailable. Check this order again before paying.");
    }
}

