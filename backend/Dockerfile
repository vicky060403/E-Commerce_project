FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.12.3 /uv /usr/local/bin/
WORKDIR /srv
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev --no-install-project
COPY app app
COPY alembic alembic
COPY alembic.ini .
RUN useradd -m morrow
USER morrow
ENV PATH="/srv/.venv/bin:$PATH"
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--forwarded-allow-ips","*"]
