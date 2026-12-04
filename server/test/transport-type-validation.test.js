import assert from "node:assert/strict";
import test from "node:test";
import { isValidTransportColor } from "../src/lib/transportTypeValidation.js";

test("transport colors accept only six-digit hexadecimal #RRGGBB values", () => {
  assert.equal(isValidTransportColor("#dc2626"), true);
  assert.equal(isValidTransportColor("#DC2626"), true);
  assert.equal(isValidTransportColor("red"), false);
  assert.equal(isValidTransportColor("#fff"), false);
  assert.equal(isValidTransportColor(null), false);
});
