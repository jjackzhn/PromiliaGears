#!/usr/bin/env python3
"""Compare the promilia.wiki data package with the dataset shipped by this repo.

The wiki publishes a small manifest at /content/v2/manifest.json.  Its
`source.packageVersion` is the game data package the wiki was generated from;
`public/data/dataset.json` records the same package as the suffix of
`meta.sourceVersion` (for example ``CN_PC_1.0.0.30_3217420``).

The script is intentionally dependency-free so the daily GitHub Actions job can
run it without installing the frontend toolchain.
"""
from __future__ import annotations

import argparse
import json
import re
import ssl
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
DATASET = ROOT / "public" / "data" / "dataset.json"
MANIFEST_URL = "https://promilia.wiki/content/v2/manifest.json"
DEFAULT_ISSUE_DIR = ROOT / ".data-update"


def fetch_json(url: str, attempts: int = 4) -> dict:
    # Let OpenSSL verify the Let's Encrypt chain normally.  On Windows, Python
    # 3.12 can pick an expired cross-signed ISRG Root X2 copy from the system
    # store; CI runs on a current Ubuntu CA bundle.  Set SSL_CERT_FILE to a
    # current bundle if a local Windows run hits that stale-store issue.
    context = ssl.create_default_context()
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "PromiliaGears data-version check "
                    "(https://github.com/jjackzhn/PromiliaGears)"
                },
            )
            with urllib.request.urlopen(
                request,
                context=context,
                timeout=30,
            ) as response:
                return json.loads(response.read().decode("utf-8"))
        except Exception as error:  # network flake / 5xx / bad JSON
            last = error
            time.sleep(1 + attempt * 2)
    raise RuntimeError(f"failed to fetch {url}: {last}")


def package_from_text(value: object) -> int | None:
    """Extract the trailing numeric package id from a version value."""
    if isinstance(value, int):
        return value
    if not isinstance(value, str):
        return None
    matches = re.findall(r"(?<!\d)(\d{4,})(?!\d)", value)
    return int(matches[-1]) if matches else None


