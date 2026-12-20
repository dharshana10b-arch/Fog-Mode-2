"""Query engine for the compact CC0 Indian Railways network index.

Loads ``data/rail_index.json.gz`` lazily once per process using
:func:`app.data_paths.resolve_data_dir`. All reservation statuses are strictly
``"UNKNOWN"`` because the CC0 dataset contains timetables only, not seat data.
"""

from __future__ import annotations

import gzip
import json
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.data_paths import resolve_data_dir

MIN_TRANSFER_MINUTES = 20
HUB_COUNT = 40
UNKNOWN_SEAT_NOTE = "Seat availability not available; check before boarding."

_lock = threading.Lock()
_cached_index: Optional["_RailIndex"] = None


def parse_clock_minutes(value: str) -> Optional[int]:
    """Parse 'HH:MM', 'HH:MM:SS', or ISO-8601 datetime string into minutes since midnight."""
    raw = (value or "").strip()
    if not raw:
        return None
    # Support ISO timestamps like 2026-12-18T11:15:00Z
    if "T" in raw:
        try:
            dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            return dt.hour * 60 + dt.minute
        except ValueError:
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


def format_clock(total_minutes: int) -> str:
    """Format minutes (may exceed 1440) as 'HH:MM'."""
    wrapped = total_minutes % 1440
    return f"{wrapped // 60:02d}:{wrapped % 60:02d}"


class _RailIndex:
    """In-memory representation of ``rail_index.json.gz``."""

    def __init__(self, data: Dict[str, Any]) -> None:
        self.stations: Dict[str, List[Any]] = data.get("stations") or {}
        self.trains: Dict[str, List[Any]] = data.get("trains") or {}
        self.by_station: Dict[str, List[List[Any]]] = data.get("by_station") or {}

        # Precompute sorted station list for fast prefix search.
        self._station_codes_sorted: List[str] = sorted(self.stations.keys())
        self._station_names_lower: Dict[str, str] = {
            code: str(meta[0]).lower() for code, meta in self.stations.items()
        }

        # Top N busiest hub stations by number of scheduled train stops.
        hubs = sorted(
            self.by_station.keys(),
            key=lambda code: len(self.by_station[code]),
            reverse=True,
        )[:HUB_COUNT]
        self.hubs: List[str] = hubs
        self.hub_set = set(hubs)

        # Map train_number -> {station_code: stop_idx} is computed lazily per stop?
        # Even faster: we only inspect stop indices from by_station directly.

    def station_name(self, code: str) -> str:
        meta = self.stations.get(code)
        if meta and meta[0]:
            return str(meta[0])
        return code


def load_index(index_path: Optional[Path] = None) -> _RailIndex:
    """Load the index once per process (or from an explicit path without caching)."""
    global _cached_index
    if index_path is not None:
        with gzip.open(index_path, "rb") as fh:
            return _RailIndex(json.loads(fh.read().decode("utf-8")))

    if _cached_index is not None:
        return _cached_index

    with _lock:
        if _cached_index is not None:
            return _cached_index
        path = resolve_data_dir() / "rail_index.json.gz"
        with gzip.open(path, "rb") as fh:
            _cached_index = _RailIndex(json.loads(fh.read().decode("utf-8")))
        return _cached_index


def set_cached_index(index: Optional[_RailIndex]) -> None:
    """Replace or clear the process-wide index (used by tests)."""
    global _cached_index
    with _lock:
        _cached_index = index


def index_stats() -> Dict[str, Any]:
    """Return basic counts for the loaded index."""
    idx = load_index()
    return {
        "stations": len(idx.stations),
        "trains": len(idx.trains),
        "hubs": len(idx.hubs),
    }


