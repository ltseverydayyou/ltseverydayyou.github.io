import argparse
import hashlib
import json
import pathlib
import shutil
import subprocess
import tempfile
import time
import uuid

PROJECTS = {
    "ltseverydayyou": (87649413, ["public/"]),
    "rdd": (87649403, ["src/", "api/"]),
    "ltseverydayyou.gitlab.io": (87649078, ["index.html", "site.css", "site-motion.js", ".nojekyll", "ServiceResolver.luau", "UIprotector.luau", "game_checker.luau", "stuffs.luau", ".well-known/", "images/", "SFX/", "scripts/", "tools/"]),
    "NA-docs": (87649400, ["index.html", ".nojekyll"]),
    "Nameless-Admin": (87648986, None),
    "uuuuuuu": (87648995, None),
    "NA-Plugins": (87649090, None),
    "endless-doors": (87649105, None),
    "FNB-playerrrr": (87648943, None),
    "Open-Cheating-Network": (87648978, ["Client/"]),
    "roblox-mcp-bridge": (87649006, ["package.json", "connector.luau", "agent-runtime.luau", "src/shared/connector-snippet.mjs", "android-manager/artwork/roblox-mcp-icon-source.png"]),
    "userscripts": (87649405, ["*.user.js", "*.meta.js", "*.md"]),
    "WindowsCompressor": (87649088, ["Imgs/maxwell.png"]),
    "blockads-android": (87649496, ["fastlane/metadata/android/en-US/images/"]),
    "Vyperia-Engine": (87649444, ["gitVersion.txt"]),
}

PUBLISH_PREFIXES = {"ltseverydayyou": "public/", "rdd": "src/"}


def api(endpoint, method="GET", body=None):
    cmd = ["glab", "api", endpoint, "-X", method]
    if body is not None:
        cmd.extend(["--input", "-", "-H", "Content-Type: application/json"])
    res = subprocess.run(cmd, input=json.dumps(body) if body is not None else None, capture_output=True, text=True, encoding="utf-8", timeout=90)
    if res.returncode:
        raise RuntimeError(endpoint + ": " + res.stderr.strip())
    data = json.loads(res.stdout) if res.stdout.strip() else None
    if isinstance(data, dict) and "error" in data:
        raise RuntimeError(endpoint + ": " + str(data["error"]))
    return data


def tracked(repo):
    res = subprocess.run(["git", "-C", str(repo), "ls-files", "-z"], capture_output=True, check=True)
    return [x.decode("utf-8") for x in res.stdout.split(b"\0") if x]


