package com.smartcart.catalogimport;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import static org.junit.jupiter.api.Assertions.*;

class RetailPackIdentityTest {
    @org.junit.jupiter.api.Test
    void keepsChocolateLineAndRecipeWhenBrandAndTitleAreSplitDifferently(){
        var silk=RetailPackIdentity.of("Cadbury Dairy Milk","Silk Oreo Milk Chocolate Bar","58.5 g","");
        assertTrue(silk.matches(RetailPackIdentity.of("Cadbury","Dairy Milk Silk Oreo Chocolate Bar","1 pc (58.5 g)","")));
        assertFalse(silk.matches(RetailPackIdentity.of("Cadbury","Dairy Milk Silk Oreo Dark Chocolate Bar","58.5 g","")));
        assertFalse(silk.matches(RetailPackIdentity.of("Cadbury","Dairy Milk Oreo Chocolate Bar","58.5 g","")));
    }
    @org.junit.jupiter.api.Test
    void validatedBarcodeJoinsAlternateTitlesButCannotOverridePackOrFlavour(){
        var original=coded("Original label","400 g","Vanilla","4006381333931");
        assertTrue(original.matches(coded("Translated label","0.4 kg","Vanilla","04006381333931")));
        assertFalse(original.matches(coded("Translated label","200 g","Vanilla","4006381333931")));
        assertFalse(original.matches(coded("Translated label","400 g","Chocolate","4006381333931")));
        assertFalse(original.matches(coded("Original label","400 g","Vanilla","4006381333932")));
    }
    private static RetailPackIdentity coded(String title,String pack,String flavour,String barcode){
        return RetailPackIdentity.of(new com.smartcart.integration.QuickCommerceProvider.Product(
            "test",title,"Brand",pack,"INR",100L,null,true,1,null,null,null,null,null,null,
            barcode,null,flavour,null,null));
    }
    @org.junit.jupiter.api.Test
    void preservesBrandSymbolsAcrossRetailerFields(){
        var branded=RetailPackIdentity.of("Nestlé A+","Toned Milk","1 litre","");
        assertTrue(branded.matches(RetailPackIdentity.of("Nestle","A+ Toned Milk","1 pack (1 L)","")));
        assertFalse(branded.matches(RetailPackIdentity.of("Nestle A","Toned Milk","1 L","")));
    }
    @org.junit.jupiter.api.Test
    void comparesSoftDrinkReceiptsAcrossRetailerNamingConventions(){
        var bottle=RetailPackIdentity.of("Coca Cola","Coca-Cola PET| Cola Sparkling Soft Drink | The Coca-Cola Company","1 pc (750 ml)","");
        assertTrue(bottle.matches(RetailPackIdentity.of("Coca-Cola","Soft Drink","750 ml","")));
        assertFalse(bottle.matches(RetailPackIdentity.of("Coca-Cola","Zero Sugar Soft Drink","750 ml","")));
        assertFalse(bottle.matches(RetailPackIdentity.of("Coca-Cola","Soft Drink Can","750 ml","")));
    }
    @ParameterizedTest @CsvSource(delimiter='|',value={
        "Amul|Amul Taaza Toned Milk 1 L|Taaza Toned Milk|1000 ml|1 litre",
        "Amul|Taaza Homogenised Toned Milk (Tetra Pack)|Taaza Homogenised Toned Milk|1 pack (1 L)|1 ltr",
        "Cadbury|Dairy Milk Chocolate Bar|Dairy Milk Chocolate Bar|1 pc (25 g)|25 g",
        "India Gate|Rice Basmati|Basmati Rice|1 kg|1000 g",
        "Tata|Moong Dal|Dal Moong|500 grams|0.5 kg",
        "Aashirvaad|Aashirvaad Whole Wheat Atta|Whole Wheat Atta|5 kg|5000 gm",
        "Fortune|Sunflower Oil|Fortune Sunflower Oil|1 ltr|1000 ml",
        "Britannia|Marie Biscuits|Marie Biscuit|200 g x 2|2 x 200 g",
        "Quaker|Rolled Oats|Quaker Rolled Oats|1 kg|1000 g",
        "Dove|Shampoo - Daily Shine|Daily Shine Shampoo|180 ml|180 mls",
        "Surf Excel|Surf Excel Matic Front Load|Matic Front Load|2 kg|2000 g",
        "Pampers|Baby Diapers Large|Baby Diaper Large|24 pcs|24 pieces",
        "Safal|Frozen Green Peas|Safal Frozen Green Peas|500 g|0.5 kg",
        "Unbranded|Red Onion (Vengayam)|Onion Red|1 kg|1000 g",
        "Unbranded|Orange Nagpur|Nagpur Orange|500 g (4 - 5 pcs)|500 g",
        "Arokya|Toned Fresh Milk / Pouch|Toned Milk|1 pack (500 ml)|500 ml",
        "Arokya|Full Cream Fresh Milk / Pouch|Full Cream Milk|500 ml|0.5 L",
        "Brand|Moisturizing Body Wash - Pack of 2|Moisturising Body Wash|2 x 100 ml|100 ml x 2",
        "Brand|Toothpaste Sensitive Care|Sensitive Care Toothpaste|120 g|120 g",
        "Brand|Laundry Detergent Front Load|Front Load Laundry Detergent|2 kg|2000 g",
        "Udhaiyam|Dhall - Toor|Arhar Dal|500 g|1 pack (500 g)",
        "Tata Sampann|Unpolished Toor Dal / Arhar Dal|Unpolished Tur Dal|1 kg|1000 g",
        "Unbranded|Gooseberry (Nellikai)|Gooseberry (Amla - Nellikaai)|250 g|250 g",
        "Unbranded|Red Banana|Red Bananas|450 g - 550 g|450 - 550 g",
        "Unbranded|Thai Guava|Guava Thai|2 pieces (400 g - 500 g)|2 pcs (400 - 500 g)",
        "Unbranded|Watermelon|Watermelon|1 kg - 2 kg|1000 - 2000 g"})
    void equivalent(String brand,String left,String right,String pack,String otherPack){
        assertTrue(RetailPackIdentity.of(brand,left,pack,"").matches(RetailPackIdentity.of(brand,right,otherPack,"")));
    }
    @ParameterizedTest @CsvSource(delimiter='|',value={
        "Milk Chocolate|Chocolate Milk|200 g|200 g","Toned Milk|Double Toned Milk|1 L|1 L",
        "Cola|Cola|2 x 500 ml|1 litre","Baby Diapers Size L|Baby Diapers Size XL|24 pcs|24 pcs",
        "Hand Wash Refill|Hand Wash Pump|200 ml|200 ml","SPF 50|SPF 50+|50 ml|50 ml",
        "Milk Pouch|Milk Tetra Pack|500 ml|500 ml","Cola|Cola|1 pack (2 x 300 ml)|600 ml",
        "Sweet Corn|Sweet Corn|1 pc|100 g","Red Onion|Spring Onion|500 g|500 g",
        "Toned Fresh Milk Pouch|Double Toned Milk|500 ml|500 ml",
        "Body Wash - Pack of 3|Body Wash|2 x 100 ml|2 x 100 ml",
        "Laundry Detergent Front Load|Top Load Laundry Detergent|2 kg|2 kg",
        "Shampoo Conditioner|Conditioner Shampoo|250 ml|250 ml",
        "Red Banana|Red Banana|450 g - 550 g|500 g",
        "Polished Toor Dal|Unpolished Tur Dal|1 kg|1 kg",
        "Watermelon|Watermelon|1 pc (1 - 2 kg)|1 - 2 kg"})
    void keepDistinct(String left,String right,String pack,String otherPack){
        assertFalse(RetailPackIdentity.of("Brand",left,pack,"").matches(RetailPackIdentity.of("Brand",right,otherPack,"")));
    }
}
