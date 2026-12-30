import { expect, test } from "vitest"
import { filmKey, groupProgress, parsePlan, readPlan, seenMatcher, upNext, upNextAll } from "./plan"

const sample = `WATCHLIST PLAN BY GROUP, some intro
Long hauls to save for weekends or split over two nights: Shoah, Dekalog, Jeanne Dielman.
Movie club candidates already on your watchlist, best saved for the group: Magnolia, Face/Off, Emilia Pérez.

GROUP 1: HALLOWEEN RUN (3 films)
Horror and creepy classics while it is still October.
1. The Thing [canon: TSPDT #208, S&S #118, LB500 #111]
2. Psycho [canon: AFI, TSPDT #24]
3. Black Swan

GROUP 2: MOVEMENT: PRE-CODE HOLLYWOOD (2 films)
Hollywood before the 1934 Production Code.
4. Little Caesar (1931) [added, not on your watchlist]
5. I Am a Fugitive from a Chain Gang

DOUBLE FEATURES (already in the plan, but worth pulling together)
Directors with two films on your list.
Zhang Yimou: Raise the Red Lantern (1991), To Live (1994)
`

test("reads groups, films, years, tags, the club shortlist and the long films", () => {
  const p = parsePlan(sample)
  expect(p.groups.map(g => [g.n, g.title, g.films.length])).toEqual([[1, "HALLOWEEN RUN", 3], [2, "MOVEMENT: PRE-CODE HOLLYWOOD", 2]])
  expect(p.groups[0].blurb).toMatch(/Horror/)
  expect(p.groups[0].films[0]).toMatchObject({ title: "The Thing", canon: "TSPDT #208, S&S #118, LB500 #111" })
  expect(p.groups[1].films[0]).toMatchObject({ title: "Little Caesar", year: 1931, added: true })
  expect(p.club).toEqual(["Magnolia", "Face/Off", "Emilia Pérez"])
  expect(p.long).toEqual(["Shoah", "Dekalog", "Jeanne Dielman"])
  expect(p.groups.flatMap(g => g.films).length).toBe(5) // the double features are not films in a group
})

test("seen films come from the Letterboxd history, with or without a year, and drive progress and the next films", () => {
  const p = parsePlan(sample)
  const seen = seenMatcher([["The Thing", 1982, 5], ["Little Caesar", 1931, null]])
  expect(groupProgress(p.groups[0], seen)).toEqual({ done: 1, total: 3, complete: false })
  expect(groupProgress(p.groups[1], seen).done).toBe(1)
  const next = upNext(p, seen, 2)!
  expect(next.group.n).toBe(1)
  expect(next.films.map(f => f.title)).toEqual(["Psycho", "Black Swan"])
})

test("a correction beats Letterboxd either way", () => {
  const h: [string, number, number | null][] = [["The Thing", 1982, 5]]
  const seen = seenMatcher(h, { [filmKey({ title: "The Thing" })]: false, [filmKey({ title: "Psycho" })]: true })
  expect(seen({ title: "The Thing" })).toBe(false)
  expect(seen({ title: "Psycho" })).toBe(true)
  expect(seen({ title: "Alien" })).toBe(false)
})

const tiered = `WATCH PLAN BY TIER
Work through Tier 1 first, then Tier 2.
CURRENTLY WATCHING, a cap of three groups at a time: Deep dive: Kurosawa, Crime and noir, War. Finish one before opening the next.
Tags show the canon lists a film is on. An asterisk after a title means it is not on your watchlist.

TIER 1: CORE (6 films, 3 groups)
The films most worth seeing first.

GROUP 1: DEEP DIVE: KUROSAWA (2 films)
1. Stray Dog (1949)
2. Sanjuro (1962) [LB500 #488]

GROUP 2: CRIME AND NOIR (1 films)
1. Touch of Evil (1958) [S&S #108, TSPDT #42, LB500 #407]

GROUP 3: CANON: HOLLYWOOD GOLDEN AGE (2 films)
1. Intolerance (1916)* [S&S #225, TSPDT #129]
2. Duck Soup (1933)* [S&S #211]

TIER 2: MAIN (2 films, 2 groups)
The rest of your own watchlist.

GROUP 4: CRIME AND NOIR (1 films)
1. White Heat (1949)

GROUP 5: WAR (1 films)
1. Good Morning, Vietnam (1987)
`

