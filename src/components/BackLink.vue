<script setup lang="ts">
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { goBack } from '../lib/goBack'

defineProps<{ to: RouteLocationRaw }>()
const router = useRouter()
</script>

<template>
  <a :href="router.resolve(to).href" @click.exact.prevent="goBack(router, to)"><slot /></a>
</template>
