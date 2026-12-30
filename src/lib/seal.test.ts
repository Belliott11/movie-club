import { expect, test } from "vitest"
import { lockKey, newSealKeys, openScore, sealScore, unlockKey } from "./seal"

test("a sealed score opens with the host's key and round-trips every half star", async () => {
  const { publicKey, privateKey } = await newSealKeys()
  for (const score of [0.5, 2.5, 3, 4.5, 5]) {
    expect(await openScore(privateKey, await sealScore(publicKey, score))).toBe(score)
  }
})

test("nobody else can open it: a different key gets nothing, and the same score seals differently each time", async () => {
  const host = await newSealKeys(), other = await newSealKeys()
  const a = await sealScore(host.publicKey, 4), b = await sealScore(host.publicKey, 4)
  expect(a).not.toBe(b) // so identical scores can't be spotted by comparing what's stored
  expect(await openScore(other.privateKey, a)).toBeNull()
  expect(await openScore(host.privateKey, "not a real sealed value")).toBeNull()
})

test("anything that isn't a half-star rating comes back null, even with the right key", async () => {
  const { publicKey, privateKey } = await newSealKeys()
  for (const bad of [0, 7, 3.3, -1]) expect(await openScore(privateKey, await sealScore(publicKey, bad))).toBeNull()
})

test("a PIN-locked key opens only with the right PIN", async () => {
  const { privateKey } = await newSealKeys()
  const locked = await lockKey(privateKey, "482913")
  expect(await unlockKey(locked, "482913")).toBe(privateKey)
  expect(await unlockKey(locked, "000000")).toBeNull()
  expect(await unlockKey("junk", "482913")).toBeNull()
})

test("a large text (a long watch plan) locks and unlocks", async () => {
  const big = JSON.stringify(Array.from({ length: 4000 }, (_, i) => ({ title: `Film ${i}`, blurb: "A long blurb about why this film matters. ".repeat(3) })))
  const locked = await lockKey(big, "secret phrase")
  expect(await unlockKey(locked, "secret phrase")).toBe(big)
})
