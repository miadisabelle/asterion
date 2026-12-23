// Who holds a chart and the Missions on it (stc contract 2, miadisabelle/asterion#24):
// the mapper keeps the steward, co-stewards and Missions of the published contract
// fixture in tensions.metadata, without any Mission's session, and the chart page
// shows them under "Held by".

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MAPPER_VERSION, applyProjection, holderMetadata, planProjection } from '../lib/asterion/coaia-projection.mjs'
import { chartHoldersOf, holdersOf, withoutMissionSessions } from '../lib/asterion/chart-holders.mjs'
import { publicEntity } from '../lib/asterion/delayed-resolution.mjs'
import { APP, loadTs } from './lib/load-ts.mjs'

// The store the contract publishes for its Mission readers: three charts, one steward with a
// co-steward, a live Mission with one declined and one closed before it, and a closed one.
const FIXTURE = new URL(import.meta.resolve('@medicine-wheel/ontology-core/fixtures/stc/missions.jsonl'))
const fixture = () => readFileSync(FIXTURE, 'utf8')
const real = (file) => `export * from '${pathToFileURL(join(APP, file)).href}'`

const chartOf = (plan, chartId) => plan.charts.find((c) => c.chartId === chartId)

test('mapper 10 reads the contract from the wheel', () => {
  assert.equal(MAPPER_VERSION, 10)
})

test("the published fixture: each chart keeps its steward, co-stewards and Missions as the record holds them", () => {
  const plan = planProjection(fixture())
  assert.equal(plan.charts.length, 3)
  const a = chartOf(plan, 'chart_1797199000000')
  assert.equal(a.steward.personId, 'person-steward-0001')
  assert.equal(a.coStewards.length, 1)
  assert.equal(a.coStewards[0].personId, 'person-costeward-0002')
  assert.ok(!('mission' in a) && !('missionHistory' in a), 'a chart with no Mission carries none')

  const b = chartOf(plan, 'chart_1797199000001')
  assert.equal(b.mission.missionId, 'run_request:00000000-0000-4000-8000-000000000004')
  assert.deepEqual(b.missionHistory.map((m) => m.ending), ['declined', 'closed'])
  assert.deepEqual(b.mission['x-future-key'], { kept: true }, 'a key the contract does not know is kept')

  const c = chartOf(plan, 'chart_1797199000002')
  assert.equal(c.steward.personId, 'person-costeward-0002')
  assert.deepEqual(c.missionHistory.map((m) => m.ending), ['closed'])
  assert.deepEqual(plan.missionProblems, [], 'the fixture keeps the Mission rules')
})

test('no Mission in the plan carries its session', () => {
  const plan = planProjection(fixture())
  assert.ok(fixture().includes('"session"'), 'the fixture has sessions to withhold')
  for (const c of plan.charts) {
    for (const m of [c.mission, ...(c.missionHistory ?? [])].filter(Boolean)) assert.ok(!('session' in m), `${c.chartId} ${m.missionId}`)
  }
})

test('a chart that names no steward and no Mission projects without any of these keys', () => {
  const memory = [
    { type: 'entity', name: 'chart_1_chart', entityType: 'structural_tension_chart', observations: ['Chart one'], metadata: { chartId: 'chart_1', level: 0 } },
    { type: 'entity', name: 'chart_1_desired_outcome', entityType: 'desired_outcome', observations: ['A page'], metadata: { chartId: 'chart_1' } },
  ]
  const [chart] = planProjection(memory).charts
  for (const k of ['steward', 'coStewards', 'mission', 'missionHistory', 'missionProblems']) assert.ok(!(k in chart), k)
  assert.deepEqual(holderMetadata(chart), {})
})

test('a record that breaks the Mission rules is projected, with what breaks', () => {
  const lines = fixture().split('\n').filter(Boolean).map((l) => JSON.parse(l))
  const b = lines.find((r) => r.name === 'chart_1797199000001_chart')
  b.metadata.mission = { ...b.metadata.mission, endedAt: '2026-12-14T00:00:00.000Z' }
  const plan = planProjection(lines)
  const [problem] = plan.missionProblems
  assert.equal(problem.chartId, 'chart_1797199000001')
  assert.match(problem.problems[0], /has ended, so it belongs in missionHistory/)
  assert.equal(chartHoldersOf(holderMetadata(chartOf(plan, 'chart_1797199000001'))).live, null, 'an ended Mission is not shown as live')
})

