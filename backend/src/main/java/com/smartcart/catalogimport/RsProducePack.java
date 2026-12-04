package com.smartcart.catalogimport;

import java.util.Locale;
import java.util.regex.Pattern;

/** Additional retail produce labels that can be displayed without assuming an exact weight. */
public final class RsProducePack {
    private static final Pattern RANGE = Pattern.compile(
        "([1-9]\\d{0,5})\\s*(g|kg|pcs?)?\\s*[-–]\\s*([1-9]\\d{0,5})\\s*(g|kg|pcs?)");
    private static final Pattern SIZED_ITEM = Pattern.compile(
        "[1-9]\\d{0,3}\\s+(small|medium|large)(?:\\s*[×x]\\s*[1-9]\\d{0,3})?");

    private RsProducePack() {}

    public static boolean valid(String raw) {
        if (raw == null) return false;
        String label = raw.strip().toLowerCase(Locale.ROOT).replaceAll("\\bpc\\b", "pcs");
        if (ProductMatching.pack(label) != null || SIZED_ITEM.matcher(label).matches()) return true;
        int open = label.indexOf('(');
        if (open >= 0) {
            if (!label.endsWith(")") || ProductMatching.pack(label.substring(0, open)) == null) return false;
            label = label.substring(open + 1, label.length() - 1).strip();
        }
        var range = RANGE.matcher(label);
        return range.matches() && (range.group(2) == null || range.group(2).equals(range.group(4)))
            && Integer.parseInt(range.group(1)) <= Integer.parseInt(range.group(3));
    }
}
