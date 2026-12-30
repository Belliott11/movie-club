import { useCallback, useMemo, useRef, useState } from "react"
import { Collapse } from "@/components/Collapse"
import { PlanList } from "@/components/PlanList"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { LbEntry } from "@/lib/letterboxd"
import { readPlan, seenMatcher } from "@/lib/plan"
import { useStore } from "@/lib/store"
import { usePlan } from "@/lib/usePlan"

/** Only ever shown to the person it belongs to, on their own page. */
export function MyPlan({ name, history }: { name: string; history: LbEntry[] | undefined }) {
  const { suggest } = useStore()
  const { plan, status, save, unlock, lock, remove, setSeen, setWatching } = usePlan(name)
  // the paste box isn't tied to state: a long plan redrawn on every key made typing the passphrase lag
  const box = useRef<HTMLTextAreaElement>(null)
  const [hasText, setHasText] = useState(false)
  const [busy, setBusy] = useState(false)
  const onSuggest = useCallback((f: { title: string; year?: number }) => suggest(f.title, f.year ?? null), [suggest])
  const [pass, setPass] = useState("")
  const [bad, setBad] = useState("")
  const [replacing, setReplacing] = useState(false)
  const [report, setReport] = useState("")
  const seen = useMemo(() => seenMatcher(history, plan?.overrides), [history, plan?.overrides])

  if (status === "loading") return null
  const form = (
    <form className="flex flex-col gap-2" onSubmit={async e => {
      e.preventDefault(); setBad("")
      const text = box.current?.value ?? ""
      setBusy(true)
      let ok = false
      try { ok = await save(text, pass) } catch (err) { setBusy(false); setBad(`Couldn't save the plan: ${(err as Error).message}`); return }
      setBusy(false)
      if (!ok) setBad("Couldn't find any groups in that text. Paste the whole plan, with its \"GROUP 1: ...\" headings."); else {
        const { plan: p, skipped } = readPlan(text)
        const films = p.groups.reduce((t, g) => t + g.films.length, 0)
        setReport(`Saved ${p.groups.length} ${p.groups.length === 1 ? "group" : "groups"} and ${films} ${films === 1 ? "film" : "films"}.${skipped.length ? ` ${skipped.length} film ${skipped.length === 1 ? "line wasn't" : "lines weren't"} under a group heading it could read, starting with "${skipped[0].slice(0, 60)}". Each group needs a heading like "GROUP 4: Name".` : ""}`)
        if (box.current) box.current.value = ""
        setHasText(false); setPass(""); setReplacing(false)
      } }}>
      <textarea ref={box} defaultValue="" onInput={e => setHasText(!!e.currentTarget.value.trim())} rows={5} aria-label="Your watching plan" placeholder="Paste your plan here" className="w-full rounded-lg border border-input bg-transparent p-2.5 text-sm" />
      <div className="flex flex-wrap items-center gap-2">
        <Input type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="Choose a passphrase" aria-label="Passphrase for your plan" autoComplete="new-password" className="h-11 w-56" />
        <Button type="submit" className="h-11 px-4" disabled={busy || pass.length < 4 || !hasText}>{busy ? "Saving…" : "Save my plan"}</Button>
      </div>
      <p className="text-xs text-muted-foreground">Your plan is locked with this passphrase before it's saved, so nobody else in the club (or looking at the database) can read it. You'll need the passphrase on other devices. It can't be reset. A longer passphrase is harder to guess.</p>
      <p className="text-xs text-muted-foreground">Each group starts with a heading like "GROUP 4: Name", then numbered films. Anything beside a film shows as its note, and lines written under a film (a summary, why it matters) show as its blurb.</p>
      {bad && <p role="alert" className="text-sm text-destructive">{bad}</p>}
    </form>
  )

  return (
    <Collapse id="me-plan" title="My watch plan">
    <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">Only you can see this.</p>

      {status === "none" && form}

      {status === "locked" && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={async e => { e.preventDefault(); setBad(""); if (!(await unlock(pass))) setBad("That passphrase is wrong."); else setPass("") }}>
          <Input type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="Passphrase" aria-label="Passphrase for your plan" autoComplete="current-password" className="h-11 w-56" />
          <Button type="submit" className="h-11 px-4" disabled={!pass}>Unlock my plan</Button>
          {bad && <p role="alert" className="w-full text-sm text-destructive">{bad}</p>}
        </form>
      )}

      {status === "open" && plan && (
        <>
          {report && <p role="status" className="text-sm">{report}</p>}
          <PlanList plan={plan} seen={seen} overrides={plan.overrides} onSeen={setSeen} onSuggest={onSuggest} onWatching={setWatching} />
          {replacing ? form : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-11 px-4" onClick={() => setReplacing(true)}>Replace plan</Button>
              <Button variant="ghost" className="h-11 px-4" onClick={lock}>Lock on this device</Button>
              <Button variant="ghost" className="h-11 px-4 text-destructive" onClick={() => { if (confirm("Delete your plan everywhere?")) remove() }}>Delete plan</Button>
            </div>
          )}
        </>
      )}
    </div>
    </Collapse>
  )
}
