# Transactions and interfaces

```mermaid
flowchart TD
 Request --> Middleware --> Dependencies --> Validation --> Router
 Router --> Service --> Repository[db lookup, rows, add] --> Session --> PostgreSQL
```

Feature files colocate routes and domain functions. Checkout, quote, stock and finish share the request transaction. Smaller handlers still issue SQL directly. User login uses an ORM mapping. Catalog projections and conditional writes use SQLAlchemy Core through AsyncSession.

```mermaid
classDiagram
 class Provider {
  +create(order)
  +verify(order,payment,proof)
  +refund(payment,refund)
 }
 Provider <|.. Razor
 Provider <|.. Mock
 class Settings
 class User
 class Checkout {
  +int address
  +str code
 }
 class Proof {
  +str reference
  +str signature
 }
 Razor --> Settings
 Razor --> Proof
 User --> Checkout
```

## Authentication

```mermaid
sequenceDiagram
 Browser->>API: Login with Argon2-verified credentials
 API->>DB: Insert hashed refresh secret and family
 API-->>Browser: Access JWT and HttpOnly cookie
 Browser->>API: Refresh with custom header and cookie
 API->>DB: Lock token
 alt active
 API->>DB: Consume token and mint successor
 else replay
 API->>DB: Revoke family and commit
 end
```

JWT validation checks audience by token kind, expiry, account status and active session. The client serializes refreshes within a tab. Replay responses must commit revocation, so the handler returns a 401 response directly. Other domain failures raise and roll back. Object ownership is checked separately from administrator grants.

## Checkout

```mermaid
sequenceDiagram
 Client->>API: Address ID, coupon and idempotency key
 API->>DB: Lock cart and read prior key
 API->>DB: Lock listings then inventory in ID order
 API->>DB: Read current prices and calculate totals
 API->>DB: Insert order, snapshots, reservations and event
 API->>DB: Clear cart and commit
 API-->>Client: Pending order
```

READ COMMITTED plus explicit locks serializes conflicting writers. Atomic updates enforce nonnegative stock and increment version. Seller edits require the latest version. Unique constraints settle duplicate SKU, coupon and key races. A deadlock or serialization failure aborts the transaction and returns 409. Retry with the same checkout key and bounded jitter. An existing key with changed address or coupon conflicts. A new purchase needs a fresh key.

Normalized offers share variant and catalog identity. Order lines duplicate titles, price and seller name for historical accuracy. Each order snapshots the address. Totals use Decimal and NUMERIC, with discounts and tax rounded to paise. Shipping is ₹49 below ₹999 and free otherwise. TAX_RATE is a fractional multiplier. Checkout ignores client totals.

```mermaid
flowchart LR
 Available -->|reserve| Held
 Held -->|captured| Sold
 Held -->|expired or cancelled| Available
 Sold -->|cancel before processing| Available
```

## Payment

```mermaid
sequenceDiagram
 Buyer->>API: Start
 API->>Provider: Create INR order in paise
 Buyer->>Provider: Test checkout
 Buyer->>API: Signed proof
 API->>Provider: Fetch captured payment
 API->>DB: Lock order and sell held units once
 Beat->>Provider: Reconcile outstanding attempts
```

```mermaid
flowchart TD
 RawBody --> Signature{HMAC matches?}
 Signature -->|no| Reject
 Signature -->|yes| Dedup{New digest?}
 Dedup -->|no| Acknowledge
 Dedup -->|yes| Capture{Payment captured?}
 Capture -->|yes| Match[Check order ID, currency, amount and status]
 Match --> Lock[Lock and confirm once]
 Capture -->|no| Ignore
```

```mermaid
stateDiagram-v2
 [*] --> PENDING_PAYMENT
 PENDING_PAYMENT --> CONFIRMED
 PENDING_PAYMENT --> EXPIRED
 PENDING_PAYMENT --> CANCELLED
 CONFIRMED --> CANCELLED
 CONFIRMED --> PROCESSING
 PROCESSING --> SHIPPED
 SHIPPED --> OUT_FOR_DELIVERY
 OUT_FOR_DELIVERY --> DELIVERED
 DELIVERED --> RETURN_REQUESTED
 RETURN_REQUESTED --> REFUNDED
 RETURN_REQUESTED --> DELIVERED: partial
 CANCELLED --> REFUNDED
 EXPIRED --> REFUND_PENDING: late capture
 CANCELLED --> REFUND_PENDING: late capture
 REFUND_PENDING --> REFUNDED
```

Failed mock attempts leave the order pending for retry until expiry. Payment moves from pending to failed or paid, then closed on unpaid cancellation or expiry. Refunds progress from requested to the provider response. Each shipment advances exactly one step. The slowest shipment determines aggregate progress. Settlements allocate discounted goods proceeds by seller, excluding tax and shipping. The last seller absorbs rounding residue. Refunds flag settlements for review.

## Query review

Inspect `EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM orders WHERE "user"=4 ORDER BY id DESC LIMIT 50` on representative data. Check scan type, estimated versus actual rows and disk reads. Small fixtures may favor a sequential scan. A composite history index supports cursor paging. The product feed uses joined projections and scalar subqueries for rating and photo to avoid a database call per row. Substring matching may still scan despite the GIN full-text index. Profile it before adding indexes. The storefront requests expanded order pages. The repository groups related records by order ID in a fixed number of queries.
