<script setup lang="ts">
defineProps<{ subject: string }>()
</script>
<template>
  <svg
    viewBox="0 0 124 96"
    aria-hidden="true"
    fill="none"
    stroke="#1b3035"
    stroke-width="2.6"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <g v-if="subject === 'computer-science'">
      <rect x="17" y="12" width="91" height="65" rx="8" fill="#222e49" />
      <rect x="13" y="8" width="91" height="64" rx="8" fill="#fcfcff" />
      <path d="M14 24h89" />
      <path d="M23 16h1m7 0h1m7 0h1" stroke-width="4" />
      <path
        d="m43 38-13 10 13 10m30-20 13 10-13 10M63 34 52 62"
        stroke="#6357d7"
        stroke-width="5"
      />
      <path d="m85 57 29 13-13 4-5 14z" fill="#ffca59" />
    </g>
    <g v-else-if="subject === 'engineering-math'">
      <path d="M29 79V10m-9 10 9-10 9 10M10 69h103l-9-9m9 9-9 9" />
      <path d="M29 69Q51 2 82 48L95 69Z" fill="#ffd46a" stroke="none" />
      <path d="M8 84Q20 85 34 54T70 33T95 69T117 20" stroke="#cc601c" stroke-width="4" />
      <circle cx="55" cy="30" r="6" fill="white" />
      <path d="M55 38v30" stroke-dasharray="4 5" />
    </g>
    <g v-else-if="subject === 'physics-1'">
      <circle cx="61" cy="48" r="30" fill="#75c5fa" />
      <path d="M33 40q15 10 22-4t16-16M50 76q-6-12 12-14t15-14" stroke="#2764a1" stroke-width="5" />
      <ellipse cx="61" cy="48" rx="59" ry="15" transform="rotate(-29 61 48)" />
      <circle cx="103" cy="14" r="9" fill="#ffbf4a" />
    </g>
    <g v-else-if="subject === 'physics-2'">
      <ellipse
        v-for="angle in [0, 60, 120]"
        :key="angle"
        cx="62"
        cy="48"
        rx="49"
        ry="17"
        :transform="'rotate(' + angle + ' 62 48)'"
      />
      <circle cx="62" cy="48" r="9" fill="#ff758d" />
      <circle cx="109" cy="44" r="6" fill="white" />
      <circle cx="43" cy="87" r="6" fill="#ffcb53" />
    </g>
    <g v-else>
      <path d="M47 64C47 50 32 49 32 32a29 29 0 0 1 58 0c0 17-15 18-15 32z" fill="#ffd151" />
      <path d="M47 64h28v13L65 86h-9l-9-9Z" fill="white" />
      <path
        d="M49 73h24M67 15 50 37h13l-6 17 17-24H61zM15 34H5m111 0h-10M21 13l-8-7m88 7 8-7M21 53l-8 7m88-7 8 7"
      />
    </g>
  </svg>
</template>
