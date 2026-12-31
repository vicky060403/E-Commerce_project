import json
from pathlib import Path

from app.main import app

spec = app.openapi()
target = Path("../docs/api")
target.mkdir(exist_ok=True, parents=True)


def write(name, value):
    (target / name).write_text(json.dumps(value, indent=2), encoding="utf8")


write("openapi.json", spec)
items = []
for path, operations in spec["paths"].items():
    for method, operation in operations.items():
        headers = [
            {"key": "X-Morrow", "value": "1"},
            {"key": "Authorization", "value": "Bearer {{access}}"},
        ]
        if path.endswith("/orders") and method == "post":
            headers.append({"key": "Idempotency-Key", "value": "{{$guid}}"})
        request = {
            "method": method.upper(),
            "header": headers,
            "url": "{{base}}" + path.replace("{", "{{").replace("}", "}}"),
        }
        if "requestBody" in operation:
            schema = (
                operation["requestBody"]["content"]
                .get("application/json", {})
                .get("schema", {})
            )
            if "$ref" in schema:
                schema = spec["components"]["schemas"][schema["$ref"].split("/")[-1]]
            request["body"] = {
                "mode": "raw",
                "raw": json.dumps(
                    {key: "{{" + key + "}}" for key in schema.get("properties", {})}
                ),
                "options": {"raw": {"language": "json"}},
            }
        items.append({"name": operation["summary"], "request": request})
write(
    "Morrow.postman_collection.json",
    {
        "info": {
            "name": "Morrow",
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        },
        "variable": [{"key": "base", "value": "http://127.0.0.1:8000"}],
        "item": items,
    },
)
