import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { reverseGeocodePlace, searchPlaceCandidates } from "../src/lib/geocode.js";
import { isValidPhilippinesPoint } from "../src/lib/placeValidation.js";

test("Philippines place points accept boundary coordinates and reject invalid inputs", () => {
  assert.equal(isValidPhilippinesPoint({ lat: 4, lng: 116, label: "South" }), true);
  assert.equal(isValidPhilippinesPoint({ lat: 21.5, lng: 127, label: "North" }), true);
  assert.equal(isValidPhilippinesPoint({ lat: 3.99, lng: 121, label: "Outside" }), false);
  assert.equal(isValidPhilippinesPoint({ lat: 14, lng: 127.01, label: "Outside" }), false);
  assert.equal(isValidPhilippinesPoint({ lat: "14", lng: 121, label: "String coordinates" }), false);
  assert.equal(isValidPhilippinesPoint({ lat: 14, lng: 121, label: " ".repeat(201) }), false);
  assert.equal(isValidPhilippinesPoint([14, 121, "Place"]), false);
});

test("place candidate search shares explicit query results and returns normalized candidates", async () => {
  const originalFetch = globalThis.fetch;
  const originalContact = process.env.NOMINATIM_CONTACT;
  const calls = [];
  process.env.NOMINATIM_CONTACT = "place-search-test@example.test";
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      json: async () => Array.from({ length: 6 }, (_, index) => ({
        osm_type: "node",
        osm_id: index + 1,
        name: `Terminal ${index + 1}`,
        display_name: `Terminal ${index + 1}, Philippines`,
        lat: `${14 + index / 100}`,
        lon: `${121 + index / 100}`,
        category: "amenity",
      })),
    };
  };

  try {
    const candidates = await searchPlaceCandidates("PITX search test 849");
    const cachedCandidates = await searchPlaceCandidates(" pitx   SEARCH TEST 849 ");
    assert.equal(candidates.length, 5);
    assert.deepEqual(cachedCandidates, candidates);
    assert.deepEqual(candidates[0], {
      id: "node_1",
      name: "Terminal 1",
      display_name: "Terminal 1, Philippines",
      lat: 14,
      lng: 121,
      category: "amenity",
    });
    assert.equal(calls.length, 1);
    const requestUrl = new URL(calls[0].url);
    assert.equal(requestUrl.searchParams.get("format"), "jsonv2");
    assert.equal(requestUrl.searchParams.get("limit"), "5");
    assert.equal(requestUrl.searchParams.get("countrycodes"), "ph");
    assert.equal(requestUrl.searchParams.get("q"), "PITX search test 849");
    assert.equal(calls[0].options.headers["Accept-Language"], "en");
    assert.equal(
      calls[0].options.headers["User-Agent"],
      "RutaPH/1.0 (place-search-test@example.test)"
    );
    assert.ok(calls[0].options.signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalContact === undefined) delete process.env.NOMINATIM_CONTACT;
    else process.env.NOMINATIM_CONTACT = originalContact;
  }
});

test("place candidate search returns an empty list for short or failed lookups", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    throw new Error("network unavailable");
  };

  try {
    assert.deepEqual(await searchPlaceCandidates("  ab "), []);
    assert.deepEqual(await searchPlaceCandidates("failed place search 849"), []);
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reverse lookup uses rounded coordinates, shared Nominatim identity, and a 24-hour cache", async () => {
  const originalFetch = globalThis.fetch;
  const originalContact = process.env.NOMINATIM_CONTACT;
  const calls = [];
  process.env.NOMINATIM_CONTACT = "reverse-test@example.test";
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      json: async () => ({
        display_name: "Aguinaldo Highway, Bacoor, Cavite, Philippines",
        address: { road: "Aguinaldo Highway", suburb: "Bacoor" },
      }),
    };
  };

  try {
    const place = await reverseGeocodePlace(14.45934, 120.95678);
    const cachedPlace = await reverseGeocodePlace(14.45931, 120.95672);
    assert.deepEqual(place, {
      label: "Near Aguinaldo Highway, Bacoor",
      display_name: "Aguinaldo Highway, Bacoor, Cavite, Philippines",
    });
    assert.deepEqual(cachedPlace, place);
    assert.equal(calls.length, 1);
    const requestUrl = new URL(calls[0].url);
    assert.equal(requestUrl.pathname, "/reverse");
    assert.equal(requestUrl.searchParams.get("format"), "jsonv2");
    assert.equal(requestUrl.searchParams.get("lat"), "14.459");
    assert.equal(requestUrl.searchParams.get("lon"), "120.957");
    assert.equal(requestUrl.searchParams.get("zoom"), "17");
    assert.equal(
      calls[0].options.headers["User-Agent"],
      "RutaPH/1.0 (reverse-test@example.test)"
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalContact === undefined) delete process.env.NOMINATIM_CONTACT;
    else process.env.NOMINATIM_CONTACT = originalContact;
  }
});

test("reverse lookup returns and caches its general fallback when Nominatim fails", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("network unavailable");
  };

  try {
    assert.deepEqual(await reverseGeocodePlace(Number.NaN, 121), {
      label: "My current location",
    });
    const place = await reverseGeocodePlace(14.461, 120.958);
    const cachedPlace = await reverseGeocodePlace(14.4614, 120.9584);
    assert.deepEqual(place, { label: "My current location" });
    assert.deepEqual(cachedPlace, place);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("place search route requires authentication and rejects queries shorter than three characters", async () => {
  const routes = await readFile(new URL("../src/routes/places.js", import.meta.url), "utf8");
  assert.match(routes, /router\.get\("\/search", requireAuth/);
  assert.match(routes, /query\.length < 3/);
  assert.match(routes, /router\.get\("\/reverse", requireAuth, reverseLimiter/);
  assert.match(routes, /lat < 4 \|\| lat > 21\.5 \|\| lng < 116 \|\| lng > 127/);
});