test("a tiered plan keeps its groups, tiers, starred films and the groups to watch now", () => {
  const p = parsePlan(tiered)
  expect(p.groups.map(g => [g.n, g.films.length, g.tier?.n])).toEqual([[1, 2, 1], [2, 1, 1], [3, 2, 1], [4, 1, 2], [5, 1, 2]])
  expect(p.groups[0].tier?.name).toBe("Core")
  expect(p.groups[2].films[0]).toMatchObject({ title: "Intolerance", year: 1916, added: true }) // the asterisk is not part of the title
  expect(p.groups[0].films[0]).toMatchObject({ title: "Stray Dog", year: 1949 })
  expect(p.watching).toEqual([1, 2, 5]) // the first group with each name; War is group 5 here
})

const prioritized = `WATCH PLAN BY GROUP, WITH PRIORITY

66 groups, 751 films. Every film is tagged CORE (195), MAIN (307) or STRETCH (249).
CURRENTLY WATCHING, a cap of three groups at a time: Deep dive: Kurosawa, Samurai, kung fu and Hong Kong action, Crime and noir. Finish one before opening the next.
An asterisk means it is not on your watchlist.

GROUP 1: DEEP DIVE: KUROSAWA (2 films, 2 core)
Two Kurosawa films. 12 Angry Men is not one of them.
1. Stray Dog (1949) [CORE]
2. Sanjuro (1962) [CORE] [LB500 #488]

GROUP 2: SAMURAI, KUNG FU AND HONG KONG ACTION (2 films, 0 core)
Starts with Samurai Rebellion.
1. Samurai Rebellion (1967) [MAIN] [LB500 #173]
2. Battle Royale (2000) [MAIN]

GROUP 3: CRIME AND NOIR (3 films, 1 core)
Classic noir first.
1. The Maltese Falcon (1941) [CORE] [AFI, TSPDT #306]
2. White Heat (1949) [MAIN]
3. Little Caesar (1931)* [STRETCH]

GROUP 4: WAR (1 films, 1 core)
1. Das Boot (1981) [CORE]
`

test("a prioritized plan keeps its groups with 'N core' counts, priority tags, and the groups it says to watch", () => {
  const p = parsePlan(prioritized)
  expect(p.groups.map(g => [g.n, g.films.length])).toEqual([[1, 2], [2, 2], [3, 3], [4, 1]])
  expect(p.groups[2].films.map(f => f.priority)).toEqual(["core", "main", "stretch"])
  expect(p.groups[2].films[2]).toMatchObject({ title: "Little Caesar", year: 1931, added: true })
  expect(p.groups[0].blurb).toMatch(/12 Angry Men/) // a description line, not a film
  expect(p.watching).toEqual([1, 2, 3]) // a group name with commas in it still counts as one; War is not named
})

test("up next lists each group being watched, or the earliest unfinished one", () => {
  const p = parsePlan(prioritized)
  const seen = (f: { title: string }) => f.title === "Stray Dog"
  const now = upNextAll(p, seen)
  expect(now.map(x => [x.group.n, x.films[0].title])).toEqual([[1, "Sanjuro"], [2, "Samurai Rebellion"], [3, "The Maltese Falcon"]])
  expect(upNextAll({ ...p, watching: [4] }, seen).map(x => x.group.n)).toEqual([4])
  expect(upNextAll({ ...p, watching: undefined }, seen).map(x => x.group.n)).toEqual([1])
})

test("looser headings and film lines still read, and a heading it can't read doesn't swallow the rest", () => {
  const { plan, skipped } = readPlan(`## **GROUP 1: Kurosawa (3 films, 1 core, 1 stretch)**
Samurai films and more.
1. Seven Samurai (1954) [CORE]
2) Ran (1985)
- Ikiru (1952)

Group 2 – French New Wave
• Breathless (1960)
* Jules and Jim

DOUBLE FEATURES
1. Paired thing

GROUP 3: WAR (1 film)
1. Come and See (1985)`)
  expect(plan.groups.map(g => [g.n, g.title, g.films.length])).toEqual([[1, "Kurosawa", 3], [2, "French New Wave", 2], [3, "WAR", 1]])
  expect(plan.groups[0].blurb).toBe("Samurai films and more.")
  expect(plan.groups[0].films[0]).toMatchObject({ title: "Seven Samurai", year: 1954, priority: "core" })
  expect(skipped).toEqual(["1. Paired thing"])
})

