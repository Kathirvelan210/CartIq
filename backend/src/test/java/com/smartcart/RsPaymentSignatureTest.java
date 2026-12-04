package com.smartcart;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcart.exception.ApiException;
import com.smartcart.service.RsPayments;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import static org.junit.jupiter.api.Assertions.*;

class RsPaymentSignatureTest {
    @Test void verifiesRawWebhookBytesAndRejectsTampering() throws Exception {
        var service=new RsPayments(new ObjectMapper(),"","");
        var key="local-fixture-signature";
        ReflectionTestUtils.setField(service,"webhookSecret",key);
        var bytes="{\"event\":\"payment_link.paid\"}".getBytes(StandardCharsets.UTF_8);
        var mac=Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));
        var signed=HexFormat.of().formatHex(mac.doFinal(bytes));
        assertEquals("payment_link.paid",service.verifyEvent(bytes,signed).path("event").asText());
        assertThrows(ApiException.class,()->service.verifyEvent("{}".getBytes(StandardCharsets.UTF_8),signed));
        assertThrows(ApiException.class,()->service.verifyEvent(bytes,""));
        assertFalse(service.enabled());
    }
}

