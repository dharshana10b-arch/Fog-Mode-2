"""Build a compact gzipped railway network index from datameet/railways (CC0).

Reads:
  data/railways_src/stations.json
  data/railways_src/trains.json
  data/railways_src/schedules.json

Writes:
  data/rail_index.json.gz

Output format:
  {
    "stations": {code: [name, lat, lon]},
    "trains": {
      number: [name, type, [[stationCode, arrivalMin, departureMin, dayOffset], ...]]
    },
    "by_station": {code: [[trainNumber, stopIndex], ...]}
  }
"""

from __future__ import annotations

import gzip
import json
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = REPO_ROOT / "data" / "railways_src"
OUT_PATH = REPO_ROOT / "data" / "rail_index.json.gz"


def parse_minutes(value: Any) -> Optional[int]:
    """Parse 'HH:MM:SS' or 'HH:MM' into minutes since midnight, else None."""
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw or raw.lower() == "none":
        return None
    parts = raw.split(":")
    if len(parts) < 2:
        return None
    try:
        hours = int(parts[0])
        minutes = int(parts[1])
    except ValueError:
        return None
    if not (0 <= hours <= 23 and 0 <= minutes <= 59):
        return None
    return hours * 60 + minutes


def build_index(src_dir: Path = SRC_DIR, out_path: Path = OUT_PATH) -> Tuple[int, int, int, int]:
    """Build and write the gzipped index. Returns (stations, trains, stops, gz_bytes)."""
    stations_raw = json.loads((src_dir / "stations.json").read_text(encoding="utf-8"))
    trains_raw = json.loads((src_dir / "trains.json").read_text(encoding="utf-8"))
    schedules_raw = json.loads((src_dir / "schedules.json").read_text(encoding="utf-8"))

    # 1. Stations: {code: [name, lat, lon]}
    stations: Dict[str, List[Any]] = {}
    for feat in stations_raw.get("features", []):
        props = feat.get("properties") or {}
        code = str(props.get("code") or "").strip().upper()
        if not code:
            continue
        name = str(props.get("name") or code).strip()
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") if geom.get("type") == "Point" else None
        lat: Optional[float] = None
        lon: Optional[float] = None
        if isinstance(coords, list) and len(coords) >= 2:
            try:
                lon = round(float(coords[0]), 5)
                lat = round(float(coords[1]), 5)
            except (TypeError, ValueError):
                lat = None
                lon = None
        stations[code] = [name, lat, lon]

    # 2. Train metadata lookup: {number: (name, type)}
    train_meta: Dict[str, Tuple[str, str]] = {}
    for feat in trains_raw.get("features", []):
        props = feat.get("properties") or {}
        number = str(props.get("number") or "").strip()
        if not number:
            continue
        name = str(props.get("name") or number).strip()
        ttype = str(props.get("type") or "").strip()
        train_meta[number] = (name, ttype)

    # 3. Group schedule rows by train_number, ordered by dataset row id
    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for row in schedules_raw:
        number = str(row.get("train_number") or "").strip()
        station_code = str(row.get("station_code") or "").strip().upper()
        if not number or not station_code:
            continue
        grouped[number].append(row)
        # Ensure station exists even if missing from stations.json
        if station_code not in stations:
            st_name = str(row.get("station_name") or station_code).strip().title()
            stations[station_code] = [st_name, None, None]

    trains: Dict[str, List[Any]] = {}
    by_station: Dict[str, List[List[Any]]] = defaultdict(list)
    total_stops = 0

    for number, rows in grouped.items():
        rows.sort(key=lambda r: (r.get("id") if isinstance(r.get("id"), int) else 0))

        meta = train_meta.get(number)
        if meta is not None:
            name, ttype = meta
        else:
            name = str(rows[0].get("train_name") or number).strip()
            ttype = ""

        stops: List[List[Any]] = []
        last_day_offset = 0
        last_time_min: Optional[int] = None

        for row in rows:
            st_code = str(row.get("station_code") or "").strip().upper()
            arr_min = parse_minutes(row.get("arrival"))
            dep_min = parse_minutes(row.get("departure"))
            raw_day = row.get("day")
            if isinstance(raw_day, int) and raw_day >= 1:
                day_offset = raw_day - 1
            else:
                ref_time = arr_min if arr_min is not None else dep_min
                if ref_time is not None and last_time_min is not None and ref_time < last_time_min:
                    day_offset = last_day_offset + 1
                else:
                    day_offset = last_day_offset

            if day_offset < last_day_offset:
                day_offset = last_day_offset

            ref_time = dep_min if dep_min is not None else arr_min
            if ref_time is not None:
                last_time_min = ref_time
            last_day_offset = day_offset

            stop_idx = len(stops)
            stops.append([st_code, arr_min, dep_min, day_offset])
            by_station[st_code].append([number, stop_idx])

        if len(stops) >= 2:
            trains[number] = [name, ttype, stops]
            total_stops += len(stops)
        else:
            # Remove orphaned single-stop reference from by_station
            for st_code, _arr, _dep, _day in stops:
                if by_station[st_code] and by_station[st_code][-1][0] == number:
                    by_station[st_code].pop()

    payload = {
        "stations": stations,
        "trains": trains,
        "by_station": dict(by_station),
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    raw_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    with gzip.open(out_path, "wb", compresslevel=9) as fh:
        fh.write(raw_bytes)

    gz_bytes = out_path.stat().st_size
    return len(stations), len(trains), total_stops, gz_bytes


def main() -> None:
    n_stations, n_trains, n_stops, gz_bytes = build_index()
    print(
        f"Built {OUT_PATH}: {n_stations} stations, {n_trains} trains, "
        f"{n_stops} stops, {gz_bytes:,} bytes ({gz_bytes / (1024 * 1024):.2f} MB)"
    )


if __name__ == "__main__":
    main()
