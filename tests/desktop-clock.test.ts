import assert from "node:assert/strict";
import test from "node:test";
import {
  getDelayUntilNextClockRefresh,
  getMenuBarClockRefreshMs,
  startDesktopClock,
} from "../lib/desktop-clock";

test("digital clock refresh cadence follows its visible precision", () => {
  assert.equal(
    getMenuBarClockRefreshMs({
      clockStyle: "digital",
      flashSeparators: false,
      showSeconds: false,
    }),
    60_000
  );
  assert.equal(
    getMenuBarClockRefreshMs({
      clockStyle: "digital",
      flashSeparators: false,
      showSeconds: true,
    }),
    1_000
  );
  assert.equal(
    getMenuBarClockRefreshMs({
      clockStyle: "digital",
      flashSeparators: true,
      showSeconds: true,
    }),
    500
  );
});

test("analog clock ignores stored digital-only refresh preferences", () => {
  assert.equal(
    getMenuBarClockRefreshMs({
      clockStyle: "analog",
      flashSeparators: true,
      showSeconds: true,
    }),
    60_000
  );
});

test("clock refresh delay aligns updates to the next display boundary", () => {
  const twentyNineSecondsPastMinute = Date.UTC(2026, 6, 31, 12, 0, 29, 250);

  assert.equal(
    getDelayUntilNextClockRefresh(twentyNineSecondsPastMinute, 60_000),
    30_750
  );
  assert.equal(getDelayUntilNextClockRefresh(twentyNineSecondsPastMinute, 1_000), 750);
  assert.equal(getDelayUntilNextClockRefresh(twentyNineSecondsPastMinute, 500), 250);
  assert.equal(getDelayUntilNextClockRefresh(Date.UTC(2026, 6, 31, 12), 60_000), 60_000);
});

test("the lock screen refreshes once per minute, aligned to midnight", (t) => {
  const midnight = new Date(2027, 0, 1).getTime();
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: midnight - 250 });
  const page = Object.assign(new EventTarget(), { hidden: false });
  const updates: number[] = [];
  const stop = startDesktopClock((now) => updates.push(now.getTime()), undefined, page);

  t.mock.timers.tick(249);
  assert.deepEqual(updates, [midnight - 250]);
  t.mock.timers.tick(1);
  assert.equal(updates.at(-1), midnight);
  for (let i = 0; i < 3600; i++) t.mock.timers.tick(1000);
  assert.equal(updates.length, 2 + 60);
  stop();
  t.mock.timers.tick(60_000);
  assert.equal(updates.length, 62);
});

test("hidden clocks pause and resume immediately on the original half-second grid", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100 });
  const page = Object.assign(new EventTarget(), { hidden: false });
  const updates: number[] = [];
  const stop = startDesktopClock((now) => updates.push(now.getTime()), 500, page);

  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(60_000);
  assert.deepEqual(updates, [100]);
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(400);
  assert.deepEqual(updates, [100, 60_100, 60_500]);
  stop();
  page.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(500);
  assert.equal(updates.length, 3);
});
