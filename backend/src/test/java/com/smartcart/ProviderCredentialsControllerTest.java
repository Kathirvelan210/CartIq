package com.smartcart;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcart.controller.ProviderCredentialsController;
import com.smartcart.integration.QuickCommerceProvider;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ProviderCredentialsControllerTest {
    @Test void dashboardOnlyReturnsStatusAndRoutesEachKeyToItsService() throws Exception {
        var json = new ObjectMapper();
        var received = new AtomicReference<String>();
        var token = new AtomicReference<String>();
        var ai = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        ai.createContext("/internal/credentials/gemini", exchange -> {
            token.set(exchange.getRequestHeaders().getFirst("X-Service-Token"));
            received.set(json.readTree(exchange.getRequestBody()).path("key").asText());
            exchange.sendResponseHeaders(204,-1);
            exchange.close();
        });
        ai.createContext("/recipes/readiness", exchange -> {
            byte[] bytes = "{\"geminiCredential\":\"PRESENT\",\"ready\":true}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json");
            exchange.sendResponseHeaders(200,bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        ai.start();
        try {
            var qc = mock(QuickCommerceProvider.class);
            when(qc.hasCredential()).thenReturn(true);
            when(qc.configured()).thenReturn(true);
            var beans = new StaticListableBeanFactory(Map.of("shopping",qc));
            var controller = new ProviderCredentialsController(beans.getBeanProvider(QuickCommerceProvider.class),
                "http://127.0.0.1:"+ai.getAddress().getPort(),"internal-test-token");
            var body = json.createObjectNode().put("key","isolated-credential");
            for(String provider:java.util.List.of("quickcommerce","gemini")){
                assertEquals(Map.of("configured",true,"enabled",true),controller.status(provider));
                assertEquals(Map.of("saved",true),controller.replace(provider,body));
            }
            verify(qc).replaceKey("isolated-credential");
            assertEquals("isolated-credential",received.get());
            assertEquals("internal-test-token",token.get());
        } finally { ai.stop(0); }
    }
}
