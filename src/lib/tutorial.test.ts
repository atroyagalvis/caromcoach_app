import test from "node:test";
import assert from "node:assert/strict";
import {
  TUTORIAL_STEPS,
  TUTORIAL_STORAGE_KEY,
  TUTORIAL_VERSION,
  clampTutorialStep,
  markTutorialSeen,
  readTutorialState,
  resetTutorialState,
  shouldShowFirstTimeTutorial,
  type StorageLike,
} from "./tutorial.ts";

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

test("shouldShowFirstTimeTutorial returns true on empty storage and false after completed or skipped", () => {
  const storage = createMemoryStorage();

  assert.equal(shouldShowFirstTimeTutorial(storage), true);
  assert.equal(readTutorialState(storage), null);

  const saved = markTutorialSeen("completed", storage, 1700000000000);
  assert.deepEqual(saved, {
    version: TUTORIAL_VERSION,
    status: "completed",
    updatedAt: 1700000000000,
  });
  assert.equal(shouldShowFirstTimeTutorial(storage), false);
  assert.deepEqual(readTutorialState(storage), saved);

  resetTutorialState(storage);
  assert.equal(shouldShowFirstTimeTutorial(storage), true);

  markTutorialSeen("skipped", storage, 1700000001000);
  assert.equal(shouldShowFirstTimeTutorial(storage), false);
  assert.equal(readTutorialState(storage)?.status, "skipped");
});

test("shouldShowFirstTimeTutorial handles corrupt JSON, outdated versions, and throwing storage", () => {
  const storage = createMemoryStorage();

  storage.setItem(TUTORIAL_STORAGE_KEY, "{not-valid-json");
  assert.equal(readTutorialState(storage), null);
  assert.equal(shouldShowFirstTimeTutorial(storage), true);

  storage.setItem(
    TUTORIAL_STORAGE_KEY,
    JSON.stringify({
      version: TUTORIAL_VERSION - 1,
      status: "completed",
      updatedAt: 123,
    })
  );
  assert.equal(shouldShowFirstTimeTutorial(storage), true);

  storage.setItem(
    TUTORIAL_STORAGE_KEY,
    JSON.stringify({
      version: TUTORIAL_VERSION,
      status: "invalid_status",
      updatedAt: 123,
    })
  );
  assert.equal(readTutorialState(storage), null);
  assert.equal(shouldShowFirstTimeTutorial(storage), true);

  const throwingStorage: StorageLike = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("QuotaExceededError");
    },
    removeItem() {
      throw new Error("SecurityError");
    },
  };

  assert.equal(shouldShowFirstTimeTutorial(throwingStorage), true);
  assert.doesNotThrow(() => markTutorialSeen("completed", throwingStorage));
  assert.doesNotThrow(() => resetTutorialState(throwingStorage));
});

test("clampTutorialStep bounds out-of-range and non-finite indices", () => {
  assert.equal(clampTutorialStep(-5), 0);
  assert.equal(clampTutorialStep(0), 0);
  assert.equal(clampTutorialStep(2), 2);
  assert.equal(clampTutorialStep(99), TUTORIAL_STEPS.length - 1);
  assert.equal(clampTutorialStep(Number.NaN), 0);
  assert.equal(clampTutorialStep(1.9, 5), 1);
  assert.equal(clampTutorialStep(2, 0), 0);
});

test("TUTORIAL_STEPS defines unique non-empty steps covering core app workflows", () => {
  assert.ok(TUTORIAL_STEPS.length >= 4);
  const ids = new Set(TUTORIAL_STEPS.map((s) => s.id));
  assert.equal(ids.size, TUTORIAL_STEPS.length);
  for (const step of TUTORIAL_STEPS) {
    assert.ok(step.title.trim().length > 0);
    assert.ok(step.subtitle.trim().length > 0);
    assert.ok(step.highlights.length > 0);
    assert.ok(step.tip.trim().length > 0);
  }
});
