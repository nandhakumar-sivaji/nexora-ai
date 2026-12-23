"""Organization isolation, roles, membership and invitations."""

import uuid

import pytest
from sqlalchemy import func, insert, select, text, update
from sqlalchemy.exc import DBAPIError, IntegrityError

from app.database.session import SessionFactory, set_tenant
from app.models import (
    ActivityLog,
    AuditLog,
    Commitment,
    CommitmentStatus,
    Customer,
    CustomerStatus,
    Notification,
    Priority,
    Project,
)


@pytest.fixture
async def two_orgs(sign_up):
    return await sign_up("Alice", organization="Org A"), await sign_up("Bob", organization="Org B")


async def _records(actor):
    customer = await actor.post("/customers", {"name": "Secret customer"})
    project = await actor.post(
        "/projects", {"name": "Secret project", "customer_id": customer["id"]}
    )
    commitment = await actor.post(
        "/commitments", {"title": "Secret commitment", "project_id": project["id"]}
    )
    document = (await actor.upload("secret.txt", b"Secret text")).json()
    return {
        "customers": customer["id"],
        "projects": project["id"],
        "commitments": commitment["id"],
        "documents": document["id"],
    }


async def test_other_organization_sees_nothing(two_orgs):
    alice, bob = two_orgs
    records = await _records(alice)
    for kind, record_id in records.items():
        assert (await bob.get(f"/{kind}"))["total"] == 0
        assert (await bob.call("GET", f"/{kind}/{record_id}")).status_code == 404
        field = "name" if kind in ("customers", "projects") else "title"
        changed = await bob.call("PATCH", f"/{kind}/{record_id}", json={field: "Hacked"})
        assert changed.status_code == 404
        # Projects can be archived but not deleted.
        verb, path = ("POST", "/archive") if kind == "projects" else ("DELETE", "")
        assert (await bob.call(verb, f"/{kind}/{record_id}{path}")).status_code == 404
    download = await bob.call("GET", f"/documents/{records['documents']}/download")
    assert download.status_code == 404
    assert await bob.get("/search", q="Secret") == []
    assert (await bob.get("/activity"))["total"] == 0
    assert (await bob.get("/dashboard"))["metrics"]["customers"] == 0
    for kind, record_id in records.items():
        assert (await alice.call("GET", f"/{kind}/{record_id}")).status_code == 200


async def test_cannot_act_in_an_organization_you_do_not_belong_to(two_orgs):
    alice, bob = two_orgs
    bob.org_id = alice.org_id
    for path in ("/organization", "/members", "/customers", "/dashboard"):
        assert (await bob.call("GET", path)).status_code == 404
    bob.org_id = None
    assert (await bob.call("GET", "/customers")).status_code == 400


async def test_cannot_link_to_another_organizations_records(two_orgs):
    alice, bob = two_orgs
    records = await _records(alice)
    for body in (
        {"title": "x", "customer_id": records["customers"]},
        {"title": "x", "project_id": records["projects"]},
        {"title": "x", "assigned_user_id": alice.id},
    ):
        assert (await bob.call("POST", "/commitments", json=body)).status_code == 422
    body = {"name": "x", "member_ids": [alice.id]}
    assert (await bob.call("POST", "/projects", json=body)).status_code == 422
    response = await bob.upload("a.txt", b"hello", customer_id=records["customers"])
    assert response.status_code == 422


async def test_database_policies_hide_rows_even_from_unscoped_queries(two_orgs):
    alice, bob = two_orgs
    records = await _records(alice)
    async with SessionFactory() as db:
        assert await db.scalar(select(func.count()).select_from(Customer)) == 0
    async with SessionFactory() as db:
        await set_tenant(db, org_id=uuid.UUID(bob.org_id))
        for model in (Customer, Project, Commitment, ActivityLog):
            assert await db.scalar(select(func.count()).select_from(model)) == 0
        target = update(Customer).where(Customer.id == uuid.UUID(records["customers"]))
        assert (await db.execute(target.values(name="Hacked"))).rowcount == 0
    async with SessionFactory() as db:
        await set_tenant(db, org_id=uuid.UUID(alice.org_id))
        assert await db.scalar(select(func.count()).select_from(Customer)) == 1
        # The context is repeated after a commit and does not leak to the next session.
        await db.commit()
        assert await db.scalar(select(func.count()).select_from(Customer)) == 1
    async with SessionFactory() as db:
        assert await db.scalar(select(func.count()).select_from(Customer)) == 0


