/**
 * Turns the Wrapped statistics into the story: an ordered list of slides.
 * All copy lives here. A slide whose data is too thin is left out, so guests
 * with a handful of matches get a short story instead of empty slides.
 */
import {
  MIN_MATCHES_RATE,
  MIN_PAIR_MATCHES,
  TITLE_MIN_PLAYERS,
  type Bar,
  type BigNumber,
  type OpponentRecord,
  type PairRecord,
  type PersonaKey,
  type PlayerWrapped,
  type RankEntry,
  type RankingRow,
  type RoomWrapped,
  type Slide,
  type Upset,
} from './types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Weekday bars run Monday to Sunday. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const TOP_N = 5

export const PERSONA_TITLES: Record<PersonaKey, string> = {
  champion: 'The Champion',
  sharpshooter: 'The Sharpshooter',
  regular: 'The Regular',
  closer: 'The Closer',
  riser: 'The Riser',
  'giant-killer': 'The Giant Killer',
  streak: 'The Streak',
  thriller: 'The Thriller',
  guest: 'The Guest Star',
}

// ---- formatting ----

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

/** "29 Oct". The story is written in English, so dates are too. */
function day(ts: number): string {
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** "Thursday, 29 October" */
function dayLong(ts: number): string {
  return new Date(ts).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

function plural(n: number, one: string, many: string = `${one}s`): string {
  return n === 1 ? one : many
}

function count(n: number, one: string, many?: string): string {
  return `${n} ${plural(n, one, many)}`
}

/** "≈ 11 h" or "≈ 20 min" */
function timeText(seconds: number): string {
  return seconds < 3600 ? `≈ ${Math.round(seconds / 60)} min` : `≈ ${Math.round(seconds / 3600)} h`
}

/** Estimated time as a big number: minutes below an hour, one decimal below ten hours. */
function timeNumber(seconds: number, label: string): BigNumber {
  const hours = seconds / 3600
  if (hours < 1) return { value: Math.round(seconds / 60), label, prefix: '≈ ', suffix: ' min' }
  return { value: hours, label, prefix: '≈ ', suffix: ' h', decimals: hours < 10 ? 1 : 0 }
}

function score(maxScore: number, loserScore: number | null): string {
  return loserScore === null ? 'Win' : `${maxScore}–${loserScore}`
}

function indexOfMax(values: number[]): number {
  let best = 0
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[best]) best = i
  }
  return best
}

/** Leaderboard rows for the top entries; bars are relative to the leader. */
function rankingRows(
  entries: RankEntry[],
  format: (e: RankEntry) => { value: string; detail?: string },
  highlightId?: string,
): RankingRow[] {
  const top = entries.slice(0, TOP_N)
  const leader = top[0]?.value ?? 0
  return top.map((e) => ({
    name: e.name,
    share: leader > 0 ? e.value / leader : 0,
    highlight: e.playerId === highlightId,
    ...format(e),
  }))
}

// ---- room story ----

function monthBars(byMonth: number[]): Bar[] {
  // Only the stretch of the year that saw play, so a season that started in
  // May does not open with four empty bars.
  let first = byMonth.findIndex((n) => n > 0)
  let last = byMonth.length - 1
  while (last > first && byMonth[last] === 0) last--
  if (first < 0) first = 0
  const peak = indexOfMax(byMonth)
  const bars: Bar[] = []
  for (let m = first; m <= last; m++) {
    bars.push({ label: MONTHS[m], value: byMonth[m], highlight: m === peak })
  }
  return bars
}

function weekdayBars(byWeekday: number[]): Bar[] {
  const peak = indexOfMax(byWeekday)
  const bars: Bar[] = []
  for (const d of WEEK_ORDER) {
    const weekend = d === 0 || d === 6
    if (weekend && byWeekday[d] === 0) continue
    bars.push({ label: WEEKDAYS[d], value: byWeekday[d], highlight: d === peak })
  }
  return bars
}

