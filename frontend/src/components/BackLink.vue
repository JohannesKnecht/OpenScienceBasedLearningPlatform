<script setup lang="ts">
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { goBack } from '../lib/goBack'

/** A link to the page that led here. It takes a step back, so that page is as the learner left it. */
defineProps<{ to: RouteLocationRaw }>()
const router = useRouter()
</script>

<template>
  <a :href="router.resolve(to).href" @click.exact.prevent="goBack(router, to)"><slot /></a>
</template>
