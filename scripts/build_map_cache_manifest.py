#!/usr/bin/env python3
"""Build a versioned catalogue of public map assets from the deployed Git tree."""
import json, re, subprocess, sys
from pathlib import Path

def eligible(path):
    if path in ("course.geojson", "zone-draft.json"):
        return True
    folder, _, name = path.partition("/")
    return (
        folder == "orthophoto" and (name.endswith(".webp") or name.endswith("metadata.json"))
        or folder in ("terrain", "terrain-mosjo", "terrain-mosjo-crop") and name in ("metadata.json", "heights.bin", "context.json", "context.bin")
        or folder in ("assets", "guides", "models") and name.lower().endswith((".webp", ".png", ".jpg", ".jpeg", ".glb", ".gltf", ".bin", ".ktx2"))
    )

def build(entries, index):
    version = re.search(r"cdn\.jsdelivr\.net/npm/cesium@([0-9]+\.[0-9]+\.[0-9]+)/Build/Cesium/", index)
    return {"schema": 1, "cesium": version.group(1) if version else None,
            "assets": {p[5:]: [sha, size] for p, sha, size in sorted(entries) if p.startswith("dist/") and eligible(p[5:])}}

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    if len(sys.argv) > 1:
        tree = json.loads(Path(sys.argv[1]).read_text())
        if tree.get("truncated"):
            raise ValueError("Incomplete tree")
        entries = [(x["path"], x["sha"], x["size"]) for x in tree["tree"] if x["type"] == "blob"]
    else:
        raw = subprocess.check_output(["git", "ls-tree", "-r", "-l", "-z", "HEAD", "dist"], cwd=root)
        entries = []
        for line in raw.split(b"\0"):
            if not line:
                continue
            meta, path = line.decode().split("\t", 1)
            _, kind, sha, size = meta.split()
            if kind == "blob":
                entries.append((path, sha, int(size)))
    result = build(entries, (root / "dist/index.html").read_text())
    output = root / "dist/map-cache-manifest.json"
    output.write_text(json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"Map cache: {len(result['assets'])} assets, {sum(x[1] for x in result['assets'].values())/1e6:.1f} MB")
