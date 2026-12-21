<script setup lang="ts">
import { ref } from 'vue'
const lit = ref(false)
</script>
<template>
  <div class="demo">
    <p>
      A computer is a machine that follows instructions. A program tells it what to do. Try this
      tiny computer with one lamp.
    </p>
    <div class="machine">
      <button class="ui-button primary" @click="lit = !lit">Run {{ lit ? 'OFF' : 'ON' }} →</button>
      <output><span :class="{ lit }"></span>{{ lit ? 'Lit' : 'Dark' }}</output>
    </div>
    <p v-if="lit">ON is the instruction. Light is the result. Run OFF next.</p>
    <p v-else>Run ON to light the lamp. Watch what changes.</p>
  </div>
</template>
<style scoped>
.demo {
  display: grid;
  gap: 12px;
}
.machine,
output {
  display: flex;
  align-items: center;
  gap: 12px;
}
.machine {
  justify-content: space-around;
  border-radius: 14px;
  background: #edf4ed;
  padding: 16px 8px;
}
output {
  min-width: 5rem;
  font-weight: 650;
}
output span {
  display: block;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #345347;
  border: 3px solid white;
  box-shadow: 0 0 0 1px #8ca497;
}
output .lit {
  background: #ffcf33;
  box-shadow: 0 0 14px #f4bc0a;
}
</style>
