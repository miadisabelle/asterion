// Who holds a chart, and the Missions on it, as Asterion reads them.
//
// stc contract version 2 (@medicine-wheel/ontology-core 0.34) lets a chart entity
// name its steward, the person who holds the chart, and its co-stewards, and carry
// the Mission live on it (`mission`) and the Missions that ended (`missionHistory`,
// oldest first). A Mission is one attempt at the chart's steps, started by a factory
// request a person approved. Specification: jgwill/Miadi rispecs/factory-charts/
// (miadisabelle/asterion#24). The keeper, the agent that writes the memory, is a
// third thing: the project's seat, shown as "Kept by".
//
// A Mission's session names a host, a directory, a tmux pane and a resume command.
// It is for signed-in writers only, as a delay's is (delayed-resolution.mjs): the
// tension rows never carry it, and entity metadata loses it on its way to anyone
// else (publicEntity).
//
// Plain ESM with no node imports, so the mapper, the data layer and the pages
// share it.

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** A Mission record without its session. */
export function publicMission(record) {
  if (!isObject(record) || !('session' in record)) return record
  const { session: _session, ...rest } = record
  return rest
}

/**
 * The steward, co-stewards and Missions a chart entity's metadata carries, as the
 * record keeps them, each Mission without its session. Only the keys the record has,
 * so a chart that names none of them projects as it did before.
 */
export function holdersOf(metadata) {
  if (!isObject(metadata)) return {}
  const out = {}
  if (isObject(metadata.steward)) out.steward = metadata.steward
  if (Array.isArray(metadata.coStewards)) out.coStewards = metadata.coStewards.filter(isObject)
  if (isObject(metadata.mission)) out.mission = publicMission(metadata.mission)
  if (Array.isArray(metadata.missionHistory)) out.missionHistory = metadata.missionHistory.filter(isObject).map(publicMission)
  return out
}

/** Entity metadata without the session of any Mission it carries, live or ended. */
export function withoutMissionSessions(metadata) {
  if (!isObject(metadata)) return metadata
  const { mission, missionHistory } = metadata
  const touches = (isObject(mission) && 'session' in mission)
    || (Array.isArray(missionHistory) && missionHistory.some((m) => isObject(m) && 'session' in m))
  if (!touches) return metadata
  return {
    ...metadata,
    ...(isObject(mission) ? { mission: publicMission(mission) } : {}),
    ...(Array.isArray(missionHistory) ? { missionHistory: missionHistory.map(publicMission) } : {}),
  }
}

const asText = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** A person as a page names them: their name when the record carries one, else their id. */
export const personLabel = (p) => (isObject(p) ? asText(p.name) ?? asText(p.personId) : null)

/** A Mission has ended when it says how or when (the contract's missionEnded). */
export const missionEnded = (m) => isObject(m) && (asText(m.ending) !== null || asText(m.endedAt) !== null)

/**
 * What a chart page shows from a tension's metadata: the steward, the co-stewards,
 * the live Mission and the ended ones (newest first), and what breaks the Mission
 * rules. `projected` says whether the chart comes from a memory, so a page can say
 * that the record names no steward rather than say nothing.
 */
export function chartHoldersOf(metadata) {
  const m = isObject(metadata) ? metadata : {}
  const steward = isObject(m.steward) && personLabel(m.steward) ? m.steward : null
  const coStewards = Array.isArray(m.coStewards) ? m.coStewards.filter((p) => personLabel(p)) : []
  const live = isObject(m.mission) && asText(m.mission.missionId) && !missionEnded(m.mission) ? m.mission : null
  const ended = (Array.isArray(m.missionHistory) ? m.missionHistory : [])
    .filter((x) => isObject(x) && asText(x.missionId))
    .slice()
    .reverse()
  const problems = Array.isArray(m.missionProblems) ? m.missionProblems.filter((p) => typeof p === 'string') : []
  return { steward, coStewards, live, ended, problems }
}
