import { expect, test } from "vitest"
import { lockKey, unlockKey } from "./seal"
import { pack, unpack } from "./planPack"

test("a long plan packs small, locks, and comes back the same; older plain saves still read", async () => {
  const json = JSON.stringify({ groups: Array.from({ length: 73 }, (_, g) => ({ n: g + 1, films: Array.from({ length: 16 }, (_, i) => ({ title: `Film ${g}-${i}`, blurb: "Why it matters: a long note about the film. ".repeat(2) })) })) })
  const packed = await pack(json)
  expect(packed.startsWith("z1:")).toBe(true)
  expect(packed.length).toBeLessThan(json.length / 3)
  const locked = await lockKey(packed, "my phrase")
  expect(await unpack((await unlockKey(locked, "my phrase"))!)).toBe(json)
  expect(await unpack('{"groups":[]}')).toBe('{"groups":[]}')
})
