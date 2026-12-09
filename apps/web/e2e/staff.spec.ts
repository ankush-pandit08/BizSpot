import { expect, test } from "@playwright/test";

test("signs in, reviews a submission with private evidence, and signs out", async ({
  page,
}) => {
  const id = "b".repeat(32);
  const address = "Unit 12, Test Market, Pune";
  const submitted = "2026-12-07T03:00:00Z";
  const reviewed = "2026-12-07T04:00:00Z";
  let signedIn = false;
  let verified = false;
  const queueEntry = {
    id,
    address,
    postal_code: "411005",
    availability: "available",
    submitted_at: submitted,
    reviewed_at: null,
  };
  const details = () => ({
    listing: {
      ...queueEntry,
      longitude: 73.8567,
      latitude: 18.5204,
      monthly_rent_inr: 24000,
      deposit_inr: 48000,
      size_sqft: 450,
      source_url: "https://example.com/test-evidence",
      photo_url: null,
      contact: null,
      share_contact: false,
      verification_note: "Private note for the operator.",
      status: verified ? "verified" : "pending",
      reviewed_at: verified ? reviewed : null,
    },
    reviews: verified
      ? [
          {
            action: "verify",
            note: "Unit and asking rent checked.",
            reviewer: "reviewer",
            reviewed_at: reviewed,
          },
        ]
      : [],
  });

  await page.route("**/api/v1/staff/session", (route) => {
    const method = route.request().method();
    if (method === "POST") {
      expect(route.request().postDataJSON()).toEqual({
        username: "reviewer",
        password: "Test-only password",
      });
      signedIn = true;
    }
    if (method === "DELETE") signedIn = false;
    return route.fulfill({
      json: { enabled: true, username: signedIn ? "reviewer" : null },
    });
  });
  await page.route("**/api/v1/staff/properties?*", (route) => {
    expect(signedIn).toBe(true);
    return route.fulfill({ json: verified ? [] : [queueEntry] });
  });
  await page.route("**/api/v1/staff/properties/" + id, (route) => {
    expect(signedIn).toBe(true);
    return route.fulfill({ json: details() });
  });
  await page.route("**/api/v1/staff/properties/" + id + "/review", (route) => {
    expect(signedIn).toBe(true);
    expect(route.request().postDataJSON()).toMatchObject({
      action: "verify",
      note: "Unit and asking rent checked.",
      expected_status: "pending",
      expected_reviewed_at: null,
      availability: "available",
    });
    verified = true;
    return route.fulfill({ json: details() });
  });

  await page.goto("/staff", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Property review" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review queue" })).toHaveCount(
    0,
  );
  await page.getByLabel("Staff username").fill("reviewer");
  await page.getByLabel("Password", { exact: true }).fill("Test-only password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const entry = page.getByRole("button", { name: new RegExp(address) });
  await entry.click();
  await expect(page.getByText("Private note for the operator.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Listing evidence" }),
  ).toHaveAttribute("href", "https://example.com/test-evidence");
  await page.getByLabel("Review note").fill("Unit and asking rent checked.");
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText(/Review saved.*Verified/)).toBeVisible();
  await expect(page.getByText("Verify · reviewer")).toBeVisible();
  await expect(entry).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Private note for the operator.")).toHaveCount(0);
});