test('the write path keeps the holders in tensions.metadata beside the source, never a session', async () => {
  const calls = []
  const sql = { query: async (q, p = []) => { calls.push({ q, p }); return /RETURNING/.test(q) ? [{ id: `row-${calls.length}` }] : [] } }
  const plan = planProjection(fixture())
  await applyProjection(sql, plan, { project: { id: 'p1', external_id: 'fixture', metadata: {} }, actor: { type: 'test', id: 'test' } })
  const rows = calls.filter((c) => /INSERT INTO asterion\.tensions/.test(c.q))
  assert.equal(rows.length, 3)
  const meta = Object.fromEntries(rows.map((r) => [r.p[0], JSON.parse(r.p[16])]))
  assert.equal(meta.chart_1797199000000.steward.name, 'The steward')
  assert.equal(meta.chart_1797199000001.mission.missionId, 'run_request:00000000-0000-4000-8000-000000000004')
  assert.equal(meta.chart_1797199000001.missionHistory.length, 2)
  assert.equal(meta.chart_1797199000001.source.system, 'coaia-narrative')
  assert.ok(rows.every((r) => !String(r.p[16]).includes('"session"')), 'no tension row carries a session')
})

test("an anonymous viewer's entity loses every Mission's session, and nothing else", () => {
  const chart = fixture().split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((r) => r.name === 'chart_1797199000001_chart')
  assert.ok(chart.metadata.mission.session)
  const pub = publicEntity(chart)
  assert.ok(!JSON.stringify(pub).includes('"session"'))
  assert.equal(pub.metadata.mission.missionId, chart.metadata.mission.missionId)
  assert.equal(pub.metadata.steward.personId, 'person-steward-0001')
  assert.equal(chart.metadata.mission.session.tmux, 'fixture-mission-a', 'the stored record is not changed')
  const plain = { name: 'x', metadata: { chartId: 'x' } }
  assert.equal(withoutMissionSessions(plain.metadata), plain.metadata)
  assert.deepEqual(holdersOf(undefined), {})
})

test('the chart page says who holds the chart, the live Mission and the ended ones, newest first', async () => {
  const { HeldByCard } = await loadTs('components/asterion/chart-holders.tsx', {
    '@/components/ui/card': `import { createElement } from 'react'
      const el = (tag) => ({ children, className }) => createElement(tag, { className }, children)
      export const Card = el('section'), CardHeader = el('header'), CardTitle = el('h3'), CardDescription = el('p'), CardContent = el('div')`,
    '@/lib/asterion/chart-holders.mjs': real('lib/asterion/chart-holders.mjs'),
    '@/lib/asterion/delayed-resolution.mjs': real('lib/asterion/delayed-resolution.mjs'),
  })
  const plan = planProjection(fixture())
  const render = (chartId) => renderToStaticMarkup(createElement(HeldByCard, { metadata: holderMetadata(chartOf(plan, chartId)), projected: true }))

  const a = render('chart_1797199000000')
  assert.match(a, /Held by/)
  assert.match(a, /The steward since 2026-12-13, with A co-steward/)
  assert.ok(!a.includes('Mission'), 'no Mission, no Mission section')

  const b = render('chart_1797199000001')
  assert.match(b, /run_request:00000000-0000-4000-8000-000000000004 since 2026-12-13, asked by person-steward-0001/)
  const closed = b.indexOf('work_proposal:00000000-0000-4000-8000-000000000002')
  const declined = b.indexOf('run_request:00000000-0000-4000-8000-000000000001')
  assert.ok(closed > 0 && declined > closed, 'the Mission that ended last is listed first')
  assert.match(b, /· declined/)
  assert.ok(!b.includes('fixture-mission-a') && !b.includes('factory-host'), 'no session on the page')

  const none = renderToStaticMarkup(createElement(HeldByCard, { metadata: {}, projected: true }))
  assert.match(none, /No steward is named in this chart&#x27;s record/)
  assert.equal(renderToStaticMarkup(createElement(HeldByCard, { metadata: {}, projected: false })), '', 'a chart made on the site has no record to read')
})
