package com.smartcart.service;

import com.smartcart.exception.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.UUID;

@Service
public class RsProductPhotos {
    private final JdbcTemplate jdbc;
    public RsProductPhotos(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    // Called inside the product save transaction. Null leaves an existing image intact.
    public void change(UUID sku,String encoded,String link) {
        if(encoded==null && link==null)return;
        if(encoded!=null && link!=null)throw ApiException.bad("Choose one photo source.");
        if(link!=null) {
            try {
                var uri=java.net.URI.create(link);
                if(!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost()==null || uri.getUserInfo()!=null)
                    throw new IllegalArgumentException();
            } catch(IllegalArgumentException e) { throw ApiException.bad("Enter a direct HTTPS image link."); }
        }
        byte[] jpeg=encoded==null || encoded.isEmpty()?null:decodePhoto(encoded);
        jdbc.update("UPDATE rs_products SET photo_url=? WHERE id=?",link,sku.toString());
        jdbc.update("DELETE FROM rs_product_photos WHERE product_id=?",sku.toString());
        if(jpeg!=null)jdbc.update("INSERT INTO rs_product_photos(product_id,version_id,jpeg) VALUES(?,?,?)",
            sku.toString(),UUID.randomUUID().toString(),jpeg);
    }

    public byte[] read(UUID sku,UUID version) {
        return jdbc.query("SELECT jpeg FROM rs_product_photos WHERE product_id=? AND version_id=?",
            (rs,n)->rs.getBytes(1),sku.toString(),version.toString()).stream().findFirst().orElseThrow(ApiException::missing);
    }

    private static byte[] decodePhoto(String encoded) {
        if(encoded.length()>700000)throw ApiException.bad("Product photo is too large.");
        try(var input=new MemoryCacheImageInputStream(new ByteArrayInputStream(Base64.getDecoder().decode(encoded)))) {
            var readers=ImageIO.getImageReaders(input);
            if(!readers.hasNext())throw new IOException();
            var reader=readers.next();
            try {
                reader.setInput(input,true,true);
                if(!reader.getFormatName().equalsIgnoreCase("JPEG") || reader.getWidth(0)>768 || reader.getHeight(0)>768)
                    throw new IOException();
                var out=new ByteArrayOutputStream();
                ImageIO.write(reader.read(0),"jpeg",out);
                return out.toByteArray();
            } finally { reader.dispose(); }
        } catch(IOException|IllegalArgumentException e) {
            throw ApiException.bad("Choose a valid product photo.");
        }
    }
}