def search_stations(q: str, limit: int = 10, index: Optional[_RailIndex] = None) -> List[Dict[str, Any]]:
    """Search stations by code or name prefix (case-insensitive)."""
    idx = index if index is not None else load_index()
    query = (q or "").strip()
    if not query:
        return []
    q_upper = query.upper()
    q_lower = query.lower()
    cap = max(1, min(limit, 50))

    exact: List[str] = []
    code_prefix: List[str] = []
    name_prefix: List[str] = []

    for code in idx._station_codes_sorted:
        if code == q_upper:
            exact.append(code)
        elif code.startswith(q_upper):
            code_prefix.append(code)
        elif idx._station_names_lower[code].startswith(q_lower):
            name_prefix.append(code)

    ordered = (exact + code_prefix + name_prefix)[:cap]
    results: List[Dict[str, Any]] = []
    for code in ordered:
        name, lat, lon = idx.stations[code]
        results.append(
            {
                "code": code,
                "name": name,
                "lat": lat,
                "lon": lon,
            }
        )
    return results


def get_train(number: str, index: Optional[_RailIndex] = None) -> Optional[Dict[str, Any]]:
    """Return full timetable metadata and ordered stops for a train number."""
    idx = index if index is not None else load_index()
    key = (number or "").strip()
    entry = idx.trains.get(key)
    if entry is None:
        return None
    name, ttype, stops = entry
    formatted_stops = []
    for st_code, arr_min, dep_min, day_offset in stops:
        formatted_stops.append(
            {
                "station_code": st_code,
                "station_name": idx.station_name(st_code),
                "arrival": format_clock(arr_min) if arr_min is not None else None,
                "departure": format_clock(dep_min) if dep_min is not None else None,
                "arrival_minutes": arr_min,
                "departure_minutes": dep_min,
                "day_offset": day_offset,
            }
        )
    return {
        "number": key,
        "name": name,
        "type": ttype,
        "stops": formatted_stops,
    }


def _stop_abs_time(stop: List[Any], *, prefer_departure: bool) -> Optional[int]:
    """Return absolute minutes from train day 0 for a stop, or None if unavailable."""
    _code, arr_min, dep_min, day_offset = stop
    clock = dep_min if (prefer_departure and dep_min is not None) else arr_min
    if clock is None:
        clock = dep_min if dep_min is not None else arr_min
    if clock is None:
        return None
    return int(day_offset) * 1440 + int(clock)


