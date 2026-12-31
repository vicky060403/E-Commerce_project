# Local recovery checks

## Payments

Use a disposable database and the test suite. The recovery tests simulate provider responses without sending any requests to Razorpay. A timeout returns HTTP 504 and transport errors return 502. Check the payment record before retrying. If the remote service created an order before the client timed out, an operator still needs to reconcile it against the receipt. Local idempotency keys apply to checkout.

A successful payment capture after cancellation or expiry records a late capture and queues a full refund for review. An expired hold is released in the same transaction. An identical payment reference can be replayed without adding another refund. A different capture reference conflicts and needs review. Inspect the refund queue as an administrator. A queued refund is not proof that funds have been returned.

The reconciliation job reads IDs in pages of 100, fetches the provider response outside the write transaction, and locks the order or refund before applying changes. A malformed or unavailable provider response logs reconciliation_deferred with table and row ID. The next scheduled scan retries eligible records. Investigate recurring failures against the provider dashboard. Verify the provider ID, amount, currency and payment reference before any manual correction. Existing mock and Razorpay records cannot be processed by the other adapter.

## Local TLS inbox

Run from backend with uv run pytest tests/test_smtp.py -q. The test uses aiosmtpd bound to a loopback ephemeral port. trustme issues a temporary certificate and trust root for the test process only. The test exercises registration, outbox dispatch, verification, reset, repeated dispatch and login. Production mailbox delivery still needs an authorized test provider. Never copy test credentials or trust roots into a shared environment.

## Database restoration

Run the supplied PowerShell script from the repository root against the local Compose database while writes are quiet.

    .\infrastructure\restore-drill.ps1

The drill creates an archive and a unique temporary database within the local PostgreSQL service. It checks the migration revision, public table count, order and refund totals, payment and invoice counts, available and reserved units, and per-listing reservation consistency. It removes the temporary database and archive. A difference may indicate concurrent writes. Investigate a repeatable mismatch before using a backup for recovery.

This drill does not retain a backup. It does not exercise off-host recovery, media restoration, or point-in-time replay. A production restore requires separate credentials, an isolated target, quiesced outbound mail and payment workers, and explicit approval before switching traffic.

## Mixed workload

Use only a seeded local development instance. From backend run

    uv run locust --headless -u 8 -r 2 -t 120s --host http://127.0.0.1:8080 --csv=mixed

The test reads the catalog, product 1 and categories. Each simulated visitor uses a fresh guest cookie and periodically adds listing 1, checks the cart and clears it. Empty guest cart records remain in the development database. Requests from a shared IP count against the same rate limit. Never infer checkout throughput from this workload.
