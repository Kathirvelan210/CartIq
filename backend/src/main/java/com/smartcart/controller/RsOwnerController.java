package com.smartcart.controller;

import com.smartcart.repository.Db;
import com.smartcart.service.RsPriceComparison;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import static com.smartcart.repository.Db.*;

@RestController
@RequestMapping("/api/rs/super")
public class RsOwnerController {
    private final Db db;
    private final RsPriceComparison comparison;
    public RsOwnerController(Db db,RsPriceComparison comparison){this.db=db;this.comparison=comparison;}

    @GetMapping("/overview")
    @Transactional(readOnly=true)
    public Map<String,Object> overview(){
        var totals=db.one("""
            SELECT COUNT(CASE WHEN stage IN ('PAID','PAY_ON_DELIVERY') THEN 1 END) AS confirmed,
                   SUM(CASE WHEN stage='PAID' THEN total_minor ELSE 0 END) AS paid,
                   SUM(CASE WHEN stage='PAY_ON_DELIVERY' THEN total_minor ELSE 0 END) AS cod,
                   COUNT(CASE WHEN stage IN ('AWAITING_PAYMENT','CHECK_PAYMENT') THEN 1 END) AS pending,
                   COUNT(CASE WHEN stage='CANCELLED' THEN 1 END) AS cancelled
              FROM rs_orders
            """);
        var soldLines=" FROM rs_order_lines l JOIN rs_orders o ON o.id=l.order_id WHERE o.stage IN ('PAID','PAY_ON_DELIVERY') ";
        var best=db.rows("SELECT l.brand,l.title,l.pack,SUM(l.quantity) AS units,SUM(l.price_minor*l.quantity) AS sales"+soldLines+
            "GROUP BY l.brand,l.title,l.pack ORDER BY units DESC,sales DESC,l.title,l.brand,l.pack LIMIT 5").stream()
            .map(r->fields("title",text(r,"title"),"brand",text(r,"brand"),"pack",text(r,"pack"),"units",num(r,"units"),"salesMinor",num(r,"sales"))).toList();
        var admins=db.rows("SELECT name,email FROM users WHERE role='store_admin' ORDER BY name,email").stream()
            .map(r->fields("name",text(r,"name"),"email",text(r,"email"))).toList();
        var products=db.rows("SELECT * FROM rs_products");
        var alerts=new ArrayList<Map<String,Object>>();
        var prices=comparison.offersFor(products);
        for(var p:products){
            RsPriceComparison.alert(p,prices.getOrDefault(text(p,"id"),List.of())).ifPresent(alerts::add);
        }
        return fields("confirmed",num(totals,"confirmed"),"paidMinor",num(totals,"paid"),"codMinor",num(totals,"cod"),
            "pending",num(totals,"pending"),"cancelled",num(totals,"cancelled"),"units",num(db.one("SELECT SUM(l.quantity) AS units"+soldLines),"units"),
            "listings",products.size(),"outOfStock",products.stream().filter(p->num(p,"stock")==0).count(),"best",best,"admins",admins,"alerts",alerts);
    }
}