function pairingSlide(
  id: string,
  theme: Slide['theme'],
  kicker: string,
  title: string,
  pair: PairRecord,
  text: string,
): Slide {
  return {
    id,
    kind: 'versus',
    theme,
    kicker,
    title,
    left: { name: pair.aName, score: String(pair.aWins) },
    right: { name: pair.bName, score: String(pair.bWins) },
    text,
  }
}

function samePair(x: PairRecord, y: PairRecord): boolean {
  return (x.a === y.a && x.b === y.b) || (x.a === y.b && x.b === y.a)
}

/** The room's story. Ends with the "who are you?" picker. */
export function roomSlides(room: RoomWrapped): Slide[] {
  if (room.matches === 0) return []
  const slides: Slide[] = []
  const season =
    room.firstMatchAt !== null && room.lastMatchAt !== null
      ? `${day(room.firstMatchAt)} to ${day(room.lastMatchAt)}`
      : undefined

  slides.push({
    id: 'cover',
    kind: 'cover',
    theme: 'teal',
    kicker: 'Ping',
    title: `Wrapped ${room.year}`,
    subtitle: 'Your year at the table.',
    text: season,
  })

  slides.push({
    id: 'numbers',
    kind: 'numbers',
    theme: 'sunset',
    kicker: 'The year in numbers',
    items: [
      { value: room.matches, label: plural(room.matches, 'match', 'matches') },
      { value: room.tournaments, label: plural(room.tournaments, 'tournament') },
      { value: room.players, label: plural(room.players, 'player') },
      { value: room.matchDays, label: plural(room.matchDays, 'match day') },
    ],
  })

  const effort: BigNumber[] = []
  if (room.scoredMatches > 0) effort.push({ value: room.points, label: 'points played' })
  effort.push(timeNumber(room.seconds, 'at the table'))
  slides.push({
    id: 'effort',
    kind: 'numbers',
    theme: 'violet',
    kicker: 'All that effort',
    items: effort,
    note:
      room.scoredMatches < room.matches
        ? 'Time is estimated from the gaps between results. Quick games keep no score.'
        : 'Time is estimated from the gaps between results.',
  })

  const peakMonth = indexOfMax(room.byMonth)
  slides.push({
    id: 'months',
    kind: 'bars',
    theme: 'lime',
    kicker: 'Rhythm',
    title: 'Matches per month',
    bars: monthBars(room.byMonth),
    headline: `${MONTHS_LONG[peakMonth]} was peak season`,
    text: `${count(room.byMonth[peakMonth], 'match', 'matches')} in one month.`,
  })

  const peakDay = indexOfMax(room.byWeekday)
  const peakHour = indexOfMax(room.byHour)
  slides.push({
    id: 'weekdays',
    kind: 'bars',
    theme: 'night',
    kicker: 'Rhythm',
    title: 'Matches per weekday',
    bars: weekdayBars(room.byWeekday),
    headline: `${WEEKDAYS_LONG[peakDay]}s are for table tennis`,
    text: `Rush hour: ${peakHour}:00 to ${peakHour + 1}:00, with ${count(room.byHour[peakHour], 'match', 'matches')}.`,
  })

  if (room.biggestDay && room.biggestDay.matches >= 5) {
    slides.push({
      id: 'biggest-day',
      kind: 'statement',
      theme: 'berry',
      kicker: 'Biggest day',
      title: dayLong(room.biggestDay.day),
      big: `${room.biggestDay.matches} matches`,
      text: 'All in a single day.',
    })
  }

  slides.push({
    id: 'most-active',
    kind: 'ranking',
    theme: 'teal',
    kicker: 'Awards',
    title: 'Most active',
    rows: rankingRows(room.roster, (e) => ({
      value: String(e.value),
      detail: `matches on ${count(e.of ?? 0, 'day')}`,
    })),
  })

  if (room.titles.length > 0) {
    slides.push({
      id: 'titles',
      kind: 'ranking',
      theme: 'sunset',
      kicker: 'Awards',
      title: 'Champions',
      rows: rankingRows(room.titles, (e) => ({
        value: String(e.value),
        detail: `${plural(e.value, 'title')} in ${count(e.of ?? 0, 'tournament')}`,
      })),
      note: `Tournaments with ${TITLE_MIN_PLAYERS} or more players.`,
    })
  }

  if (room.winRate.length > 0) {
    slides.push({
      id: 'win-rate',
      kind: 'ranking',
      theme: 'violet',
      kicker: 'Awards',
      title: 'Sharpest',
      rows: rankingRows(room.winRate, (e) => ({
        value: pct(e.value),
        detail: `won, in ${count(e.of ?? 0, 'match', 'matches')}`,
      })),
      note: `Win rate, at least ${MIN_MATCHES_RATE} matches.`,
    })
  }

  if (room.streaks.length > 0) {
    slides.push({
      id: 'streaks',
      kind: 'ranking',
      theme: 'berry',
      kicker: 'Awards',
      title: 'Unstoppable',
      rows: rankingRows(room.streaks, (e) => ({ value: String(e.value), detail: 'wins in a row' })),
    })
  }

  if (room.topPairing && room.topPairing.matches >= MIN_PAIR_MATCHES) {
    const closestIsSame = room.closestPairing !== null && samePair(room.topPairing, room.closestPairing)
    slides.push(
      pairingSlide(
        'top-pairing',
        'night',
        'Rivalry of the year',
        'Nobody met more often',
        room.topPairing,
        closestIsSame
          ? `${room.topPairing.matches} matches, and it is also the closest rivalry in the room.`
          : `${room.topPairing.matches} matches against each other.`,
      ),
    )
    if (room.closestPairing && !closestIsSame) {
      slides.push(
        pairingSlide(
          'closest-pairing',
          'lime',
          'Closest rivalry',
          'Too close to call',
          room.closestPairing,
          `${room.closestPairing.matches} matches and still nothing settled.`,
        ),
      )
    }
  }

  if (room.deciders > 0) {
    const drama: BigNumber[] = [
      { value: room.deciders, label: `${plural(room.deciders, 'match', 'matches')} decided by one point` },
    ]
    if (room.shutouts > 0) drama.push({ value: room.shutouts, label: `${plural(room.shutouts, 'win')} to nil` })
    const clutch = room.clutch[0]
    slides.push({
      id: 'drama',
      kind: 'numbers',
      theme: 'sunset',
      kicker: 'Drama',
      items: drama,
      text: clutch
        ? `Coolest head: ${clutch.name} won ${clutch.value} of ${clutch.of ?? 0} one-point finishes.`
        : undefined,
    })
  }

  if (room.upset) slides.push(upsetSlide('upset', 'Upset of the year', room.upset, false))

  const riser = room.improved[0]
  if (riser) {
    slides.push({
      id: 'improved',
      kind: 'statement',
      theme: 'teal',
      kicker: 'Most improved',
      title: riser.name,
      big: `+${Math.round((riser.after - riser.before) * 100)} pts`,
      text: `Win rate up from ${pct(riser.before)} in the first half of their matches to ${pct(riser.after)} in the second.`,
    })
  }

  slides.push({
    id: 'picker',
    kind: 'picker',
    theme: 'night',
    kicker: 'Now it gets personal',
    title: 'Who are you?',
    text: 'Tap your name for your own story.',
    players: room.roster.map((e) => ({
      playerId: e.playerId,
      name: e.name,
      detail: count(e.value, 'match', 'matches'),
    })),
  })

  return slides
}

