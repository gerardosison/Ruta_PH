import assert from "node:assert/strict";
import test from "node:test";
import { decodePolyline, encodePolyline, lengthMeters } from "../src/lib/polyline.js";

const examplePolyline = "_p~iF~ps|U_ulLnnqC_mqNvxq`@";
const examplePoints = [
  [38.5, -120.2],
  [40.7, -120.95],
  [43.252, -126.453],
];

test("Google encoded-polyline example decodes and re-encodes exactly", () => {
  assert.deepEqual(decodePolyline(examplePolyline), examplePoints);
  assert.equal(encodePolyline(examplePoints), examplePolyline);
});

test("polyline length sums haversine distances", () => {
  assert.ok(lengthMeters([[14.6, 121], [14.61, 121]]) > 1000);
  assert.equal(lengthMeters([[14.6, 121]]), 0);
});

test("polyline decoder rejects malformed encodings", () => {
  assert.throws(() => decodePolyline(""), /non-empty string/);
  assert.throws(() => decodePolyline("~"), /Invalid encoded polyline/);
});
