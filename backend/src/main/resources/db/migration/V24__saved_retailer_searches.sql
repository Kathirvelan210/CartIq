CREATE TABLE rs_saved_search (
    place_key CHAR(64) NOT NULL,
    term VARCHAR(150) NOT NULL,
    retailer VARCHAR(16) NOT NULL,
    saved_ms BIGINT NOT NULL,
    products_json MEDIUMTEXT NOT NULL,
    PRIMARY KEY (place_key, term, retailer)
);