function upsetSlide(id: string, kicker: string, upset: Upset, personal: boolean): Slide {
  const m = upset.match
  return {
    id,
    kind: 'statement',
    theme: 'berry',
    kicker,
    title: personal ? `You beat ${m.loserName}` : `${m.winnerName} beat ${m.loserName}`,
    big: score(m.maxScore, m.loserScore),
    text: personal
      ? `${m.loserName} wins ${pct(upset.loserRate)} of their matches. Not on ${day(m.playedAt)}.`
      : `A ${pct(upset.winnerRate)} win rate against ${pct(upset.loserRate)}, on ${day(m.playedAt)}.`,
  }
}

// ---- personal story ----

function personaReason(p: PlayerWrapped): string {
  const { key, rank, of } = p.persona
  // Personas are spread across players, so some hold theirs from mid-table;
  // the standing is only worth printing from the podium.
  const standing = rank !== null && of !== null && rank <= 3 ? ` #${rank} of ${of} regulars.` : ''
  switch (key) {
    case 'champion':
      return `${count(p.titles, 'title')} this year.${standing}`
    case 'sharpshooter':
      return `You won ${pct(p.winRate)} of your matches.${standing}`
    case 'regular':
      return `You showed up on ${p.matchDays} of ${count(p.roomMatchDays, 'match day')}.${standing}`
    case 'closer':
      return `You won ${p.deciders.wins} of ${p.deciders.wins + p.deciders.losses} one-point finishes.${standing}`
    case 'riser':
      return p.halves
        ? `Your win rate climbed from ${pct(p.halves.before)} to ${pct(p.halves.after)}.${standing}`
        : `Your win rate climbed through the year.${standing}`
    case 'giant-killer':
      return `You keep beating players with a far better win rate.${standing}`
    case 'streak':
      return `${p.longestStreak?.n ?? 0} wins in a row.${standing}`
    case 'thriller':
      return `Your matches go down to the last point.${standing}`
    case 'guest':
      return `A few appearances, all of them memorable. More in ${p.year + 1}?`
  }
}

