import { expect, test } from "vitest"
import { cleanPick, filterFilms, defaultFilter, GROUP, isGroupPick, membersOf, pickedBy } from "./stats"

test("placeholders typed for a group watch count as nobody's pick", () => {
  for (const p of ["", "  ", "N/A", "n/a", "NA", "none", "Group", "group watch", "everyone", "-"]) expect(isGroupPick(p)).toBe(true)
  for (const p of ["Ben", "Nadia", "Al"]) expect(isGroupPick(p)).toBe(false)
  expect(cleanPick(" N/A ")).toBe("")
  expect(cleanPick(" Ben ")).toBe("Ben")
})

test("group watches read as such and stay out of the member list", () => {
  const m = { id: 1, seq: 1, title: "The Thing", year: 1982, pick: "", ratings: { Ben: 4 } } as any
  expect(pickedBy(m)).toBe("Group watch")
  expect(pickedBy({ pick: "Ben" })).toBe("Ben's pick")
  expect(membersOf([m], [])).toEqual(["Ben"])
  const other = { ...m, id: 2, seq: 2, title: "Batman", pick: "Phillip" }
  expect(filterFilms([m, other], { ...defaultFilter, picker: GROUP }).map(x => x.title)).toEqual(["The Thing"])
})
