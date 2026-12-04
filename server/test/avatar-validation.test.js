import test from "node:test";
import assert from "node:assert/strict";
import { detectAvatarFileType } from "../src/lib/avatarValidation.js";

test("accepts supported avatar file signatures", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const webp = Buffer.from("RIFF0000WEBP", "ascii");

  assert.deepEqual(detectAvatarFileType("image/jpeg", Buffer.from([0xff, 0xd8, 0xff])), { ext: "jpg" });
  assert.deepEqual(detectAvatarFileType("image/png", png), { ext: "png" });
  assert.deepEqual(detectAvatarFileType("image/webp", webp), { ext: "webp" });
});

test("rejects renamed non-images, mismatched MIME types, and truncated signatures", () => {
  const pdf = Buffer.from("%PDF-1.7", "ascii");
  const jpeg = Buffer.from([0xff, 0xd8, 0xff]);

  assert.equal(detectAvatarFileType("image/jpeg", pdf), null);
  assert.equal(detectAvatarFileType("image/png", jpeg), null);
  assert.equal(detectAvatarFileType("image/png", Buffer.from([0x89, 0x50, 0x4e])), null);
  assert.equal(detectAvatarFileType("application/pdf", pdf), null);
});
