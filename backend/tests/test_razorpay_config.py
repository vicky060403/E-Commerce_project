import httpx
import pytest

from app.check_razorpay import check
from app.db import Settings


@pytest.fixture
def settings():
    return Settings(
        razor_key="rzp_test_fixture",
        razor_secret="fixture-secret",
        webhook_secret="fixture-hook",
    )


@pytest.mark.parametrize(
    "change",
    [
        {"razor_key": "rzp_live_fixture"},
        {"webhook_secret": ""},
        {"razor_secret": "fixture-hook"},
        {"razor_key": "rzp_test_"},
    ],
)
def test_invalid(settings, change):
    with pytest.raises(RuntimeError):
        check(settings.model_copy(update=change), None)


@pytest.mark.parametrize(
    "status, payload, expected",
    [
        (200, {"items": [{"id": "private-order"}]}, 0),
        (401, {"message": "private-order"}, 1),
        (200, {}, 1),
    ],
)
def test_probe(settings, status, payload, expected, capsys):
    def handler(request):
        assert request.method == "GET"
        assert str(request.url) == "https://api.razorpay.com/v1/orders?count=1"
        assert request.headers["authorization"].startswith("Basic ")
        return httpx.Response(status, json=payload)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        assert check(settings, client) == expected
    output = capsys.readouterr().out
    assert "private-order" not in output and "fixture" not in output
