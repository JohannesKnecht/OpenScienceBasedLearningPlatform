<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../lib/language'
import { rowKey } from '../lib/smallLessons'
import { useLearningWorkspace } from '../lib/workspace'

const props = defineProps<{ course?: unknown; entry?: string }>()
const { untranslated } = useLearningWorkspace()
const show = computed(() => props.entry
  ? untranslated?.has(rowKey(props.entry))
  : typeof props.course === 'string' && untranslated?.has(props.course))
</script>

<template>
  <p
    v-if="show"
    class="content-status"
    role="note"
  >
    {{ entry ? t('This lesson is in English.') : t('This course is not translated yet. Its texts are in English.') }}
  </p>
</template>
