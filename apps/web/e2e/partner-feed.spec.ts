import { expect, test } from "@playwright/test";

test("imports an authorized partner batch and records dated verification", async ({
  page,
}) => {
  const id = "b".repeat(32);
  const today = new Date().toISOString().slice(0, 10);
  const updated = today + "T00:00:00Z";
  const externalId = "unit-pune-12";
  const listing = {
    address: "Unit 12, Synthetic test lane, Pune",
    postal_code: "411005",
    latitude: 18.5204,
    longitude: 73.8567,
    monthly_rent_inr: 24000,
    size_sqft: 450,
    availability: "available",
    source_url: "https://broker.example.com/unit-12",
    authorized: true,
  };
  const feed = {
    source_name: "Authorized Test Broker",
    attribution_url: "https://broker.example.com/",
    external_id: externalId,
    source_updated_at: updated,
    enabled: true,
  };
  const entry = {
    id,
    ...listing,
    status: "pending",
    submitted_at: updated,
    reviewed_at: null,
    deposit_inr: null,
  };
  let imported = false;
  let verified = false;
  let saves = 0;
  await page.route("**/api/v1/staff/session", (route) =>
    route.fulfill({ json: { enabled: true, username: "reviewer" } }),
  );
  await page.route("**/api/v1/staff/property-sources", (route) =>
    route.fulfill({
      json: [{ source_key: "test-broker", source_name: feed.source_name }],
    }),
  );
  await page.route("**/api/v1/staff/properties?*", (route) =>
    route.fulfill({ json: imported && !verified ? [entry] : [] }),
  );
  await page.route("**/api/v1/staff/property-feeds/import", (route) => {
    const request = route.request().postDataJSON();
    expect(request).toEqual({
      source_key: "test-broker",
      listings: [
        { ...listing, external_id: externalId, source_updated_at: updated },
      ],
    });
    imported = true;
    return route.fulfill({
      json: {
        source_key: "test-broker",
        rows: [{ external_id: externalId, outcome: "created", listing_id: id }],
      },
    });
  });
  await page.route("**/api/v1/staff/properties/" + id, (route) =>
    route.fulfill({ json: { listing: entry, feed, reviews: [] } }),
  );
  await page.route("**/api/v1/staff/properties/" + id + "/review", (route) => {
    saves++;
    const body = route.request().postDataJSON();
    expect(body.field_check).toEqual({
      checked_on: today,
      asking_rent_inr: 24000,
      method: "site_visit",
    });
    expect(body.availability).toBe("available");
    verified = true;
    return route.fulfill({
      json: {
        listing: { ...entry, status: "verified", reviewed_at: updated },
        feed,
        reviews: [
          {
            action: "verify",
            reviewer: "reviewer",
            reviewed_at: updated,
            note: "Visited the unit and checked the asking rent.",
            checked_on: today,
            checked_rent_inr: 24000,
            method: "site_visit",
            checked_availability: "available",
          },
        ],
      },
    });
  });
  await page.goto("/staff", { waitUntil: "domcontentloaded" });
  await page.getByText("Import partner listings", { exact: true }).click();
  await page
    .getByLabel("Partner source", { exact: true })
    .selectOption("test-broker");
  const file = page.getByLabel("Partner batch file");
  await file.setInputFiles({
    name: "malformed.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await page.getByRole("button", { name: "Import for review" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "JSON array" }),
  ).toContainText("JSON array of 1 to 10 listings");
  await file.setInputFiles({
    name: "units.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify([
        { ...listing, external_id: externalId, source_updated_at: updated },
      ]),
    ),
  });
  await page.getByRole("button", { name: "Import for review" }).click();
  await expect(
    page.getByText(/unit-pune-12.*Submitted for review/),
  ).toBeVisible();
  await page.getByRole("button", { name: new RegExp(listing.address) }).click();
  await expect(
    page.getByRole("link", { name: feed.source_name }),
  ).toHaveAttribute("href", feed.attribution_url);
  await page
    .getByLabel("Review note")
    .fill("Visited the unit and checked the asking rent.");
  await page.getByRole("button", { name: "Save decision" }).click();
  expect(saves).toBe(0);
  await page.getByLabel("Field check date", { exact: true }).fill(today);
  await page
    .getByLabel("Field check method", { exact: true })
    .selectOption("site_visit");
  await page.getByLabel("Confirmed asking rent").fill("24000");
  await page
    .getByLabel("Confirmed availability", { exact: true })
    .selectOption("available");
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText(/Review saved.*Verified/)).toBeVisible();
  await expect(page.getByText(/Site visit.*24,000/)).toBeVisible();
  expect(saves).toBe(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
