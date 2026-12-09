import asyncio
import re
import time
from collections import OrderedDict
from datetime import date, datetime
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, Field

from .models import Position
from .nearby import distance_metres

PHOTO_URL = "https://api.kartaview.org/2.0/photo/"
PHOTO_RADIUS_M = 500
PHOTO_LIMIT = 12
USER_AGENT = "BizSpot/0.1 (https://github.com/ankush-pandit08/BizSpot)"
CC_BY_SA = "https://creativecommons.org/licenses/by-sa/4.0/"


class StreetPhoto(BaseModel):
    id: str
    coordinates: Position
    captured_on: date | None
    distance_m: int
    image_url: str
    source_url: str
    creator: str | None


class StreetPhotoResult(BaseModel):
    status: Literal["ready", "empty", "unavailable"]
    radius_m: int = PHOTO_RADIUS_M
    license_url: str = CC_BY_SA
    photos: list[StreetPhoto] = Field(default_factory=list)


def _image_url(row: dict) -> str | None:
    for key in ("imageProcUrl", "fileurlProc"):
        value = row.get(key)
        if not isinstance(value, str) or len(value) > 600:
            continue
        try:
            parts = urlsplit(value)
            host = parts.hostname or ""
        except ValueError:
            continue
        if (
            parts.scheme == "https"
            and parts.netloc == host
            and not parts.query
            and not parts.fragment
            and (
                (host == "cdn.kartaview.org" and parts.path.startswith("/pr:"))
                or (
                    re.fullmatch(r"storage[0-9]+\.openstreetcam\.org", host)
                    and parts.path.startswith("/files/photo/")
                    and "/proc/" in parts.path
                )
            )
        ):
            return value
    return None


def _identifier(value: object) -> str | None:
    if isinstance(value, (str, int)) and re.fullmatch(r"[0-9]{1,18}", str(value)):
        return str(value)
    return None


def _parse_photo(row: object, spot: Position) -> StreetPhoto | None:
    if not isinstance(row, dict) or row.get("visibility") != "public":
        return None
    if row.get("status") != "active" or row.get("autoImgProcessingStatus") != "FINISHED":
        return None
    photo_id = _identifier(row.get("id"))
    sequence = _identifier(row.get("sequenceId"))
    frame = _identifier(row.get("sequenceIndex"))
    url = _image_url(row)
    if not photo_id or not sequence or frame is None or not url:
        return None
    try:
        lon, lat = float(row["lng"]), float(row["lat"])
    except (KeyError, TypeError, ValueError, OverflowError):
        return None
    if not -180 <= lon <= 180 or not -90 <= lat <= 90:
        return None
    metres = distance_metres(spot, (lon, lat))
    if metres > PHOTO_RADIUS_M:
        return None
    try:
        captured_on = datetime.fromisoformat(row.get("shotDate", "")).date()
    except (ValueError, TypeError):
        captured_on = None
    user = row.get("user")
    username = user.get("username") if isinstance(user, dict) else None
    return StreetPhoto(
        id=photo_id,
        coordinates=(lon, lat),
        captured_on=captured_on,
        distance_m=round(metres),
        image_url=url,
        source_url=f"https://kartaview.org/details/{sequence}/{frame}",
        creator=username.strip()[:100] if isinstance(username, str) and username.strip() else None,
    )


class StreetPhotoProvider:
    def __init__(self, transport: httpx.AsyncBaseTransport | None = None):
        self.transport = transport
        self.cache: OrderedDict[Position, tuple[float, StreetPhotoResult]] = OrderedDict()
        self.inflight: dict[Position, asyncio.Task[StreetPhotoResult]] = {}

    async def nearby(self, spot: Position) -> StreetPhotoResult:
        cached = self.cache.get(spot)
        if cached and cached[0] > time.monotonic():
            self.cache.move_to_end(spot)
            return cached[1]
        task = self.inflight.get(spot)
        if task is None:
            if len(self.inflight) >= 3:
                return StreetPhotoResult(status="unavailable")
            task = asyncio.create_task(self._load(spot))
            self.inflight[spot] = task
        return await asyncio.shield(task)

    async def _load(self, spot: Position) -> StreetPhotoResult:
        try:
            try:
                async with (
                    asyncio.timeout(10),
                    httpx.AsyncClient(
                        transport=self.transport,
                        timeout=httpx.Timeout(9, connect=4),
                        headers={"User-Agent": USER_AGENT},
                    ) as client,
                ):
                    lon, lat = spot
                    response = await client.get(
                        PHOTO_URL,
                        params={
                            "lat": lat,
                            "lng": lon,
                            "radius": PHOTO_RADIUS_M,
                            "itemsPerPage": 20,
                            "join": "sequence",
                            "orderBy": "distance",
                            "orderDirection": "asc",
                        },
                    )
                    response.raise_for_status()
                    rows = response.json()["result"]["data"]
                    if not isinstance(rows, list):
                        return StreetPhotoResult(status="unavailable")
            except (httpx.HTTPError, TimeoutError, KeyError, TypeError, ValueError):
                return StreetPhotoResult(status="unavailable")

            unique = {}
            for row in rows[:20]:
                photo = _parse_photo(row, spot)
                if photo is not None:
                    unique.setdefault(photo.id, photo)
            photos = sorted(unique.values(), key=lambda photo: (photo.distance_m, photo.id))
            result = StreetPhotoResult(
                status="ready" if photos else "empty", photos=photos[:PHOTO_LIMIT]
            )
            self.cache[spot] = (time.monotonic() + 600, result)
            self.cache.move_to_end(spot)
            if len(self.cache) > 64:
                self.cache.popitem(last=False)
            return result
        finally:
            self.inflight.pop(spot, None)
