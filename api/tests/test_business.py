"""Customers, projects, commitments, documents, notifications and dashboard."""

import io
import uuid
import zipfile
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.services.documents import clean_filename
from app.services.notifications import scan_deadlines
from app.services.storage import LocalStorage


def day(offset: int) -> str:
    return str(datetime.now(ZoneInfo("UTC")).date() + timedelta(days=offset))


# Customers


async def test_customer_lifecycle_and_history(owner):
    body = {"name": " Asha ", "company_name": "Rao Ltd", "email": "ASHA@Rao.example", "phone": ""}
    customer = await owner.post("/customers", body)
    assert (customer["name"], customer["email"], customer["phone"]) == (
        "Asha",
        "asha@rao.example",
        None,
    )
    path = f"/customers/{customer['id']}"
    updated = await owner.patch(path, {"status": "inactive"})
    assert updated["status"] == "inactive"
    assert updated["company_name"] == "Rao Ltd"
    assert updated["updated_at"] > customer["updated_at"]
    await owner.patch(path, {"name": None}, status=422)

    await owner.post(f"{path}/archive", status=200)
    assert (await owner.get("/customers"))["total"] == 0
    assert (await owner.get("/customers", archived=True))["total"] == 1
    await owner.post(f"{path}/restore", status=200)

    log = await owner.get("/activity", customer_id=customer["id"])
    assert [row["action"] for row in log["items"]] == ["restored", "archived", "updated", "created"]
    assert log["items"][2]["changes"] == {"status": {"from": "active", "to": "inactive"}}
    assert log["items"][0]["actor"]["full_name"] == "Olivia Owner"

    assert (await owner.call("DELETE", path)).status_code == 204
    assert (await owner.call("GET", path)).status_code == 404


async def test_customer_search_filter_sort_and_pages(owner):
    for name, status in (("Zeta", "lead"), ("Alpha", "active"), ("100% Cotton", "active")):
        await owner.post("/customers", {"name": name, "status": status})
    page = await owner.get("/customers", sort="name", page_size=2, page=2)
    assert (page["total"], [row["name"] for row in page["items"]]) == (3, ["Zeta"])
    assert (await owner.get("/customers", search="alp"))["total"] == 1
    # Wildcards are searched for literally.
    assert (await owner.get("/customers", search="%"))["total"] == 1
    assert (await owner.get("/customers", status="lead"))["total"] == 1
    assert (await owner.call("GET", "/customers?page_size=1000")).status_code == 422
    assert (await owner.call("GET", "/customers?sort=password")).status_code == 422


async def test_customer_email_is_unique_until_deleted(owner):
    body = {"name": "x", "email": "a@example.com"}
    first = await owner.post("/customers", body)
    response = await owner.call("POST", "/customers", json=body)
    assert response.status_code == 409
    assert "email" in response.json()["error"]["fields"]
    await owner.call("DELETE", f"/customers/{first['id']}")
    await owner.post("/customers", body)


async def test_customer_with_work_cannot_be_deleted(owner):
    customer = await owner.post("/customers", {"name": "x"})
    await owner.post("/projects", {"name": "p", "customer_id": customer["id"]})
    response = await owner.call("DELETE", f"/customers/{customer['id']}")
    assert response.status_code == 409


# Projects


async def test_project_progress_comes_from_commitments(owner):
    project = await owner.post("/projects", {"name": "Website", "deadline": day(-1)})
    assert project["is_overdue"]
    for status in ("completed", "pending", "cancelled"):
        body = {"title": status, "status": status, "project_id": project["id"]}
        await owner.post("/commitments", body)
    path = f"/projects/{project['id']}"
    current = await owner.get(path)
    assert (current["commitments_total"], current["commitments_completed"]) == (2, 1)
    assert (await owner.get("/projects", overdue=True))["total"] == 1
    done = await owner.patch(path, {"status": "completed"})
    assert done["completed_at"]
    assert not done["is_overdue"]
    reopened = await owner.patch(path, {"status": "in_progress"})
    assert reopened["completed_at"] is None


