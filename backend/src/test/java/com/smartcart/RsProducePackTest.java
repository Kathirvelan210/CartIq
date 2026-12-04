package com.smartcart;

import com.smartcart.catalogimport.ProductMatching;
import com.smartcart.catalogimport.RsProducePack;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RsProducePackTest {
    @Test void acceptsPublishedProduceFormats() {
        for (String pack : new String[]{"1 pc", "450 g - 550 g", "500 g (4 - 5 pcs)", "2 pcs (400 - 500 g)", "1 Medium x 2", "1 Large"})
            assertTrue(RsProducePack.valid(pack), pack);
        assertEquals(ProductMatching.pack("1 piece"), ProductMatching.pack("1 pc"));
        assertNull(ProductMatching.pack("450 g - 550 g"));
    }

    @Test void rejectsMissingMeasurementsAndInvalidRanges() {
        for (String pack : new String[]{"Mildly Sweet", "550 - 450 g", "1 kg - 2 pcs", "500 g (unknown)"})
            assertFalse(RsProducePack.valid(pack), pack);
    }
}
