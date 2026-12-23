import type { PickerEntry, Slide } from '@/lib/wrapped/types'

/**
 * Invented story with at least one slide of every kind and theme. A fixture
 * for looking at the story components; it also holds the awkward cases: a
 * very long name, twelve bars, a full picker and a summary with eight stats.
 */

const LONG_NAME = 'Maximilian-Alexander von Hohenberg'

const PICKER_NAMES = [
  'Alex',
  'Sam',
  'Jordan',
  'Robin',
  'Kim',
  'Charlie',
  'Noa',
  'Taylor',
  LONG_NAME,
  'Mika',
  'Jamie',
  'Luca',
  'Toni',
  'Sascha',
  'Kai',
  'Dana',
  'Chris',
  'Jo',
  'Bo',
]

const pickerEntries: PickerEntry[] = PICKER_NAMES.map((name, i) => {
  const matches = 96 - i * 5
  return {
    playerId: `demo-player-${i + 1}`,
    name,
    detail: matches === 1 ? '1 match' : `${matches} matches`,
  }
})

export const demoSlides: Slide[] = [
  {
    id: 'cover',
    kind: 'cover',
    theme: 'teal',
    kicker: 'Ping',
    title: 'Wrapped 2026',
    subtitle: 'Your year at the table.',
    text: '8 January to 19 December',
  },
  {
    id: 'numbers',
    kind: 'numbers',
    theme: 'sunset',
    kicker: 'The year in numbers',
    items: [
      { value: 1284, label: 'matches' },
      { value: 37, label: 'tournaments' },
      { value: 19, label: 'players' },
      { value: 112, label: 'match days' },
    ],
  },
  {
    id: 'effort',
    kind: 'numbers',
    theme: 'violet',
    kicker: 'All that effort',
    title: 'Somebody kept count',
    items: [{ value: 96.5, label: 'hours at the table', suffix: 'h', decimals: 1 }],
    text: 'That is four full days of table tennis.',
    note: 'Time is estimated from the gaps between results. Quick games keep no score.',
  },
  {
    id: 'record',
    kind: 'numbers',
    theme: 'teal',
    kicker: 'Your record',
    items: [
      { value: 212, label: 'matches' },
      { value: 131, label: 'wins' },
      { value: 62, label: 'win rate', suffix: '%' },
    ],
    text: '#3 most active of 19 players.',
  },
  {
    id: 'months',
    kind: 'bars',
    theme: 'lime',
    kicker: 'Rhythm',
    title: 'Matches per month',
    headline: 'November was peak season',
    bars: [
      { label: 'Jan', value: 64 },
      { label: 'Feb', value: 88 },
      { label: 'Mar', value: 121 },
      { label: 'Apr', value: 97 },
      { label: 'May', value: 142 },
      { label: 'Jun', value: 110 },
      { label: 'Jul', value: 38 },
      { label: 'Aug', value: 0 },
      { label: 'Sep', value: 126 },
      { label: 'Oct', value: 159 },
      { label: 'Nov', value: 204, highlight: true },
      { label: 'Dec', value: 135 },
    ],
    text: '204 matches in one month.',
  },
  {
    id: 'weekdays',
    kind: 'bars',
    theme: 'night',
    kicker: 'Rhythm',
    title: 'Matches per weekday',
    bars: [
      { label: 'Mon', value: 148 },
      { label: 'Tue', value: 201 },
      { label: 'Wed', value: 412, highlight: true },
      { label: 'Thu', value: 263 },
      { label: 'Fri', value: 260 },
    ],
    text: 'Rush hour: 12:00 to 13:00, with 388 matches.',
  },
  {
    id: 'most-active',
    kind: 'ranking',
    theme: 'teal',
    kicker: 'Awards',
    title: 'Most active',
    rows: [
      { name: 'Alex', value: '241', share: 1, detail: 'matches on 84 days' },
      { name: LONG_NAME, value: '228', share: 0.95, detail: 'matches on 79 days' },
      { name: 'Sam', value: '212', share: 0.88, detail: 'matches on 71 days', highlight: true },
      { name: 'Jordan', value: '167', share: 0.69, detail: 'matches on 66 days' },
      { name: 'Robin', value: '93', share: 0.39, detail: 'matches on 40 days' },
    ],
    text: 'Five players, 941 matches between them.',
  },
  {
    id: 'rivalry',
    kind: 'versus',
    theme: 'berry',
    kicker: 'Rivalry of the year',
    title: 'Nobody met more often',
    left: { name: 'Sam', score: '31' },
    right: { name: LONG_NAME, score: '29' },
    text: '60 matches, and still nothing is settled.',
  },
  {
    id: 'persona',
    kind: 'statement',
    theme: 'sunset',
    kicker: 'Your table personality',
    title: 'You are',
    big: 'The Giant-Killer',
    text: 'Seven wins against players with a clearly better season. Nobody had more.',
    note: 'An upset is a win against someone whose win rate is at least 15 points higher.',
  },
  {
    id: 'picker',
    kind: 'picker',
    theme: 'violet',
    kicker: 'Your turn',
    title: 'Who are you?',
    text: 'Pick your name to see your own year.',
    players: pickerEntries,
  },
  {
    id: 'summary',
    kind: 'summary',
    theme: 'night',
    kicker: 'Ping Wrapped 2026',
    title: 'Sam',
    subtitle: 'A year at the table',
    badge: 'The Giant-Killer',
    stats: [
      { label: 'Matches', value: '212' },
      { label: 'W–L', value: '131–81' },
      { label: 'Win rate', value: '62 %' },
      { label: 'Match days', value: '71' },
      { label: 'Titles', value: '4' },
      { label: 'Best streak', value: '11' },
      { label: 'Hours', value: '18.5' },
      { label: 'Most played', value: LONG_NAME },
    ],
    actions: [
      { id: 'share', label: 'Share', icon: 'pi pi-share-alt' },
      { id: 'pick', label: 'Someone else', icon: 'pi pi-users' },
      { id: 'replay', label: 'Replay', icon: 'pi pi-replay' },
    ],
  },
]