async def test_project_dates_and_team(owner, add_member):
    member = await add_member(owner, "member")
    body = {"name": "x", "start_date": day(5), "deadline": day(1)}
    assert (await owner.call("POST", "/projects", json=body)).status_code == 422
    project = await owner.post("/projects", {"name": "x", "start_date": day(5)})
    path = f"/projects/{project['id']}"
    await owner.patch(path, {"deadline": day(1)}, status=422)
    changed = await owner.patch(path, {"member_ids": [member.id]})
    assert [person["id"] for person in changed["members"]] == [member.id]
    assert (await member.get("/notifications"))["items"][0]["entity_type"] == "project"
    unchanged = await owner.patch(path, {"name": "y"})
    assert len(unchanged["members"]) == 1
    assert (await owner.patch(path, {"member_ids": []}))["members"] == []


async def test_project_archive(owner):
    project = await owner.post("/projects", {"name": "x"})
    await owner.post(f"/projects/{project['id']}/archive", status=200)
    assert (await owner.get("/projects"))["total"] == 0
    assert (await owner.get("/dashboard"))["metrics"]["active_projects"] == 0


# Commitments


async def test_commitment_lifecycle(owner):
    task = await owner.post("/commitments", {"title": "Send proposal", "due_date": day(-1)})
    assert task["is_overdue"]
    path = f"/commitments/{task['id']}"
    done = await owner.patch(path, {"status": "completed"})
    assert done["completed_at"]
    assert not done["is_overdue"]
    log = await owner.get("/activity", entity_id=task["id"])
    assert log["items"][0]["action"] == "completed"
    assert (await owner.patch(path, {"status": "pending"}))["completed_at"] is None
    assert (await owner.call("DELETE", path)).status_code == 204
    assert (await owner.call("GET", path)).status_code == 404


async def test_commitment_filters_and_order(owner):
    for title, offset, priority in (
        ("late", -3, "low"),
        ("soon", 2, "medium"),
        ("later", 40, "urgent"),
        ("undated", None, "high"),
    ):
        due = day(offset) if offset is not None else None
        await owner.post("/commitments", {"title": title, "due_date": due, "priority": priority})

    async def titles(**params):
        return [row["title"] for row in (await owner.get("/commitments", **params))["items"]]

    assert await titles() == ["late", "soon", "later", "undated"]
    assert await titles(sort="priority") == ["later", "undated", "soon", "late"]
    assert await titles(due="overdue") == ["late"]
    assert await titles(due="upcoming") == ["soon"]
    assert await titles(priority="high") == ["undated"]


async def test_commitment_takes_the_projects_customer(owner):
    first = await owner.post("/customers", {"name": "First"})
    second = await owner.post("/customers", {"name": "Second"})
    project = await owner.post("/projects", {"name": "x", "customer_id": first["id"]})
    task = await owner.post("/commitments", {"title": "x", "project_id": project["id"]})
    assert task["customer"]["id"] == first["id"]
    await owner.patch(f"/commitments/{task['id']}", {"customer_id": second["id"]}, status=422)


async def test_member_can_hand_over_a_commitment(owner, add_member):
    member = await add_member(owner, "member")
    task = await owner.post("/commitments", {"title": "x", "assigned_user_id": member.id})
    path = f"/commitments/{task['id']}"
    handed = await member.patch(path, {"assigned_user_id": owner.id})
    assert handed["title"] == "x"
    assert (await member.call("GET", path)).status_code == 404


async def test_overdue_follows_the_organizations_time_zone(owner):
    """A date can be over in one time zone while it is still today in another."""
    zone = "Pacific/Kiritimati"
    today_there = datetime.now(ZoneInfo(zone)).date()
    body = {"name": "Acme", "timezone": zone}
    assert (await owner.call("PUT", "/organization", json=body)).status_code == 200
    task = {"title": "x", "due_date": str(today_there)}
    assert not (await owner.post("/commitments", task))["is_overdue"]
    task["due_date"] = str(today_there - timedelta(days=1))
    assert (await owner.post("/commitments", task))["is_overdue"]


