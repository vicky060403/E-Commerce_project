"""Exercise proxy TLS and certificate rotation with an ephemeral test CA."""

import os
import ssl
import subprocess
import tempfile
import time
from pathlib import Path

import httpx
import trustme


def main():
    root = Path(__file__).resolve().parents[2]
    with tempfile.TemporaryDirectory(dir=root, prefix=".tls-test-") as folder:
        env = {**os.environ, "MORROW_TLS_DIR": Path(folder).as_posix()}

        def compose(*args):
            subprocess.run(
                [
                    "docker",
                    "compose",
                    "-f",
                    "compose.yaml",
                    "-f",
                    "compose.tls.yaml",
                    *args,
                ],
                cwd=root,
                env=env,
                check=True,
            )

        def issue():
            ca = trustme.CA()
            leaf = ca.issue_cert("127.0.0.1")
            leaf.cert_chain_pems[0].write_to_path(Path(folder) / "fullchain.pem")
            leaf.private_key_pem.write_to_path(Path(folder) / "privkey.pem")
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            ca.configure_trust(ctx)
            return ctx

        def verify(ctx):
            for _ in range(20):
                try:
                    res = httpx.get(
                        "https://127.0.0.1:18443/api/v1/categories",
                        verify=ctx,
                        trust_env=False,
                        timeout=4,
                    )
                    res.raise_for_status()
                    assert res.json() and "strict-transport-security" in res.headers
                    return
                except httpx.HTTPError:
                    time.sleep(1)
            raise RuntimeError("Local HTTPS probe failed")

        ctx = issue()
        try:
            compose("up", "-d", "--no-deps", "tls")
            verify(ctx)
            renewed = issue()
            compose("exec", "-T", "tls", "nginx", "-t")
            compose("exec", "-T", "tls", "nginx", "-s", "reload")
            verify(renewed)
            print("Local HTTPS and certificate rotation passed")
        finally:
            compose("rm", "--stop", "--force", "tls")


if __name__ == "__main__":
    main()
