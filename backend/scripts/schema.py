from pathlib import Path

from app.db import metadata

doc = [
    "# Relational model",
    "",
    "Generated from SQLAlchemy metadata. All timestamps are timezone aware. RESTRICT preserves referenced history. Primary keys use PostgreSQL sequences. See Alembic revisions for exact index expressions.",
    "",
    "\x60\x60\x60mermaid",
    "erDiagram",
]
for t in metadata.sorted_tables:
    for fk in sorted(t.foreign_keys, key=str):
        doc.append(
            f"    {fk.column.table.name} {'|o' if fk.parent.nullable else '||'}--o{{ {t.name} : {fk.parent.name}"
        )
doc.append("\x60\x60\x60")
for t in metadata.sorted_tables:
    doc.extend(
        [
            "",
            f"## {t.name}",
            "",
            "Column | Type | Nullable | Default | References",
            "---|---|---|---|---",
        ]
    )
    for c in t.columns:
        doc.append(
            f"{c.name} {'PK' if c.primary_key else ''} | {c.type} | {c.nullable} | {c.server_default.arg if c.server_default is not None else ''} | {', '.join(fk.target_fullname for fk in c.foreign_keys)}"
        )
    constraints = [str(x.sqltext) for x in t.constraints if hasattr(x, "sqltext")]
    constraints.extend(
        "UNIQUE (" + ", ".join(x.columns.keys()) + ")"
        for x in t.constraints
        if type(x).__name__ == "UniqueConstraint"
    )
    doc.extend(
        [
            "",
            "Indexes include " + ", ".join(sorted(i.name for i in t.indexes))
            if t.indexes
            else "Primary and unique indexes only.",
            "",
            "\n".join("- " + s for s in sorted(constraints)),
        ]
    )
path = Path("../docs/database")
path.mkdir(exist_ok=True, parents=True)
(path / "ERD.md").write_text(
    "\n".join(line.rstrip() for line in doc).rstrip() + "\n", encoding="utf8"
)