# Documents


def docx_bytes() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", "<document/>")
    return buffer.getvalue()


def zip_bytes() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("run.exe", "x")
    return buffer.getvalue()


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("agreement.pdf", b"%PDF-1.7\nbody"),
        ("notes.DOCX", docx_bytes()),
        ("plain.txt", "café".encode()),
        ("readme.md", b"# Title"),
    ],
)
async def test_document_round_trip(owner, upload_dir, name, content):
    response = await owner.upload(name, content)
    assert response.status_code == 201, response.text
    document = response.json()
    assert document["filename"] == name
    assert document["size_bytes"] == len(content)
    download = await owner.call("GET", f"/documents/{document['id']}/download")
    assert download.content == content
    assert download.headers["content-disposition"].startswith("attachment")
    assert download.headers["x-content-type-options"] == "nosniff"

    assert (await owner.call("DELETE", f"/documents/{document['id']}")).status_code == 204
    assert not [path for path in upload_dir.rglob("*") if path.is_file()]


@pytest.mark.parametrize(
    ("name", "content", "status"),
    [
        ("run.exe", b"MZ", 422),
        ("noextension", b"hello", 422),
        ("fake.pdf", b"<html>not a pdf</html>", 422),
        ("fake.docx", zip_bytes(), 422),
        ("fake.docx", b"PK not a zip", 422),
        ("binary.txt", b"\xff\xfe\x00\x01", 422),
        ("empty.txt", b"", 422),
        ("large.txt", b"a" * (1024 * 1024 + 1), 413),
        ("huge.txt", b"a" * (3 * 1024 * 1024), 413),
    ],
)
async def test_bad_uploads_are_rejected(owner, upload_dir, name, content, status):
    response = await owner.upload(name, content)
    assert response.status_code == status, response.text
    assert not list(upload_dir.iterdir())
    assert (await owner.get("/documents"))["total"] == 0


async def test_large_json_body_is_rejected(owner):
    body = {"name": "x", "notes": "a" * (1024 * 1024)}
    assert (await owner.call("POST", "/customers", json=body)).status_code == 413


def test_filenames_are_cleaned():
    assert clean_filename("../../etc/passwd.txt") == "passwd.txt"
    assert clean_filename("C:\\temp\\a\r\nb.pdf") == "ab.pdf"
    assert len(clean_filename("a" * 500 + ".pdf")) == 204


async def test_storage_refuses_paths_outside_its_folder(tmp_path):
    with pytest.raises(ValueError, match="outside"):
        await LocalStorage(tmp_path / "uploads").save("../escape.txt", io.BytesIO(b"x"))


async def test_member_edits_only_own_documents(owner, add_member):
    member = await add_member(owner, "member")
    project = await owner.post("/projects", {"name": "x", "member_ids": [member.id]})
    theirs = (await owner.upload("a.txt", b"a", project_id=project["id"])).json()
    mine = (await member.upload("b.txt", b"b", title="Mine")).json()
    assert mine["title"] == "Mine"
    path = f"/documents/{theirs['id']}"
    assert (await member.get(path))["can_edit"] is False
    assert (await member.call("DELETE", path)).status_code == 403
    await member.patch(f"/documents/{mine['id']}", {"title": "Renamed"})


# Notifications