async def test_database_rejects_rows_for_another_organization(two_orgs):
    alice, bob = two_orgs
    records = await _records(alice)
    async with SessionFactory() as db:
        await set_tenant(db, org_id=uuid.UUID(bob.org_id))
        values = {"id": uuid.uuid4(), "name": "x", "status": CustomerStatus.ACTIVE}
        with pytest.raises(DBAPIError, match="row-level security"):
            await db.execute(
                insert(Customer).values(organization_id=uuid.UUID(alice.org_id), **values)
            )
    async with SessionFactory() as db:
        await set_tenant(db, org_id=uuid.UUID(bob.org_id))
        with pytest.raises(IntegrityError):
            await db.execute(
                insert(Commitment).values(
                    id=uuid.uuid4(),
                    organization_id=uuid.UUID(bob.org_id),
                    title="x",
                    status=CommitmentStatus.PENDING,
                    priority=Priority.LOW,
                    customer_id=uuid.UUID(records["customers"]),
                )
            )


async def test_runtime_role_cannot_change_history(owner):
    await owner.post("/customers", {"name": "x"})
    for statement in (
        "UPDATE audit_logs SET event = 'x'",
        "DELETE FROM audit_logs",
        "DELETE FROM activity_logs",
        "ALTER TABLE customers DISABLE ROW LEVEL SECURITY",
    ):
        async with SessionFactory() as db:
            await set_tenant(db, org_id=uuid.UUID(owner.org_id))
            with pytest.raises(DBAPIError):
                await db.execute(text(statement))


# Roles

CUSTOMER = {"name": "x"}


@pytest.mark.parametrize(
    ("role", "customers", "projects", "commitments", "documents", "settings", "invites"),
    [
        ("admin", 201, 201, 201, 201, 200, 200),
        ("manager", 201, 201, 201, 201, 403, 403),
        ("member", 403, 403, 201, 201, 403, 403),
        ("viewer", 403, 403, 403, 403, 403, 403),
    ],
)
async def test_role_permissions(
    owner, add_member, role, customers, projects, commitments, documents, settings, invites
):
    person = await add_member(owner, role)
    assert (await person.call("POST", "/customers", json=CUSTOMER)).status_code == customers
    assert (await person.call("POST", "/projects", json={"name": "x"})).status_code == projects
    response = await person.call("POST", "/commitments", json={"title": "x"})
    assert response.status_code == commitments
    assert (await person.upload("a.txt", b"hello")).status_code == documents
    body = {"name": "Renamed", "timezone": "Asia/Kolkata"}
    assert (await person.call("PUT", "/organization", json=body)).status_code == settings
    assert (await person.call("GET", "/invitations")).status_code == invites


async def test_only_admins_delete_customers(owner, add_member):
    manager = await add_member(owner, "manager")
    customer = await owner.post("/customers", CUSTOMER)
    path = f"/customers/{customer['id']}"
    assert (await manager.call("DELETE", path)).status_code == 403
    assert (await owner.call("DELETE", path)).status_code == 204


async def test_member_sees_only_assigned_work(owner, add_member):
    member = await add_member(owner, "member")
    viewer = await add_member(owner, "viewer")
    hidden = await owner.post("/customers", {"name": "Hidden customer"})
    await owner.post("/customers", {"name": "Mine", "assigned_user_id": member.id})
    via_project = await owner.post("/customers", {"name": "Via project"})
    await owner.post("/projects", {"name": "Hidden project"})
    team = await owner.post(
        "/projects",
        {"name": "Team project", "customer_id": via_project["id"], "member_ids": [member.id]},
    )
    await owner.post("/commitments", {"title": "Hidden task", "customer_id": hidden["id"]})
    task = await owner.post("/commitments", {"title": "Team task", "project_id": team["id"]})
    mine = await owner.post("/commitments", {"title": "My task", "assigned_user_id": member.id})
    await owner.upload("hidden.txt", b"hidden")
    await owner.upload("team.txt", b"team", project_id=team["id"])

    async def names(actor, path, key):
        return {item[key] for item in (await actor.get(path))["items"]}

    assert await names(member, "/customers", "name") == {"Mine", "Via project"}
    assert await names(member, "/projects", "name") == {"Team project"}
    assert await names(member, "/commitments", "title") == {"Team task", "My task"}
    assert await names(member, "/documents", "title") == {"team"}
    assert (await member.call("GET", f"/customers/{hidden['id']}")).status_code == 404
    assert (await member.get("/dashboard"))["metrics"] == {
        "customers": 2,
        "active_projects": 1,
        "completed_projects": 0,
        "pending_commitments": 2,
        "overdue_commitments": 0,
        "documents": 1,
    }
    assert {hit["title"] for hit in await member.get("/search", q="hidden")} == set()
    labels = await names(member, "/activity", "entity_label")
    assert not any("idden" in label for label in labels)

    # Members change only their own commitments; viewers read everything and change nothing.
    await member.patch(f"/commitments/{mine['id']}", {"status": "completed"})
    await member.patch(f"/commitments/{task['id']}", {"status": "completed"}, status=403)
    assert len(await names(viewer, "/customers", "name")) == 3
    await viewer.patch(f"/commitments/{task['id']}", {"status": "completed"}, status=403)


