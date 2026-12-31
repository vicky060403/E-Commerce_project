# Razorpay test checkout

Use an isolated test database and a [Test Mode key pair](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/). Keep live keys out of this application.

1. Set `RAZOR_KEY` to the test Key ID, `RAZOR_SECRET` to the Key Secret and `WEBHOOK_SECRET` to a separate random value from a password manager. Use `backend/.env` for a host API or the root `.env` for Docker Compose. Preserve other settings. Keep secrets out of React, shell history, logs and Git.
2. From the repository root, run the appropriate check below. It requests one order from the [orders API](https://razorpay.com/docs/api/orders/fetch-all/) and prints only status information. It cannot verify webhook delivery.
3. Restart the host API and workers. For Compose use `docker compose up -d --build api worker beat`.
4. Enable [automatic capture](https://razorpay.com/docs/payments/payments/capture-settings/). In Test Mode configure a [webhook](https://razorpay.com/docs/webhooks/setup-edit-payments/) for `payment.captured` and `payment.failed` with the same webhook secret. Route HTTPS POST requests to `/api/v1/payments/webhook` on your staging domain. Expose only this route if tunneling locally. Preserve the raw body and signature header.
5. Sign in and create a fresh order. Pick online checkout and simulate failure in the test payment window. Confirm the failed attempt, then retry before expiry and simulate success. Verify one captured payment with the correct INR total in the dashboard, a confirmed order in Morrow and successful webhook deliveries. Check that replaying the capture leaves the order unchanged.

### Windows host

```powershell
Push-Location backend
.\.venv\Scripts\python.exe -m app.check_razorpay
Pop-Location
```

### Docker Compose

```powershell
docker compose build api
docker compose run --rm --no-deps api python -m app.check_razorpay
```

Clear all three settings and restart to restore development simulation. Existing orders stay bound to their original provider.

### Live payments

The application rejects live keys. Before a separate production release, complete Razorpay account activation and website verification, provision isolated production secrets and HTTPS webhooks, and review capture, refunds, reconciliation and seller settlement controls. The development Compose stack seeds demo accounts and is unsuitable for live payments.
