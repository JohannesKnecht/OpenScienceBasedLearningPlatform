<script setup lang="ts">
const query = defineModel<string>({ required: true })
defineProps<{ mode: string; matches: number; allOpen: boolean }>()
defineEmits<{ toggle: [] }>()
</script>
<template>
  <div class="filter">
    <input
      v-model="query"
      type="search"
      :placeholder="'Search ' + mode"
      :aria-label="'Search ' + mode"
    />
    <button class="ui-button" type="button" v-if="matches" @click="$emit('toggle')">
      {{ allOpen ? 'Collapse all' : 'Expand all' }}
    </button>
  </div>
  <p v-if="!matches" role="status">No matches. Try a different term.</p>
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
