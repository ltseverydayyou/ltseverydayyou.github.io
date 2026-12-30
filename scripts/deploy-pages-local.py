import argparse
import hashlib
import json
import pathlib
import shutil
import subprocess
import tempfile

PROJECTS = {
    "ltseverydayyou": ["public/"],
    "rdd": ["src/", "api/"],
    "ltseverydayyou.github.io": ["index.html", "site.css", "site-motion.js", ".nojekyll", "ServiceResolver.luau", "UIprotector.luau", "game_checker.luau", "stuffs.luau", ".well-known/", "images/", "SFX/", "scripts/", "tools/", "radio/"],
    "NA-docs": ["index.html", ".nojekyll"],
    "Nameless-Admin": None,
    "uuuuuuu": None,
    "NA-Plugins": None,
    "endless-doors": None,
    "FNB-playerrrr": None,
    "Open-Cheating-Network": ["Client/"],
    "roblox-mcp-bridge": ["package.json", "connector.luau", "agent-runtime.luau", "src/shared/connector-snippet.mjs", "android-manager/artwork/roblox-mcp-icon-source.png"],
    "userscripts": ["*.user.js", "*.meta.js", "*.md"],
    "WindowsCompressor": ["Imgs/maxwell.png"],
    "blockads-android": ["fastlane/metadata/android/en-US/images/"],
    "Vyperia-Engine": ["gitVersion.txt"],
}

PUBLISH_PREFIXES = {"ltseverydayyou": "public/", "rdd": "src/"}


def tracked(repo):
    res = subprocess.run(["git", "-C", str(repo), "ls-files", "-z"], capture_output=True, check=True)
    return [x.decode("utf-8") for x in res.stdout.split(b"\0") if x]


def prepare(root, work, names):
    staging = work / "staging"
    report_file = work / "exports.json"
    report = json.loads(report_file.read_text(encoding="utf-8")) if report_file.exists() else {}
    for name in names:
        repo = root / name
        if not (repo / ".git").exists():
            expected = f"https://github.com/ltseverydayyou/{name}".casefold()
            for candidate in root.iterdir():
                if not (candidate / ".git").exists():
                    continue
                url = subprocess.run(["git", "-C", str(candidate), "remote", "get-url", "origin"],
                                     capture_output=True, text=True).stdout.strip().removesuffix(".git")
                if url.casefold() == expected:
                    repo = candidate
                    break
        dest = staging / name
        if dest.exists():
            shutil.rmtree(dest)
        dest.mkdir(parents=True)
        specs = PROJECTS[name]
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


def deploy(staging, names):
    for name in names:
        url = f"https://github.com/ltseverydayyou/{name}.git"
        with tempfile.TemporaryDirectory(prefix="github-pages-") as tmp:
            subprocess.run(["git", "-c", "core.autocrlf=false", "clone", "--depth", "1",
                            "--branch", "gh-pages", "--single-branch", url, tmp], check=True)
            dest = pathlib.Path(tmp)
            for src in (staging / name).rglob("*"):
                if not src.is_file():
                    continue
                target = dest / src.relative_to(staging / name)
                if not target.resolve().is_relative_to(dest.resolve()) or target.is_symlink():
                    raise RuntimeError("Unsafe deployment path")
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, target)
            (dest / ".nojekyll").touch()
            def git(*args):
                subprocess.run(["git", "-c", "core.autocrlf=false", *args], cwd=tmp, check=True)
            git("add", "--all")
            result = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=tmp)
            if result.returncode == 1:
                git("commit", "-m", "Publish " + name + " on GitHub Pages")
                git("push", "origin", "HEAD:gh-pages")
            else:
                result.check_returncode()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=pathlib.Path, default=pathlib.Path(__file__).resolve().parents[2])
    parser.add_argument("--work", type=pathlib.Path)
    parser.add_argument("--runner", type=pathlib.Path)
    parser.add_argument("--projects", nargs="+", choices=PROJECTS)
    parser.add_argument("--prepare-only", action="store_true")
    args = parser.parse_args()
    work = args.work or pathlib.Path(tempfile.mkdtemp(prefix="github-pages-local-"))
    work.mkdir(parents=True, exist_ok=True)
    names = args.projects or list(PROJECTS)
    staging = prepare(args.root, work, names)
    if not args.prepare_only:
        deploy(staging, names)


if __name__ == "__main__":
    main()
