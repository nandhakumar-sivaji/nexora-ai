"""Fill a new organization with invented demo data, through the running API.

    .venv\\Scripts\\python.exe scripts\\seed_demo.py

Every name, company and address is made up. Each run creates a new organization and
prints a sign-in with a random password.
"""

import argparse
import json
import secrets
import urllib.request
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

CUSTOMERS = [
    ("Blue Harbor Logistics", "active", "Logistics"),
    ("Cedar & Pine Interiors", "active", "Retail"),
    ("Brightline Dental", "active", "Healthcare"),
    ("Fernway Schools", "lead", "Education"),
    ("Oak Street Bakery", "lead", "Food"),
    ("Summit Trail Tours", "inactive", "Travel"),
]
# name, customer, status, deadline in days
PROJECTS = [
    ("Shipment tracking portal", 0, "in_progress", 12),
    ("Online store relaunch", 1, "in_progress", -3),
    ("Appointment reminders", 2, "planning", 40),
    ("Warehouse handheld app", 0, "on_hold", 75),
    ("Brand photography", 1, "completed", -20),
]
# title, project, priority, status, due in days
COMMITMENTS = [
    ("Send the revised delivery schedule", 0, "urgent", "in_progress", -2),
    ("Confirm the tracking data format", 0, "high", "pending", 1),
    ("Share access to the staging site", 0, "medium", "completed", -6),
    ("Fix the checkout address form", 1, "high", "in_progress", 0),
    ("Import the autumn product list", 1, "medium", "completed", -8),
    ("Review the new product photos", 1, "low", "pending", 6),
    ("Agree on reminder wording", 2, "medium", "pending", 9),
    ("Send three handheld device options", 3, "low", "pending", 21),
    ("Deliver the final photo set", 4, "medium", "completed", -21),
]
BRIEF = b"""# Shipment tracking portal

Customers can see where a shipment is without calling support.

- The first release covers road freight only.
- Blue Harbor sends a data sample before the build starts.
"""


class Client:
    def __init__(self, base: str) -> None:
        self.base = base
        self.headers: dict[str, str] = {}

    def send(self, method: str, path: str, body: Any = None) -> Any:
        data = None if body is None else json.dumps(body).encode()
        return self._open(method, path, data, "application/json")

    def upload(self, filename: str, content: bytes, fields: dict[str, str]) -> Any:
        boundary = secrets.token_hex(16)
        parts = [
            f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'
            for key, value in fields.items()
        ]
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; '
            f'filename="{filename}"\r\nContent-Type: text/markdown\r\n\r\n'
        )
        body = "".join(parts).encode() + content + f"\r\n--{boundary}--\r\n".encode()
        return self._open("POST", "/documents", body, f"multipart/form-data; boundary={boundary}")

    def _open(self, method: str, path: str, data: bytes | None, content_type: str) -> Any:
        request = urllib.request.Request(  # noqa: S310
            f"{self.base}/api/v1{path}",
            data=data,
            method=method,
            headers={"Content-Type": content_type, **self.headers},
        )
        with urllib.request.urlopen(request, timeout=30) as response:  # noqa: S310
            content = response.read()
        return json.loads(content) if content else None

    def register(self, name: str, email: str, password: str, organization: str | None) -> str:
        body = {"full_name": name, "email": email, "password": password, "timezone": "UTC"}
        if organization:
            body["organization_name"] = organization
        result = self.send("POST", "/auth/register", body)
        self.headers["Authorization"] = f"Bearer {result['access_token']}"
        return str(result["user"]["id"])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", default="http://127.0.0.1:8000")
    base = parser.parse_args().api.rstrip("/")
    if urlsplit(base).hostname not in {"127.0.0.1", "localhost"}:
        parser.error("Demo data is only for an API on this computer.")

    run = secrets.token_hex(3)
    password = secrets.token_urlsafe(12)
    email = f"asha-{run}@example.com"
    owner = Client(base)
    people = [owner.register("Asha Rao", email, password, "Nexora Demo Studio")]
    org_id = owner.send("GET", "/auth/me")["memberships"][0]["organization"]["id"]
    owner.headers["X-Organization-Id"] = org_id
    for name, role in (("Ravi Menon", "manager"), ("Mina Cole", "member")):
        address = f"{name.split()[0].lower()}-{run}@example.com"
        invited = owner.send("POST", "/invitations", {"email": address, "role": role})
        guest = Client(base)
        people.append(guest.register(name, address, password, None))
        token = urlsplit(invited["invite_url"]).fragment.removeprefix("token=")
        guest.send("POST", "/invitations/accept", {"token": token})

    today = datetime.now(UTC).date()

    def day(offset: int) -> str:
        return (today + timedelta(days=offset)).isoformat()

    customers = [
        owner.send(
            "POST",
            "/customers",
            {
                "name": name,
                "status": status,
                "industry": industry,
                "assigned_user_id": people[index % 3],
            },
        )["id"]
        for index, (name, status, industry) in enumerate(CUSTOMERS)
    ]
    projects = [
        owner.send(
            "POST",
            "/projects",
            {
                "name": name,
                "customer_id": customers[customer],
                "status": status,
                "start_date": day(deadline - 60),
                "deadline": day(deadline),
                "member_ids": people[: 2 + index % 2],
            },
        )["id"]
        for index, (name, customer, status, deadline) in enumerate(PROJECTS)
    ]
    for index, (title, project, priority, status, due) in enumerate(COMMITMENTS):
        owner.send(
            "POST",
            "/commitments",
            {
                "title": title,
                "project_id": projects[project],
                "customer_id": customers[PROJECTS[project][1]],
                "priority": priority,
                "status": status,
                "due_date": day(due),
                "assigned_user_id": people[index % 3],
            },
        )
    owner.upload(
        "tracking-portal-brief.md",
        BRIEF,
        {
            "title": "Tracking portal brief",
            "project_id": projects[0],
            "customer_id": customers[0],
        },
    )
    print(json.dumps({"email": email, "password": password, "project_id": projects[0]}))


if __name__ == "__main__":
    main()
