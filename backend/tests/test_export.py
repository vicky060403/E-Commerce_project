import os
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

import pytest

from app import telemetry


def test_refuse_insecure_export(monkeypatch):
    monkeypatch.setenv("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT", "http://example.com")
    with pytest.raises(RuntimeError):
        telemetry.setup()


def test_otlp_receiver():
    requests = []

    class Receiver(BaseHTTPRequestHandler):
        def do_POST(self):
            requests.append(
                (self.path, self.rfile.read(int(self.headers["Content-Length"])))
            )
            self.send_response(200)
            self.end_headers()

    with HTTPServer(("127.0.0.1", 0), Receiver) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            subprocess.run(
                [
                    sys.executable,
                    "-c",
                    """from app.telemetry import setup, trace
setup()
with trace.get_tracer('probe').start_as_current_span('release-check'):pass
trace.get_tracer_provider().force_flush()
""",
                ],
                env={
                    **os.environ,
                    "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT": f"http://127.0.0.1:{server.server_port}/v1/traces",
                    "OTEL_EXPORTER_OTLP_HEADERS": "",
                    "OTEL_EXPORTER_OTLP_TRACES_HEADERS": "",
                },
                timeout=30,
                check=True,
            )
        finally:
            server.shutdown()
            thread.join()
    assert requests[0][0] == "/v1/traces"
    assert b"release-check" in requests[0][1] and b"morrow-api" in requests[0][1]