def find_alternatives(
    from_station: str,
    to_station: str,
    earliest_departure: str,
    max_results: int = 8,
    min_transfer_minutes: int = MIN_TRANSFER_MINUTES,
    planned_arrival: Optional[str] = None,
    index: Optional[_RailIndex] = None,
) -> List[Dict[str, Any]]:
    """Find direct and 1-change (via top 40 hubs) alternatives sorted by arrival time."""
    idx = index if index is not None else load_index()
    origin = (from_station or "").strip().upper()
    dest = (to_station or "").strip().upper()
    if not origin or not dest or origin == dest:
        return []
    if origin not in idx.by_station or dest not in idx.by_station:
        return []

    earliest_min = parse_clock_minutes(earliest_departure)
    if earliest_min is None:
        return []

    planned_arr_min = parse_clock_minutes(planned_arrival) if planned_arrival else None
    cap = max(1, min(max_results, 30))

    # Map every train stopping at dest -> stop index at dest.
    dest_stops: Dict[str, int] = {}
    for tr_num, stop_idx in idx.by_station[dest]:
        prev = dest_stops.get(tr_num)
        if prev is None or stop_idx > prev:
            dest_stops[tr_num] = stop_idx

    # Candidates: (elapsed_from_earliest, is_transfer, payload)
    candidates: List[Tuple[int, int, Dict[str, Any]]] = []
    seen_keys = set()

    # Keep best arrival per (origin_train, hub) to avoid combinatorial blowup.
    best_leg1_by_hub: Dict[str, Dict[str, Tuple[int, int, Dict[str, Any]]]] = {}

    for tr_num, from_idx in idx.by_station[origin]:
        entry = idx.trains.get(tr_num)
        if entry is None:
            continue
        t_name, t_type, stops = entry
        from_stop = stops[from_idx]
        dep_clock = from_stop[2] if from_stop[2] is not None else from_stop[1]
        if dep_clock is None:
            continue
        from_abs_dep = int(from_stop[3]) * 1440 + int(dep_clock)
        wait_from = (int(dep_clock) - earliest_min) % 1440

        # Direct train check
        dest_idx = dest_stops.get(tr_num)
        if dest_idx is not None and dest_idx > from_idx:
            to_stop = stops[dest_idx]
            to_abs_arr = _stop_abs_time(to_stop, prefer_departure=False)
            if to_abs_arr is not None and to_abs_arr > from_abs_dep:
                travel = to_abs_arr - from_abs_dep
                elapsed = wait_from + travel
                abs_arr = earliest_min + elapsed
                key = (tr_num,)
                if key not in seen_keys:
                    seen_keys.add(key)
                    candidates.append(
                        (
                            elapsed,
                            0,
                            _build_option(
                                idx=idx,
                                legs=[
                                    {
                                        "train_number": tr_num,
                                        "train_name": t_name,
                                        "train_type": t_type,
                                        "from_station": origin,
                                        "to_station": dest,
                                        "departure": format_clock(earliest_min + wait_from),
                                        "arrival": format_clock(abs_arr),
                                        "departure_day_offset": (earliest_min + wait_from) // 1440,
                                        "arrival_day_offset": abs_arr // 1440,
                                        "duration_minutes": travel,
                                    }
                                ],
                                transfer_station=None,
                                transfer_minutes=0,
                                total_duration_minutes=travel,
                                elapsed_from_earliest=elapsed,
                                abs_arr=abs_arr,
                                planned_arr_min=planned_arr_min,
                            ),
                        )
                    )

        # Record leg 1 candidates to any of the top 40 hub stations after origin.
        for stop_pos in range(from_idx + 1, len(stops)):
            st_code = stops[stop_pos][0]
            if st_code not in idx.hub_set or st_code == origin or st_code == dest:
                continue
            hub_abs_arr = _stop_abs_time(stops[stop_pos], prefer_departure=False)
            if hub_abs_arr is None or hub_abs_arr <= from_abs_dep:
                continue
            travel_1 = hub_abs_arr - from_abs_dep
            elapsed_1 = wait_from + travel_1
            hub_bucket = best_leg1_by_hub.setdefault(st_code, {})
            prev_best = hub_bucket.get(tr_num)
            if prev_best is None or elapsed_1 < prev_best[0]:
                hub_bucket[tr_num] = (
                    elapsed_1,
                    travel_1,
                    {
                        "train_number": tr_num,
                        "train_name": t_name,
                        "train_type": t_type,
                        "from_station": origin,
                        "to_station": st_code,
                        "departure": format_clock(earliest_min + wait_from),
                        "arrival": format_clock(earliest_min + elapsed_1),
                        "departure_day_offset": (earliest_min + wait_from) // 1440,
                        "arrival_day_offset": (earliest_min + elapsed_1) // 1440,
                        "duration_minutes": travel_1,
                    },
                )

    # Precompute leg 2 options per hub -> dest (sorted by travel duration / departure).
    for hub_code, leg1_map in best_leg1_by_hub.items():
        if hub_code not in idx.by_station:
            continue
        leg2_candidates: List[Tuple[str, str, str, int, int]] = []
        for tr2_num, hub_idx in idx.by_station[hub_code]:
            dest_idx = dest_stops.get(tr2_num)
            if dest_idx is None or dest_idx <= hub_idx:
                continue
            entry2 = idx.trains.get(tr2_num)
            if entry2 is None:
                continue
            t2_name, t2_type, stops2 = entry2
            hub_stop = stops2[hub_idx]
            dep2_clock = hub_stop[2] if hub_stop[2] is not None else hub_stop[1]
            if dep2_clock is None:
                continue
            hub_abs_dep = int(hub_stop[3]) * 1440 + int(dep2_clock)
            dest_abs_arr = _stop_abs_time(stops2[dest_idx], prefer_departure=False)
            if dest_abs_arr is None or dest_abs_arr <= hub_abs_dep:
                continue
            leg2_candidates.append(
                (tr2_num, t2_name, t2_type, int(dep2_clock), dest_abs_arr - hub_abs_dep)
            )
        if not leg2_candidates:
            continue

        # For each leg1 train reaching this hub, pick the earliest-arriving leg2 train.
        for tr1_num, (elapsed_1, travel_1, leg1_dict) in leg1_map.items():
            leg1_abs_arr = earliest_min + elapsed_1
            ready_min = leg1_abs_arr + min_transfer_minutes
            ready_clock = ready_min % 1440

            best_pair: Optional[Tuple[int, Dict[str, Any]]] = None
            for tr2_num, t2_name, t2_type, dep2_clock, travel_2 in leg2_candidates:
                if tr2_num == tr1_num:
                    continue
                wait_after_min = (dep2_clock - ready_clock) % 1440
                transfer_min = min_transfer_minutes + wait_after_min
                total_elapsed = elapsed_1 + transfer_min + travel_2
                if best_pair is None or total_elapsed < best_pair[0]:
                    leg2_abs_dep = leg1_abs_arr + transfer_min
                    abs_arr = leg2_abs_dep + travel_2
                    best_pair = (
                        total_elapsed,
                        {
                            "train_number": tr2_num,
                            "train_name": t2_name,
                            "train_type": t2_type,
                            "from_station": hub_code,
                            "to_station": dest,
                            "departure": format_clock(leg2_abs_dep),
                            "arrival": format_clock(abs_arr),
                            "departure_day_offset": leg2_abs_dep // 1440,
                            "arrival_day_offset": abs_arr // 1440,
                            "duration_minutes": travel_2,
                            "_transfer_min": transfer_min,
                            "_abs_arr": abs_arr,
                        },
                    )
            if best_pair is None:
                continue
            total_elapsed, leg2_raw = best_pair
            key = (tr1_num, leg2_raw["train_number"])
            if key in seen_keys:
                continue
            seen_keys.add(key)
            transfer_min = leg2_raw.pop("_transfer_min")
            abs_arr = leg2_raw.pop("_abs_arr")
            candidates.append(
                (
                    total_elapsed,
                    1,
                    _build_option(
                        idx=idx,
                        legs=[leg1_dict, leg2_raw],
                        transfer_station=hub_code,
                        transfer_minutes=transfer_min,
                        total_duration_minutes=travel_1 + transfer_min + leg2_raw["duration_minutes"],
                        elapsed_from_earliest=total_elapsed,
                        abs_arr=abs_arr,
                        planned_arr_min=planned_arr_min,
                    ),
                )
            )

    candidates.sort(key=lambda item: (item[0], item[1]))
    return [item[2] for item in candidates[:cap]]


