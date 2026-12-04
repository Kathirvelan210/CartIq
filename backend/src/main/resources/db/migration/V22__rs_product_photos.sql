CREATE TABLE rs_product_photos (
    product_id VARCHAR(36) PRIMARY KEY,
    version_id VARCHAR(36) NOT NULL,
    jpeg MEDIUMBLOB NOT NULL,
    FOREIGN KEY (product_id) REFERENCES rs_products(id)
);
