"""Offline preflight. No credentials, URLs or secret values are printed."""

import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values


def inspect(env):
    def present(*keys):
        return all(
            env.get(k)
            and not env[k]
            .lower()
            .startswith(
                (
                    "placeholder",
                    "example",
                    "changeme",
                    "localmarket",
                    "localqueue",
                    "localstorage",
                    "morrowlocal",
                    "localgrafana",
                )
            )
            for k in keys
        )

    def secure_endpoint(key):
        endpoint = urlsplit(env.get(key, ""))
        return bool(
            endpoint.scheme == "https"
            and endpoint.hostname
            and not endpoint.username
            and not endpoint.password
        )

    return {
        "application": env.get("ENVIRONMENT") == "production"
        and present("SECRET", "DB_PASSWORD", "BROKER_PASSWORD", "GRAFANA_PASSWORD")
        and len(env.get("SECRET", "")) >= 32,
        "Razorpay test": present("RAZOR_SECRET", "WEBHOOK_SECRET")
        and env.get("RAZOR_KEY", "").startswith("rzp_test_")
        and env.get("WEBHOOK_SECRET") != env.get("RAZOR_SECRET"),
        "SMTP": present("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM")
        and "@" in env.get("MAIL_FROM", ""),
        "OCI storage": present("STORAGE_KEY", "STORAGE_SECRET", "REGION", "BUCKET")
        and secure_endpoint("OCI_ENDPOINT")
        and (urlsplit(env["OCI_ENDPOINT"]).hostname or "").endswith(".oraclecloud.com"),
        "TLS hostname": present("DOMAIN")
        and "." in env.get("DOMAIN", "")
        and not env["DOMAIN"].endswith(".example.com"),
        "trace collector": secure_endpoint("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT"),
    }


if __name__ == "__main__":
    config = {
        **{
            k: v
            for k, v in dotenv_values(
                Path("../.env.staging"), interpolate=False
            ).items()
            if v
        },
        **os.environ,
    }
    results = inspect(config)
    for name, ready in results.items():
        print(name, "configured" if ready else "missing or invalid")
    sys.exit(0 if all(results.values()) else 1)
