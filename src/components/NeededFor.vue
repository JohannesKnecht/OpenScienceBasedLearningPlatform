<script setup lang="ts">
import { computed } from 'vue'
import { titleOfCourse } from '../lib/goals'
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ course?: string }>()
const workspace = useLearningWorkspace()
const title = computed(() => props.course && titleOfCourse(workspace, props.course))
</script>

<template>
  <p v-if="title">{{ t('You need this for “{title}”.', { title }) }}</p>
</template>
