import { createRouter, createWebHashHistory } from 'vue-router'
import DiagnosticView from '../views/DiagnosticView.vue'
import GraphView from '../views/GraphView.vue'
import LearnOverviewView from '../views/LearnOverviewView.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      redirect: '/learn',
    },
    {
      path: '/learn',
      name: 'learn',
      component: LearnOverviewView,
    },
    {
      path: '/learn/cards',
      name: 'flashcards',
      component: () => import('../views/FlashcardsView.vue'),
    },
    {
      path: '/graph',
      name: 'graph',
      component: GraphView,
    },
    {
      path: '/diagnostic',
      name: 'diagnostic',
      component: DiagnosticView,
    },
    {
      path: '/review/:skillId?',
      redirect: (route) => ({
        name: 'learn',
        query: typeof route.params.skillId === 'string' ? { review: route.params.skillId } : {},
      }),
    },
    {
      path: '/learn/:lessonSlug',
      name: 'lesson',
      component: () => import('../views/LessonView.vue'),
      props: true,
    },
    {
      path: '/practice/:lessonSlug',
      name: 'practice',
      component: () => import('../views/PracticeView.vue'),
      props: true,
    },
    {
      path: '/learn/:moduleSlug/:lessonSlug',
      name: 'lesson-legacy',
      component: () => import('../views/LessonView.vue'),
      props: true,
    },
    {
      path: '/practice/:moduleSlug/:lessonSlug',
      name: 'practice-legacy',
      component: () => import('../views/PracticeView.vue'),
      props: true,
    },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})

export default router
