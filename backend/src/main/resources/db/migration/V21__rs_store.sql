CREATE TABLE rs_products (
 id VARCHAR(36) PRIMARY KEY, title VARCHAR(150) NOT NULL, brand VARCHAR(100) NOT NULL,
 pack VARCHAR(60) NOT NULL, category VARCHAR(80) NOT NULL, pin VARCHAR(6) NOT NULL,
 price_minor BIGINT NOT NULL, stock INT NOT NULL, revision BIGINT NOT NULL DEFAULT 0,
 CHECK (price_minor > 0), CHECK (stock >= 0)
);
CREATE INDEX rs_products_pin ON rs_products(pin);
CREATE TABLE rs_cart (
 user_id VARCHAR(36) NOT NULL, product_id VARCHAR(36) NOT NULL,
 quantity INT NOT NULL, PRIMARY KEY(user_id,product_id), FOREIGN KEY(user_id) REFERENCES users(id),
 FOREIGN KEY(product_id) REFERENCES rs_products(id), CHECK(quantity BETWEEN 1 AND 99)
);
CREATE TABLE rs_orders (
 id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, request_key VARCHAR(64) NOT NULL,
 pin VARCHAR(6) NOT NULL, address VARCHAR(400) NOT NULL, phone VARCHAR(15) NOT NULL, method VARCHAR(10) NOT NULL,
 stage VARCHAR(24) NOT NULL, total_minor BIGINT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 link_id VARCHAR(80) UNIQUE, pay_url VARCHAR(512), UNIQUE(user_id,request_key), FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE rs_order_lines (
 order_id VARCHAR(36) NOT NULL, product_id VARCHAR(36) NOT NULL,
 title VARCHAR(150) NOT NULL, brand VARCHAR(100) NOT NULL, pack VARCHAR(60) NOT NULL, quantity INT NOT NULL,
 price_minor BIGINT NOT NULL, PRIMARY KEY(order_id,product_id), FOREIGN KEY(order_id) REFERENCES rs_orders(id),
 FOREIGN KEY(product_id) REFERENCES rs_products(id)
);

