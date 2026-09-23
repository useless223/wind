#!/usr/bin/env python3
"""把 Docker 25+ 导出的「OCI 混合布局」tar 重打包成经典 docker 格式。

背景：Docker Desktop 27 的 `docker save` 会把层放进 `blobs/sha256/<hash>`，
并同时写 `index.json`（OCI 索引）。Docker Engine 25+ 能读，但老版本（20.10 / 24.x）
只认经典 `<layerID>/layer.tar` + `manifest.json` 结构。为了让交付包在各类服务器上都
能 `docker load`，这里按经典结构重排：

    输入                              输出
    ─────────────────────────────     ─────────────────────────────
    blobs/sha256/<layer>   (gzip)  →  <diffID>/layer.tar   (解压后的层)
    blobs/sha256/<config>          →  <configDigest>.json  (镜像配置)
    manifest.json (指向 blobs/)    →  manifest.json (指向上面两者)
    index.json / oci-layout        →  (丢弃)
                                      repositories

`<diffID>` = 解压后 layer.tar 的 sha256，与镜像根文件系统 diffID 一致；
Docker 的 load 按 manifest.json 里的路径取文件，所以目录名本身不参与校验。
"""
import gzip
import hashlib
import io
import json
import os
import sys
import tarfile

if len(sys.argv) < 3:
    raise SystemExit(
        '用法: repack-docker-tar.py <源tar> <输出tar>\n'
        '  例: python3 scripts/repack-docker-tar.py /tmp/wc-out.tar /tmp/wc-classic.tar'
    )
SRC, OUT = sys.argv[1], sys.argv[2]
CREATED = '2026-09-23T09:10:30.37933701Z'


def sha256(b):
    return hashlib.sha256(b).hexdigest()


def human(n):
    return f'{n / 1048576:.1f} MB'


src = tarfile.open(SRC, 'r')

# ---- 1. 读原 manifest.json，拿到 config 与层清单 ----
raw_manifest = src.extractfile('manifest.json').read()
manifest_in = json.loads(raw_manifest)
if not isinstance(manifest_in, list) or len(manifest_in) != 1:
    raise SystemExit(f'预期单镜像 manifest，实际 {type(manifest_in)} / {len(manifest_in)} 项')

item = manifest_in[0]
config_path = item['Config']
layer_paths = item['Layers']
tags = item.get('RepoTags') or ['wind-cockpit:1.3-amd64']
print(f'源 manifest：config={config_path}，层数={len(layer_paths)}，标签={tags}')
print(f'源 index.json 存在={"index.json" in src.getnames()}（重打包后丢弃）')

config_bytes = src.extractfile(config_path).read()
config_digest = sha256(config_bytes)

out = tarfile.open(OUT, 'w', format=tarfile.GNU_FORMAT)


def add_bytes(name, data, mode=0o644):
    ti = tarfile.TarInfo(name)
    ti.size = len(data)
    ti.mode = mode
    ti.mtime = 0
    out.addfile(ti, io.BytesIO(data))


# ---- 2. 逐层解压 → <diffID>/layer.tar ----
layer_dirs = []
parent = None
for i, lp in enumerate(layer_paths, 1):
    blob = src.extractfile(lp).read()
    raw = gzip.decompress(blob) if blob[:2] == b'\x1f\x8b' else blob
    diff_id = sha256(raw)
    layer_dirs.append(diff_id)

    # 经典格式的三件套：VERSION / json / layer.tar
    add_bytes(f'{diff_id}/VERSION', b'1.0')
    meta = {
        'id': diff_id,
        'created': CREATED,
        'container_config': {'Cmd': ['']},
    }
    if parent:
        meta['parent'] = parent
    add_bytes(f'{diff_id}/json', json.dumps(meta).encode())
    add_bytes(f'{diff_id}/layer.tar', raw)

    print(f'  层 {i}/{len(layer_paths)}  diffID={diff_id[:16]}…  解压后 {human(len(raw))}')
    parent = diff_id
    del blob, raw

# ---- 3. config / manifest.json / repositories ----
add_bytes(f'{config_digest}.json', config_bytes)

manifest_out = [{
    'Config': f'{config_digest}.json',
    'RepoTags': tags,
    'Layers': [f'{d}/layer.tar' for d in layer_dirs],
}]
add_bytes('manifest.json', json.dumps(manifest_out).encode())

repo, tag = tags[0].split(':', 1)
add_bytes('repositories', json.dumps({repo: {tag: config_digest}}).encode())

out.close()
src.close()

print(f'\n完成：{OUT}（{human(os.path.getsize(OUT))}）')
print(f'config digest = sha256:{config_digest}')
