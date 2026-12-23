import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { linkYear, validSharedView } from '@/lib/sync/readLink'
import { defaultWrappedYear } from '@/lib/wrapped/season'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
  },
  {
    path: '/tournament/:id',
    name: 'tournament',
    component: () => import('@/views/TournamentView.vue'),
    props: true,
  },
  {
    path: '/history',
    name: 'history',
    component: () => import('@/views/HistoryView.vue'),
  },
  {
    path: '/players',
    name: 'players',
    component: () => import('@/views/PlayersView.vue'),
  },
  {
    path: '/player/:id',
    name: 'player',
    component: () => import('@/views/PlayerView.vue'),
    props: true,
  },
  {
    path: '/import',
    name: 'import',
    component: () => import('@/views/ImportView.vue'),
  },
  {
    path: '/join',
    name: 'join',
    component: () => import('@/views/JoinView.vue'),
  },
  {
    // Year-in-review story: the room's story, or one player's with `playerId`.
    path: '/wrapped/:year(\\d{4})?/:playerId?',
    name: 'wrapped',
    component: () => import('@/views/WrappedView.vue'),
    props: true,
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

// A read-only Wrapped link that ended up on Home. A cached version from before
// Wrapped did not know the route, fell back to "/" and kept only the query;
// after the update reloaded the page (public/sw-update.js) it is still there.
// Links from before `y` existed name no year: take the story on offer now.
router.beforeEach((to) => {
  if (to.name !== 'home') return true
  const view = validSharedView(to.query.s, to.query.r)
  if (!view) return true
  const year = linkYear(to.query.y) ?? defaultWrappedYear()
  return {
    name: 'wrapped',
    params: { year: String(year) },
    query: { s: view.spaceId, r: view.readKey },
    replace: true,
  }
})

export default router
