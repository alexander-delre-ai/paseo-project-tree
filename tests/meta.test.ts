// Run: node tests/meta.test.ts
import assert from "node:assert/strict";
import { checkState, timeAgo } from "../shared/meta.ts";

const s = (status: string) => ({ status });
assert.equal(checkState({ checks: [s("success"), s("failure"), s("pending")] }), "failed");
assert.equal(checkState({ checks: [s("success"), s("skipped"), s("cancelled")] }), "passed");
assert.equal(checkState({ checks: [s("success"), s("pending")] }), "running");
assert.equal(checkState({ checks: [s("weird")] }), "running");
assert.equal(checkState({ checksStatus: "failure" }), "failed");
assert.equal(checkState({ checksStatus: "none" }), null);
assert.equal(checkState({}), null);

const now = Date.parse("2026-12-21T12:00:00Z");
assert.equal(timeAgo(null, now), null);
assert.equal(timeAgo("bad", now), null);
assert.equal(timeAgo("2026-12-21T11:59:30Z", now), "now");
assert.equal(timeAgo("2026-12-21T11:15:00Z", now), "45m");
assert.equal(timeAgo("2026-12-21T10:00:00Z", now), "2h");
assert.equal(timeAgo("2026-12-17T12:00:00Z", now), "4d");
console.log("meta ok");

import { pickTarget } from "../shared/drop.ts";
const project = { id: "p", stack: null, x: 0, y: 0, w: 200, h: 400 };
const stackA = { id: "a", stack: "A", x: 0, y: 40, w: 200, h: 100 };
const rects = [project, stackA];
assert.equal(pickTarget(rects, 50, 80)?.id, "a"); // inside the stack beats the project
assert.equal(pickTarget(rects, 50, 300)?.id, "p"); // loose area of the project
assert.equal(pickTarget(rects, 500, 80), null); // outside everything
console.log("drop ok");

import { compareWorkspaces, type Sort } from "../shared/sort.ts";
const ws = (key: string, o: Partial<{ createdAt: string; lastPromptAt: string; indicator: string; statusEnteredAt: string }>) => ({
  createdAt: null, lastPromptAt: null, indicator: "done", statusEnteredAt: null, ref: { key }, ...o,
});
const order = (sort: Sort, list: ReturnType<typeof ws>[]) =>
  [...list].sort((a, b) => compareWorkspaces(sort, a, b)).map((w) => w.ref.key).join(",");
const old = ws("old", { createdAt: "2026-12-01T00:00:00Z", lastPromptAt: "2026-12-20T00:00:00Z", statusEnteredAt: "2026-12-20T00:00:00Z" });
const fresh = ws("new", { createdAt: "2026-12-10T00:00:00Z", indicator: "running", statusEnteredAt: "2026-12-10T00:00:00Z" });
const asks = ws("ask", { createdAt: "2026-12-05T00:00:00Z", indicator: "needs_input" });
assert.equal(order("created", [old, fresh, asks]), "new,ask,old");
assert.equal(order("lastPrompt", [old, fresh, asks]), "old,new,ask"); // falls back to createdAt
assert.equal(order("status", [old, fresh, asks]), "ask,new,old");
assert.equal(order("statusChange", [asks, fresh, old]), "old,new,ask"); // no status time sorts last
console.log("sort ok");

import { matchesFilter } from "../shared/filter.ts";
import { prState } from "../shared/meta.ts";
const none = { projects: [], labels: [], unlabelled: false, showBackground: false };
const w = (o: Partial<{ background: boolean; project: { key: string } | null; labels: string[] }>) => ({
  background: false, project: { key: "p1" }, labels: [] as string[], ...o,
});
assert.equal(matchesFilter(w({}), none), true);
assert.equal(matchesFilter(w({ background: true }), none), false);
assert.equal(matchesFilter(w({ background: true }), { ...none, showBackground: true }), true);
assert.equal(matchesFilter(w({}), { ...none, projects: ["p2"] }), false);
assert.equal(matchesFilter(w({ project: null }), { ...none, projects: ["p1"] }), false);
assert.equal(matchesFilter(w({ labels: ["a", "b"] }), { ...none, labels: ["b"] }), true); // any-of
assert.equal(matchesFilter(w({ labels: ["a"] }), { ...none, labels: ["b"] }), false);
assert.equal(matchesFilter(w({}), { ...none, labels: ["b"] }), false);
assert.equal(matchesFilter(w({}), { ...none, unlabelled: true }), true);
assert.equal(prState({ isMerged: true, state: "MERGED" }), "merged");
assert.equal(prState({ state: "CLOSED" }), "closed");
assert.equal(prState({ state: "OPEN" }), "open");
console.log("filter ok");

import { moveGroup, orderGroups } from "../shared/order.ts";
assert.deepEqual(orderGroups(["a", "b", "c"], []), ["a", "b", "c"]); // nothing saved: sort order
assert.deepEqual(orderGroups(["a", "b", "c"], ["c", "a"]), ["c", "a", "b"]); // new "b" goes last
assert.deepEqual(orderGroups(["a", "b"], ["gone", "b"]), ["b", "a"]); // stale names are ignored
assert.deepEqual(moveGroup(["a", "b", "c"], "c", "a"), ["c", "a", "b"]);
assert.deepEqual(moveGroup(["a", "b", "c"], "a", null), ["b", "c", "a"]);
assert.deepEqual(moveGroup(["a", "b", "c"], "a", "c"), ["b", "a", "c"]);
console.log("order ok");
