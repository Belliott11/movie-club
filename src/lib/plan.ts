import { findEntry, type LbEntry } from "./letterboxd"
import { key } from "./stats"

export type PlanFilm = { title: string; year?: number; added?: boolean; canon?: string; priority?: "core" | "main" | "stretch"; /** whatever the plan wrote beside the film: bracketed tags and any note after it */ note?: string; /** the lines written under the film: a summary, why it matters */ blurb?: string }
export type PlanGroup = { n: number; title: string; blurb: string; films: PlanFilm[]; tier?: { n: number; name: string; /** what the plan calls it: Tier or Part */ word?: string } }
/** `overrides` holds the owner's own corrections: true = seen, false = not seen, whatever Letterboxd says. */
export type Plan = { groups: PlanGroup[]; club: string[]; long: string[]; /** group numbers the plan says to work through now */ watching?: number[]; overrides?: Record<string, boolean> }

export const filmKey = (f: { title: string; year?: number }) => key(f.title, f.year ?? 0)

const list = (line: string) => line.slice(line.indexOf(":") + 1).replace(/\.\s*$/, "").split(/,\s+/).map(s => s.trim()).filter(Boolean)

/**
 * Reads a watching plan written as "GROUP 3: NAME (19 films)" headings, a one-line description, then numbered film lines such as
 * "24. Hard Boiled [canon: LB500 #344]" or "65. Intolerance (1916) [added, not on your watchlist]". Anything after the last group
 * (double features, appendices) is ignored. Also picks up a "Movie club candidates ...: A, B, C." line and a "Long hauls ...: A, B." line.
 */
/** A group or tier name without the film count after it ("(19 films, 4 core)") or a trailing note after a dash. */
const cleanHeading = (t: string) => t.replace(/\s*\([^)]*\bfilms?\b[^)]*\)/i, "").replace(/\s+[\u2013\u2014]\s+.*$/, "").replace(/[:.\s*_]+$/, "").trim()

export const parsePlan = (text: string): Plan => readPlan(text).plan

