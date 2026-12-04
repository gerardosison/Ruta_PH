import assert from "node:assert/strict";
import test from "node:test";
import { getRoadPath, snapRoadPath } from "../src/lib/roadpath.js";

test("getRoadPath requests an encoded driving route and handles failures", async () => {
  const originalFetch = globalThis.fetch;
  const originalOsrmUrl = process.env.OSRM_URL;
  const originalContact = process.env.NOMINATIM_CONTACT;
  const calls = [];

  process.env.OSRM_URL = "https://osrm.example.test/";
  process.env.NOMINATIM_CONTACT = "test@example.test";
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      json: async () => ({
        code: "Ok",
        routes: [{ geometry: "encoded", distance: 1250, duration: 300 }],
      }),
    };
  };

  try {
    const route = await getRoadPath(
      { lat: 14.6, lng: 121.0 },
      { lat: 14.7, lng: 121.1 }
    );
    assert.deepEqual(route, {
      polyline: "encoded",
      distance_m: 1250,
      duration_s: 300,
    });
    assert.equal(
      calls[0].url,
      "https://osrm.example.test/route/v1/driving/121,14.6;121.1,14.7?overview=full&geometries=polyline"
    );
    assert.equal(calls[0].options.headers["User-Agent"], "RutaPH/1.0 (test@example.test)");

    globalThis.fetch = async () => { throw new Error("network unavailable"); };
    assert.equal(await getRoadPath({ lat: 14, lng: 121 }, { lat: 15, lng: 122 }), null);
    assert.equal(await getRoadPath({ lat: 91, lng: 121 }, { lat: 15, lng: 122 }), null);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalOsrmUrl === undefined) delete process.env.OSRM_URL;
    else process.env.OSRM_URL = originalOsrmUrl;
    if (originalContact === undefined) delete process.env.NOMINATIM_CONTACT;
    else process.env.NOMINATIM_CONTACT = originalContact;
  }
});

test("snapRoadPath sends all waypoints in one queued OSRM request", async () => {
  const originalFetch = globalThis.fetch;
  const originalOsrmUrl = process.env.OSRM_URL;
  const calls = [];

  process.env.OSRM_URL = "https://osrm.example.test";
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      json: async () => ({
        code: "Ok",
        routes: [{ geometry: "encoded", distance: 1250 }],
      }),
    };
  };

  try {
    const result = await snapRoadPath([
      { lat: 14.6, lng: 121 },
      { lat: 14.61, lng: 121.01 },
      { lat: 14.62, lng: 121.02 },
    ]);

    assert.deepEqual(result, { polyline: "encoded", distance_m: 1250 });
    assert.equal(calls.length, 1);
    assert.equal(
      calls[0].url,
      "https://osrm.example.test/route/v1/driving/121,14.6;121.01,14.61;121.02,14.62?overview=full&geometries=polyline"
    );
    assert.ok(calls[0].options.signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalOsrmUrl === undefined) delete process.env.OSRM_URL;
    else process.env.OSRM_URL = originalOsrmUrl;
  }
});
