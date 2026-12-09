import re
from decimal import Decimal

from .locations import location_from_prompt
from .models import Category, Requirements

_CATEGORY_PATTERNS: dict[Category, str] = {
    "cafe": r"\b(café|cafe|coffee shop|coffeehouse)\b",
    "pharmacy": r"\b(pharmacy|chemist|medical store|medicine shop)\b",
    "grocery": r"\b(grocery|grocer|supermarket|kirana)\b",
}
_AMOUNT = re.compile(
    r"(?<![\w.])(?:₹\s*|(?:rs\.?|inr)\s*)?(\d+(?:,\d{2,3})*(?:\.\d+)?)"
    r"\s*(lakh?s?|lacs?|crores?|cr|k|thousand)?\b",
    re.IGNORECASE,
)
_RENT = r"(?:monthly rent(?: budget)?|rent(?: budget)?|lease budget|rent(?:ing)? at)"
_INVESTMENT = r"(?:total investment|investment(?: budget)?|initial capital|startup budget)"


def _amount_near_label(text: str, label: str, maximum: int) -> int | None:
    amount = None
    pattern = re.compile(label + r"\s*(?:is|of|up to|under|at|worth|[:=])?\s*", re.IGNORECASE)
    for match in pattern.finditer(text):
        amount = _AMOUNT.match(text, match.end())
        if amount:
            break
    if not amount:
        for possible in _AMOUNT.finditer(text):
            after = text[possible.end() :]
            currency = bool(possible.group(2)) or bool(
                re.match(r"₹|rs\.?|inr", possible.group().strip(), re.IGNORECASE)
            )
            if currency and re.match(
                r"\s*(?:per month\s+)?(?:for|in|of|as|monthly)\s+" + label + r"\b",
                after,
                re.IGNORECASE,
            ):
                amount = possible
                break
    if not amount:
        return None
    number, unit = amount.groups()
    unit = (unit or "").lower()
    multiplier = (
        10_000_000
        if unit.startswith("cr")
        else 100_000
        if unit.startswith("la")
        else 1_000
        if unit
        else 1
    )
    if len(number) > 16:
        return None
    value = int(Decimal(number.replace(",", "")) * multiplier)
    return value if 0 < value <= maximum else None


def extract_requirements(text: str) -> Requirements:
    categories = [
        category
        for category, pattern in _CATEGORY_PATTERNS.items()
        if re.search(pattern, text, re.IGNORECASE)
    ]
    area = re.search(r"\b(\d{1,6})\s*(?:sq\.?\s*ft\.?|square feet|sqft)\b", text, re.IGNORECASE)
    people = re.search(
        r"\b(?:target customers(?: are| include)?|targeting)\s+([^.!?\n]{1,120})",
        text,
        re.IGNORECASE,
    )
    parking = None
    if re.search(
        r"\b(?:no parking|parking (?:is )?not (?:needed|required))\b", text, re.IGNORECASE
    ):
        parking = False
    elif re.search(
        r"\b(?:with parking|need(?:s|ed)? parking|parking (?:is )?required)\b", text, re.IGNORECASE
    ):
        parking = True
    access = re.search(
        r"\b(wheelchair access(?:ible)?|step-free access|walkability)\b", text, re.IGNORECASE
    )
    place = location_from_prompt(text)
    return Requirements(
        location_id=place.id if place else None,
        city=place.name if place else None,
        category=categories[0] if len(categories) == 1 else None,
        investment_inr=_amount_near_label(text, _INVESTMENT, 1_000_000_000),
        monthly_rent_inr=_amount_near_label(text, _RENT, 10_000_000),
        target_customers=people.group(1).strip(" ,") if people else None,
        property_sqft=int(area.group(1)) or None if area else None,
        parking_required=parking,
        accessibility=access.group(1) if access else None,
    )