/** The plan, plus how many film-looking lines (numbered or bulleted) it didn't take in, so the page can say so. */
export function readPlan(text: string): { plan: Plan; skipped: string[] } {
  const skipped: string[] = []
  const plan: Plan = { groups: [], club: [], long: [] }
  let cur: PlanGroup | null = null
  let done = false
  let tier: PlanGroup["tier"]
  let watching = "" // the plan's own suggestion, which the owner can change
  for (const raw of text.split(/\r?\n/)) {
    // markdown from a chat or notes app: headings, bold, a table pipe or a quote mark around the line
    const line = raw.trim().replace(/^(?:#{1,6}\s+|>\s*)/, "").replace(/^[*_]{1,3}(?=\S)|(?<=\S)[*_]{1,3}$/g, "").replace(/^[*_]{1,3}(.+?)[*_]{1,3}(?=\s*[([]|$)/, "$1").trim()
    if (!line) continue
    if (/^movie club candidates/i.test(line)) { plan.club = list(line); continue }
    if (/^long hauls/i.test(line)) { plan.long = list(line); continue }
    // "TIER 1: CORE (195 films, 52 groups)" starts a tier; its description line is skipped
    // "TIER 1: CORE (195 films)" or "PART 2: SILENT CINEMA AND CLASSIC HOLLYWOOD" starts a section of groups; its description line is skipped
    const tm = line.match(/^(?:tier|part)\s+(\d+)\s*[:.\u2013\u2014-]\s*(.+)$/i)
    if (tm) { const name = cleanHeading(tm[2]); tier = { n: Number(tm[1]), name: name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(), word: /^part/i.test(line) ? "Part" : "Tier" }; cur = null; done = false; continue }
    // "CURRENTLY WATCHING, a cap of three groups at a time: Deep dive: Kurosawa, Crime and noir, War."
    if (/^currently watching/i.test(line)) { watching = line.replace(/^[^:]*at a time:/i, "").replace(/\.\s+[A-Z].*$/, "").toLowerCase(); continue }
    // "GROUP 3: NAME (19 films)", and looser takes on it: "Group 3 - Name", "GROUP 3. NAME (19 films, 4 core, 2 stretch)"
    const g = line.match(/^group\s+(\d+)\s*[:.\u2013\u2014-]\s*(.+)$/i)
    if (g && cleanHeading(g[2])) { cur = { n: Number(g[1]), title: cleanHeading(g[2]), blurb: "", films: [], tier }; plan.groups.push(cur); done = false; continue }
    // a closing section such as DOUBLE FEATURES (a heading line before the first group, like WATCH PLAN BY TIER, is just a title)
    // (it only pauses reading: a later GROUP or TIER heading picks up again)
    if (plan.groups.length && /^[A-Z][A-Z0-9 &,'()/:-]{8,}$/.test(line) && !/^GROUP/.test(line)) { cur = null; done = true; continue }
    if (done || !cur) { if (/^(?:\d+[.)]|[-*\u2022\u2013])\s+\S/.test(line)) skipped.push(line); continue }
    // "24. Title", "24) Title", or a bullet: "- Title", "* Title", "\u2022 Title"
    const f = line.match(/^(?:\d+[.)]|[-*\u2022\u2013])\s+(.+)$/)
    if (!f) {
      // before the first film it describes the group; after a film it is that film's blurb (a summary, why it matters)
      const last = cur.films.at(-1)
      if (!last) cur.blurb = cur.blurb ? `${cur.blurb} ${line}` : line
      else last.blurb = last.blurb ? `${last.blurb}\n${line}` : line
      continue
    }
    let t = f[1]
    const canon = t.match(/\[canon: ([^\]]+)\]/)?.[1]
    const added = /\[added[^\]]*\]/.test(t)
    const priority = t.match(/\[(CORE|MAIN|STRETCH)\]/)?.[1].toLowerCase() as PlanFilm["priority"]
    // everything written beside the film is kept as its note: bracketed tags (other than the priority, shown on its own) and text after it
    const notes = [...t.matchAll(/\[([^\]]*)\]/g)].map(x => x[1].trim()).filter(x => x && !/^(CORE|MAIN|STRETCH)$/.test(x))
    t = t.replace(/\s*\[[^\]]*\]/g, "").trim()
    const star = /\*(?=\s|$)/.test(t) // an asterisk marks a film that isn't on the owner's watchlist
    t = t.replace(/\s*\*(?=\s|$)/g, "").trim()
    // the year in brackets, alone or with other notes: "(1985)", "(1985, Kurosawa)", "(Kurosawa, 1985)", "(Japan 1985, 162 min)"
    const y = t.match(/\s\(([^()]*?)\b((?:18|19|20)\d{2})\b([^()]*)\)/)
    const title = y ? t.slice(0, y.index).trim() : t
    let rest = y ? t.slice(y.index! + y[0].length) : ""
    const inner = y ? `${y[1]} ${y[3]}`.replace(/^[\s,;:\u2013\u2014-]+|[\s,;:\u2013\u2014-]+$/g, "").replace(/\s*[,;]\s*[,;]?\s*/g, ", ").trim() : ""
    let name = title
    if (!y) { const d = t.match(/\s+[\u2013\u2014]\s+|\s+-\s+|:\s+(?=[a-z])/); if (d) { name = t.slice(0, d.index).trim(); rest = t.slice(d.index! + d[0].length) } }
    rest = rest.replace(/^[\s,;:\u2013\u2014-]+/, "").trim()
    // a priority written as the first word after the film: "— core, Criterion, LB500 #283"
    let pr = priority
    const pm = rest.match(/^(core|main|stretch)\b[,;]?\s*/i)
    if (pm) { pr ??= pm[1].toLowerCase() as PlanFilm["priority"]; rest = rest.slice(pm[0].length).trim() }
    // the note reads: what was in the year's brackets (the director), then what followed the film, then bracketed tags
    notes.unshift(...[inner, rest].filter(Boolean))
    cur.films.push({ title: name, year: y ? Number(y[2]) : undefined, added: added || star || undefined, canon, priority: pr, note: notes.length ? notes.join(" \u00b7 ") : undefined })
  }
  // the groups named under CURRENTLY WATCHING: the first group with each title that the line mentions as a whole phrase (some names contain commas)
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const taken = new Set<string>(), found: number[] = []
  for (const g of plan.groups) {
    const t = g.title.toLowerCase()
    if (!taken.has(t) && new RegExp(`(^|[\\s,:])${esc(t)}(?=$|[\\s,.])`).test(watching)) { taken.add(t); found.push(g.n) }
  }
  if (found.length) plan.watching = found.slice(0, 3)
  return { plan, skipped }
}

const titleKey = (t: string) => key(t, 0).split("|")[0]

/** Whether someone has watched a plan film: their own correction if they made one, otherwise their Letterboxd history. Plan films without a year match on title alone. */
export function seenMatcher(history: LbEntry[] | undefined, overrides: Record<string, boolean> = {}) {
  const titles = new Set((history ?? []).map(e => titleKey(e[0])))
  return (f: { title: string; year?: number }) => overrides[filmKey(f)] ?? (f.year ? !!findEntry(history, f.title, f.year) : titles.has(titleKey(f.title)))
}

export function groupProgress(g: PlanGroup, seen: (f: PlanFilm) => boolean) {
  const done = g.films.filter(seen).length
  return { done, total: g.films.length, complete: done === g.films.length }
}

/** The first films still to watch: from the earliest group that isn't finished. */
/** The next films of every group marked as being watched now (each group's first few unseen films); with none marked, just the earliest unfinished group. */
export function upNextAll(plan: Plan, seen: (f: PlanFilm) => boolean, count = 3) {
  const now = (plan.watching ?? []).flatMap(n => { const g = plan.groups.find(x => x.n === n); return g && g.films.some(f => !seen(f)) ? [{ group: g, films: g.films.filter(f => !seen(f)).slice(0, count) }] : [] })
  if (now.length) return now
  const first = upNext(plan, seen, count)
  return first ? [first] : []
}

export function upNext(plan: Plan, seen: (f: PlanFilm) => boolean, count = 3) {
  const g = plan.groups.find(x => x.films.some(f => !seen(f)))
  return g ? { group: g, films: g.films.filter(f => !seen(f)).slice(0, count) } : null
}