# Membership


async def test_admin_cannot_touch_owners(owner, add_member):
    admin = await add_member(owner, "admin")
    member = await add_member(owner, "member")
    role = f"/members/{owner.id}/role"
    assert (await admin.call("PUT", role, json={"role": "viewer"})).status_code == 403
    assert (await admin.call("DELETE", f"/members/{owner.id}")).status_code == 403
    role = f"/members/{member.id}/role"
    assert (await admin.call("PUT", role, json={"role": "owner"})).status_code == 403
    assert (await admin.call("PUT", role, json={"role": "manager"})).status_code == 204
    invite = {"email": "new@example.com", "role": "owner"}
    assert (await admin.call("POST", "/invitations", json=invite)).status_code == 403


async def test_last_owner_is_protected(owner, add_member):
    admin = await add_member(owner, "admin")
    role = f"/members/{owner.id}/role"
    assert (await owner.call("PUT", role, json={"role": "admin"})).status_code == 409
    assert (await owner.call("DELETE", f"/members/{owner.id}")).status_code == 409
    promoted = await owner.call("PUT", f"/members/{admin.id}/role", json={"role": "owner"})
    assert promoted.status_code == 204
    assert (await owner.call("DELETE", f"/members/{owner.id}")).status_code == 204


async def test_removed_member_loses_access_and_work_is_unassigned(owner, add_member):
    member = await add_member(owner, "member")
    customer = await owner.post("/customers", {"name": "x", "assigned_user_id": member.id})
    project = await owner.post("/projects", {"name": "x", "member_ids": [member.id, owner.id]})
    task = await owner.post("/commitments", {"title": "x", "assigned_user_id": member.id})
    assert (await owner.call("DELETE", f"/members/{member.id}")).status_code == 204
    assert (await member.call("GET", "/customers")).status_code == 404
    assert (await owner.get(f"/customers/{customer['id']}"))["assignee"] is None
    assert (await owner.get(f"/commitments/{task['id']}"))["assignee"] is None
    members = (await owner.get(f"/projects/{project['id']}"))["members"]
    assert [person["id"] for person in members] == [owner.id]
    async with SessionFactory() as db:
        await set_tenant(db, org_id=uuid.UUID(owner.org_id))
        query = select(func.count()).select_from(Notification)
        assert await db.scalar(query.where(Notification.user_id == uuid.UUID(member.id))) == 0


async def test_membership_changes_are_audited(owner, add_member):
    member = await add_member(owner, "member")
    await owner.call("PUT", f"/members/{member.id}/role", json={"role": "viewer"})
    async with SessionFactory() as db:
        await set_tenant(db, org_id=uuid.UUID(owner.org_id))
        events = set(await db.scalars(select(AuditLog.event)))
    assert events == {
        "organization.created",
        "invitation.created",
        "invitation.accepted",
        "member.role_changed",
    }


# Invitations


async def test_invitation_is_for_one_person_and_one_use(owner, sign_up, outbox):
    guest = await sign_up("Guest", organization=None)
    stranger = await sign_up("Stranger", organization=None)
    created = await owner.post("/invitations", {"email": guest.email, "role": "manager"})
    token = outbox.token(guest.email)
    assert created["invite_url"].endswith(token)
    preview = await guest.post("/invitations/preview", {"token": token}, status=200)
    assert preview["organization_name"] == "Acme"
    await stranger.post("/invitations/accept", {"token": token}, status=403)
    await guest.post("/invitations/accept", {"token": token}, status=200)
    await guest.post("/invitations/accept", {"token": token}, status=400)
    duplicate = {"email": guest.email, "role": "viewer"}
    assert (await owner.call("POST", "/invitations", json=duplicate)).status_code == 409


async def test_revoked_or_replaced_invitation_stops_working(owner, sign_up, outbox):
    guest = await sign_up("Guest", organization=None)
    await owner.post("/invitations", {"email": guest.email, "role": "manager"})
    first = outbox.token(guest.email)
    second = await owner.post("/invitations", {"email": guest.email, "role": "viewer"})
    await guest.post("/invitations/accept", {"token": first}, status=400)
    assert len(await owner.get("/invitations")) == 1
    path = f"/invitations/{second['invitation']['id']}"
    assert (await owner.call("DELETE", path)).status_code == 204
    token = {"token": outbox.token(guest.email)}
    await guest.post("/invitations/accept", token, status=400)


async def test_one_person_can_own_several_organizations(owner):
    second = await owner.post("/organizations", {"name": "Second"})
    await owner.post("/customers", {"name": "In Acme"})
    assert len((await owner.get("/auth/me"))["memberships"]) == 2
    owner.org_id = second["id"]
    assert (await owner.get("/customers"))["total"] == 0