function opponentSlide(
  id: string,
  theme: Slide['theme'],
  kicker: string,
  title: string,
  name: string,
  record: OpponentRecord,
  text: string,
): Slide {
  return {
    id,
    kind: 'versus',
    theme,
    kicker,
    title,
    left: { name, score: String(record.wins) },
    right: { name: record.opponentName, score: String(record.losses) },
    text,
  }
}

function formBars(p: PlayerWrapped): Bar[] {
  const bars: Bar[] = []
  for (let m = 0; m < p.byMonth.length; m++) {
    const month = p.byMonth[m]
    if (month.matches === 0) continue
    bars.push({
      label: MONTHS[m],
      value: Math.round((month.wins / month.matches) * 100),
      highlight: p.bestMonth?.month === m,
    })
  }
  return bars
}

function trendText(halves: PlayerWrapped['halves']): string | undefined {
  if (!halves) return undefined
  const change = halves.after - halves.before
  if (change >= 0.05) return `Second half of your matches: ${pct(halves.after)}, up from ${pct(halves.before)}.`
  if (change <= -0.05) return `First half of your matches: ${pct(halves.before)}. Second half: ${pct(halves.after)}.`
  return `Steady all year: ${pct(halves.before)} early, ${pct(halves.after)} late.`
}

/** One player's story. Ends with the summary card. */
export function playerSlides(p: PlayerWrapped): Slide[] {
  const slides: Slide[] = []
  const personaTitle = PERSONA_TITLES[p.persona.key]

  slides.push({
    id: 'cover',
    kind: 'cover',
    theme: 'violet',
    kicker: `Ping Wrapped ${p.year}`,
    title: p.name,
    subtitle: 'Your year at the table.',
  })

  slides.push({
    id: 'record',
    kind: 'numbers',
    theme: 'teal',
    kicker: 'Your record',
    items: [
      { value: p.matches, label: plural(p.matches, 'match', 'matches') },
      { value: p.wins, label: plural(p.wins, 'win') },
      { value: Math.round(p.winRate * 100), label: 'win rate', suffix: '%' },
    ],
    text: `#${p.activityRank} most active of ${count(p.activePlayers, 'player')}.`,
  })

  const presence: BigNumber[] = [
    { value: p.matchDays, label: `of ${count(p.roomMatchDays, 'match day')}` },
    { value: p.tournaments, label: plural(p.tournaments, 'tournament') },
    timeNumber(p.seconds, 'at the table'),
  ]
  slides.push({
    id: 'presence',
    kind: 'numbers',
    theme: 'sunset',
    kicker: 'You were there',
    items: presence,
    text: p.busiestDay
      ? `Busiest day: ${day(p.busiestDay.day)}, ${count(p.busiestDay.matches, 'match', 'matches')}, ${p.busiestDay.wins} won.`
      : undefined,
    note: 'Time is estimated from the gaps between results.',
  })

  const form = formBars(p)
  if (form.length >= 2 && p.matches >= MIN_MATCHES_RATE) {
    slides.push({
      id: 'form',
      kind: 'bars',
      theme: 'lime',
      kicker: 'Your form',
      title: 'Win rate per month, in %',
      bars: form,
      headline: p.bestMonth ? `${MONTHS_LONG[p.bestMonth.month]} was yours` : undefined,
      text: [
        p.bestMonth ? `${p.bestMonth.wins} of ${p.bestMonth.matches} won that month.` : undefined,
        trendText(p.halves),
      ]
        .filter((line) => line !== undefined)
        .join(' '),
    })
  }

  const mostPlayed = p.mostPlayed
  const rivalIsMostPlayed =
    p.rival !== null && mostPlayed !== null && p.rival.opponentId === mostPlayed.opponentId
  if (mostPlayed && mostPlayed.matches >= MIN_PAIR_MATCHES) {
    const share = pct(mostPlayed.matches / p.matches)
    slides.push(
      opponentSlide(
        'most-played',
        'night',
        'Your most frequent opponent',
        `You met ${mostPlayed.matches} times`,
        p.name,
        mostPlayed,
        rivalIsMostPlayed
          ? `${share} of all your matches, and nobody is closer to you.`
          : `That is ${share} of all your matches.`,
      ),
    )
  }
  if (p.rival && !rivalIsMostPlayed) {
    slides.push(
      opponentSlide(
        'rival',
        'berry',
        'Your rival',
        'Too close to call',
        p.name,
        p.rival,
        `${count(p.rival.matches, 'match', 'matches')}, and almost nothing between you.`,
      ),
    )
  }
  // A record against the most-played opponent is already on screen above.
  const alreadyShown = (record: OpponentRecord) =>
    mostPlayed !== null &&
    mostPlayed.matches >= MIN_PAIR_MATCHES &&
    record.opponentId === mostPlayed.opponentId
  if (p.bestRecord && !alreadyShown(p.bestRecord)) {
    slides.push({
      id: 'best-record',
      kind: 'statement',
      theme: 'teal',
      kicker: 'You had their number',
      title: `Against ${p.bestRecord.opponentName}`,
      big: `${p.bestRecord.wins}–${p.bestRecord.losses}`,
      text: `Your best record against anyone you met ${MIN_PAIR_MATCHES} times or more.`,
    })
  }
  if (p.worstRecord && !alreadyShown(p.worstRecord)) {
    slides.push({
      id: 'worst-record',
      kind: 'statement',
      theme: 'violet',
      kicker: 'Unfinished business',
      title: `Against ${p.worstRecord.opponentName}`,
      big: `${p.worstRecord.wins}–${p.worstRecord.losses}`,
      text: `There is always ${p.year + 1}.`,
    })
  }

  if (p.longestStreak && p.longestStreak.n >= 3) {
    const streak: BigNumber[] = [{ value: p.longestStreak.n, label: 'wins in a row' }]
    if (p.perfectDays > 0) {
      streak.push({ value: p.perfectDays, label: plural(p.perfectDays, 'perfect day') })
    }
    slides.push({
      id: 'streak',
      kind: 'numbers',
      theme: 'sunset',
      kicker: 'On fire',
      items: streak,
      text:
        day(p.longestStreak.from) === day(p.longestStreak.to)
          ? `Your longest streak, all on ${day(p.longestStreak.from)}.`
          : `Your longest streak ran from ${day(p.longestStreak.from)} to ${day(p.longestStreak.to)}.`,
      note: p.perfectDays > 0 ? 'A perfect day: four or more matches, no loss.' : undefined,
    })
  }

  const deciders = p.deciders.wins + p.deciders.losses
  if (deciders >= 3) {
    const drama: BigNumber[] = [
      { value: p.deciders.wins, label: 'one-point finishes won' },
      { value: p.deciders.losses, label: 'lost' },
    ]
    if (p.shutouts.dealt > 0) {
      drama.push({ value: p.shutouts.dealt, label: `${plural(p.shutouts.dealt, 'win')} to nil` })
    }
    slides.push({
      id: 'drama',
      kind: 'numbers',
      theme: 'night',
      kicker: 'Drama',
      items: drama,
      text:
        p.deciders.wins > p.deciders.losses
          ? 'When it gets tight, you get better.'
          : p.deciders.wins < p.deciders.losses
            ? 'So close, so often. Next year they fall your way.'
            : 'Perfectly balanced when it gets tight.',
    })
  }

  if (p.podiums > 0) {
    const silverware: BigNumber[] = []
    if (p.titles > 0) silverware.push({ value: p.titles, label: plural(p.titles, 'title') })
    silverware.push({ value: p.podiums, label: plural(p.podiums, 'podium') })
    slides.push({
      id: 'titles',
      kind: 'numbers',
      theme: 'lime',
      kicker: 'Silverware',
      items: silverware,
      note: 'A podium is a top-three finish in the top half of the field.',
      text: `In ${count(p.tournamentsRanked, 'tournament')} with ${TITLE_MIN_PLAYERS} or more players.`,
    })
  }

  if (p.upsetWin) slides.push(upsetSlide('upset', 'Your win of the year', p.upsetWin, true))

  slides.push({
    id: 'persona',
    kind: 'statement',
    theme: 'berry',
    kicker: 'Your table personality',
    title: 'You are',
    big: personaTitle,
    text: personaReason(p),
  })

  const stats = [
    { label: 'Matches', value: String(p.matches) },
    { label: 'W–L', value: `${p.wins}–${p.losses}` },
    { label: 'Win rate', value: pct(p.winRate) },
    { label: 'Match days', value: String(p.matchDays) },
  ]
  if (p.titles > 0) stats.push({ label: 'Titles', value: String(p.titles) })
  if (p.longestStreak) stats.push({ label: 'Best streak', value: String(p.longestStreak.n) })
  stats.push({ label: 'At the table', value: timeText(p.seconds) })
  if (mostPlayed) stats.push({ label: 'Most played', value: mostPlayed.opponentName })
  slides.push({
    id: 'summary',
    kind: 'summary',
    theme: 'teal',
    kicker: `Ping Wrapped ${p.year}`,
    title: p.name,
    badge: personaTitle,
    stats,
    actions: [
      { id: 'share', label: 'Share', icon: 'pi pi-share-alt' },
      { id: 'pick', label: 'Someone else', icon: 'pi pi-users' },
      { id: 'replay', label: 'Replay', icon: 'pi pi-replay' },
    ],
  })

  return slides
}

// ---- share texts ----

/** Last line of a share text when the caller appends a link to the story. */
const LINK_LINE = 'Find your own story:'

/** Chat message for inviting the room to the story. With `withLink` the caller appends the link. */
export function roomShareText(room: RoomWrapped, withLink: boolean): string {
  const lines = [
    `🏓 Ping Wrapped ${room.year}`,
    `${count(room.matches, 'match', 'matches')} · ${count(room.tournaments, 'tournament')} · ${count(room.players, 'player')}`,
  ]
  if (withLink) lines.push(LINK_LINE)
  return lines.join('\n')
}

export function playerShareText(p: PlayerWrapped, withLink: boolean): string {
  const lines = [
    `🏓 ${p.name}'s Ping Wrapped ${p.year}: ${PERSONA_TITLES[p.persona.key]}`,
    `${count(p.matches, 'match', 'matches')} · ${p.wins}–${p.losses} · ${pct(p.winRate)} won`,
  ]
  if (withLink) lines.push(LINK_LINE)
  return lines.join('\n')
}
