import assert from "node:assert/strict";
import test from "node:test";
import { cleanStepLine, validateSnapPoints } from "../src/lib/lineValidation.js";
import { decodePolyline, encodePolyline } from "../src/lib/polyline.js";

test("step with manual points is encoded by the server", () => {
  const result = cleanStepLine({
    line_points: [[14.6, 121], [14.61, 121.01]],
  }, 2);

  assert.equal(result.line_snapped, false);
  assert.deepEqual(result.line_points, [[14.6, 121], [14.61, 121.01]]);
  assert.deepEqual(decodePolyline(result.line_polyline), result.line_points);
});

test("step without line data stores null geometry and an unsnapped state", () => {
  assert.deepEqual(cleanStepLine({}, 1), {
    line_points: null,
    line_polyline: null,
    line_snapped: false,
  });
});

test("step rejects out-of-bounds, malformed, distant, and oversized lines", () => {
  assert.match(
    cleanStepLine({ line_points: [[14, 121], [3.99, 121]] }, 2).error,
    /^Step 2: line is invalid$/
  );
  assert.match(
    cleanStepLine({ line_points: [[14, 121], [14, "121"]] }, 1).error,
    /^Step 1: line is invalid$/
  );
  assert.match(
    cleanStepLine({ line_points: [[4, 116], [21.5, 127]] }, 1).error,
    /^Step 1: line is invalid$/
  );
  assert.match(
    cleanStepLine({
      line_snapped: true,
      line_polyline: "invalid",
    }, 3).error,
    /^Step 3: line is invalid$/
  );
  assert.match(
    cleanStepLine({
      line_polyline: encodePolyline([[0, 0], [1, 1]]),
    }, 3).error,
    /^Step 3: line is invalid$/
  );
  assert.match(
    cleanStepLine({
      line_snapped: true,
      line_polyline: null,
    }, 1).error,
    /^Step 1: line is invalid$/
  );
});

test("step rejects polylines exceeding the vertex limit", () => {
  const points = Array.from({ length: 6000 }, () => [14, 121]);
  assert.match(
    cleanStepLine({ line_polyline: encodePolyline(points) }, 1).error,
    /^Step 1: line is invalid$/
  );
});

test("snap request points require 2 to 25 in-bounds numeric coordinates", () => {
  assert.ok(validateSnapPoints([{ lat: 14.6, lng: 121 }]).error);
  assert.ok(validateSnapPoints([
    { lat: 14.6, lng: 121 },
    { lat: 3.9, lng: 121 },
  ]).error);
  assert.deepEqual(validateSnapPoints([
    { lat: 14.6, lng: 121 },
    { lat: 14.61, lng: 121.01 },
  ]).points, [
    { lat: 14.6, lng: 121 },
    { lat: 14.61, lng: 121.01 },
  ]);
});
