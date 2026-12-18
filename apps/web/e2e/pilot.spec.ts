import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { scenarioScore } from "../lib/decision-lab";
import {
  EMPTY_REQUIREMENTS,
  EXAMPLE,
  type Analysis,
  type Area,
  type BusinessProfile,
  type Location,
} from "../lib/pilot";

const testLocation: Location = {
  id: 1268295,
  name: "Kalyan",
  region: "Maharashtra",
  center: [73.13554, 19.2437],
};

async function selectTestLocation(page: Page) {
  await page.route("**/api/v1/locations?*", (route) =>
    route.fulfill({ json: [testLocation] }),
  );
  await page.getByLabel("Search places in India").fill(testLocation.name);
  await page.getByRole("button", { name: "Search locations" }).click();
  await page
    .getByRole("listbox", { name: "Matching places" })
    .getByRole("option", { name: /Kalyan/ })
    .click();
}

test("announces place search results and allows keyboard selection", async ({
  page,
}) => {
  let releaseFirstSearch = () => {};
  const firstSearch = new Promise<void>((resolve) => {
    releaseFirstSearch = resolve;
  });
  await page.route("**/api/v1/locations?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    if (query === "Kal") await firstSearch;
    await route.fulfill({ json: query === "Kal" ? [testLocation] : [] });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByText("Commercial properties", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Saved On-Site Checks", { exact: true }),
  ).toHaveCount(0);
  const sources = page.locator("#evidence-source");
  const sourceLink = sources.getByRole("link", { name: "GeoNames" });
  await expect(sourceLink).toBeHidden();
  await page.getByRole("link", { name: "About the data", exact: true }).click();
  await expect(sourceLink).toBeVisible();

  const search = page.getByRole("combobox", { name: "Search places in India" });
  const option = page.getByRole("option", { name: /Kalyan/ });
  const status = page.locator(".location-picker").getByRole("status");
  await expect(status).toBeAttached();
  await expect(status).toBeEmpty();
  const statusElement = await status.elementHandle();
  const viewport = page.viewportSize();
  const searchRow = await page.locator(".location-search-row").boundingBox();
  if (viewport && viewport.width <= 680) {
    expect(searchRow?.width).toBeGreaterThan(viewport.width - 70);
  }
  try {
    await search.fill("Kal");
    await expect(status).toHaveText("Searching…");
  } finally {
    releaseFirstSearch();
  }
  await expect(option).toBeVisible();
  await expect(status).toHaveText(
    "1 place found. Use the arrow keys to review.",
  );
  await search.press("ArrowDown");
  await expect(option).toHaveAttribute("aria-selected", "true");
  await search.press("Enter");
  const selection = page.locator(".location-selection");
  await expect(selection).toContainText("Selected: Kalyan");
  await expect(search).toHaveValue("");
  await expect(status).toBeEmpty();

  await search.fill("Kal");
  await expect(option).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveAttribute("aria-expanded", "false");
  await expect(status).toBeEmpty();
  await expect(selection).toContainText("Selected: Kalyan");

  await search.fill("No place with this name");
  await expect(status).toHaveText(
    "No places found. Try adding the district or state.",
  );
  await expect(status).toBeVisible();
  expect(await statusElement.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await expect(search).toBeFocused();
  await expect(selection).toContainText("Selected: Kalyan");
});

const first: Area = {
  id: "A1",
  name: "Grid cell A1",
  landmark: "Test College",
  center: [73.137, 19.236],
  boundary: [
    [73.133, 19.233],
    [73.141, 19.233],
    [73.141, 19.239],
    [73.133, 19.239],
    [73.133, 19.233],
  ],
  suitability: 75,
  confidence: "limited",
  coverage: 75,
  competitor_count: 1,
  anchor_count: 1,
  reason: "Synthetic browser test fixture",
  factors: [
    {
      key: "demand",
      label: "Customer anchors",
      value: 0.65,
      weight: 0.45,
      explanation: "Synthetic browser test fixture",
      evidence_ids: [],
    },
  ],
};
const second: Area = {
  ...first,
  id: "A2",
  name: "Grid cell A2",
  landmark: null,
  competitor_count: 0,
  center: [73.145, 19.236],
  boundary: first.boundary.map(([lon, lat]) => [lon + 0.008, lat]),
  suitability: null,
  confidence: "insufficient",
  coverage: 30,
  anchor_count: 0,
};
const fixture: Analysis = {
  city: "Kalyan",
  location: testLocation,
  bounds: [19.208, 73.108, 19.266, 73.174],
  category: "cafe",
  status: "complete",
  version: "test-only",
  points: [],
  areas: [first, second],
  listing_message:
    "No verified listings are currently available from connected sources.",
  source: {
    name: "Synthetic browser fixture",
    url: "https://example.test/source",
    license: "Test only",
    retrieved_at: "2026-12-01T04:00:00Z",
    dataset_timestamp: "2026-12-01T03:50:00Z",
    geographic_bounds: [19.201, 73.101, 19.273, 73.181],
    state: "snapshot",
    sample_size: 0,
    limitations: "Synthetic data appears only in automated tests.",
  },
};

test.beforeEach(async ({ page }) => {
  // Use an in-memory pixel so automated browsers never fetch public raster tiles.
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCiUAAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  );
});

test("keeps keyboard focus during analysis and offers a direct route to results", async ({
  page,
}) => {
  let requests = 0;
  let completeAnalysis = () => {};
  const responseReady = new Promise<void>((resolve) => {
    completeAnalysis = resolve;
  });
  await page.route("**/api/v1/analysis", async (route) => {
    requests++;
    await responseReady;
    await route.fulfill({ json: fixture });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  const canvas = page
    .getByRole("group", { name: "Interactive location map" })
    .locator(".maplibregl-canvas");
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");

  const filters = page.getByRole("complementary", { name: "Analysis filters" });
  const submit = filters.getByRole("button", {
    name: /^(Run analysis|Analyzing…)/,
  });
  const results = page.getByRole("region", { name: "Areas to check" });
  const status = results.getByRole("status");
  const progress = filters.getByRole("status").filter({
    hasText: "Looking up businesses and nearby places",
  });
  await expect(status).toBeAttached();
  await expect(status).toBeEmpty();
  try {
    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(submit).toHaveAttribute("aria-disabled", "true");
    await expect(submit).toBeFocused();
    await expect(progress).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Location suitability map" }),
    ).toHaveAttribute("aria-busy", "true");
    await page.keyboard.press("Enter");
  } finally {
    completeAnalysis();
  }

  await expect(status).toHaveText(/1 area scored/);
  await expect(submit).toBeFocused();
  expect(requests).toBe(1);
  const resultsLink = filters.getByRole("link", { name: "Go to area results" });
  await page.keyboard.press("Tab");
  await expect(resultsLink).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Shift+Tab");
  await expect(resultsLink).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(
    results.getByRole("heading", { name: "Areas to check" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    results.getByRole("button", { name: /Test College/ }),
  ).toBeFocused();
  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 680) {
    const filterBox = await filters.boundingBox();
    const mapBox = await page
      .getByRole("region", { name: "Location suitability map" })
      .boundingBox();
    const resultsBox = await results.boundingBox();
    expect(mapBox!.y).toBeGreaterThan(filterBox!.y);
    expect(resultsBox!.y).toBeGreaterThan(mapBox!.y);
    const controls = await page.locator(".map-options").boundingBox();
    const surface = await page.locator(".map-surface").boundingBox();
    expect(controls!.y).toBeGreaterThanOrEqual(surface!.y + surface!.height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);
  }
});

test("shows a retry beside Run analysis and makes sparse evidence immediately inspectable", async ({
  page,
}) => {
  let attempts = 0;
  await page.route("**/api/v1/analysis", (route) => {
    if (++attempts === 1) {
      return route.fulfill({ status: 503, json: { detail: "Unavailable" } });
    }
    return route.fulfill({
      json: {
        ...fixture,
        status: "limited",
        areas: [second],
        source: { ...fixture.source!, sample_size: 1 },
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });

  const plan = page.locator(".discovery-form");
  await plan.getByRole("button", { name: "Fill filters from plan" }).click();
  await expect(plan.getByRole("alert")).toHaveText(
    "Describe your business or choose a category in the filters.",
  );

  const filters = page.getByRole("complementary", { name: "Analysis filters" });
  const submit = filters.getByRole("button", { name: "Run analysis" });
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await submit.click();
  const alert = filters.getByRole("alert");
  await expect(alert).toHaveText(
    "The analysis service is temporarily unavailable. Please try again.",
  );
  await expect(alert).toBeInViewport();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(alert).toHaveCount(0);

  const results = page.getByRole("region", { name: "Areas to check" });
  await expect(results.getByRole("status")).toContainText(
    "There isn’t enough recent map data to score any areas here.",
  );
  await expect(results.getByText("0 ranked")).toBeVisible();
  const unranked = results.getByRole("button", {
    name: /Grid cell A2.*Unranked/,
  });
  await expect(unranked).toBeVisible();
  await expect(unranked).toHaveAttribute("aria-pressed", "false");
  await unranked.click();
  await expect(
    results.getByRole("heading", { name: "Grid cell A2" }),
  ).toBeVisible();
  await expect(unranked).toHaveAttribute("aria-pressed", "true");
  expect(attempts).toBe(2);
});

test("defaults a plan with no place to device location and keeps a manual choice", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: 19.236,
    longitude: 73.137,
    accuracy: 30,
  });
  await page.route("**/api/v1/requirements", async (route) => {
    expect(route.request().postDataJSON().text).toBe(EXAMPLE);
    await route.fulfill({
      json: {
        method: "groq",
        location: null,
        requirements: {
          ...EMPTY_REQUIREMENTS,
          category: "cafe",
          investment_inr: 800000,
          monthly_rent_inr: 30000,
          target_customers: "students and working professionals",
        },
      },
    });
  });
  await page.route("**/api/v1/analysis", async (route) => {
    const request = route.request().postDataJSON();
    expect(request.monthly_rent_inr).toBe(30000);
    expect(request.location_id).toBe(testLocation.id);
    expect(request.nearby).toBeUndefined();
    await route.fulfill({ json: fixture });
  });
  const worker = page.waitForResponse((response) =>
    response.url().endsWith("/maplibre/worker.mjs"),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  expect((await worker).ok()).toBe(true);
  await expect(page).toHaveTitle(/India location intelligence/);
  await page.getByRole("button", { name: "Use an example" }).click();
  await page.getByRole("button", { name: "Explore locations" }).click();
  await expect(page).toHaveURL(/\/discover$/, { timeout: 20_000 });
  await expect(
    page.getByLabel("Describe your business", { exact: true }),
  ).toHaveValue(EXAMPLE);
  await expect(page.getByText("India", { exact: true })).toBeVisible();
  const plan = page.locator(".discovery-form");
  const field = await plan.getByLabel("Describe your business").boundingBox();
  const primary = await plan
    .getByRole("button", { name: "Fill filters from plan" })
    .boundingBox();
  const example = await plan
    .getByRole("button", { name: "Use an example" })
    .boundingBox();
  if (!field || !primary || !example)
    throw new Error("Plan controls are missing");
  expect(primary.y).toBeGreaterThanOrEqual(field.y + field.height);
  expect(
    Math.abs(primary.y + primary.height / 2 - example.y - example.height / 2),
  ).toBeLessThan(2);
  for (const input of await page
    .locator("input:not([type=range]), textarea")
    .all()) {
    await expect(input).toHaveAttribute("placeholder", /^e\.g\./);
  }
  await expect(page.getByText(/Kalyan/)).toHaveCount(0);
  await page.getByRole("button", { name: "Fill filters from plan" }).click();
  await expect(page.getByText(/Groq filled the filters/)).toBeVisible();
  await expect(page.getByLabel("Business category")).toHaveValue("cafe");
  await expect(page.getByLabel("Total investment")).toHaveValue("800000");
  await expect(page.getByLabel("Monthly rent budget")).toHaveValue("30000");
  await expect(page.getByLabel("Target customers")).toHaveValue(
    "students and working professionals",
  );
  await expect(
    page.getByRole("button", { name: "Find areas near me" }),
  ).toBeEnabled();
  await expect(
    page.getByText("Selected: My location", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Your device location" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Search radius")).toHaveValue("3");
  const selection = page.locator(".location-selection");
  const search = page.getByLabel("Search places in India");
  const pickerLayout = () =>
    page.locator(".location-picker").evaluate((picker) => {
      const origin = picker.getBoundingClientRect();
      return Array.from(
        picker.querySelectorAll(".location-selection, input"),
      ).map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x - origin.x, y: y - origin.y, width, height };
      });
    });
  const originalLayout = await pickerLayout();
  await page.route("**/api/v1/locations?*", (route) =>
    route.fulfill({ json: [testLocation] }),
  );
  await search.fill("Kalyan");
  await page.getByRole("button", { name: "Search locations" }).click();
  const match = page
    .getByRole("listbox", { name: "Matching places" })
    .getByRole("option", { name: /Kalyan/ });
  await expect(match).toBeVisible();
  await expect(selection).toHaveText("Selected: My location");
  expect(await pickerLayout()).toEqual(originalLayout);
  await match.click();
  await expect(selection).toContainText("Selected: Kalyan");
  expect(await pickerLayout()).toEqual(originalLayout);
  const autofillFinished = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/v1/requirements",
  );
  await page.getByRole("button", { name: "Fill filters from plan" }).click();
  expect((await autofillFinished).ok()).toBe(true);
  await expect(page.getByText(/Groq filled the filters/)).toBeVisible();
  await expect(page.getByText(/Selected: Kalyan/)).toBeVisible();
  await expect(
    page.getByText("Selected: My location", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText("1 ranked", { exact: true })).toBeVisible();
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByRole("button", { name: /Near Test College/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Grid cell A2/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Show all map areas" }).click();
  await page.getByRole("button", { name: /Grid cell A2/ }).click();
  await expect(
    page.getByRole("heading", { name: "Grid cell A2" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Grid cell A2/ }),
  ).toHaveAttribute("aria-pressed", "true");
  const dataSources = page.locator("#evidence-source");
  await expect(dataSources.getByText(/Dataset dated/)).toBeVisible();
  await page.getByRole("link", { name: "About the data", exact: true }).click();
  await expect(
    dataSources.getByRole("link", { name: "Synthetic browser fixture" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("runs a custom business from a plan and switches map evidence views", async ({
  page,
}) => {
  const example = "A bakery for shoppers near a market in Kalyan.";
  const business = {
    name: "Bakery",
    competitor_tags: [{ key: "shop", value: "bakery" }],
    customer_places: ["market"] as const,
  };
  await page.route("**/api/v1/requirements", async (route) => {
    expect(route.request().postDataJSON().text).toBe(example);
    await route.fulfill({
      json: {
        method: "groq",
        location: testLocation,
        requirements: {
          ...EMPTY_REQUIREMENTS,
          city: "Kalyan",
          location_id: testLocation.id,
        },
        business_profile: business,
      },
    });
  });
  const confirmed = { ...business, customer_places: ["market", "office"] };
  let searches = 0;
  await page.route("**/api/v1/analysis", async (route) => {
    searches++;
    expect(route.request().postDataJSON().business_profile).toEqual(confirmed);
    await route.fulfill({
      json: {
        ...fixture,
        category: "custom",
        business_profile: business,
        points: [
          {
            id: "node/1",
            name: "Bread Shop",
            category: "custom",
            coordinates: first.center,
            source_url: "https://www.openstreetmap.org/node/1",
          },
          {
            id: "node/2",
            name: "Town Market",
            category: "market",
            coordinates: first.center,
            source_url: "https://www.openstreetmap.org/node/2",
          },
          {
            id: "node/3",
            name: "Bus",
            category: "transport",
            coordinates: first.center,
            source_url: "https://www.openstreetmap.org/node/3",
          },
        ],
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await page
    .getByLabel("Describe your business", { exact: true })
    .fill(example);
  await page.getByRole("button", { name: "Fill filters from plan" }).click();
  await expect(page.getByLabel("Business category")).toHaveValue("custom");
  await expect(page.getByText(/shop=bakery/)).toBeVisible();
  await page.getByRole("checkbox", { name: "Offices" }).check();
  await page.getByRole("button", { name: "Run analysis" }).click();
  const map = page.getByRole("region", { name: "Location suitability map" });
  const view = map.getByLabel("Map view");
  await expect(map.getByText("Bakery", { exact: true })).toBeVisible();
  for (const option of ["competitor", "customer", "transit"]) {
    await view.selectOption(option);
    await expect(map.getByText("1 mapped place")).toBeVisible();
  }
  await view.selectOption("ranked");
  await expect(map.getByText("1 ranked area")).toBeVisible();
  await map.getByLabel("Map appearance").selectOption("evidence");
  expect(searches).toBe(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "View report" }).click();
  await expect(
    page
      .getByRole("main", { name: "Business location report" })
      .getByText("Bakery · Kalyan, Maharashtra", { exact: true }),
  ).toBeVisible();
});

test("keeps custom On-Site Checks tied to the original customer locations", async ({
  page,
}) => {
  test.slow();
  const business = {
    name: "Bakery",
    competitor_tags: [{ key: "shop", value: "bakery" }],
    customer_places: ["market", "office"],
  };
  await page.addInitScript(() => {
    localStorage.setItem(
      'bizspot-on-site-v1:1268295:custom:Bakery:["shop=bakery"]:A1:73.137:19.236',
      JSON.stringify({
        label: "Earlier bakery check",
        date: "2026-12-02",
        time: "09:00",
        figures: { anchors: 9 },
        mapDataset: "2026-12-01T03:50:00Z",
      }),
    );
  });
  await page.route("**/api/v1/requirements", (route) =>
    route.fulfill({
      json: {
        method: "groq",
        location: testLocation,
        requirements: {
          ...EMPTY_REQUIREMENTS,
          city: "Kalyan",
          location_id: testLocation.id,
        },
        business_profile: business,
      },
    }),
  );
  let analyses = 0;
  await page.route("**/api/v1/analysis", (route) => {
    const profile: BusinessProfile = route
      .request()
      .postDataJSON().business_profile;
    analyses++;
    expect([...profile.customer_places].sort()).toEqual(
      analyses === 2 ? ["office"] : ["market", "office"],
    );
    const customerPlaces =
      analyses === 3 ? ["office", "market"] : profile.customer_places;
    return route.fulfill({
      json: {
        ...fixture,
        category: "custom",
        business_profile: { ...profile, customer_places: customerPlaces },
        areas: [
          { ...first, anchor_count: profile.customer_places.length },
          second,
        ],
      },
    });
  });

  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await page
    .getByLabel("Describe your business", { exact: true })
    .fill("I want a bakery near shops and offices in Kalyan.");
  await page.getByRole("button", { name: "Fill filters from plan" }).click();
  await expect(page.getByLabel("Business category")).toHaveValue("custom");
  const openCheck = page
    .getByRole("region", { name: "Areas to check" })
    .getByRole("button", { name: "On-Site Check" });
  const visit = page.getByRole("region", {
    name: "On-Site Check",
    exact: true,
  });
  const saved = visit.getByRole("region", { name: "Saved On-Site Check" });
  const count = visit.getByLabel("Potential customer locations seen");
  const run = page.getByRole("button", { name: "Run analysis" });

  async function analyze() {
    const response = page.waitForResponse((item) =>
      item.url().endsWith("/api/v1/analysis"),
    );
    await run.click();
    await response;
    await expect(visit).toHaveCount(0);
    await openCheck.click();
  }

  await analyze();
  await expect(
    visit.getByText("Customer location types · Markets, Offices"),
  ).toBeVisible();
  await expect(count).toHaveValue("");
  await visit.getByLabel("Visit time (IST)").fill("10:30");
  await visit.getByLabel("Area checked for place counts").selectOption("full");
  await count.fill("3");
  await visit.getByRole("button", { name: "Save On-Site Check" }).click();
  await expect(
    saved.getByText("Similar business map tags · shop=bakery"),
  ).toBeVisible();

  const markets = page.getByRole("checkbox", { name: "Markets" });
  await markets.uncheck();
  await analyze();
  await expect(
    visit.getByText("Customer location types · Offices", { exact: true }),
  ).toBeVisible();
  await expect(count).toHaveValue("");
  await page.getByRole("button", { name: "View report" }).click();
  const reportCheck = page.getByRole("region", {
    name: "On-Site Check · Grid cell A1",
  });
  await expect(reportCheck).toHaveCount(0);
  await page.getByRole("button", { name: "Back to analysis" }).click();

  await markets.check();
  await analyze();
  await expect(count).toHaveValue("3");
  await page.getByRole("button", { name: "View report" }).click();
  await expect(
    reportCheck.getByText("Customer location types · Markets, Offices"),
  ).toBeVisible();
  await expect(
    reportCheck.getByText("Similar business map tags · shop=bakery"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to analysis" }).click();

  const history = page.locator(".saved-visits");
  await history.getByText("Saved On-Site Checks", { exact: true }).click();
  await history.getByText(/Earlier bakery check/).click();
  await expect(
    history.getByRole("row", { name: /^Customer locations/ }),
  ).toContainText("9");
});

test("keeps the map overview when highlighting a result and restores it after panning", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/analysis", (route) =>
    route.fulfill({ json: fixture }),
  );
  await page.route("**/api/v1/street-photos?*", (route) =>
    route.fulfill({
      json: { status: "empty", radius_m: 500, license_url: "", photos: [] },
    }),
  );
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  const picker = page.getByRole("button", { name: "Pick a photo spot" });
  const canvas = page.locator(".maplibregl-canvas");
  const dialog = page.getByRole("dialog", { name: "Street photos" });

  async function mapCenter() {
    await expect(picker).toBeEnabled({ timeout: 20_000 });
    await picker.click();
    const request = page.waitForRequest("**/api/v1/street-photos?*");
    await page.getByRole("button", { name: "Use map center" }).click();
    const coordinates = new URL((await request).url()).searchParams;
    await expect(dialog.getByRole("status")).toContainText(
      "No street photos found",
    );
    await page.keyboard.press("Escape");
    return {
      lat: Number(coordinates.get("latitude")),
      lon: Number(coordinates.get("longitude")),
    };
  }

  await expect(picker).toBeEnabled({ timeout: 20_000 });
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  const appearance = page.getByLabel("Map appearance");
  await appearance.selectOption("evidence");
  await page.getByRole("button", { name: "Run analysis" }).click();
  const top = page.getByRole("button", { name: /Near Test College/ });
  await expect(top).toHaveAttribute("aria-pressed", "true");
  const overview = await mapCenter();
  const [south, west, north, east] = fixture.bounds;
  expect(overview.lon).toBeCloseTo((west + east) / 2, 3);
  expect(overview.lat).toBeCloseTo((south + north) / 2, 3);

  await page.getByRole("button", { name: "Show all map areas" }).click();
  const other = page.getByRole("button", { name: /Grid cell A2/ });
  await other.click();
  await expect(other).toHaveAttribute("aria-pressed", "true");
  expect(await mapCenter()).toEqual(overview);

  for (let step = 0; step < 6; step++) await canvas.press("ArrowRight");
  const panned = await mapCenter();
  expect(panned.lon).toBeGreaterThan(overview.lon + 0.02);
  await top.click();
  expect((await mapCenter()).lon).toBeCloseTo(first.center[0], 3);

  const showArea = page.getByRole("button", { name: "Show search area" });
  await showArea.focus();
  await page.keyboard.press("Enter");
  await expect(showArea).toBeFocused();
  expect(await mapCenter()).toEqual(overview);
  await expect(top).toHaveAttribute("aria-pressed", "true");
  await expect(appearance).toHaveValue("evidence");
});

test("keeps mapped evidence interactive in every appearance while raster tiles are slow", async ({
  page,
}) => {
  const markerName = "Test map competitor";
  const point = {
    id: "node/9751",
    name: markerName,
    category: "cafe",
    coordinates: [
      (fixture.bounds[1] + fixture.bounds[3]) / 2,
      (fixture.bounds[0] + fixture.bounds[2]) / 2,
    ],
    source_url: "https://www.openstreetmap.org/node/9751",
  };
  let releaseTiles!: () => void;
  const heldTiles = new Promise<void>((resolve) => {
    releaseTiles = resolve;
  });
  let requestedSatellite = false;
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCiUAAAAASUVORK5CYII=",
    "base64",
  );
  await page.route("https://tiles.maps.eox.at/**", async (route) => {
    if (route.request().url().includes("s2cloudless_3857")) {
      requestedSatellite = true;
      await heldTiles;
    }
    await route.fulfill({ body: pixel, contentType: "image/png" });
  });
  let analyses = 0;
  await page.route("**/api/v1/analysis", (route) => {
    analyses++;
    return route.fulfill({ json: { ...fixture, points: [point] } });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  const canvas = page.locator(".maplibregl-canvas");
  const appearance = page.getByLabel("Map appearance");
  const view = page.getByLabel("Map view");
  const popup = page.getByRole("link", { name: markerName, exact: true });
  try {
    await expect(
      page.getByRole("button", { name: "Pick a photo spot" }),
    ).toBeEnabled({ timeout: 20_000 });
    await appearance.selectOption("satellite");
    await expect.poll(() => requestedSatellite).toBe(true);
    await selectTestLocation(page);
    await page.getByLabel("Business category").selectOption("cafe");
    await page.getByRole("button", { name: "Run analysis" }).click();
    await expect(appearance).toHaveValue("satellite");
    await view.selectOption("competitor");
    await expect(
      page.getByText("1 mapped place", { exact: true }),
    ).toBeVisible();

    for (const style of ["satellite", "terrain", "evidence", "street"]) {
      await appearance.selectOption(style);
      await expect(view).toHaveValue("competitor");
      await expect(async () => {
        if (!(await popup.isVisible())) await canvas.click();
        await expect(popup).toBeVisible({ timeout: 750 });
      }).toPass({ timeout: 10_000 });
      await expect(popup).toHaveAttribute(
        "href",
        "https://www.openstreetmap.org/node/9751",
      );
      await page.locator(".maplibregl-popup-close-button").click();
      if (style === "satellite") releaseTiles();
    }
    const size = await canvas.evaluate((element) => ({
      width: element.clientWidth,
      height: element.clientHeight,
    }));
    await canvas.click({
      position: { x: size.width / 2 + 20, y: size.height / 2 },
    });
    await expect(
      page.getByRole("button", { name: /Grid cell A2/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(analyses).toBe(1);
  } finally {
    releaseTiles();
  }
});

test("switches map appearances and opens interactive spot photos without rerunning analysis", async ({
  page,
}) => {
  test.slow();
  const tileRequests: string[] = [];
  const photos = [
    {
      id: "1",
      coordinates: first.center,
      distance_m: 18,
      captured_on: "2021-12-22",
      creator: "Map contributor",
      image_url: "https://cdn.kartaview.org/pr:scene-one",
      source_url: "https://kartaview.org/details/10/1",
    },
    {
      id: "2",
      coordinates: first.center,
      distance_m: 45,
      captured_on: null,
      creator: null,
      image_url: "https://cdn.kartaview.org/pr:scene-two",
      source_url: "https://kartaview.org/details/10/2",
    },
  ];
  const license_url = "https://creativecommons.org/licenses/by-sa/4.0/";
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCiUAAAAASUVORK5CYII=",
    "base64",
  );
  await page.route("https://tiles.maps.eox.at/**", (route) => {
    tileRequests.push(route.request().url());
    return route.fulfill({ body: pixel, contentType: "image/png" });
  });
  await page.route("https://cdn.kartaview.org/**", (route) =>
    route.fulfill({ body: pixel, contentType: "image/png" }),
  );
  let analyses = 0;
  await page.route("**/api/v1/analysis", (route) => {
    analyses++;
    return route.fulfill({ json: fixture });
  });
  let pinRetryRequested = false;
  await page.route("**/api/v1/street-photos?*", (route) => {
    const coordinates = new URL(route.request().url()).searchParams;
    const fromShortlist =
      Number(coordinates.get("latitude")) === first.center[1] &&
      Number(coordinates.get("longitude")) === first.center[0];
    return route.fulfill({
      json: {
        status: fromShortlist
          ? "ready"
          : !pinRetryRequested
            ? "unavailable"
            : "empty",
        radius_m: 500,
        license_url,
        photos: fromShortlist ? photos : [],
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Pick a photo spot" }),
  ).toBeEnabled({ timeout: 20_000 });
  const appearance = page.getByLabel("Map appearance");
  await appearance.selectOption("satellite");
  await expect
    .poll(() => tileRequests.some((url) => url.includes("s2cloudless_3857")))
    .toBe(true);
  await expect(page.getByRole("link", { name: "EOxCloudless" })).toBeVisible();
  await appearance.selectOption("terrain");
  await expect
    .poll(() => tileRequests.some((url) => url.includes("terrain-light_3857")))
    .toBe(true);
  await appearance.selectOption("evidence");
  expect(analyses).toBe(0);

  await selectTestLocation(page);
  await expect(appearance).toHaveValue("evidence");
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  const nearbyPhotos = page.getByRole("button", {
    name: "Nearby photos",
    exact: true,
  });
  await expect(nearbyPhotos).toBeVisible();
  await nearbyPhotos.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Street photos" });
  const closePhotos = dialog.getByRole("button", {
    name: "Close street photos",
  });
  await expect(closePhotos).toBeFocused();
  await expect(dialog).toHaveAccessibleDescription("Near Test College");
  await expect(dialog.getByText("Near Test College")).toBeVisible();
  await expect(dialog.getByRole("img")).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Map contributor on KartaView" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "CC BY-SA 4.0" }),
  ).toHaveAttribute("href", license_url);
  const zoomIn = dialog.getByRole("button", { name: "Zoom in" });
  await zoomIn.focus();
  await page.keyboard.press("Enter");
  await expect(
    dialog.getByRole("button", { name: "Reset photo zoom" }),
  ).toHaveText("150%");
  await expect(
    dialog.getByRole("status").filter({ hasText: "Photo zoom" }),
  ).toHaveText("Photo zoom 150 percent.");
  const viewport = dialog.getByRole("region", {
    name: "Street photo viewport",
  });
  await expect(viewport).toHaveAccessibleDescription(
    "Use the arrow keys to move around the zoomed photo.",
  );
  await viewport.focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => viewport.evaluate((node) => node.scrollLeft))
    .toBeGreaterThan(0);
  await zoomIn.focus();
  for (let index = 0; index < 3; index++) await page.keyboard.press("Enter");
  await expect(zoomIn).toHaveAttribute("aria-disabled", "true");
  await expect(zoomIn).toBeFocused();
  const accessibility = await page.context().newCDPSession(page);
  const { nodes } = await accessibility.send("Accessibility.getFullAXTree");
  await accessibility.detach();
  const modal = nodes.find(
    (node) =>
      node.role?.value === "dialog" && node.name?.value === "Street photos",
  );
  expect(
    modal?.properties?.find((property) => property.name === "modal")?.value
      .value,
  ).toBe(true);
  expect(
    nodes.some(
      (node) =>
        node.role?.value === "region" &&
        node.name?.value === "Street photo viewport",
    ),
  ).toBe(true);

  const nextPhoto = dialog.getByRole("button", { name: "Next photo" });
  await nextPhoto.focus();
  await page.keyboard.press("Enter");
  await expect(nextPhoto).toHaveAttribute("aria-disabled", "true");
  await expect(nextPhoto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("2 of 2", { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("status").filter({ hasText: "Showing photo" }),
  ).toHaveText("Showing photo 2 out of 2.");
  await expect(
    dialog.getByRole("button", { name: "Reset photo zoom" }),
  ).toHaveText("100%");
  const google = dialog.getByRole("link", { name: "Open Google Street View" });
  await expect(google).toHaveAttribute(
    "href",
    /google\.com\/maps\/@\?api=1&map_action=pano&viewpoint=/,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(nearbyPhotos).toBeFocused();
  expect(analyses).toBe(1);

  const mapPicker = page.getByRole("button", { name: "Pick a photo spot" });
  await mapPicker.click();
  await page
    .locator(".maplibregl-canvas")
    .click({ position: { x: 210, y: 245 } });
  await expect(dialog).toHaveAccessibleDescription("Map pin");
  await expect(dialog.getByRole("status")).toHaveText(
    "Street photos are temporarily unavailable.",
  );
  pinRetryRequested = true;
  await dialog.getByRole("button", { name: "Try again" }).press("Enter");
  await expect(closePhotos).toBeFocused();
  await expect(dialog.getByRole("status")).toHaveText(
    "No street photos found within 500 m of this spot.",
  );
  await expect(google).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(mapPicker).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("selects arbitrary photo spots with the keyboard and restores picker focus", async ({
  page,
}) => {
  const spots: { latitude: number; longitude: number }[] = [];
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/street-photos?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    spots.push({
      latitude: Number(query.get("latitude")),
      longitude: Number(query.get("longitude")),
    });
    return route.fulfill({
      json: { status: "empty", radius_m: 500, license_url: "", photos: [] },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  const picker = page.getByRole("button", { name: "Pick a photo spot" });
  const canvas = page.locator(".maplibregl-canvas");
  await expect(picker).toBeEnabled({ timeout: 20_000 });
  const appearance = page.getByLabel("Map appearance");
  await appearance.selectOption("evidence");
  const crosshair = page.locator(".photo-crosshair");
  const dialog = page.getByRole("dialog", { name: "Street photos" });

  await picker.focus();
  await page.keyboard.press("Enter");
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveAccessibleDescription(
    /pan with the arrow keys and press Enter/,
  );
  await expect(crosshair).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await expect(crosshair).toHaveCount(0);
  await expect(canvas).not.toHaveAttribute("aria-describedby");
  expect(spots).toHaveLength(0);

  await page.keyboard.press("Enter");
  await expect(canvas).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveAccessibleDescription("Map pin");
  await expect(dialog.getByRole("status")).toHaveText(
    "No street photos found within 500 m of this spot.",
  );
  const firstSpot = spots.at(-1)!;
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await expect(appearance).toHaveValue("evidence");

  await page.keyboard.press("Enter");
  await expect(canvas).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("status")).toHaveText(
    "No street photos found within 500 m of this spot.",
  );
  expect(spots.at(-1)!.longitude).toBeGreaterThan(firstSpot.longitude + 0.001);
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(canvas).toBeFocused();
  const useCenter = page.getByRole("button", { name: "Use map center" });
  await useCenter.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("status")).toHaveText(
    "No street photos found within 500 m of this spot.",
  );
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await expect(crosshair).toHaveCount(0);
  await expect(appearance).toHaveValue("evidence");
});

test("explains outages, empty evidence, stale data, and coverage gaps on retry", async ({
  page,
}) => {
  const staleDate = "2026-11-21T02:15:00Z";
  const responses: Analysis[] = [
    { ...fixture, status: "unavailable", source: null, areas: [second] },
    {
      ...fixture,
      status: "limited",
      ranking_limit: "empty_sample",
      areas: [second],
    },
    {
      ...fixture,
      status: "limited",
      ranking_limit: "stale_evidence",
      source: {
        ...fixture.source!,
        dataset_timestamp: staleDate,
        sample_size: 1,
      },
      areas: [second],
    },
    {
      ...fixture,
      status: "limited",
      ranking_limit: "incomplete_coverage",
      partial_coverage: true,
      source: { ...fixture.source!, sample_size: 1 },
      areas: [second],
    },
    fixture,
  ];
  let attempts = 0;
  await page.route("**/api/v1/analysis", (route) =>
    route.fulfill({ json: responses[attempts++] }),
  );
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText(/No areas were scored/i)).toBeVisible();
  await expect(page.getByText("0 ranked", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "View report" }).click();
  await expect(
    page.getByRole("heading", { name: "Business location report" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Map evidence was unavailable for this analysis. No areas received a score.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(page.getByText("Dataset dated", { exact: false })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Back to analysis" }).click();
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(
    page.getByText(/This map sample has no mapped places/),
  ).toBeVisible();
  await expect(page.getByText("0 ranked", { exact: true })).toBeVisible();
  await expect(
    page.locator("#evidence-source").getByText(/Dataset dated/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Run analysis" }).click();
  const results = page.getByRole("region", { name: "Areas to check" });
  const staleMessage = "The available map data is too old to score any areas.";
  await expect(results.getByRole("status")).toContainText(staleMessage);
  await expect(results.getByText("0 ranked", { exact: true })).toBeVisible();
  await expect(
    results.getByRole("button", { name: /Grid cell A2.*Unranked/ }),
  ).toBeVisible();

  await page.getByRole("button", { name: "View report" }).click();
  await expect(
    page.getByRole("region", { name: "Areas to check" }),
  ).toContainText(staleMessage);
  await expect(
    page
      .getByRole("region", { name: "Sources and limitations" })
      .locator("time")
      .first(),
  ).toHaveAttribute("datetime", staleDate);
  await page.getByRole("button", { name: "Back to analysis" }).click();

  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(results.getByRole("status")).toContainText(
    "The saved map data doesn’t fully cover any area in this search.",
  );
  await expect(results.getByText("0 ranked", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText("1 ranked", { exact: true })).toBeVisible();
});

test("keeps shortlist actions available for ranked and unranked areas", async ({
  page,
}) => {
  await page.route("**/api/v1/analysis", (route) =>
    route.fulfill({ json: fixture }),
  );
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByRole("link", { name: "Location Feasibility" }),
  ).toHaveCount(0);
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();

  const shortlist = page.getByRole("region", { name: "Areas to check" });
  const rankedArea = shortlist.getByRole("region", { name: "Grid cell A1" });
  await expect(rankedArea.getByText("Near Test College")).toBeVisible();
  await expect(rankedArea.getByText("75 / 100", { exact: true })).toBeVisible();
  await expect(
    rankedArea.getByText("Map data only", { exact: true }),
  ).toBeVisible();
  await expect(
    rankedArea.getByRole("button", { name: /Check this area’s costs/ }),
  ).toHaveCount(0);
  const panelBounds = (await rankedArea.boundingBox())!;
  for (const action of [
    rankedArea.getByRole("button", { name: "On-Site Check" }),
    rankedArea.getByRole("button", { name: "Nearby photos" }),
  ]) {
    const bounds = (await action.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThan(panelBounds.x);
    expect(bounds.x + bounds.width).toBeLessThan(
      panelBounds.x + panelBounds.width,
    );
  }

  const details = rankedArea
    .locator("details")
    .filter({ hasText: "Customer anchors" });
  await details.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("open", "");
  await page.keyboard.press("Space");
  await expect(details).not.toHaveAttribute("open", "");

  await shortlist.getByRole("button", { name: "Show all map areas" }).click();
  await shortlist.getByRole("button", { name: /Grid cell A2/ }).click();
  const unrankedArea = shortlist.getByRole("region", { name: "Grid cell A2" });
  await expect(
    unrankedArea.getByText("Unranked", { exact: true }),
  ).toBeVisible();
  await expect(
    unrankedArea.getByText("Too little data", { exact: true }),
  ).toBeVisible();
  await unrankedArea.getByRole("button", { name: "On-Site Check" }).click();
  const visit = page.getByRole("region", {
    name: "On-Site Check",
    exact: true,
  });
  await expect(
    visit.getByRole("heading", { name: "On-Site Check" }),
  ).toBeFocused();
  await expect(visit.getByText(/Grid cell A2/)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("links the dated records counted for an On-Site Check and explains coverage gaps", async ({
  page,
}) => {
  test.slow();
  if ((page.viewportSize()?.width ?? 0) <= 450) {
    await page.setViewportSize({ width: 320, height: 780 });
  }
  const campus = {
    id: "way/123",
    name: "Test College",
    category: "campus",
    coordinates: first.center,
    source_url: "https://www.openstreetmap.org/way/123",
  };
  const cafe = {
    id: "node/456",
    name: null,
    category: "cafe",
    coordinates: first.center,
    source_url: "https://www.openstreetmap.org/node/456",
  };
  await page.route("**/api/v1/analysis", (route) =>
    route.fulfill({
      json: {
        ...fixture,
        points: [campus, cafe],
        areas: [
          {
            ...first,
            factors: [
              { ...first.factors[0], evidence_ids: [campus.id] },
              {
                ...first.factors[0],
                key: "competition",
                evidence_ids: [cafe.id],
              },
            ],
          },
          { ...second, factors: [] },
          {
            ...second,
            id: "A3",
            name: "Grid cell A3",
            anchor_count: null,
            competitor_count: null,
            factors: [],
          },
        ],
      },
    }),
  );
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  const shortlist = page.getByRole("region", { name: "Areas to check" });
  const open = shortlist.getByRole("button", { name: "On-Site Check" });
  const visit = page.getByRole("region", {
    name: "On-Site Check",
    exact: true,
  });
  const records = visit.locator(".visit-map-records");
  const summary = records.getByText("Map records to check on site", {
    exact: true,
  });

  await open.click();
  await expect(records.getByRole("link", { name: "Test College" })).toHaveCount(
    0,
  );
  await summary.press("Enter");
  await expect(records.locator("time")).toHaveAttribute(
    "datetime",
    fixture.source!.dataset_timestamp,
  );
  await expect(
    records.getByRole("link", { name: "Test College" }),
  ).toHaveAttribute("href", campus.source_url);
  await expect(
    records.getByRole("link", { name: /Unnamed.*node\/456/ }),
  ).toHaveAttribute("href", cafe.source_url);
  await expect(
    records.getByRole("link", { name: /the area centre/ }),
  ).toHaveAttribute(
    "href",
    "https://www.openstreetmap.org/?mlat=19.236000&mlon=73.137000#map=16/19.236000/73.137000",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await shortlist.getByRole("button", { name: "Show all map areas" }).click();
  await shortlist.getByRole("button", { name: /Grid cell A2/ }).click();
  await open.click();
  await summary.click();
  await expect(
    records.getByText("None recorded in this map sample."),
  ).toHaveCount(2);
  await expect(
    records.getByText("Map count unavailable for this area."),
  ).toHaveCount(0);

  await shortlist.getByRole("button", { name: /Grid cell A3/ }).click();
  await open.click();
  await summary.click();
  await expect(
    records.getByText("Map count unavailable for this area."),
  ).toHaveCount(2);
  await expect(
    records.getByText("None recorded in this map sample."),
  ).toHaveCount(0);
});

test("saves a dated On-Site Check for one area and includes it in that area’s report", async ({
  page,
}) => {
  test.slow();
  if ((page.viewportSize()?.width ?? 0) <= 450) {
    await page.setViewportSize({ width: 320, height: 780 });
  }
  let currentAnalysis = fixture;
  const originalDate = fixture.source!.dataset_timestamp;
  const renewedDate = "2026-12-02T03:50:00Z";
  await page.route("**/api/v1/analysis", (route) =>
    route.fulfill({ json: currentAnalysis }),
  );
  async function runAnalysis() {
    await expect(page.locator(".maplibregl-canvas")).toBeVisible({
      timeout: 20_000,
    });
    await selectTestLocation(page);
    await page.getByLabel("Business category").selectOption("cafe");
    await page.getByRole("button", { name: "Run analysis" }).click();
  }
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await runAnalysis();
  const shortlist = page.getByRole("region", { name: "Areas to check" });
  const openCheck = shortlist.getByRole("button", { name: "On-Site Check" });
  const visit = page.getByRole("region", {
    name: "On-Site Check",
    exact: true,
  });
  await openCheck.click();
  await expect(
    visit.getByRole("heading", { name: "On-Site Check" }),
  ).toBeFocused();
  await expect(visit.getByText(/Test College/)).toBeVisible();
  const date = await visit.getByLabel("Visit date (IST)").inputValue();
  await visit.getByLabel("Visit time (IST)").fill("10:30");
  const save = visit.getByRole("button", { name: "Save On-Site Check" });
  await save.click();
  await expect(visit.getByRole("alert")).toHaveText(
    "Add at least one observation before saving.",
  );
  await visit.getByLabel("People who passed").fill("32");
  await save.click();
  await expect(visit.getByRole("alert")).toHaveText(
    "Enter both the number of people and the minutes you watched.",
  );
  await visit.getByLabel("Minutes watched").fill("15");
  await visit.getByLabel("Potential customer locations seen").fill("3");
  await visit.getByLabel("Similar businesses seen").fill("0");
  await visit.getByLabel("Monthly asking rent (₹)").fill("30000");
  await save.click();
  await expect(visit.getByRole("alert")).toHaveText(
    "Choose where the rent quote came from.",
  );
  await visit.getByLabel("Rent quote source").selectOption("direct");
  await visit
    .getByLabel("Map differences or visit notes")
    .fill("One mapped café had closed.");
  await save.click();
  await expect(visit.getByRole("status")).toContainText(
    "Saved on this browser",
  );
  const saved = visit.getByRole("region", { name: "Saved On-Site Check" });
  await expect(
    saved.getByText(/In-person observation/).locator("time"),
  ).toHaveAttribute("datetime", date + "T10:30:00+05:30");
  const counts = saved.getByRole("table", { name: "Map and on-site counts" });
  const figures = (table: typeof counts, name: string) =>
    table.getByRole("row", { name: new RegExp("^" + name) }).getByRole("cell");
  await expect(figures(counts, "Customer locations")).toHaveText([
    "1",
    "3",
    "—",
  ]);
  await expect(saved.getByText("Count coverage · Unrecorded")).toBeVisible();
  const coverage = visit.getByLabel("Area checked for place counts");
  await coverage.selectOption("full");
  await save.click();
  await expect(saved.getByText("Original map ranking · Ranked")).toBeVisible();
  await expect(
    saved.getByText("Count coverage · Full 600 m area"),
  ).toBeVisible();
  await expect(figures(counts, "Customer locations")).toHaveText([
    "1",
    "3",
    "+2",
  ]);
  await expect(figures(counts, "Similar businesses")).toHaveText([
    "1",
    "0",
    "-1",
  ]);
  await page.evaluate(
    ({ date, originalDate }) => {
      localStorage.setItem(
        "bizspot-on-site-v1:legacy-test",
        JSON.stringify({
          label: "Earlier check fixture",
          date,
          time: "09:00",
          figures: { anchors: 0 },
          rentSource: null,
          notes: "A visit saved before map counts were stored.",
          mapDataset: originalDate,
        }),
      );
    },
    { date, originalDate },
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  const savedChecks = page.locator(".saved-visits");
  const historyToggle = savedChecks.getByText("Saved On-Site Checks", {
    exact: true,
  });
  await historyToggle.click();
  await savedChecks.getByText(/Near Test College · Grid cell A1/).click();
  await expect(
    savedChecks.getByText("One mapped café had closed."),
  ).toBeVisible();
  const legacy = savedChecks
    .locator("li")
    .filter({ hasText: "Earlier check fixture" });
  await legacy.locator("summary").click();
  await expect(
    legacy.getByText(/Saved map dataset/).locator("time"),
  ).toHaveAttribute("datetime", originalDate);
  await expect(
    figures(legacy.getByRole("table"), "Customer locations"),
  ).toHaveText(["—", "0", "—"]);
  await expect(
    legacy.getByText(
      "A difference requires both counts and coverage of the full 600 m area.",
    ),
  ).toBeVisible();
  await historyToggle.click();
  currentAnalysis = {
    ...fixture,
    source: { ...fixture.source!, dataset_timestamp: renewedDate },
    areas: [{ ...first, anchor_count: 4, competitor_count: 2 }, second],
  };
  await runAnalysis();
  await openCheck.click();
  await expect(visit.getByLabel("Monthly asking rent (₹)")).toHaveValue(
    "30000",
  );
  await expect(saved.getByText(/32 people in 15 minutes/)).toBeVisible();
  await expect(coverage).toHaveValue("full");
  await expect(
    visit.getByText(/This saved check keeps its original map evidence/),
  ).toBeVisible();
  await save.click();
  await expect(visit.getByRole("status")).toContainText(
    "Saved on this browser",
  );
  await expect(
    saved.getByText(/Saved map dataset/).locator("time"),
  ).toHaveAttribute("datetime", originalDate);
  await expect(figures(counts, "Customer locations")).toHaveText([
    "1",
    "3",
    "+2",
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "View report" }).click();
  const reportVisit = page.getByRole("region", {
    name: "On-Site Check · Grid cell A1",
  });
  await expect(
    reportVisit.getByText(
      /Reported monthly asking rent · ₹30,000 · Owner or agent/,
    ),
  ).toBeVisible();
  await expect(
    reportVisit.getByText("One mapped café had closed."),
  ).toBeVisible();
  await expect(
    reportVisit.getByText(/Saved map dataset/).locator("time"),
  ).toHaveAttribute("datetime", originalDate);
  await expect(
    page
      .getByRole("region", { name: "Sources and limitations" })
      .getByText(/Dataset dated/)
      .locator("time")
      .first(),
  ).toHaveAttribute("datetime", renewedDate);
  const printedCounts = reportVisit.getByRole("table", {
    name: "Map and on-site counts",
  });
  await expect(figures(printedCounts, "Similar businesses")).toHaveText([
    "1",
    "0",
    "-1",
  ]);
  await page.emulateMedia({ media: "print" });
  await expect(printedCounts).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("button", { name: "Back to analysis" }).click();

  const startNew = visit.getByRole("button", { name: "Start a new check" });
  const notes = visit.getByLabel("Map differences or visit notes");
  await startNew.click();
  await expect(notes).toHaveValue("");
  await expect(visit.getByLabel("Visit time (IST)")).toHaveValue("");
  await expect(coverage).toHaveValue("");
  await visit.getByRole("button", { name: "Cancel new check" }).click();
  await expect(coverage).toHaveValue("full");
  await expect(notes).toHaveValue("One mapped café had closed.");
  await startNew.click();
  await visit.getByLabel("Visit time (IST)").fill("11:30");
  await notes.fill("Checked the area again after the map update.");
  await save.click();
  await expect(
    saved.getByText(/Saved map dataset/).locator("time"),
  ).toHaveAttribute("datetime", renewedDate);
  await expect(figures(counts, "Customer locations")).toHaveText([
    "4",
    "—",
    "—",
  ]);
  await expect(figures(counts, "Similar businesses")).toHaveText([
    "2",
    "—",
    "—",
  ]);

  await shortlist.getByRole("button", { name: "Show all map areas" }).click();
  await shortlist.getByRole("button", { name: /Grid cell A2/ }).click();
  await openCheck.click();
  await expect(visit.getByText(/Grid cell A2/)).toBeVisible();
  await expect(visit.getByLabel("Monthly asking rent (₹)")).toHaveValue("");
  await expect(saved).toHaveCount(0);
  await page.getByRole("button", { name: "View report" }).click();
  await expect(reportVisit).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Selected area · Grid cell A2" }),
  ).toContainText("Unranked");
  await page.getByRole("button", { name: "Back to analysis" }).click();
  await visit.getByLabel("Visit time (IST)").fill("11:00");
  await coverage.selectOption("partial");
  await visit.getByLabel("Similar businesses seen").fill("0");
  await visit
    .getByLabel("Map differences or visit notes")
    .fill("Two open shops were missing from the map.");
  await save.click();
  await expect(
    saved.getByText("Two open shops were missing from the map."),
  ).toBeVisible();
  await page.getByRole("button", { name: "View report" }).click();
  const secondVisit = page.getByRole("region", {
    name: "On-Site Check · Grid cell A2",
  });
  await expect(
    secondVisit.getByText("Two open shops were missing from the map."),
  ).toBeVisible();
  await expect(
    figures(secondVisit.getByRole("table"), "Similar businesses"),
  ).toHaveText(["0", "0", "—"]);
  await expect(
    secondVisit.getByText("Count coverage · Part of the 600 m area"),
  ).toBeVisible();
  await expect(
    secondVisit.getByText("Original map ranking · Unranked"),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Selected area · Grid cell A2" }),
  ).toContainText("Unranked");
});

test("downloads saved checks with map dates, observed zeroes, and older records", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "bizspot-on-site-v1:test:73.137:19.236",
      JSON.stringify({
        label: 'पुणे, "Grid B2"',
        date: "2026-12-02",
        time: "10:30",
        figures: {
          anchors: 0,
          competitors: 2,
          people: 18,
          minutes: 15,
          rent: 30000,
        },
        rentSource: "direct",
        mapDataset: "2026-12-01T03:50:00Z",
        mapCounts: { anchors: 4, competitors: 0 },
        mapRank: "Ranked",
        countCoverage: "full",
        mapCriteria: {
          customerPlaces: "Markets, Offices",
          competitorTags: "shop=bakery",
        },
        notes: '=1+1, "review"\nपुणे',
      }),
    );
    localStorage.setItem(
      "bizspot-on-site-v1:legacy",
      JSON.stringify({
        label: "@Earlier check",
        date: "2026-12-01",
        time: "09:15",
        figures: { competitors: 0 },
        mapDataset: "2026-11-30T03:50:00Z",
        notes: "Previous visit",
      }),
    );
    localStorage.setItem(
      "bizspot-on-site-v1:partial",
      JSON.stringify({
        label: "Partial test check",
        date: "2026-12-01",
        time: "09:45",
        figures: { anchors: 0, competitors: 0 },
        mapDataset: "2026-11-30T03:50:00Z",
        mapCounts: { anchors: 3, competitors: 0 },
        mapRank: "Unranked",
        countCoverage: "partial",
      }),
    );
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  const saved = page.locator(".saved-visits");
  const button = saved.getByRole("button", { name: "Download checks (CSV)" });
  await expect(button).toBeHidden();
  await saved.getByText("Saved On-Site Checks", { exact: true }).click();
  await expect(button).toBeVisible();
  const pending = page.waitForEvent("download");
  await button.press("Enter");
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(
    /^bizspot-on-site-checks-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const contents = await readFile(await download.path(), "utf8");
  const header = [
    '"Area"',
    '"Visit time (IST)"',
    '"Map dataset timestamp"',
    '"Mapped customer locations"',
    '"Observed customer locations"',
    '"Mapped similar businesses"',
    '"Observed similar businesses"',
    '"People counted"',
    '"Minutes watched"',
    '"Monthly asking rent (INR)"',
    '"Rent quote source"',
    '"Visit notes"',
    '"Original map ranking"',
    '"On-site count coverage"',
    '"Customer locations difference (observed minus mapped)"',
    '"Similar businesses difference (observed minus mapped)"',
    '"Customer location types counted"',
    '"Similar business map tags"',
  ].join(",");
  const recent = [
    '"पुणे, ""Grid B2"""',
    '"2026-12-02T10:30:00+05:30"',
    '"2026-12-01T03:50:00Z"',
    "4",
    "0",
    "0",
    "2",
    "18",
    "15",
    "30000",
    '"Owner or agent"',
    '"Text: =1+1, ""review""\nपुणे"',
    '"Ranked"',
    '"Full 600 m area"',
    "-4",
    "2",
    '"Markets, Offices"',
    '"shop=bakery"',
  ].join(",");
  const partial = [
    '"Partial test check"',
    '"2026-12-01T09:45:00+05:30"',
    '"2026-11-30T03:50:00Z"',
    "3",
    "0",
    "0",
    "0",
    "",
    "",
    "",
    "",
    '""',
    '"Unranked"',
    '"Part of the 600 m area"',
    "",
    "",
    "",
    "",
  ].join(",");
  const legacy = [
    '"Text: @Earlier check"',
    '"2026-12-01T09:15:00+05:30"',
    '"2026-11-30T03:50:00Z"',
    "",
    "",
    "",
    "0",
    "",
    "",
    "",
    "",
    '"Previous visit"',
    "",
    "",
    "",
    "",
    "",
    "",
  ].join(",");
  expect(contents).toBe(
    "\uFEFF" + [header, recent, partial, legacy].join("\r\n") + "\r\n",
  );
  await expect(button).toBeFocused();
});

test("compares two cells and recalculates ranks from the loaded evidence", async ({
  page,
}) => {
  const factors = (demand: number, competition: number, access: number) =>
    [
      { key: "demand", label: "Customer anchors", value: demand, weight: 0.45 },
      {
        key: "competition",
        label: "Mapped competition",
        value: competition,
        weight: 0.3,
      },
      { key: "access", label: "Public transit", value: access, weight: 0.15 },
      { key: "rent", label: "Rent affordability", value: null, weight: 0.1 },
    ].map((factor) => ({
      ...factor,
      explanation: "Synthetic test data",
      evidence_ids: [],
    }));
  const rankedFirst = {
    ...first,
    suitability: 67,
    coverage: 90,
    factors: factors(0.6, 0.9, 0.4),
  };
  const rankedSecond = {
    ...second,
    suitability: 63,
    confidence: "limited" as const,
    coverage: 90,
    factors: factors(0.8, 0.4, 0.6),
  };
  const unranked = Array.from({ length: 6 }, (_, index) => ({
    ...second,
    id: "A" + (index + 3),
    name: "Grid cell A" + (index + 3),
  }));
  let analysisRequests = 0;
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route("**/api/v1/analysis", async (route) => {
    analysisRequests++;
    await route.fulfill({
      json: { ...fixture, areas: [rankedFirst, rankedSecond, ...unranked] },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await page.getByRole("link", { name: "Compare areas" }).click();

  const comparison = page.getByRole("table", { name: "Grid cell comparison" });
  await expect(
    comparison.getByRole("row", { name: /Baseline suitability/ }),
  ).toContainText("67 / 100");
  await expect(
    comparison.getByRole("row", { name: /Baseline suitability/ }),
  ).toContainText("63 / 100");
  await page.getByLabel("Give extra weight to").selectOption("demand");
  await expect(
    comparison.getByRole("row", { name: /Scenario suitability/ }),
  ).toContainText("64 / 100 (-3)");
  await expect(
    comparison.getByRole("row", { name: /Scenario suitability/ }),
  ).toContainText("69 / 100 (+6)");
  const leader = page
    .getByRole("list")
    .filter({ hasText: "Grid cell A2 · 69 / 100" });
  await expect(leader.getByRole("listitem").first()).toContainText(
    "Grid cell A2",
  );

  await page.getByLabel("Second grid cell").selectOption("A8");
  await expect(
    comparison.getByRole("row", { name: /Scenario suitability/ }),
  ).toContainText("Unranked");
  await expect(
    comparison
      .getByRole("row", { name: /Rent affordability/ })
      .getByRole("cell"),
  ).toHaveText(["Unavailable", "Unavailable"]);
  await comparison
    .getByRole("link", { name: "Grid cell A8 on the map" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Grid cell A8" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Grid cell A8/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Give extra weight to").selectOption("baseline");
  await expect(
    comparison.getByRole("row", { name: /Scenario suitability/ }),
  ).toHaveCount(0);
  expect(analysisRequests).toBe(1);
  expect(pageErrors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("prints a report for the loaded analysis and keeps traceable evidence", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printCalled = "true";
    };
  });
  const point = {
    id: "node/10",
    name: "Test College",
    category: "campus",
    coordinates: first.center,
    source_url: "https://www.openstreetmap.org/node/10",
  };
  let analysisRequests = 0;
  await page.route("**/api/v1/analysis", async (route) => {
    analysisRequests++;
    await route.fulfill({
      json: {
        ...fixture,
        points: [point],
        source: { ...fixture.source!, sample_size: 1 },
        areas: [
          {
            ...first,
            factors: [
              { ...first.factors[0], evidence_ids: [point.id] },
              {
                key: "rent",
                label: "Rent affordability",
                value: null,
                weight: 0.1,
                explanation: "Rent is unknown.",
                evidence_ids: [],
              },
            ],
          },
          second,
        ],
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  const viewReport = page.getByRole("button", { name: "View report" });
  await expect(viewReport).toHaveCount(0);
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(viewReport).toBeVisible();
  await viewReport.focus();
  await page.keyboard.press("Enter");
  const report = page.getByRole("main", { name: "Business location report" });
  await expect(report).toBeFocused();
  await expect(page.getByRole("main")).toHaveCount(1);
  expect(await report.ariaSnapshot()).toContain(
    'heading "Business location report"',
  );
  await page.keyboard.press("Tab");
  await expect(
    report.getByRole("button", { name: "Back to analysis" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    report.getByRole("button", { name: "Print or save PDF" }),
  ).toBeFocused();
  await expect(report.getByText("Café · Kalyan, Maharashtra")).toBeVisible();
  await expect(
    report.getByRole("row", { name: /Near Test College.*75/ }),
  ).toBeVisible();
  await expect(
    report.getByText(/75% of scoring weight supported/),
  ).toBeVisible();
  await expect(
    report.getByRole("heading", { name: "Rent affordability · Unknown" }),
  ).toBeVisible();
  await expect(
    report.getByRole("link", { name: "Test College" }),
  ).toHaveAttribute("href", point.source_url);
  await expect(
    report.getByRole("link", { name: "Synthetic browser fixture" }),
  ).toHaveAttribute("href", fixture.source!.url);
  await expect(
    report.locator('time[datetime="2026-12-01T03:50:00Z"]'),
  ).toContainText("IST");
  await expect(report.getByText(/Saved snapshot/)).toBeVisible();
  await expect(report.getByText(/Scoring version test-only/)).toBeVisible();
  await report.getByRole("button", { name: "Print or save PDF" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-print-called",
    "true",
  );
  await page.emulateMedia({ media: "print" });
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeHidden();
  await expect(
    report.getByRole("button", { name: "Print or save PDF" }),
  ).toBeHidden();
  await expect(
    report.getByRole("heading", { name: "Sources and limitations" }),
  ).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await report.getByRole("button", { name: "Back to analysis" }).press("Enter");
  await expect(viewReport).toBeFocused();
  await expect(page.getByText("1 ranked", { exact: true })).toBeVisible();
  await page.getByLabel("Business category").selectOption("pharmacy");
  await expect(viewReport).toHaveCount(0);
  expect(analysisRequests).toBe(1);
});

test("keeps baseline eligibility and ignores a priority with missing evidence", () => {
  const ranked = { ...first, suitability: 65 };
  expect(scenarioScore(ranked, "baseline")).toBe(65);
  expect(scenarioScore(ranked, "access")).toBe(65);
  expect(scenarioScore(second, "demand")).toBeNull();
});

test("distinguishes same-name places by district and keeps the selected grid unranked on outage", async ({
  page,
}) => {
  const pune = {
    id: 1259229,
    name: "Pune",
    region: "Maharashtra",
    district: "Pune",
    center: [73.85535, 18.51957] as [number, number],
  };
  let selectedId: number | undefined;
  await page.route("**/api/v1/locations?*", async (route) => {
    expect(new URL(route.request().url()).searchParams.get("q")).toBe("Pune");
    await route.fulfill({
      json: [{ ...pune, id: 111111111, district: "Satara" }, pune],
    });
  });
  await page.route("**/api/v1/analysis", async (route) => {
    selectedId = route.request().postDataJSON().location_id;
    await route.fulfill({
      json: {
        ...fixture,
        city: "Pune",
        location: pune,
        bounds: [18.49, 73.822, 18.549, 73.888],
        status: "unavailable",
        source: null,
        areas: [second],
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await page.getByLabel("Search places in India").fill("Pune");
  await page.getByRole("button", { name: "Search locations" }).click();
  await page
    .getByRole("listbox", { name: "Matching places" })
    .getByRole("option", { name: /Pune district, Maharashtra/ })
    .click();
  await expect(
    page.getByText("Selected: Pune, Pune district, Maharashtra"),
  ).toBeVisible();
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText(/No areas were scored/i)).toBeVisible();
  await expect(page.getByText("0 ranked", { exact: true })).toBeVisible();
  expect(selectedId).toBe(pune.id);
});

test("uses device location only on request and runs a nearby radius search", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: 19.236,
    longitude: 73.137,
    accuracy: 30,
  });
  await page.route("https://tiles.maps.eox.at/**", (route) => route.abort());
  let analysisRequests = 0;
  await page.route("**/api/v1/analysis", async (route) => {
    analysisRequests++;
    const request = route.request().postDataJSON();
    expect(request.location_id).toBeNull();
    expect(request.nearby).toEqual({
      latitude: 19.236,
      longitude: 73.137,
      accuracy_m: 30,
      radius_km: 2,
    });
    await route.fulfill({
      json: {
        ...fixture,
        city: "My location",
        location: {
          id: null,
          name: "My location",
          region: "India",
          center: [73.137, 19.236],
        },
        nearby_radius_km: 2,
        partial_coverage: true,
        bounds: [19.218, 73.118, 19.254, 73.156],
        areas: [{ ...first, distance_m: 550 }, second],
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByRole("img", { name: "Your device location" }),
  ).toHaveCount(0);
  expect(analysisRequests).toBe(0);
  await expect(page.getByLabel("Search radius")).toHaveValue("3");
  await page.getByLabel("Search radius").selectOption("2");
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Find areas near me" }).click();
  await expect(page.getByText("Within 2 km", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Your device location" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /550 m away/ })).toBeVisible();
  const note = page
    .locator(".result-content")
    .getByText(/Saved map data covers part of your search area/);
  const appearance = page.getByLabel("Map appearance");
  for (const style of ["satellite", "terrain", "evidence", "street"]) {
    await appearance.selectOption(style);
    await expect(note).toBeVisible();
  }
  await page.getByRole("button", { name: "View report" }).click();
  await expect(
    page
      .locator(".report-sheet")
      .getByText(/Saved map data covers part of your search area/),
  ).toBeVisible();
  expect(analysisRequests).toBe(1);
});

test("keeps filters and manual search usable if autofill location is denied", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
      value: (_success: PositionCallback, error: PositionErrorCallback) => {
        error({ code: 1 } as GeolocationPositionError);
      },
    });
  });
  await page.route("**/api/v1/analysis", (route) => {
    expect(route.request().postDataJSON().location_id).toBe(testLocation.id);
    expect(route.request().postDataJSON().nearby).toBeUndefined();
    return route.fulfill({ json: fixture });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await page.route("**/api/v1/requirements", (route) =>
    route.fulfill({
      json: {
        method: "local_rules",
        location: null,
        requirements: {
          ...EMPTY_REQUIREMENTS,
          category: "cafe",
          monthly_rent_inr: 30000,
        },
      },
    }),
  );
  await page.getByLabel("Describe your business").fill(EXAMPLE);
  await page.getByRole("button", { name: "Fill filters from plan" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Location access was blocked" }),
  ).toBeVisible();
  await expect(page.getByLabel("Business category")).toHaveValue("cafe");
  await expect(page.getByLabel("Monthly rent budget")).toHaveValue("30000");
  await selectTestLocation(page);
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText("1 ranked", { exact: true })).toBeVisible();
});

test("waits for confirmation of an ambiguous place and uses an explicit plan place", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
      value: () => {
        document.documentElement.dataset.unexpectedLocationRequest = "yes";
      },
    });
  });
  await page.route("**/api/v1/requirements", (route) => {
    const qualified = route
      .request()
      .postDataJSON()
      .text.includes("Maharashtra");
    return route.fulfill({
      json: {
        method: "groq",
        location: qualified ? testLocation : null,
        unresolved_location: !qualified,
        requirements: {
          ...EMPTY_REQUIREMENTS,
          category: "cafe",
          city: qualified ? testLocation.name : null,
          location_id: qualified ? testLocation.id : null,
        },
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  const plan = page.getByLabel("Describe your business");
  const autofill = page.getByRole("button", { name: "Fill filters from plan" });
  await plan.fill("I want a café in Kalyan.");
  await autofill.click();
  await expect(
    page.getByText(/Confirm the place from your plan/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Find areas near me" }),
  ).toBeDisabled();
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-unexpected-location-request",
    "yes",
  );
  await plan.fill("I want a café in Kalyan, Maharashtra.");
  await autofill.click();
  await expect(page.getByText(/Selected: Kalyan/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Run analysis" }),
  ).toBeEnabled();
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-unexpected-location-request",
    "yes",
  );
});

test("answers questions for the current map with dates, citations, and selection reset", async ({
  page,
}) => {
  test.slow();
  const analysisId = "a".repeat(32);
  const source = fixture.source!;
  await page.route("**/api/v1/analysis", (route) =>
    route.fulfill({
      json: {
        ...fixture,
        source: { ...source, sample_size: 2 },
        analysis_id: analysisId,
      },
    }),
  );
  const calls: { area_id: string; question?: string; topic?: string }[] = [];
  await page.route("**/api/v1/analysis-questions", (route) => {
    const request = route.request().postDataJSON();
    expect(request.analysis_id).toBe(analysisId);
    calls.push(request);
    if (calls.length === 3)
      return route.fulfill({
        status: 404,
        json: { detail: "Analysis expired" },
      });
    return route.fulfill({
      json: {
        status: "answered",
        lines: [
          calls.length === 1
            ? "Grid cell A1 has a map score of 75 / 100."
            : "Grid cell A2 is unranked.",
        ],
        source: {
          name: source.name,
          url: source.url,
          dataset_timestamp: source.dataset_timestamp,
        },
        examples: [
          {
            name: "Test College OSM record",
            url: "https://www.openstreetmap.org/node/100",
          },
        ],
      },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByText("Ask about this analysis", { exact: true }),
  ).toHaveCount(0);
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await page.getByText("Ask about this analysis", { exact: true }).click();
  const questions = page.locator(".evidence-questions");
  await expect(
    questions.getByText(/Selected area.*Test College/),
  ).toBeVisible();
  await questions.getByRole("button", { name: "Why this area?" }).click();
  await expect(questions.getByText(/75 \/ 100/)).toBeVisible();
  await expect(questions.locator("time")).toHaveAttribute(
    "datetime",
    source.dataset_timestamp,
  );
  await expect(
    questions.getByRole("link", { name: "Test College OSM record" }),
  ).toHaveAttribute("href", "https://www.openstreetmap.org/node/100");

  const shortlist = page.getByRole("region", { name: "Areas to check" });
  await shortlist.getByRole("button", { name: "Show all map areas" }).click();
  await shortlist.getByRole("button", { name: /Grid cell A2/ }).click();
  await expect(questions.getByText(/75 \/ 100/)).toHaveCount(0);
  await expect(
    questions.getByText(/Selected area.*Grid cell A2/),
  ).toBeVisible();
  await questions.getByLabel("Your question").fill("Compare A1 and A2");
  await questions.getByLabel("Your question").press("Enter");
  await expect(questions.getByText("Grid cell A2 is unranked.")).toBeVisible();
  expect(calls[0]).toMatchObject({ area_id: "A1", topic: "area" });
  expect(calls[1]).toMatchObject({
    area_id: "A2",
    question: "Compare A1 and A2",
  });
  await questions.getByRole("button", { name: "Why this area?" }).click();
  await expect(
    questions.getByText(/analysis has expired.*Run the analysis again/i),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await page.getByLabel("Business category").selectOption("grocery");
  await expect(questions).toHaveCount(0);
});

test("submits a property for review and shows only reviewed listings on refresh", async ({
  page,
}) => {
  test.slow();
  const analysisId = "c".repeat(32);
  const propertyId = "d".repeat(32);
  const address = "Shop 12, Test Market Road, Kalyan";
  let reviewed = false;
  let submitted = false;
  await page.route("**/api/v1/analysis", (route) =>
    route.fulfill({ json: { ...fixture, analysis_id: analysisId } }),
  );
  await page.route("**/api/v1/property-listings/search", (route) => {
    expect(route.request().postDataJSON()).toEqual({ analysis_id: analysisId });
    return route.fulfill({
      json: reviewed
        ? [
            {
              id: propertyId,
              address,
              postal_code: "421301",
              latitude: testLocation.center[1],
              longitude: testLocation.center[0],
              monthly_rent_inr: 24000,
              deposit_inr: 48000,
              size_sqft: 450,
              reviewed_at: "2026-12-07T04:00:00Z",
              source_url: "https://example.com/listing/source",
              photo_url: "https://example.com/listing/photo.jpg",
              public_contact: null,
            },
          ]
        : [],
    });
  });
  await page.route("**/api/v1/property-listings", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      analysis_id: analysisId,
      address,
      postal_code: "421301",
      monthly_rent_inr: 24000,
      deposit_inr: 48000,
      size_sqft: 450,
      availability: "available",
      authorized: true,
      share_contact: false,
      source_url: "https://example.com/listing/source",
    });
    submitted = true;
    return route.fulfill({
      status: 201,
      json: { id: propertyId, status: "pending" },
    });
  });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByText("Commercial properties", { exact: true }),
  ).toHaveCount(0);
  await selectTestLocation(page);
  await page.getByLabel("Business category").selectOption("cafe");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await page.getByText("Commercial properties", { exact: true }).click();
  const panel = page.locator(".property-listings");
  await expect(panel.getByText(/No verified listings/)).toBeVisible();
  await panel
    .getByText("Submit a property for review", { exact: true })
    .click();
  await panel.getByLabel("Full unit address").fill(address);
  await panel.getByLabel("PIN code").fill("421301");
  await panel
    .getByLabel("Availability", { exact: true })
    .selectOption("available");
  await panel
    .getByLabel("Latitude", { exact: true })
    .fill(String(testLocation.center[1]));
  await panel
    .getByLabel("Longitude", { exact: true })
    .fill(String(testLocation.center[0]));
  await panel.getByLabel("Monthly asking rent").fill("24000");
  await panel.getByLabel("Size (sq ft)").fill("450");
  await panel
    .getByLabel("Public evidence link")
    .fill("https://example.com/listing/source");
  await panel.getByText("Deposit, photo and contact").click();
  await panel.getByLabel("Deposit (₹)").fill("48000");
  await panel.getByLabel(/permission to submit this address/).check();
  await panel.getByRole("button", { name: "Send for review" }).click();
  await expect(panel.getByRole("status")).toContainText("Submitted for review");
  expect(submitted).toBe(true);
  await expect(
    panel.getByRole("heading", { name: new RegExp(address) }),
  ).toHaveCount(0);
  reviewed = true;
  await panel.getByRole("button", { name: "Refresh listings" }).click();
  await expect(
    panel.getByRole("heading", { name: new RegExp(address) }),
  ).toBeVisible();
  await expect(
    panel.getByText("₹24,000 monthly asking rent · 450 sq ft"),
  ).toBeVisible();
  await expect(panel.locator("#property-availability-label")).toHaveCount(1);
  await expect(panel.locator("time")).toHaveAttribute(
    "datetime",
    "2026-12-07T04:00:00Z",
  );
  await expect(
    panel.getByRole("link", { name: "Listing evidence" }),
  ).toHaveAttribute("href", "https://example.com/listing/source");
  await expect(
    panel.getByRole("link", { name: "View map pin" }),
  ).toHaveAttribute("href", /google\.com\/maps\/search/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
