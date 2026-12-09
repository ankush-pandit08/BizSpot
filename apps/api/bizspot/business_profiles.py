"""Local matches for common businesses when AI profile extraction is unavailable."""

import re

from .models import BusinessProfile

# Explicit business terms with a direct equivalent in OpenStreetMap.
EXAMPLES = (
    (
        r"bicycle (?:repair|shop)|cycle (?:repair|shop)",
        "Bicycle shop and repair",
        "shop",
        "bicycle",
        ["campus", "retail", "office"],
    ),
    (r"bakery|bakeries|bake shop", "Bakery", "shop", "bakery", ["market", "office", "school"]),
    (
        r"barber(?: shop)?|hairdresser|hair salon",
        "Hair salon",
        "shop",
        "hairdresser",
        ["market", "retail"],
    ),
    (
        r"gym|fitness cent(?:er|re)|fitness studio",
        "Gym",
        "leisure",
        "fitness_centre",
        ["retail", "office", "campus"],
    ),
    (r"optician|optical shop|eyewear store", "Optician", "shop", "optician", ["health", "retail"]),
    (r"tailor(?:ing)?(?: shop)?", "Tailor", "craft", "tailor", ["market", "retail"]),
    (
        r"clothing (?:shop|store)|apparel (?:shop|store)",
        "Clothing shop",
        "shop",
        "clothes",
        ["retail", "market"],
    ),
    (
        r"mobile phone (?:shop|store)|mobile shop",
        "Mobile phone shop",
        "shop",
        "mobile_phone",
        ["retail", "market", "campus"],
    ),
    (r"restaurant", "Restaurant", "amenity", "restaurant", ["office", "retail", "campus"]),
)


def local_business_profile(text: str) -> BusinessProfile | None:
    matches = [
        (name, key, value, anchors)
        for pattern, name, key, value, anchors in EXAMPLES
        if re.search(r"\b(?:" + pattern + r")\b", text, re.IGNORECASE)
    ]
    if len(matches) != 1:
        return None
    name, key, value, anchors = matches[0]
    return BusinessProfile.model_validate(
        {
            "name": name,
            "competitor_tags": [{"key": key, "value": value}],
            "customer_places": anchors,
        }
    )