def _build_option(
    *,
    idx: _RailIndex,
    legs: List[Dict[str, Any]],
    transfer_station: Optional[str],
    transfer_minutes: int,
    total_duration_minutes: int,
    elapsed_from_earliest: int,
    abs_arr: int,
    planned_arr_min: Optional[int],
) -> Dict[str, Any]:
    for leg in legs:
        leg["from_station_name"] = idx.station_name(leg["from_station"])
        leg["to_station_name"] = idx.station_name(leg["to_station"])

    later_than_planned: Optional[int] = None
    if planned_arr_min is not None:
        # Approximate delta against planned arrival clock on day 0
        delta = abs_arr - planned_arr_min
        later_than_planned = delta

    return {
        "legs": legs,
        "stops_change": transfer_station,
        "stops_change_name": idx.station_name(transfer_station) if transfer_station else None,
        "transfer_minutes": transfer_minutes,
        "total_duration_minutes": total_duration_minutes,
        "elapsed_from_earliest_minutes": elapsed_from_earliest,
        "arrival": format_clock(abs_arr),
        "arrival_day_offset": abs_arr // 1440,
        "later_than_planned_minutes": later_than_planned,
        "reservation_status": "UNKNOWN",
        "note": UNKNOWN_SEAT_NOTE,
    }
