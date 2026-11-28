import math

TRANSIT_HUB_TYPES = {
    "train_station", "subway_station", "bus_station", "transit_station",
    "light_rail_station", "airport",
}


def haversine_km(a_lat: float, a_lng: float, b_lat: float, b_lng: float) -> float:
    """두 좌표 사이 직선거리(km)."""
    r = 6371.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp, dl = p2 - p1, math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def is_hub(types: list[str]) -> bool:
    return bool(TRANSIT_HUB_TYPES.intersection(types))
