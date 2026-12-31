"""Read and guest cart workload for a local seeded marketplace."""

from urllib.parse import urlparse

from locust import HttpUser, between, task
from locust.exception import StopUser


class Visitor(HttpUser):
    wait_time = between(2, 4)

    def on_start(self):
        if urlparse(self.host).hostname not in ("localhost", "127.0.0.1"):
            raise StopUser()
        self.client.headers.update({"X-Morrow": "1"})
        self.client.get("/api/v1/cart")

    @task(4)
    def catalog(self):
        self.client.get("/api/v1/products?q=Arc")

    @task(2)
    def detail(self):
        self.client.get("/api/v1/products/1")

    @task(2)
    def categories(self):
        self.client.get("/api/v1/categories")

    @task
    def cart(self):
        self.client.put("/api/v1/cart/1", json={"qty": 1})
        with self.client.get("/api/v1/cart", catch_response=True) as response:
            if response.status_code == 200 and not response.json()["lines"]:
                response.failure("Guest basket was lost")
        self.client.delete("/api/v1/cart")
