<script setup lang="ts">
import { t } from '../lib/language'
import AiLabel from './AiLabel.vue'
import SubjectArt from './SubjectArt.vue'

defineProps<{
  title: string
  eyebrow: string
  subject: string
  field?: string
  goal?: string
  solved?: number
  total?: number
  done?: boolean
  focused?: boolean
  selected?: boolean
}>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <header class="banner" :data-field="field">
    <div v-if="!focused || total || done" class="meta">
      <span v-if="!focused" class="eyebrow">{{ eyebrow }}</span>
      <span v-if="total" class="studied">{{
        t('{solved} / {total} solved', { solved: solved ?? 0, total })
      }}</span>
      <span v-if="done" class="studied"><span aria-hidden="true">✓</span> {{ t('Studied') }}</span>
      <AiLabel v-if="!focused" />
    </div>
    <h1 class="page-title">{{ title }}</h1>
    <p v-if="goal && !focused" class="goal">{{ goal }}</p>
    <SubjectArt class="art" :subject="subject" />
    <div v-if="!focused && selected !== undefined" class="course-actions">
      <slot />
      <button
        class="ui-button plan"
        type="button"
        :aria-pressed="selected"
        @click="$emit('toggle')"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path :d="selected ? 'M3 10h14' : 'M3 10h14M10 3v14'" />
        </svg>
        {{ selected ? t('Remove from study plan') : t('Add to study plan') }}
      </button>
    </div>
  </header>
</template>

<style scoped>
.banner {
  --tone: #def5e6;
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) clamp(94px, 16%, 158px);
  gap: 10px 20px;
  padding: clamp(16px, 3vw, 28px);
  border-radius: var(--radius-card);
  background: linear-gradient(115deg, var(--tone) 40%, #eff6dd);
}
.meta,
.course-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.eyebrow {
  color: #355248;
}
.studied {
  background: #ffffffc9;
  border-radius: 20px;
  color: var(--color-accent);
  font-weight: 740;
  font-size: 12px;
  padding: 3px 10px;
}
.page-title {
  margin: 0;
  font-size: clamp(23px, 3vw, 38px);
  text-wrap: balance;
}
.goal {
  color: #34443f;
  line-height: 1.55;
  font-size: 15px;
}
.art {
  width: 100%;
  grid-column: 2;
  grid-row: 1 / 4;
}
.course-actions {
  grid-column: 1 / -1;
  gap: 10px;
  margin-top: 4px;
}
.plan {
  border-color: #20362922;
  color: var(--color-accent-strong);
}
.plan svg {
  width: 18px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
}
@media (max-width: 660px) {
  .banner {
    grid-template-columns: minmax(0, 1fr) 64px;
    gap: 8px;
  }
  .page-title {
    font-size: clamp(20px, 6vw, 26px);
  }
  .art {
    grid-row: 1;
    max-height: 50px;
  }
  .goal,
  .page-title {
    grid-column: 1 / -1;
  }
  .goal {
    font-size: 14px;
  }
  .plan,
  :slotted(.start) {
    width: 100%;
  }
}
</style>
