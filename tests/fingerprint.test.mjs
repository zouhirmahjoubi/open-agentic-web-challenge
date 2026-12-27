// The fingerprint is only useful if it is the standard digest, not something close to it:
// another site has to be able to compute the same value and compare.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fingerprint, sha256, SHOWN } from "../js/fingerprint.js";

const hex = (value) => createHash("sha256").update(value).digest("hex");

test("the digest matches the standard SHA-256 of the same bytes", async () => {
  const bytes = new TextEncoder().encode("Paper Agent");
  assert.equal(await sha256(bytes), hex("Paper Agent"));
});

test("an empty page still has a hash, and it is the hash of nothing", async () => {
  assert.equal(await sha256(new Uint8Array()), hex(""));
});

test("two different pages hash differently, and the same page hashes the same", async () => {
  const one = await sha256(new TextEncoder().encode("page one"));
  const two = await sha256(new TextEncoder().encode("page two"));
  const again = await sha256(new TextEncoder().encode("page one"));
  assert.notEqual(one, two);
  assert.equal(one, again);
});

test("a document's fingerprint covers the file and every page", async () => {
  const bytes = new TextEncoder().encode("%PDF-1.4 pretend");
  const print = await fingerprint(bytes, ["first page", "second page"]);
  assert.equal(print.file, hex("%PDF-1.4 pretend"));
  assert.deepEqual(print.pages, [hex("first page"), hex("second page")]);
  assert.equal(print.short, print.file.slice(0, SHOWN));
  assert.equal(print.short.length, SHOWN);
});

test("a sample has no file to hash, so the first page names it", async () => {
  const print = await fingerprint(null, ["a sample page"]);
  assert.equal(print.file, "");
  assert.equal(print.short, hex("a sample page").slice(0, SHOWN));
});

test("a document with no pages is not a crash", async () => {
  const print = await fingerprint(null, []);
  assert.deepEqual(print.pages, []);
  assert.equal(print.short, "");
});
