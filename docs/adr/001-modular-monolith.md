# 001 · Keep order and stock writes together

Accepted for the first release. One PostgreSQL transaction spans cart ownership, pricing, coupon usage, inventory, order history, payment records and outbox inserts. A single deployment removes cross-service coordination for these writes. The cost is coupled schema evolution and shared database capacity. Extract only independently retryable event consumers first. Search can later use an external read model if measured full-text latency warrants it.

# 002 · Separate offers from products

A SKU belongs to one variant and a seller has at most one listing per variant. Inventory is keyed by listing. Catalog editing rights stay with the originating seller. Snapshot the seller display name and unit price at checkout so edits cannot rewrite purchase history.

# 003 · Limit payment exposure

Never accept a live key. The mock provider is available only in development or test without a configured key. Keep callback proof validation and server-side capture matching separate. External provider effects are outside PostgreSQL rollback and require reconciliation. Launch depends on verified provider-side idempotency, refund reconciliation and handling late captures.
