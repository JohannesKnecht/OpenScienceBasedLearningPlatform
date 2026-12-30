import { createRouter, type RouterHistory } from 'vue-router'
import LearnOverviewView from '../views/LearnOverviewView.vue'

export function createLearningRouter(history: RouterHistory) {
  return createRouter({
    history,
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
        path: '/how',
        name: 'how',
        component: () => import('../views/HowView.vue'),
      },
      {
        path: '/placement',
        name: 'placement',
        component: () => import('../views/PlacementView.vue'),
      },
      {
        path: '/round',
        name: 'round',
        component: () => import('../views/RoundView.vue'),
      },
      {
        path: '/find/:course',
        name: 'find',
        component: () => import('../views/FindView.vue'),
      },
      {
        path: '/learn/cards',
        redirect: '/learn',
      },
      {
        path: '/courses',
        name: 'courses',
        component: () => import('../views/CoursesView.vue'),
      },
      {
        path: '/courses/:courseId',
        name: 'course',
        component: () => import('../views/CourseView.vue'),
      },
      {
        path: '/courses/:courseId/placement',
        name: 'course-placement',
        component: () => import('../views/CoursePlacementView.vue'),
      },
      {
        path: '/courses/module/:id',
        name: 'module',
        component: () => import('../views/ModuleView.vue'),
      },
      {
        path: '/play/:course/:row/:step?',
        name: 'play',
        component: () => import('../views/PlayView.vue'),
      },
      {
        path: '/can',
        name: 'can',
        component: () => import('../views/CanView.vue'),
      },
      {
        path: '/again/:course/:row/:step?',
        name: 'again',
        component: () => import('../views/AgainView.vue'),
      },
      {
        path: '/graph',
        name: 'graph',
        component: () => import('../views/GraphView.vue'),
      },
      {
        path: '/diagnostic',
        redirect: '/learn',
      },
      {
        path: '/review/:skillId?',
        redirect: '/learn',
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
      { path: '/:pathMatch(.*)*', redirect: '/learn' },
    ],

    scrollBehavior: (to, _from, saved) =>
      saved ?? (to.query.about === 'ai' ? { el: '#about-ai', top: 76 } : { top: 0 }),
  })
}
