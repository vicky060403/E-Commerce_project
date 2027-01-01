# Relational model

Generated from SQLAlchemy metadata. All timestamps are timezone aware. RESTRICT preserves referenced history. Primary keys use PostgreSQL sequences. See Alembic revisions for exact index expressions.

```mermaid
erDiagram
    categories |o--o{ categories : parent
    users ||--o{ addresses : user
    users ||--o{ audit_logs : user
    users |o--o{ carts : user
    users ||--o{ notifications : user
    users ||--o{ orders : user
    users ||--o{ outbox_events : user
    users ||--o{ refresh_tokens : user
    permissions ||--o{ role_permissions : permission
    roles ||--o{ role_permissions : role
    users ||--o{ sellers : user
    roles ||--o{ user_roles : role
    users ||--o{ user_roles : user
    users |o--o{ wishlists : user
    coupons ||--o{ coupon_usages : coupon
    orders ||--o{ coupon_usages : order_id
    users ||--o{ coupon_usages : user
    orders ||--o{ idempotency_keys : order_id
    users ||--o{ idempotency_keys : user
    orders ||--o{ invoices : order_id
    orders ||--o{ order_status_history : order_id
    orders ||--o{ payments : order_id
    brands ||--o{ products : brand
    categories ||--o{ products : category
    sellers ||--o{ products : seller
    orders ||--o{ seller_settlements : order_id
    sellers ||--o{ seller_settlements : seller
    orders ||--o{ shipments : order_id
    sellers ||--o{ shipments : seller
    products ||--o{ images : product
    payments ||--o{ payment_attempts : payment
    products ||--o{ reviews : product
    users ||--o{ reviews : user
    products ||--o{ variants : product
    sellers ||--o{ listings : seller
    variants ||--o{ listings : variant
    carts ||--o{ cart_items : cart
    listings ||--o{ cart_items : listing
    listings ||--o{ inventory : listing
    listings ||--o{ order_items : listing
    orders ||--o{ order_items : order_id
    sellers ||--o{ order_items : seller
    listings ||--o{ stock_movements : listing
    orders |o--o{ stock_movements : order_id
    listings ||--o{ stock_reservations : listing
    orders ||--o{ stock_reservations : order_id
    listings ||--o{ wishlist_items : listing
    wishlists ||--o{ wishlist_items : wishlist
    order_items |o--o{ refunds : item
    payments ||--o{ refunds : payment
```

## brands

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
name  | TEXT | False |  |

Primary and unique indexes only.

- UNIQUE (name)

## categories

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
name  | TEXT | False |  |
parent  | INTEGER | True |  | categories.id

Indexes include ix_categories_parent

- UNIQUE (name)

## coupons

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
code  | TEXT | False |  |
percent  | INTEGER | False |  |
expires  | DATETIME | False |  |

Primary and unique indexes only.

- UNIQUE (code)

## permissions

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
name  | TEXT | False |  |

Primary and unique indexes only.

- UNIQUE (name)

## roles

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
name  | TEXT | False |  |

Primary and unique indexes only.

- UNIQUE (name)

## users

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
email  | TEXT | False |  |
password  | TEXT | False |  |
mobile  | TEXT | True |  |
gender  | TEXT | True |  |
name  | TEXT | False |  |
active  | BOOLEAN | False | true |
verified  | BOOLEAN | False | false |

Primary and unique indexes only.

- UNIQUE (email)

## webhook_events

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
event  | TEXT | False |  |
kind  | TEXT | False |  |

Primary and unique indexes only.

- UNIQUE (event)

## addresses

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
address  | TEXT | False |  |

Indexes include ix_addresses_user



## audit_logs

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
action  | TEXT | False |  |

Indexes include ix_audit_logs_user



## carts

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | True |  | users.id
owner  | TEXT | False |  |

Indexes include ix_carts_user

- UNIQUE (owner)

## notifications

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
message  | TEXT | False |  |

Indexes include ix_notifications_user



## orders

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
address  | TEXT | False |  |
total  | NUMERIC(14, 2) | False |  |
breakdown  | JSON | False |  |
status  | TEXT | False | PENDING_PAYMENT |
expires  | DATETIME | False |  |

Indexes include ix_orders_status, ix_orders_user, user_history



## outbox_events

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
message  | TEXT | False |  |
status  | TEXT | False | pending |
failures  | INTEGER | False | 0 |

Indexes include ix_outbox_events_status, ix_outbox_events_user



## refresh_tokens

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
digest  | TEXT | False |  |
family  | TEXT | False |  |
expires  | DATETIME | False |  |
status  | TEXT | False | active |

Indexes include ix_refresh_tokens_family, ix_refresh_tokens_status, ix_refresh_tokens_user

- UNIQUE (digest)

## role_permissions

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
role  | INTEGER | False |  | roles.id
permission  | INTEGER | False |  | permissions.id

Indexes include ix_role_permissions_permission, ix_role_permissions_role

- UNIQUE (role, permission)

## sellers

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
name  | TEXT | False |  |
user  | INTEGER | False |  | users.id
status  | TEXT | False | pending |

Indexes include ix_sellers_status, ix_sellers_user

- UNIQUE (name)
- UNIQUE (user)

## user_roles

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
role  | INTEGER | False |  | roles.id

Indexes include ix_user_roles_role, ix_user_roles_user

- UNIQUE (user, role)

## wishlists

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | True |  | users.id
owner  | TEXT | False |  |

Indexes include ix_wishlists_user

- UNIQUE (owner)

## coupon_usages

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
coupon  | INTEGER | False |  | coupons.id
user  | INTEGER | False |  | users.id
order_id  | INTEGER | False |  | orders.id

Indexes include ix_coupon_usages_coupon, ix_coupon_usages_order_id, ix_coupon_usages_user

