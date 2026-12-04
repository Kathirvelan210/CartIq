package com.smartcart.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.smartcart.exception.ApiException;
import com.smartcart.integration.QuickCommerceProvider;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@RestController
@RequestMapping("/api/rs/super/credentials")
public class ProviderCredentialsController {
    private final ObjectProvider<QuickCommerceProvider> shopping;
    private final RestClient recipes;
    private final String serviceSecret;

    public ProviderCredentialsController(ObjectProvider<QuickCommerceProvider> shopping,
            @Value("${smartcart.ai-url}") String url, @Value("${smartcart.ai-secret}") String serviceSecret) {
        this.shopping = shopping;
        this.serviceSecret = serviceSecret;
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
        factory.setReadTimeout(Duration.ofSeconds(30));
        recipes = RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    @GetMapping("/{provider}")
    public Map<String,Boolean> status(@PathVariable String provider) {
        if ("quickcommerce".equals(provider)) {
            var qc = quickCommerce();
            return Map.of("configured",qc.hasCredential(),"enabled",qc.configured());
        }
        requireGemini(provider);
        try {
            var status = recipes.get().uri("/recipes/readiness").header("X-Service-Token",serviceSecret).retrieve().body(JsonNode.class);
            if (status == null || !status.has("geminiCredential")) throw recipesUnavailable();
            return Map.of("configured","PRESENT".equals(status.path("geminiCredential").asText()),"enabled",status.path("ready").asBoolean());
        } catch (RestClientException e) { throw recipesUnavailable(); }
    }

    @PutMapping("/{provider}")
    public Map<String,Boolean> replace(@PathVariable String provider,@RequestBody JsonNode body) {
        JsonNode value = body.path("key");
        if (body.size()!=1 || !value.isTextual() || !value.textValue().matches("[!-~]{8,512}"))
            throw ApiException.bad("Enter a complete API key without spaces.");
        String key = value.textValue();
        if ("quickcommerce".equals(provider)) {
            quickCommerce().replaceKey(key);
        } else {
            requireGemini(provider);
            try {
                recipes.put().uri("/internal/credentials/gemini").header("X-Service-Token",serviceSecret)
                    .body(Map.of("key",key)).retrieve().toBodilessEntity();
            } catch (RestClientResponseException e) {
                if (e.getStatusCode().value()==400) throw ApiException.bad("Gemini could not verify this key for the configured recipe model.");
                throw recipesUnavailable();
            } catch (RestClientException e) { throw recipesUnavailable(); }
        }
        return Map.of("saved",true);
    }

    @GetMapping("/quickcommerce/balance")
    public ResponseEntity<QuickCommerceProvider.CreditBalance> balance() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(quickCommerce().accountBalance());
    }

    private QuickCommerceProvider quickCommerce() {
        var provider = shopping.getIfAvailable();
        if (provider == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"QuickCommerceAPI is unavailable in this server profile.");
        return provider;
    }
    private void requireGemini(String provider) {
        if (!"gemini".equals(provider)) throw ApiException.missing();
        if (serviceSecret.isBlank()) throw recipesUnavailable();
    }
    private ApiException recipesUnavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"CartIQ could not complete the key operation with the private recipe service.");
    }
}
