import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { chartHoldersOf, personLabel } from '@/lib/asterion/chart-holders.mjs'
import { dayOf } from '@/lib/asterion/delayed-resolution.mjs'

type Person = { personId?: string; name?: string; since?: string }
type Mission = {
  missionId: string
  startedAt?: string
  startedBy?: string
  run?: string
  endedAt?: string
  endedBy?: string
  ending?: string
  endNote?: string
}

const label = (p: unknown) => personLabel(p) as string | null

/** "since 2026-12-13", or nothing for a time that does not parse. */
const since = (time: unknown) => {
  const day = typeof time === 'string' ? dayOf(time) : null
  return day ? ` since ${day}` : ''
}

/**
 * Who holds this chart and the Missions on it, as its chart memory records them
 * (stc contract 2, miadisabelle/asterion#24). The steward is a person, the keeper
 * ("Kept by") is the agent that writes the memory: two cards, two names. A Mission's
 * session is never in a tension row, so it is never shown here. Asterion writes
 * nothing back: a steward or a Mission is set where the memory is written.
 */
export function HeldByCard({ metadata, projected }: { metadata: Record<string, unknown> | null | undefined; projected: boolean }) {
  const { steward, coStewards, live, ended, problems } = chartHoldersOf(metadata) as {
    steward: Person | null
    coStewards: Person[]
    live: Mission | null
    ended: Mission[]
    problems: string[]
  }
  if (!projected && !steward && !live && ended.length === 0) return null
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Held by</CardTitle>
        <CardDescription>
          {steward ? (
            <>
              {label(steward)}
              {since(steward.since)}
              {coStewards.length > 0 && <>, with {coStewards.map((p) => label(p)).join(', ')}</>}
            </>
          ) : (
            "No steward is named in this chart's record"
          )}
        </CardDescription>
      </CardHeader>
      {(live || ended.length > 0 || problems.length > 0) && (
        <CardContent className="space-y-3 text-sm">
          {live && (
            <div>
              <div className="font-medium">Mission</div>
              <p className="break-all text-muted-foreground">
                {live.missionId}
                {since(live.startedAt)}
                {live.startedBy && <>, asked by {live.startedBy}</>}
              </p>
              {live.run && live.run !== live.missionId && <p className="break-all text-xs text-muted-foreground">run {live.run}</p>}
            </div>
          )}
          {ended.length > 0 && (
            <div>
              <div className="font-medium">Ended Missions</div>
              <ul className="space-y-1 text-muted-foreground">
                {ended.map((m, i) => (
                  <li key={`${m.missionId}-${i}`} className="break-all">
                    {m.missionId}
                    {m.ending ? ` · ${m.ending}` : ''}
                    {typeof m.endedAt === 'string' && dayOf(m.endedAt) ? ` ${dayOf(m.endedAt)}` : ''}
                    {m.endedBy ? ` by ${m.endedBy}` : ''}
                    {m.endNote && <span className="block text-xs">{m.endNote}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {problems.length > 0 && (
            <div className="text-xs text-destructive">
              <div className="font-medium">The record breaks the Mission rules</div>
              <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
