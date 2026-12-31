# Morrow API v1

The [OpenAPI snapshot](openapi.json) lists exact shapes, constraints, query parameters and status codes. Import [Postman](Morrow.postman_collection.json) and set base, access, IDs and example field values. Replace template values with numeric types and use multipart for file uploads. Swagger and ReDoc are available on the API host at /docs and /redoc.

Use the prefix `/api/v1`. Writes require `X-Morrow: 1` except the signed webhook. Keep cookies across calls. Set `Authorization: Bearer <access>` for protected routes. Mutations use JSON except images. A normal validation error returns `{"detail":"message"}`. 401 means authentication failed, 403 insufficient access, 404 missing or inaccessible resource, 409 state or constraint conflict, 422 invalid input and 429 rate limiting. Responses passing through the application middleware include X-Request-ID.

## Buyer path

| Method and path | Input | Result |
| --- | --- | --- |
| POST /auth/register | email, name, password of 10–128 characters | Development verification token or email queued |
| POST /auth/verify | token | Verified account |
| POST /auth/login | email, password | Access JWT and rotating refresh cookie |
| POST /auth/refresh | Cookie | New token pair |
| POST /auth/logout | Access JWT | Revoke all sessions |
| POST /auth/forgot | email | Generic acknowledgement. Production uses the mail outbox. Local development uses the interactive reset helper. |
| POST /auth/reset | token, password | Reset and revoke |
| POST /auth/change | token holds previous password, password holds new password | Revoke |
| GET /products | q, category, brand, maximum, sort, offset, limit, after | One row per listing |
| GET /products/{product} | Product ID | Offers, images, reviews |
| PUT /cart/{listing} | `{"qty":2}` | Set quantity, zero removes |
| POST /cart/merge | Guest cookie plus access | Combine once after login |
| GET /cart?code=HELLO10 | Optional coupon | Lines, subtotal, tax, shipping, discount, total |
| PUT /wishlist/{listing}?save=true | Access | Set saved flag |
| POST /addresses | `{"address":"10 Market Road, Pune 411001"}` | Address ID |
| POST /orders | `{"address":1,"code":""}` and Idempotency-Key of 8–100 characters | Pending order |
| POST /payments/{order}/start | Order ID | Provider order and paise amount |
| POST /payments/{order}/verify | `{}` locally, or reference and signature | Payment status |
| GET /orders/{order} | Own order ID | Snapshot, history, payment and shipments |
| POST /orders/{order}/cancel | Pending or unprocessed confirmed order | Cancellation and applicable refund request |
| POST /refunds/{order}?amount=20 | Delivered order | Return request |
| POST /reviews/{product} | rating and body | One verified review per account and product |

For product cursors use default ordering with after equal to the last listing ID. Use offset with price sorts low and high. For orders pass before equal to the last order ID. The browser stores bearer tokens in memory and only the rotating cookie survives reload.

## Seller and administrator paths

GET /users/me includes manage_accounts. POST /admin/users/search requires the accounts permission. Send optional query, limit (1?50, default 20) and before cursor fields in the JSON body. Pass next as before until next is null. Results include ID, name, email, registration time, status flags and roles. Search text stays out of URLs.

PATCH /admin/users/{id}?approve=false deactivates an account and ends its sessions. Use approve=true to reactivate it. Both moderation and account permissions are required. Self-deactivation is blocked. GET /admin/audit returns the last 100 actions to account administrators.

Seller registration uses POST /sellers with a store name. Moderators use GET /admin and PATCH /admin/sellers/{id}?approve=true. Product creation combines title, category and brand IDs, description, specs, sku, label, mrp, price and stock. Upload an image via POST /products/{id}/images under file. Approval is required after edits. New variants use /products/{id}/variants. Existing variant offers use /listings/{variant}. Inventory PUT requires price, mrp, stock and current version. Shipments advance via PATCH /shipments/{id}?status=PROCESSING. GET /refunds lists requests and PATCH /refunds/{refund} approves. GET /analytics summarizes paid orders.

The Razorpay adapter accepts test keys only. Configure RAZOR_KEY, RAZOR_SECRET and WEBHOOK_SECRET together on an isolated test instance. Use capture events at POST /payments/webhook. Mock failure simulation uses `{"fail":true}`. No simulated request needs card details.

## Returns, account and seller operations

GET /orders?expand=true adds line, payment, shipment and timeline arrays for the entire cursor page. GET /shipments only includes lines belonging to the authenticated store. PATCH /users/me accepts name. DELETE /auth/sessions/{id} revokes that session family.

POST /refunds/{order}?amount=100&item=1&units=1 requests a specific line return. Omit item and units together for an order-level adjustment. PATCH /refunds/{id}?accept=false rejects a return. PATCH /refunds/{id}?restock=true records inspected units for restoration after processing. Approval without restock leaves stock unchanged. Only one request may be outstanding per order.

GET /admin/settlements lists proceeds. PATCH /admin/settlements/{id}?amount=0&reason=refunded records a local simulation for an account administrator. GET /admin/audit lists recent actions. These routes never initiate a bank transfer.

## Operations

GET /admin/deliveries lists failed delivery IDs, timestamps and failure counts only. POST /admin/deliveries/{id}/retry checks token expiry and user eligibility. Eligible messages re-enter the queue. Obsolete tokens are discarded.

A refund after a simulated payout puts that payout in recovery_review. New payouts for the order are blocked. A super administrator can use POST /admin/settlements/{id}/recover with amount and reason to record a simulated reversal. The adjustment must stay within the original payout and leave net proceeds within the remaining order balance. No bank transfer occurs.