def read_dataset(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    meta = data.get("meta") or {}
    source_version = meta.get("sourceVersion")
    package = package_from_text(meta.get("sourcePackageVersion") or source_version)
    return {
        "sourceVersion": source_version,
        "package": package,
        "datasetVersion": meta.get("version"),
        "fetchedAt": meta.get("fetchedAt"),
    }


def read_manifest(payload: dict) -> dict:
    source = payload.get("source") or {}
    package = package_from_text(source.get("packageVersion") or payload.get("sourceVersion"))
    return {
        "sourceVersion": payload.get("sourceVersion"),
        "package": package,
        "clientVersion": source.get("clientVersion"),
        "displayLabel": source.get("displayLabel"),
        "generatedAt": payload.get("generatedAt"),
        "region": source.get("region"),
    }


def clean_title(title: str) -> str:
    return " ".join(title.split())[:240]


def build_issue(
    dataset: dict,
    wiki: dict,
    manifest_url: str,
) -> tuple[str, str]:
    current = dataset.get("sourceVersion") or "未知"
    latest = wiki.get("sourceVersion") or "未知"
    current_pkg = dataset.get("package")
    latest_pkg = wiki.get("package")
    title = clean_title(
        f"[data-update] promilia.wiki 数据包 {latest_pkg} 已发布（当前 {current_pkg}）"
    )
    checked_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    body = f"""# promilia.wiki 数据包更新

每日数据版本检查发现 promilia.wiki 已发布比本项目数据库更新的游戏数据包。

| 项目 | 版本 |
| --- | --- |
| 本项目数据库 | `{current}`（资源 `{current_pkg}`） |
| promilia.wiki | `{latest}`（资源 `{latest_pkg}`） |
| wiki 数据生成时间 | `{wiki.get("generatedAt") or "未知"}` |
| 检查时间 | {checked_at} |

数据来源：<{manifest_url}>

## 需要处理

1. 删除旧的 `_research/` 缓存（`tools/fetch_data.py` 会复用非空文件），重新抓取：
   ```bash
   rm -rf _research
   python tools/fetch_data.py
   ```
   Windows PowerShell：`Remove-Item _research -Recurse -Force`。
2. 重新生成数据集：
   ```bash
   python tools/build_dataset.py
   ```
3. 把 `tools/build_dataset.py` 中的 `meta.sourceVersion` 更新为新的版本号
   （通常等于 manifest 的 `sourceVersion` 去掉末尾 `_NATIVE_CHS`），并确认
   `public/data/dataset.json` 的 `meta.sourceVersion` 尾号与 `{latest_pkg}` 一致。
4. 跑测试和构建：
   ```bash
   pnpm test
   pnpm build
   ```
5. 提交并确认 GitHub Pages 部署成功。

> 这个 issue 由 `.github/workflows/data-version.yml` 自动创建/更新；数据更新完成后关闭即可。
"""
    return title, body


def write_github_output(path: Path, values: dict[str, object]) -> None:
    with path.open("a", encoding="utf-8") as handle:
        for key, value in values.items():
            if value is None:
                value = ""
            text = str(value).replace("\r", " ").replace("\n", " ")
            handle.write(f"{key}={text}\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DATASET)
    parser.add_argument("--manifest", default=MANIFEST_URL, help="URL or local JSON file")
    parser.add_argument("--github-output", type=Path, help="append step outputs to this file")
    parser.add_argument("--issue-dir", type=Path, default=DEFAULT_ISSUE_DIR)
    parser.add_argument("--json", action="store_true", help="print a machine-readable summary")
    args = parser.parse_args()

    if not args.dataset.exists():
        print(f"dataset not found: {args.dataset}", file=sys.stderr)
        return 2
    try:
        dataset = read_dataset(args.dataset)
        if args.manifest.startswith(("http://", "https://")):
            payload = fetch_json(args.manifest)
        else:
            payload = json.loads(Path(args.manifest).read_text(encoding="utf-8-sig"))
        wiki = read_manifest(payload)
    except Exception as error:
        print(f"version check failed: {error}", file=sys.stderr)
        return 2

    if dataset["package"] is None:
        print(
            f"cannot parse a package id from dataset meta.sourceVersion: "
            f"{dataset['sourceVersion']!r}",
            file=sys.stderr,
        )
        return 2
    if wiki["package"] is None:
        print(
            f"cannot parse a package id from wiki manifest: "
            f"{wiki['sourceVersion']!r}",
            file=sys.stderr,
        )
        return 2

    status = "newer" if wiki["package"] > dataset["package"] else "current"
    title, body = build_issue(dataset, wiki, args.manifest)

    if args.issue_dir:
        args.issue_dir.mkdir(parents=True, exist_ok=True)
        (args.issue_dir / "title.txt").write_text(title + "\n", encoding="utf-8")
        (args.issue_dir / "issue.md").write_text(body, encoding="utf-8")

    summary = {
        "status": status,
        "currentVersion": dataset["sourceVersion"],
        "currentPackage": dataset["package"],
        "wikiVersion": wiki["sourceVersion"],
        "wikiPackage": wiki["package"],
        "wikiGeneratedAt": wiki["generatedAt"],
        "issueTitle": title,
    }
    if args.github_output:
        write_github_output(
            args.github_output,
            {
                "status": status,
                "current_version": dataset["sourceVersion"],
                "current_package": dataset["package"],
                "wiki_version": wiki["sourceVersion"],
                "wiki_package": wiki["package"],
                "wiki_generated_at": wiki["generatedAt"],
                "issue_title": title,
            },
        )
    if args.json:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    else:
        print(f"current: {dataset['sourceVersion']} (package {dataset['package']})")
        print(f"wiki:    {wiki['sourceVersion']} (package {wiki['package']})")
        print(f"status:  {status}")
        if status == "newer":
            print(f"issue:   {args.issue_dir / 'issue.md'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())


