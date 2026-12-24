import test from "node:test";
import assert from "node:assert/strict";
import {
  computeScaledDimensions,
  describeCameraError,
  shouldPreferNativeCameraCapture,
} from "./imageUtils.ts";

test("computeScaledDimensions preserves aspect ratio for landscape photos", () => {
  assert.deepEqual(computeScaledDimensions(4000, 3000, 800), {
    width: 800,
    height: 600,
  });
});

test("computeScaledDimensions preserves aspect ratio for portrait photos", () => {
  assert.deepEqual(computeScaledDimensions(3000, 4000, 800), {
    width: 600,
    height: 800,
  });
});

test("computeScaledDimensions does not upscale images smaller than maxDim", () => {
  assert.deepEqual(computeScaledDimensions(640, 480, 800), {
    width: 640,
    height: 480,
  });
});

test("computeScaledDimensions throws on invalid dimensions", () => {
  assert.throws(() => computeScaledDimensions(0, 480, 800));
  assert.throws(() => computeScaledDimensions(640, -10, 800));
  assert.throws(() => computeScaledDimensions(Number.NaN, 100, 800));
});

test("shouldPreferNativeCameraCapture detects mobile vs desktop user agents", () => {
  assert.equal(
    shouldPreferNativeCameraCapture(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36"
    ),
    true
  );
  assert.equal(
    shouldPreferNativeCameraCapture(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15"
    ),
    true
  );
  assert.equal(
    shouldPreferNativeCameraCapture(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0"
    ),
    false
  );
});

test("describeCameraError returns helpful messages for common getUserMedia errors", () => {
  assert.match(
    describeCameraError({ name: "NotAllowedError" }),
    /permission was denied/i
  );
  assert.match(
    describeCameraError({ name: "NotFoundError" }),
    /no camera was found/i
  );
  assert.match(
    describeCameraError({ name: "NotReadableError" }),
    /in use by another app/i
  );
  assert.match(
    describeCameraError(new Error("Custom hardware fault")),
    /Custom hardware fault/
  );
});
