<script setup lang="ts">
import { computed } from 'vue'
import { MANY } from '../lib/coursePlace'
import { t } from '../lib/language'

const query = defineModel<string>({ required: true })
const props = defineProps<{
  mode: string
  matches: number
  allOpen: boolean
  outlineOnly?: boolean
  titleOnly?: boolean
  withGoals?: boolean
}>()
defineEmits<{ toggle: [] }>()
const label = computed(
  () =>
    props.withGoals
      ? t('Search titles and learning objectives')
      : props.titleOnly
      ? t('Search lesson titles')
      : ({ exercises: t('Search exercises'), flashcards: t('Search flashcards') })[props.mode] ??
        t('Search lessons'),
)
</script>
<template>
  <div class="filter">
    <input
      v-model="query"
      type="search"
      autocomplete="off"
      :spellcheck="false"
      :placeholder="!titleOnly && !withGoals && matches && matches <= MANY ? t('Search') : label"
      :aria-label="label"
    />
    <button
      class="ui-button"
      type="button"
      v-if="!outlineOnly && matches && matches <= MANY"
      @click="$emit('toggle')"
    >
      {{ allOpen ? t('Collapse all') : t('Expand all') }}
    </button>
  </div>
  <p v-if="!matches" role="status">{{ t('No matches. Try a different term.') }}</p>
</template>
<style scoped>
.filter {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.filter input {
  border: 1px solid var(--color-border);
  border-radius: 13px;
  font-size: 16px;
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 9px 14px;
}
.filter button {
  font-size: 13px;
  padding-inline: 12px;
}
</style>
