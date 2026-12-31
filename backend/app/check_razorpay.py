"""Read-only Razorpay test authentication check. Never print response bodies."""

import httpx

from app.db import Settings, cfg, validate_razorpay


def check(settings: Settings, client: httpx.Client) -> int:
    if not validate_razorpay(settings):
        print("Razorpay is unconfigured. No request sent.")
        return 1
    try:
        response = client.get(
            "https://api.razorpay.com/v1/orders?count=1",
            auth=(settings.razor_key, settings.razor_secret),
            follow_redirects=False,
            timeout=8,
        )
    except httpx.RequestError:
        print("Razorpay connection failed. Check network access and retry.")
        return 1
    if response.status_code != 200:
        print(
            f"Razorpay returned HTTP {response.status_code}. Check test credentials and access."
        )
        return 1
    try:
        data = response.json()
    except ValueError:
        data = None
    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        print("Unexpected Razorpay response.")
        return 1
    print(
        "Razorpay test API access confirmed. Checkout and webhooks still require testing."
    )
    return 0


if __name__ == "__main__":
    with httpx.Client() as client:
        raise SystemExit(check(cfg, client))
