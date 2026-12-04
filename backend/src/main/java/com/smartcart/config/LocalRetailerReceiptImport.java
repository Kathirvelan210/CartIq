package com.smartcart.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcart.integration.QuickCommerceProvider;
import com.smartcart.service.SavedRetailerSearches;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;

/** Operator-supplied receipts enter the shared local cache only from the backend filesystem. */
@Component
@Profile("local")
class LocalRetailerReceiptImport implements ApplicationRunner {
    private final SavedRetailerSearches searches;
    private final ObjectMapper json;
    LocalRetailerReceiptImport(SavedRetailerSearches searches,ObjectMapper json){this.searches=searches;this.json=json;}
    @Override public void run(ApplicationArguments args) throws Exception{
        Path file=Path.of(".runtime","pending-retailer-receipts.json");
        if(!Files.isRegularFile(file))return;
        for(var entry:json.readTree(file.toFile())){
            var receipt=entry.required("receipt");
            String query=receipt.required("data").required("query").asText();
            double lat=entry.required("latitude").doubleValue(),lon=entry.required("longitude").doubleValue();
            var pin=entry.required("pin").asText();
            var rows=QuickCommerceProvider.readReceipt(receipt.toString(),query,lat,lon,pin);
            var savedAt=Instant.parse(entry.required("savedAt").asText());
            if(savedAt.isAfter(Instant.now()))throw new IllegalArgumentException("Receipt timestamp is in the future.");
            searches.save(pin,lat,lon,query,rows.retailer(),savedAt,rows.products());
        }
        Files.move(file,file.resolveSibling("imported-retailer-receipts.json"),java.nio.file.StandardCopyOption.REPLACE_EXISTING);
    }
}