def prepare(root, work, names):
    staging = work / "staging"
    report_file = work / "exports.json"
    report = json.loads(report_file.read_text(encoding="utf-8")) if report_file.exists() else {}
    for name in names:
        repo = root / name
        dest = staging / name
        if dest.exists():
            shutil.rmtree(dest)
        dest.mkdir(parents=True)
        specs = PROJECTS[name][1]
        paths = []
        for rel in tracked(repo):
            parts = pathlib.PurePosixPath(rel).parts
            if any(p.startswith(".") for p in parts) and parts[0] not in (".well-known", ".nojekyll"):
                continue
            if parts[0] in ("tests", "docs") and specs is None:
                continue
            if specs is not None and not any(
                rel.startswith(s) if s.endswith("/") else (
                    len(parts) == 1 and pathlib.PurePosixPath(rel).match(s) if "*" in s else rel == s
                ) for s in specs
            ):
                continue
            src = repo / rel
            if src.is_symlink() or not src.is_file():
                continue
            publish_rel = rel.removeprefix(PUBLISH_PREFIXES.get(name, ""))
            target = dest / publish_rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, target)
            paths.append({"path": publish_rel, "bytes": src.stat().st_size, "sha256": hashlib.sha256(src.read_bytes()).hexdigest()})
        if not paths:
            raise RuntimeError("No Pages files selected for " + name)
        if not (dest / "index.html").exists():
            (dest / "index.html").write_text("<!doctype html><meta charset=utf-8><title>" + name + "</title><p>Project files for " + name + ".</p>", encoding="utf-8")
        report[name] = {"files": len(paths), "bytes": sum(p["bytes"] for p in paths), "paths": paths}
        print("Prepared " + name + ": " + str(len(paths)) + " files, " + str(round(report[name]["bytes"] / 1048576, 2)) + " MiB", flush=True)
    (work / "exports.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return staging


def deploy(root, work, staging, names, runner):
    tag = "pages-local-" + uuid.uuid4().hex[:12]
    state = {"runner": None, "pipelines": [], "restore": {}, "assigned": []}
    proc = None
    config = work / "runner.toml"
    logpath = work / "runner.log"

    def checkpoint():
        (work / "deployment-state.json").write_text(json.dumps(state, indent=2), encoding="utf-8")

    try:
        record = api("user/runners", "POST", {
            "runner_type": "project_type", "project_id": PROJECTS["ltseverydayyou.gitlab.io"][0],
            "description": "Temporary local Pages deployment", "tag_list": [tag],
            "run_untagged": False, "locked": False,
        })
        state["runner"] = record["id"]
        checkpoint()
        token = record["token"]
        config.write_text(
            "concurrent = 2\ncheck_interval = 1\n[[runners]]\n"
            'name = "Temporary local Pages deployment"\nurl = "https://gitlab.com"\n'
            "id = " + str(record["id"]) + "\n"
            "token = " + json.dumps(token) + '\nexecutor = "shell"\nshell = "powershell"\n'
            "builds_dir = " + json.dumps(str(work / "builds")) + "\n"
            "cache_dir = " + json.dumps(str(work / "cache")) + "\n",
            encoding="utf-8",
        )
        acl = subprocess.run(["icacls", str(config), "/inheritance:r", "/grant:r", str(pathlib.Path.home().name) + ":(F)", "SYSTEM:(F)"], capture_output=True, text=True)
        if acl.returncode:
            raise RuntimeError("Could not restrict runner configuration permissions")
        for name in names:
            pid = PROJECTS[name][0]
            if pid != PROJECTS["ltseverydayyou.gitlab.io"][0]:
                api("projects/" + str(pid) + "/runners", "POST", {"runner_id": record["id"]})
                state["assigned"].append(pid)
                checkpoint()
        with logpath.open("wb") as log:
            proc = subprocess.Popen([str(runner), "run", "--config", str(config), "--working-directory", str(work)], stdout=log, stderr=subprocess.STDOUT)
        print("Started temporary local runner " + str(record["id"]), flush=True)
        for name in names:
            pid = PROJECTS[name][0]
            project = api("projects/" + str(pid))
            if project["path"] != name:
                raise RuntimeError("Project ID does not match " + name)
            if project["visibility"] != "public":
                raise RuntimeError("Refusing to publish non-public repository: " + name)
            state["restore"][name] = {
                "ci_config_path": project.get("ci_config_path") or "",
                "shared_runners_enabled": project["shared_runners_enabled"],
            }
            checkpoint()
            api("projects/" + str(pid), "PUT", {
                "ci_config_path": ".gitlab/pages-local.yml",
                "shared_runners_enabled": False,
            })
            try:
                pipe = api("projects/" + str(pid) + "/pipeline", "POST", {
                    "ref": project["default_branch"],
                    "variables": [
                        {"key": "LOCAL_PAGES", "value": "1"},
                        {"key": "PAGES_RUNNER_TAG", "value": tag},
                        {"key": "PAGES_SOURCE", "value": str(staging / name)},
                    ],
                })
                state["pipelines"].append({"project": name, "id": pipe["id"], "status": pipe["status"]})
                checkpoint()
                print("Queued " + name + ": " + pipe["web_url"], flush=True)
            finally:
                api("projects/" + str(pid), "PUT", {"ci_config_path": state["restore"][name]["ci_config_path"]})
        deadline = time.monotonic() + 1800
        while True:
            done = True
            for row in state["pipelines"]:
                if row["status"] == "success":
                    continue
                pid = PROJECTS[row["project"]][0]
                result = api("projects/" + str(pid) + "/pipelines/" + str(row["id"]))
                status = result["status"]
                if status != row["status"]:
                    print(row["project"] + ": " + status, flush=True)
                row["status"] = status
                checkpoint()
                if status in ("failed", "canceled", "skipped"):
                    jobs = api("projects/" + str(pid) + "/pipelines/" + str(row["id"]) + "/jobs")
                    details = [{"id": j["id"], "name": j["name"], "status": j["status"], "failure_reason": j.get("failure_reason")} for j in jobs]
                    raise RuntimeError(row["project"] + ": " + json.dumps(details))
                if status != "success":
                    done = False
                else:
                    api("projects/" + str(pid), "PUT", {"pages_access_level": "enabled"})
                    api("projects/" + str(pid) + "/pages", "PATCH", {"pages_unique_domain_enabled": False, "pages_https_only": True})
                    print("Published https://ltseverydayyou.gitlab.io/" + ("" if row["project"] == "ltseverydayyou.gitlab.io" else row["project"] + "/"), flush=True)
            if done:
                break
            if time.monotonic() > deadline:
                raise TimeoutError("Local Pages deployment timed out")
            if proc.poll() is not None:
                raise RuntimeError("Local runner exited; inspect " + str(logpath))
            time.sleep(3)
    finally:
        for row in state["pipelines"]:
            if row["status"] not in ("success", "failed", "canceled", "skipped"):
                try:
                    api("projects/" + str(PROJECTS[row["project"]][0]) + "/pipelines/" + str(row["id"]) + "/cancel", "POST")
                except Exception as err:
                    print("Cleanup: " + str(err), flush=True)
        if proc and proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=30)
        for name, old in list(state["restore"].items()):
            try:
                api("projects/" + str(PROJECTS[name][0]), "PUT", old)
                del state["restore"][name]
                checkpoint()
            except Exception as err:
                print("Restore required for " + name + ": " + str(err), flush=True)
        if state["runner"]:
            for pid in list(state["assigned"]):
                try:
                    api("projects/" + str(pid) + "/runners/" + str(state["runner"]), "DELETE")
                    state["assigned"].remove(pid)
                    checkpoint()
                except Exception as err:
                    print("Runner association cleanup: " + str(err), flush=True)
            try:
                api("runners/" + str(state["runner"]), "DELETE")
                state["runner"] = None
                checkpoint()
            except Exception as err:
                print("Runner cleanup: " + str(err), flush=True)
        if config.exists() and state["runner"] is None:
            config.unlink()
        system_id = work / ".runner_system_id"
        if system_id.exists() and state["runner"] is None:
            system_id.unlink()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=pathlib.Path, default=pathlib.Path(__file__).resolve().parents[2])
    parser.add_argument("--work", type=pathlib.Path)
    parser.add_argument("--runner", type=pathlib.Path)
    parser.add_argument("--projects", nargs="+", choices=PROJECTS)
    parser.add_argument("--prepare-only", action="store_true")
    args = parser.parse_args()
    if not args.prepare_only and not args.runner:
        parser.error("--runner is required to deploy")
    work = args.work or pathlib.Path(tempfile.mkdtemp(prefix="gitlab-pages-local-"))
    work.mkdir(parents=True, exist_ok=True)
    names = args.projects or list(PROJECTS)
    staging = prepare(args.root, work, names)
    if not args.prepare_only:
        deploy(args.root, work, staging, names, args.runner.resolve())


if __name__ == "__main__":
    main()
