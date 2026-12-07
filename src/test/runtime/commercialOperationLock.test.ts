import * as assert from "assert";
import { runCommercialOperation } from "../../product/capabilities/onlineActivation/commercialOperationLock.js";

suite("Commercial operation queue", () => {
  test("serializes mutations and recovers after a rejected operation", async () => {
    const events: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const first = runCommercialOperation(async () => { events.push("first"); await gate; throw new Error("test rejection"); });
    const rejected = assert.rejects(first, /test rejection/);
    const second = runCommercialOperation(async () => { events.push("second"); });
    await Promise.resolve();
    assert.deepStrictEqual(events, ["first"]);
    release();
    await rejected;
    await second;
    assert.deepStrictEqual(events, ["first", "second"]);
  });

  test("a pending post-mutation UI interaction does not block background verification", async () => {
    let dismiss!: () => void;
    const notification = new Promise<void>(resolve => { dismiss = resolve; });
    const events: string[] = [];
    const command = (async () => {
      await runCommercialOperation(async () => { events.push("mutation"); });
      await notification;
      events.push("notification dismissed");
    })();
    try {
      await runCommercialOperation(async () => { events.push("refresh"); });
      assert.deepStrictEqual(events, ["mutation", "refresh"]);
    } finally { dismiss(); }
    await command;
    assert.deepStrictEqual(events, ["mutation", "refresh", "notification dismissed"]);
  });
});
