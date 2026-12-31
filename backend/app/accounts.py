"""Limited account projections for privileged support staff."""

from sqlalchemy import or_, select, update

from app import db as d
from app.auth import allowed, check, revoke


async def directory(s, uid, query, before, limit):
    check(await allowed(s, uid, "accounts"))
    u = d.users.c
    stmt = select(u.id, u.name, u.email, u.active, u.verified, u.created)
    if before is not None:
        stmt = stmt.where(u.id < before)
    if query:
        stmt = stmt.where(
            or_(
                u.email.icontains(query, autoescape=True),
                u.name.icontains(query, autoescape=True),
            )
        )
    rows = await d.rows(s, stmt.order_by(u.id.desc()).limit(limit + 1))
    page = {row.id: dict(row, roles=[]) for row in rows[:limit]}
    if page:
        roles = (
            select(d.members.c.user, d.roles.c.name)
            .join(d.roles, d.roles.c.id == d.members.c.role)
            .where(d.members.c.user.in_(page.keys()))
            .order_by(d.roles.c.name)
        )
        for member, name in await s.execute(roles):
            page[member]["roles"].append(name)
    return {
        "items": list(page.values()),
        "next": rows[limit - 1].id if len(rows) > limit else None,
    }


async def set_active(s, actor, target, active):
    check(actor != target and await allowed(s, actor, "accounts"))
    user = await d.one(
        s, select(d.users.c.active).filter_by(id=target).with_for_update()
    )
    check(user, "Account not found", 404)
    if user.active == active:
        return False
    await s.execute(update(d.users).filter_by(id=target).values(active=active))
    await revoke(s, target)
    return True
