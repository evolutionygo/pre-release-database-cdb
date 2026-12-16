#!/usr/bin/env python3
"""Register uploaded objects and invalidate changed content through CDN Manager."""
import json
import os
import sys
import urllib.request

tasks = []
for path in sys.argv[1:]:
    field = "pathPrefix" if path.endswith("/") else "path"
    tasks.append({"resource": "cdntx", field: "/ygopro-super-pre/" + path, "mode": "Full"})
if not tasks:
    raise SystemExit("Missing upload path")

job = ":".join(os.environ[name] for name in ("CI_PROJECT_ID", "CI_PIPELINE_ID", "CI_JOB_NAME"))
request = urllib.request.Request(
    "https://cdn-manager.moenext.com/api/purge",
    data=json.dumps({"tasks": tasks}).encode(),
    headers={"Content-Type": "application/json", "Idempotency-Key": job,
             "Authorization": "Bearer " + os.environ["CDN_MANAGER_KEY"]},
)
with urllib.request.urlopen(request, timeout=60) as response:
    result = json.load(response)["data"]["result"]
print("CDN batch", result["id"], result["status"])
if result["status"] in ("Failed", "Partial"):
    raise SystemExit(1)