- UNIQUE (coupon, user)

## idempotency_keys

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
key  | TEXT | False |  |
order_id  | INTEGER | False |  | orders.id
request  | TEXT | False |  |

Indexes include ix_idempotency_keys_order_id, ix_idempotency_keys_user

- UNIQUE (user, key)

## invoices

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
order_id  | INTEGER | False |  | orders.id
content  | TEXT | False |  |

Indexes include ix_invoices_order_id

- UNIQUE (order_id)

## order_status_history

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
order_id  | INTEGER | False |  | orders.id
status  | TEXT | False |  |

Indexes include ix_order_status_history_order_id



## payments

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
order_id  | INTEGER | False |  | orders.id
gateway  | TEXT | True |  |
reference  | TEXT | True |  |
status  | TEXT | False | pending |

Indexes include ix_payments_order_id, ix_payments_status

- UNIQUE (gateway)
- UNIQUE (order_id)
- UNIQUE (reference)

## products

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
seller  | INTEGER | False |  | sellers.id
category  | INTEGER | False |  | categories.id
brand  | INTEGER | False |  | brands.id
title  | TEXT | False |  |
description  | TEXT | False |  |
specs  | JSON | False |  |
status  | TEXT | False | pending |

Indexes include ix_products_brand, ix_products_category, ix_products_seller, ix_products_status, product_search



## seller_settlements

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
seller  | INTEGER | False |  | sellers.id
order_id  | INTEGER | False |  | orders.id
amount  | NUMERIC(14, 2) | False |  |
status  | TEXT | False | pending |

Indexes include ix_seller_settlements_order_id, ix_seller_settlements_seller, ix_seller_settlements_status

- UNIQUE (seller, order_id)

## shipments

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
order_id  | INTEGER | False |  | orders.id
seller  | INTEGER | False |  | sellers.id
status  | TEXT | False | CONFIRMED |
tracking  | TEXT | False |  |

Indexes include ix_shipments_order_id, ix_shipments_seller, ix_shipments_status

- UNIQUE (order_id, seller)

## images

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
product  | INTEGER | False |  | products.id
url  | TEXT | False |  |

Indexes include ix_images_product



## payment_attempts

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
payment  | INTEGER | False |  | payments.id
status  | TEXT | False |  |
reference  | TEXT | False |  |

Indexes include ix_payment_attempts_payment



## reviews

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
user  | INTEGER | False |  | users.id
product  | INTEGER | False |  | products.id
rating  | INTEGER | False |  |
body  | TEXT | False |  |

Indexes include ix_reviews_product, ix_reviews_user

- UNIQUE (user, product)

## variants

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
product  | INTEGER | False |  | products.id
sku  | TEXT | False |  |
label  | TEXT | False |  |

Indexes include ix_variants_product

- UNIQUE (sku)

## listings

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
variant  | INTEGER | False |  | variants.id
seller  | INTEGER | False |  | sellers.id
price  | NUMERIC(14, 2) | False |  |
mrp  | NUMERIC(14, 2) | False |  |

Indexes include ix_listings_seller, ix_listings_variant

- UNIQUE (variant, seller)
- mrp>=price AND price>0

## cart_items

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
cart  | INTEGER | False |  | carts.id
listing  | INTEGER | False |  | listings.id
qty  | INTEGER | False |  |

Indexes include ix_cart_items_cart, ix_cart_items_listing

- UNIQUE (cart, listing)

## inventory

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
listing  | INTEGER | False |  | listings.id
available  | INTEGER | False |  |
reserved  | INTEGER | False | 0 |
version  | INTEGER | False | 1 |

Indexes include ix_inventory_listing

- UNIQUE (listing)
- available>=0 and reserved>=0

## order_items

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
order_id  | INTEGER | False |  | orders.id
listing  | INTEGER | False |  | listings.id
seller  | INTEGER | False |  | sellers.id
store  | TEXT | False |  |
title  | TEXT | False |  |
price  | NUMERIC(14, 2) | False |  |
qty  | INTEGER | False |  |

Indexes include ix_order_items_listing, ix_order_items_order_id, ix_order_items_seller

- UNIQUE (order_id, listing)

## stock_movements

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
listing  | INTEGER | False |  | listings.id
order_id  | INTEGER | True |  | orders.id
delta  | INTEGER | False |  |
reason  | TEXT | False |  |

Indexes include ix_stock_movements_listing, ix_stock_movements_order_id



## stock_reservations

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
order_id  | INTEGER | False |  | orders.id
listing  | INTEGER | False |  | listings.id
qty  | INTEGER | False |  |
status  | TEXT | False | held |

Indexes include ix_stock_reservations_listing, ix_stock_reservations_order_id, ix_stock_reservations_status

- UNIQUE (order_id, listing)

## wishlist_items

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
wishlist  | INTEGER | False |  | wishlists.id
listing  | INTEGER | False |  | listings.id

Indexes include ix_wishlist_items_listing, ix_wishlist_items_wishlist

- UNIQUE (wishlist, listing)

## refunds

Column | Type | Nullable | Default | References
---|---|---|---|---
id PK | INTEGER | False |  |
created  | DATETIME | False | now() |
payment  | INTEGER | False |  | payments.id
amount  | NUMERIC(14, 2) | False |  |
status  | TEXT | False | requested |
item  | INTEGER | True |  | order_items.id
units  | INTEGER | True |  |
restock  | BOOLEAN | False | false |
provider_id  | TEXT | True |  |

Indexes include ix_refunds_item, ix_refunds_payment, ix_refunds_status

- (item IS NULL AND units IS NULL) OR (item IS NOT NULL AND units IS NOT NULL AND units>0)
- UNIQUE (provider_id)
