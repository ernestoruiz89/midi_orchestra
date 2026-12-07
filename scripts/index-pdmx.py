"""Import the three pinned PDMX v9 archives into a local, seekable MIDI library."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tarfile
import tempfile
import urllib.request
from collections import Counter

RECORD = "15571083"
FILES = {
    "PDMX.csv": "30392ccf38bb63ce70e7afae70f9c88c",
    "metadata.tar.gz": "5bc79445090dd2fe5e96cffa77a3461c",
    "mid.tar.gz": "d920a21b2fcd99a56d9c381b39debbb2",
}
LICENSES = {"publicdomain": "Public Domain", "cc-zero": "CC0-1.0"}
MAX_BYTES = 10 * 1024 * 1024


def verify(path, checksum):
    digest = hashlib.md5()
    with path.open("rb") as src:
        for chunk in iter(lambda: src.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != checksum:
        raise ValueError(f"Bad Zenodo checksum for {path}")


def prepare(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, checksum in FILES.items():
        path = folder / name
        if path.exists():
            verify(path, checksum)
            continue
        print("Downloading", name, flush=True)
        url = f"https://zenodo.org/api/records/{RECORD}/files/{name}/content"
        temp = path.with_suffix(path.suffix + ".part")
        with urllib.request.urlopen(url, timeout=120) as response, temp.open("wb") as dst:
            shutil.copyfileobj(response, dst)
        verify(temp, checksum)
        temp.replace(path)


def clean(value):
    if value.strip().lower() in {"na", "n/a", "none", "unknown", "null"}:
        return ""
    return " ".join(value.split())[:240]


def candidates(folder, stats):
    rows = {}
    with (folder / "PDMX.csv").open(encoding="utf8", newline="") as src:
        for row in csv.DictReader(src):
            stats["records"] += 1
            if (row["license"] not in LICENSES or row["license_conflict"] != "False"
                    or row["subset:no_license_conflict"] != "True" or row["subset:all_valid"] != "True"):
                continue
            stats["valid_license"] += 1
            if row["subset:deduplicated"] != "True":
                continue
            stats["deduplicated"] += 1
            # Prefer the arrangement title. The work name alone can hide the
            # movement (e.g. Lacrimosa) or even be a placeholder such as "misc".
            title = clean(row["title"]) or clean(row["song_name"])
            if (not title or row["has_paywall"] != "False" or row["is_draft"] != "False"
                    or int(row["n_notes"]) < 1 or float(row["song_length.seconds"]) <= 0):
                continue
            artist = clean(row["artist_name"])
            composer = clean(row["composer_name"])
            if not artist or artist.lower().split()[0] == "misc":
                artist = composer or artist
            if artist.lower() == "misc":
                artist = ""
            if artist:
                name = re.escape(artist)
                title = re.sub(rf"^{name}\s+[-–—]\s+|\s+(?:(?:by|[-–—])\s+)?{name}$", "",
                               title, flags=re.IGNORECASE).strip() or title
            rows[row["metadata"].removeprefix("./")] = (
                row["mid"].removeprefix("./"), title, artist, LICENSES[row["license"]], int(row["n_views"]))
    return rows


def members(archive, selected):
    # Read only expected members. Never extract archive-supplied paths to disk.
    with tarfile.open(archive, "r|gz") as tar:
        for member in tar:
            item = selected.pop(member.name.removeprefix("./"), None)
            if item is not None and member.isfile() and 0 < member.size <= MAX_BYTES:
                yield item, tar.extractfile(member).read()
    if selected:
        raise ValueError(f"{len(selected)} missing files in {archive}")


def scores(folder, rows):
    selected = {}
    for (path, title, artist, license_name, views), raw in members(folder / "metadata.tar.gz", rows):
        score = json.loads(raw)["score"]
        if not score["isPublic"] or score["isBlocked"] or not score["isDownloadable"]:
            continue
        score_id, owner = int(score["id"]), int(score["user"]["id"])
        if score_id > 0 and owner > 0:
            selected[path] = dict(id=score_id, owner=owner, title=title, artist=artist,
                                  license=license_name, views=views)
    return selected


def valid_midi(data):
    if len(data) < 22 or data[:8] != b"MThd\x00\x00\x00\x06":
        return False
    tracks = int.from_bytes(data[10:12], "big")
    if not tracks or data[8:10] not in (b"\0\0", b"\0\1") or data[12:14] == b"\0\0":
        return False
    pos = 14
    for _ in range(tracks):
        if data[pos:pos + 4] != b"MTrk":
            return False
        pos += 8 + int.from_bytes(data[pos + 4:pos + 8], "big")
        if pos > len(data):
            return False
    # Even with running status the first audible note needs a Note On status,
    # pitch and positive velocity. The separate verifier decodes all events.
    return pos == len(data) and bool(re.search(rb"[\x90-\x9f][\x00-\x7f][\x01-\x7f]", data))


def build(folder, output):
    stats = Counter()
    selected = scores(folder, candidates(folder, stats))
    stats["public_scores"] = len(selected)
    print(dict(stats), flush=True)
    output.mkdir(parents=True, exist_ok=True)
    # Publish the manifest last. A running proxy can still read its previous pack.
    with tempfile.TemporaryDirectory(dir=output) as staging:
        temp = Path(staging) / "tracks.bin"
        digest = hashlib.sha256()
        unique = {}
        with temp.open("wb") as dst:
            for song, data in members(folder / "mid.tar.gz", selected):
                if not valid_midi(data):
                    stats["invalid_midi"] += 1
                    continue
                key = hashlib.sha256(data).hexdigest()
                if key in unique:
                    stats["identical_midi"] += 1
                    continue
                song.update(offset=dst.tell(), size=len(data), sha256=key)
                unique[key] = song
                dst.write(data)
                digest.update(data)
        if len(unique) < 70000:
            raise ValueError("Incomplete PDMX index")
        songs = sorted(unique.values(), key=lambda row: (-row["views"], row["id"]))
        for song in songs:
            del song["views"]
        stats["tracks"] = len(songs)
        pack = digest.hexdigest() + ".bin"
        manifest = dict(record=RECORD, pack=pack, bytes=temp.stat().st_size, stats=stats, songs=songs)
        index = Path(staging) / "index.json"
        index.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
        temp.replace(output / pack)
        index.replace(output / "index.json")
    print(dict(stats), pack, manifest["bytes"], flush=True)


if __name__ == "__main__":
    home = Path.home() / ".midi-orchestra"
    library = Path(os.environ.get("MIDI_LIBRARY_DIR", home / "library"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=home / "cache" / "pdmx" / RECORD)
    parser.add_argument("--output", type=Path, default=Path(os.environ.get("PDMX_DIR", library.parent / "pdmx")))
    args = parser.parse_args()
    prepare(args.input)
    build(args.input, args.output)