async def test_assignment_notifications(owner, add_member):
    member = await add_member(owner, "member")
    await owner.post("/commitments", {"title": "Self", "assigned_user_id": owner.id})
    task = await owner.post("/commitments", {"title": "Call", "assigned_user_id": member.id})
    # Saving again without changing the assignee does not notify again.
    await owner.patch(f"/commitments/{task['id']}", {"assigned_user_id": member.id, "title": "C"})
    assert (await owner.get("/notifications"))["total"] == 0
    inbox = (await member.get("/notifications"))["items"]
    assert len(inbox) == 1
    assert "Call" in inbox[0]["title"]

    path = f"/notifications/{inbox[0]['id']}"
    await owner.post(f"{path}/read", status=204)
    assert (await member.get("/notifications/unread-count"))["unread"] == 1
    await member.post(f"{path}/read", status=204)
    assert (await member.get("/notifications/unread-count"))["unread"] == 0
    await member.post(f"{path}/unread", status=204)
    await member.post("/notifications/read-all", status=204)
    assert (await member.get("/notifications", unread=True))["total"] == 0


async def test_deadline_scan_notifies_once(owner):
    for title, offset in (("late", -1), ("today", 0), ("soon", 2), ("far", 9)):
        body = {"title": title, "due_date": day(offset), "assigned_user_id": owner.id}
        await owner.post("/commitments", body)
    done = {"title": "done", "due_date": day(-1), "status": "completed"}
    await owner.post("/commitments", {**done, "assigned_user_id": owner.id})
    await scan_deadlines()
    await scan_deadlines()
    rows = (await owner.get("/notifications"))["items"]
    assert sorted((row["kind"], row["title"]) for row in rows) == [
        ("due_soon", "“soon” is due in 2 days"),
        ("due_soon", "“today” is due today"),
        ("overdue", "“late” is overdue"),
    ]


# Dashboard, search and health


async def test_dashboard_matches_the_records(owner):
    customer = await owner.post("/customers", {"name": "Acme customer"})
    await owner.post("/projects", {"name": "A", "status": "in_progress"})
    await owner.post("/projects", {"name": "B", "status": "completed"})
    body = {"title": "Late", "due_date": day(-2), "priority": "high"}
    await owner.post("/commitments", {**body, "customer_id": customer["id"]})
    await owner.post("/commitments", {"title": "Next", "due_date": day(3)})
    await owner.post("/commitments", {"title": "Done", "status": "completed"})
    data = await owner.get("/dashboard")
    assert data["metrics"] == {
        "customers": 1,
        "active_projects": 1,
        "completed_projects": 1,
        "pending_commitments": 2,
        "overdue_commitments": 1,
        "documents": 0,
    }
    assert {row["key"]: row["count"] for row in data["projects_by_status"]} == {
        "planning": 0,
        "in_progress": 1,
        "on_hold": 0,
        "completed": 1,
        "cancelled": 0,
    }
    assert {row["key"]: row["count"] for row in data["commitments_by_priority"]} == {
        "low": 0,
        "medium": 1,
        "high": 1,
        "urgent": 0,
    }
    assert [row["title"] for row in data["overdue"]] == ["Late"]
    assert [row["title"] for row in data["upcoming"]] == ["Next"]
    assert [row["name"] for row in data["active_projects"]] == ["A"]
    assert len(data["recent_activity"]) == 6


async def test_search_covers_every_record_type(owner):
    await owner.post("/customers", {"name": "Orion Ltd"})
    await owner.post("/projects", {"name": "Orion website"})
    await owner.post("/commitments", {"title": "Call Orion"})
    await owner.upload("orion.txt", b"x")
    hits = await owner.get("/search", q="orion")
    assert [hit["type"] for hit in hits] == ["customer", "project", "commitment", "document"]


async def test_health_and_headers(http):
    ready = await http.get("/health/ready")
    assert ready.status_code == 200
    assert ready.json()["database"]
    live = await http.get("/health", headers={"X-Request-Id": "abcdefgh-1234"})
    assert live.headers["x-request-id"] == "abcdefgh-1234"
    assert live.headers["x-frame-options"] == "DENY"


async def test_unknown_id_and_error_format(owner):
    response = await owner.call("GET", f"/customers/{uuid.uuid4()}")
    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["request_id"] == response.headers["x-request-id"]