test("anything written beside a film is kept as its note", () => {
  const { plan } = readPlan(`GROUP 1: Hong Kong (4 films)
1. Hard Boiled (1992) [canon: LB500 #344] — John Woo at full tilt
2. Chungking Express (1994) - watch with Ben [CORE]
3. In the Mood for Love * [added, not on your watchlist]
4. Infernal Affairs – the one The Departed remade`)
  expect(plan.groups[0].films.map(f => [f.title, f.year, f.note])).toEqual([
    ["Hard Boiled", 1992, "John Woo at full tilt · canon: LB500 #344"],
    ["Chungking Express", 1994, "watch with Ben"],
    ["In the Mood for Love", undefined, "added, not on your watchlist"],
    ["Infernal Affairs", undefined, "the one The Departed remade"],
  ])
  expect(plan.groups[0].films[2].added).toBe(true)
})

test("lines under a film become its blurb, and notes beside the year are kept", () => {
  const { plan } = readPlan(`GROUP 1: Kurosawa (3 films)
The essentials.
1. Ran (1985, Kurosawa)
King Lear in feudal Japan.
Why it matters: his last epic, and the color is unreal.
2. Ikiru (Japan, 1952) [CORE]
3. Rashomon (1950)`)
  const [ran, ikiru, rash] = plan.groups[0].films
  expect(plan.groups[0].blurb).toBe("The essentials.")
  expect(ran).toMatchObject({ title: "Ran", year: 1985, note: "Kurosawa", blurb: "King Lear in feudal Japan.\nWhy it matters: his last epic, and the color is unreal." })
  expect(ikiru).toMatchObject({ title: "Ikiru", year: 1952, note: "Japan", priority: "core" })
  expect(rash.blurb).toBeUndefined()
})

test("the plan's own layout: PART sections, priority as the first word, director beside the year", () => {
  const { plan, skipped } = readPlan(`WATCH PLAN BY GROUP, WITH PRIORITY

73 groups in 9 parts, 1144 films: 44 seen, 1100 left to watch.

PART 1: START HERE: YOUR STRONGEST TASTES
Crime, war, westerns and Japanese films first.

GROUP 1: DEEP DIVE: KUROSAWA (5 films)
Kurosawa films from your watchlist.
1. The Bad Sleep Well (1960, Kurosawa) — core, Criterion
A man marries into a corrupt company to avenge his father.
Why it matters: it shows him as a sharp critic of postwar corporate Japan.
3. Stray Dog (1949) — core, seen 3.5, Criterion

PART 2: SILENT CINEMA AND CLASSIC HOLLYWOOD
Silent films, then the studio era.

GROUP 9: CANON: SILENT AND EARLY SOUND (13 films)
9. Greed (1924) — stretch, S&S #185, TSPDT #114, not on watchlist
Stroheim's ruthless epic of greed.
16. M*A*S*H (1970) — main
10. BPM (Beats Per Minute) (2017) — main, not on watchlist`)
  expect(skipped).toEqual([])
  expect(plan.groups.map(g => [g.n, g.title, g.tier?.n, g.films.length])).toEqual([[1, "DEEP DIVE: KUROSAWA", 1, 2], [9, "CANON: SILENT AND EARLY SOUND", 2, 3]])
  expect(plan.groups[1].tier?.name).toBe("Silent cinema and classic hollywood")
  const [bad, stray] = plan.groups[0].films
  expect(bad).toMatchObject({ title: "The Bad Sleep Well", year: 1960, priority: "core", note: "Kurosawa · Criterion" })
  expect(bad.blurb).toContain("Why it matters")
  expect(stray).toMatchObject({ title: "Stray Dog", priority: "core", note: "seen 3.5, Criterion" })
  expect(plan.groups[1].films.map(f => [f.title, f.year, f.priority])).toEqual([["Greed", 1924, "stretch"], ["M*A*S*H", 1970, "main"], ["BPM (Beats Per Minute)", 2017, "main"]])
})
