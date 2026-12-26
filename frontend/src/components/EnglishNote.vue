<script setup lang="ts">
import { t } from '../lib/language'
import { useLearningWorkspace } from '../lib/workspace'

/** Says why the texts of a course are English although the learner has chosen German. */
defineProps<{ course?: unknown }>()
const { untranslated } = useLearningWorkspace()
</script>

<template>
  <p
    v-if="typeof course === 'string' && untranslated?.has(course)"
    class="content-status"
    role="note"
  >
    {{ t('This course is not translated yet. Its texts are in English.') }}
  </p>
</template>
