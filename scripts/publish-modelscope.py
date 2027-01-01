"""Publish Hiyori signed APK releases, app/latest.json, or N4/N3/N2 Packfile v2 audio packs to ModelScope.

Reads MODELSCOPE_TOKEN and MODELSCOPE_DATASET from environment variables or .env.local
(never commit .env.local or hardcode tokens in git).

Usage:
  uv run --with modelscope scripts/publish-modelscope.py publish-app \\
    --apk dist/hiyori-v0.6.3.apk --version-name 0.6.3 --version-code 16 \\
    --notes "支持魔搭应用内自动更新" --notes "新增 N4/N3/N2 云端语音包下载"

  uv run --with modelscope scripts/publish-modelscope.py publish-pack \\
    --level n4 --dir .cache/hiyori-out/n4 --jobs .cache/colab-jobs/hiyori-n4-jobs.json

  uv run --with modelscope scripts/publish-modelscope.py upload \\
    --local .cache/app-latest.json --remote app/latest.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATASET = "sheriby/Hiyori_Voice_DataSet"
STAGE_ROOT = ROOT / ".cache" / "modelscope-stage"
PATCH_ID_RE = re.compile(r"^p(\d+)$")
CLIP_KEY_RE = re.compile(
    r"^assets/voices/[0-9]{1,3}/(?:demo|sample|[wdg][0-9]+|[lkpsg][0-9]+-[0-9]+)\.mp3$"
)
LEVEL_META = {
    "n4": {
        "stage": 1,
        "label": "N4 完整语音包",
        "description": "夏日日常与星川学园祭 · 12 课全角色配音与词库",
    },
    "n3": {
        "stage": 2,
        "label": "N3 完整语音包",
        "description": "晚秋读书周与冬日喫茶店 · 12 课全角色配音与词库",
    },
    "n2": {
        "stage": 3,
        "label": "N2 完整语音包",
        "description": "春日书市与学年收官 · 15 课全角色配音与词库",
    },
}


def load_env_local() -> None:
    env_path = ROOT / ".env.local"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def build_public_url(dataset_id: str, remote_path: str) -> str:
    clean = remote_path.lstrip("/")
    return f"https://modelscope.cn/datasets/{dataset_id}/resolve/master/{clean}"


def fetch_json_url(url: str) -> dict[str, Any] | None:
    req = urllib.request.Request(
        url,
        headers={"Cache-Control": "no-cache", "User-Agent": "Hiyori-Publisher"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            if resp.status == 200:
                data = json.loads(resp.read().decode("utf-8"))
                return data if isinstance(data, dict) else None
    except (urllib.error.HTTPError, urllib.error.URLError, json.JSONDecodeError, OSError):
        return None
    return None


def fetch_remote_catalog(dataset_id: str) -> dict[str, Any]:
    data = fetch_json_url(build_public_url(dataset_id, "audio/catalog.json"))
    if data and isinstance(data.get("packs"), list):
        return data
    return {"schemaVersion": 2, "updatedAt": "", "packs": []}


def next_pack_slot(existing_packs: dict[str, Any]) -> tuple[str, str]:
    if not existing_packs:
        return "base", "base.pack"
    max_n = 0
    for k in existing_packs.keys():
        m = PATCH_ID_RE.match(str(k))
        if m:
            max_n = max(max_n, int(m.group(1)))
    nxt = max_n + 1
    return f"p{nxt:03d}", f"patch-{nxt:03d}.pack"


def login_api(token: str):
    from modelscope.hub.api import HubApi

    api = HubApi()
    api.login(token)
    return api


def upload_file_to_dataset(
    dataset_id: str, token: str, local_path: Path, remote_path: str, message: str
) -> None:
    api = login_api(token)
    clean_remote = remote_path.lstrip("/")
    print(f"Uploading {local_path} -> {dataset_id}:{clean_remote} ...", flush=True)
    api.upload_file(
        path_or_fileobj=str(local_path),
        path_in_repo=clean_remote,
        repo_id=dataset_id,
        repo_type="dataset",
        commit_message=message,
    )
    print(f"Uploaded OK: {build_public_url(dataset_id, clean_remote)}", flush=True)


def upload_folder_with_retry(
    dataset_id: str,
    token: str,
    folder_path: Path,
    path_in_repo: str,
    message: str,
    max_retries: int = 8,
) -> None:
    api = login_api(token)
    for attempt in range(1, max_retries + 1):
        try:
            api.upload_folder(
                repo_id=dataset_id,
                folder_path=str(folder_path),
                path_in_repo=path_in_repo,
                commit_message=message,
                repo_type="dataset",
            )
            return
        except Exception as e:
            msg = str(e)
            m = re.search(r"after\s+(\d+)\s+seconds", msg, re.IGNORECASE)
            if ("429" in msg or "frequency limit" in msg.lower() or m) and attempt < max_retries:
                wait_s = int(m.group(1)) + 8 if m else 60 * attempt
                print(
                    f"Rate limit 429; waiting {wait_s}s before retry ({attempt}/{max_retries})...",
                    flush=True,
                )
                time.sleep(wait_s)
                continue
            raise


def collect_local_clips(mp3_root: Path) -> list[tuple[str, Path]]:
    found: list[tuple[str, Path]] = []
    search_root = mp3_root / "assets" / "voices"
    if search_root.is_dir():
        for p in sorted(search_root.rglob("*.mp3")):
            if not p.is_file():
                continue
            rel = p.relative_to(mp3_root).as_posix()
            if CLIP_KEY_RE.match(rel):
                found.append((rel, p))
        return found
    for p in sorted(mp3_root.rglob("*.mp3")):
        if not p.is_file():
            continue
        rel = f"assets/voices/{p.parent.name}/{p.name}"
        if CLIP_KEY_RE.match(rel):
            found.append((rel, p))
    return found


def main() -> None:
    load_env_local()
    parser = argparse.ArgumentParser(description="Publish Hiyori assets to ModelScope Dataset.")
    parser.add_argument(
        "--dataset",
        default=os.environ.get("MODELSCOPE_DATASET", DEFAULT_DATASET),
        help=f"Target ModelScope dataset ID (default: {DEFAULT_DATASET})",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_up = sub.add_parser("upload", help="Upload a single file to the dataset")
    p_up.add_argument("--local", required=True)
    p_up.add_argument("--remote", required=True)
    p_up.add_argument("--message", default="")

    p_app = sub.add_parser("publish-app", help="Upload signed APK and update app/latest.json")
    p_app.add_argument("--apk", required=True)
    p_app.add_argument("--version-name", required=True)
    p_app.add_argument("--version-code", required=True, type=int)
    p_app.add_argument("--notes", action="append", default=[])
    p_app.add_argument("--dry-run", action="store_true")

    p_pack = sub.add_parser("publish-pack", help="Build Packfile v2 from local MP3s and upload")
    p_pack.add_argument("--level", required=True, choices=["n4", "n3", "n2"])
    p_pack.add_argument("--dir", required=True, help="Directory containing assets/voices/<actor>/*.mp3")
    p_pack.add_argument("--jobs", default="", help="Optional jobs JSON from export-colab-jobs.cjs")
    p_pack.add_argument("--dry-run", action="store_true")

    args = parser.parse_args()
    token = os.environ.get("MODELSCOPE_TOKEN", "").strip()
    dataset_id = args.dataset.strip()

    if args.cmd == "upload":
        local_path = Path(args.local).resolve()
        if not local_path.exists():
            raise SystemExit(f"Local file not found: {local_path}")
        if not token:
            raise SystemExit("Missing MODELSCOPE_TOKEN in env or .env.local")
        upload_file_to_dataset(dataset_id, token, local_path, args.remote, args.message or f"upload {args.remote}")
        return

    if args.cmd == "publish-app":
        apk_path = Path(args.apk).resolve()
        if not apk_path.exists():
            raise SystemExit(f"APK file not found: {apk_path}")
        if args.version_code <= 0:
            raise SystemExit("version-code must be positive")
        ver = args.version_name.strip().lstrip("v")
        is_pre = bool(re.search(r"(?:^|[-._+\d])(alpha|beta|rc|canary|dev|pre)(?:[-._+]?\d*)?$", ver, re.I))
        remote_apk = f"app/hiyori-v{ver}.apk"
        remote_manifest = "app/beta.json" if is_pre else "app/latest.json"
        manifest = {
            "schemaVersion": 1,
            "versionCode": args.version_code,
            "versionName": ver,
            "channel": "beta" if is_pre else "stable",
            "prerelease": is_pre,
            "apkUrl": build_public_url(dataset_id, remote_apk),
            "sha256": sha256_file(apk_path),
            "sizeBytes": apk_path.stat().st_size,
            "notes": [n.strip() for n in args.notes if n.strip()],
            "publishedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        print(json.dumps(manifest, ensure_ascii=False, indent=2), flush=True)
        if args.dry_run:
            return
        if not token:
            raise SystemExit("Missing MODELSCOPE_TOKEN in env or .env.local")
        upload_file_to_dataset(dataset_id, token, apk_path, remote_apk, f"release v{ver} APK")
        with tempfile.TemporaryDirectory() as tmpdir:
            mf = Path(tmpdir) / Path(remote_manifest).name
            mf.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            upload_file_to_dataset(dataset_id, token, mf, remote_manifest, f"update {remote_manifest} to v{ver}")
        return

    if args.cmd == "publish-pack":
        level = args.level.lower()
        mp3_root = Path(args.dir).resolve()
        if not mp3_root.is_dir():
            raise SystemExit(f"MP3 directory not found: {mp3_root}")
        clips = collect_local_clips(mp3_root)
        if not clips:
            raise SystemExit(f"No valid MP3 clips found under {mp3_root}")

        expected_hashes: dict[str, str] = {}
        if args.jobs:
            jp = Path(args.jobs).resolve()
            if jp.is_file():
                jdata = json.loads(jp.read_text(encoding="utf-8"))
                for item in jdata.get("jobs", []):
                    if isinstance(item, dict) and item.get("clipKey") and item.get("contentHash"):
                        expected_hashes[item["clipKey"]] = str(item["contentHash"])

        catalog = fetch_remote_catalog(dataset_id)
        entry = next((p for p in catalog.get("packs", []) if str(p.get("id", "")).lower() == level), None)
        idx_obj = fetch_json_url(entry["indexUrl"]) if (entry and entry.get("indexUrl")) else None
        if not isinstance(idx_obj, dict):
            idx_obj = {
                "schemaVersion": 2,
                "packId": level,
                "indexVersion": 0,
                "updatedAt": "",
                "packs": {},
                "clips": {},
            }
        existing_clips = idx_obj.setdefault("clips", {})
        existing_packs = idx_obj.setdefault("packs", {})

        to_pack: list[tuple[str, Path, str]] = []
        for ck, fp in clips:
            h = expected_hashes.get(ck) or sha256_file(fp)[:8]
            old = existing_clips.get(ck)
            if old is None or len(old) < 4 or old[3] != h:
                to_pack.append((ck, fp, h))

        if not to_pack:
            print(f"[{level.upper()}] Nothing to update ({len(existing_clips)} clips already up-to-date).")
            return

        bundle_dir = STAGE_ROOT / level
        if bundle_dir.exists():
            shutil.rmtree(bundle_dir)
        pack_id, pack_fname = next_pack_slot(existing_packs)
        pack_dir = bundle_dir / "packs2" / level
        pack_dir.mkdir(parents=True, exist_ok=True)
        pack_path = pack_dir / pack_fname
        offset = 0
        with pack_path.open("wb") as pf:
            for ck, fp, h in to_pack:
                data = fp.read_bytes()
                pf.write(data)
                existing_clips[ck] = [pack_id, offset, len(data), h]
                offset += len(data)

        existing_packs[pack_id] = {
            "url": build_public_url(dataset_id, f"audio/packs2/{level}/{pack_fname}"),
            "sizeBytes": offset,
        }
        idx_obj["schemaVersion"] = 2
        idx_obj["packId"] = level
        idx_obj["indexVersion"] = int(idx_obj.get("indexVersion") or 0) + 1
        idx_obj["updatedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        (pack_dir / "index.json").write_text(
            json.dumps(idx_obj, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        by_id = {str(p.get("id", "")).lower(): p for p in catalog.get("packs", []) if isinstance(p, dict)}
        meta = LEVEL_META[level]
        total_bytes = sum(int(p.get("sizeBytes") or 0) for p in existing_packs.values())
        by_id[level] = {
            "id": level,
            "stage": meta["stage"],
            "label": meta["label"],
            "description": meta["description"],
            "indexUrl": build_public_url(dataset_id, f"audio/packs2/{level}/index.json"),
            "indexVersion": idx_obj["indexVersion"],
            "clipCount": len(existing_clips),
            "totalBytes": total_bytes,
        }
        ordered = [by_id[k] for k in ("n4", "n3", "n2") if k in by_id]
        cat_out = {
            "schemaVersion": 2,
            "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "packs": ordered,
        }
        (bundle_dir / "catalog.json").write_text(
            json.dumps(cat_out, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(json.dumps(cat_out, ensure_ascii=False, indent=2), flush=True)
        print(
            f"Staged {level.upper()} {pack_fname}: {len(to_pack)} clips, {offset/1048576:.2f} MB (total {len(existing_clips)} clips)"
        )
        if args.dry_run:
            return
        if not token:
            raise SystemExit("Missing MODELSCOPE_TOKEN in env or .env.local")
        upload_folder_with_retry(
            dataset_id,
            token,
            bundle_dir,
            "audio",
            f"publish {level} {pack_fname} (v{idx_obj['indexVersion']}, {len(existing_clips)} clips)",
        )
        print(f"Uploaded OK -> {dataset_id}:audio/packs2/{level}/{pack_fname}")


if __name__ == "__main__":
    main()
