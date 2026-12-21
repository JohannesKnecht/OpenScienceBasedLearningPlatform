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
    <g v-else-if="subject === 'machine-learning'">
      <rect x="14" y="13" width="100" height="74" rx="10" fill="#48bbb6" />
      <rect x="10" y="9" width="100" height="74" rx="10" fill="#fbffff" />
      <path d="M35 10v72m25-72v72m25-72v72M11 33h98M11 58h98" stroke="#d3ecec" stroke-width="2" />
      <path d="M20 74 100 18" stroke="#067f89" stroke-width="4.5" />
      <g fill="#ff866c">
        <circle cx="25" cy="46" r="7" />
        <circle cx="43" cy="27" r="7" />
        <circle cx="64" cy="21" r="7" />
      </g>
      <path d="M49 61h13v13H49ZM72 49h13v13H72ZM88 33h13v13H88Z" fill="#ffce55" />
    </g>
    <g v-else-if="subject === 'artificial-intelligence'" transform="rotate(-7 62 52)">
      <path d="M62 27V12" stroke-width="4" />
      <circle cx="62" cy="10" r="7" fill="#ff786b" />
      <rect x="9" y="42" width="106" height="25" rx="7" fill="#ffac46" />
      <rect x="20" y="26" width="84" height="60" rx="21" fill="#f3a043" />
      <rect x="20" y="23" width="84" height="58" rx="21" fill="#fff6da" />
      <rect x="29" y="33" width="66" height="39" rx="16" fill="#263353" />
      <path d="M45 47v7m34-7v7" stroke="#87f3de" stroke-width="7" />
      <path d="M57 57q5 6 10 0" stroke="#fff6da" stroke-width="3" />
      <path d="M18 29 9 23m18-3-4-10m83 19 9-6m-18-3 4-10" stroke-width="3.5" />
    </g>
    <g v-else-if="subject === 'mechanical-engineering'">
      <g transform="translate(49 51) rotate(12)">
        <path
          v-for="i in 8"
          :key="i"
          :transform="'rotate(' + 45 * i + ')'"
          d="M-11-25l4-13H7l4 13"
          fill="#70c8ce"
        />
        <circle r="30" fill="#70c8ce" stroke="none" />
        <path
          v-for="i in 8"
          :key="'rim-' + i"
          :transform="'rotate(' + 45 * i + ')'"
          d="M10-27q2 1 3 2"
        />
        <circle r="18" fill="#d2f3f5" />
        <circle r="9" fill="#fff" />
      </g>
      <path
        d="M104 8a18 18 0 0 0-19 24L56 61a10 10 0 0 0 14 14l29-29a18 18 0 0 0 18-23l-11 11-11-3-3-11Z"
        fill="#ffcc5e"
      />
      <circle cx="64" cy="68" r="3" fill="white" />
    </g>
    <g v-else-if="subject === 'school-math'">
      <path d="M12 9v76h88ZM28 43v26h30Z" fill="#ffcc58" fill-rule="evenodd" />
      <path d="M12 27h6m-6 10h4m-4 10h6m-6 10h4m-4 10h6M29 85v-6m10 6v-4m10 4v-6m10 6v-4m10 4v-6" />
      <g transform="translate(57 66) rotate(44)">
        <path d="M-9-67v49L0 0l9-18v-49Z" fill="#ffedd9" />
        <path d="M-9-67H9v49H-9Z" fill="#56c9bd" />
        <path d="M-2-63v41" stroke="white" stroke-width="3" />
        <path d="M-9-67v-7q0-5 5-5h8q5 0 5 5v7Z" fill="#ff7c72" />
        <path d="M-9-67H9v6H-9Z" fill="white" />
        <path d="M-3-6h6L0 0Z" fill="#1b3035" />
      </g>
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
    <g v-else-if="subject === 'chemistry'">
      <path d="M20 67 62 34l42 33" stroke-width="12" />
      <path d="M20 67 62 34l42 33" stroke="#88accc" stroke-width="7" />
      <circle cx="62" cy="34" r="24" fill="#ff7277" />
      <circle cx="20" cy="67" r="15" fill="#fbfcff" />
      <circle cx="104" cy="67" r="15" fill="#fbfcff" />
      <path d="M47 31q2-10 13-12" stroke="white" stroke-width="4" />
      <path d="M21 75q6-1 7-7m77 7q6-1 7-7" stroke="#97c9f3" stroke-width="4" />
    </g>
    <g v-else-if="subject === 'biology'">
      <path d="M29 70C10 17 74 28 103 7c5 54-22 92-74 63Z" fill="#b9ed75" />
      <path d="M29 70Q73 42 103 7c5 54-22 92-74 63Z" fill="#49c58e" />
      <path d="M12 85Q21 76 29 70" stroke-width="5" />
      <path d="M47 58q-4-10-2-19m20 5-1-12M47 58q12 4 25 3m-7-17q11 3 19 1" />
    </g>
    <g v-else-if="subject === 'medicine'">
      <path
        d="M62 87C43 73 16 54 16 33c0-25 30-34 46-11 16-23 46-14 46 11 0 21-27 40-46 54Z"
        fill="#ff7487"
      />
      <path d="M26 32q1-10 11-12" stroke="white" stroke-width="4" />
      <path d="M7 48h36l7-10 9 25 9-35 8 20h41" stroke-width="7" />
      <path d="M7 48h36l7-10 9 25 9-35 8 20h41" stroke="#fff9ee" stroke-width="2.8" />
    </g>
    <g v-else-if="subject === 'anatomy'">
      <path d="M53 33c0-35-43 2-43 43 0 17 14 9 30 4 10-3 13-7 13-18Z" fill="#ff9a86" />
      <path d="M71 33c0-35 43 2 43 43 0 17-17 8-29 5-9-3-4-11-14-19Z" fill="#ff9a86" />
      <path d="M12 63q12 4 29 0M19 85q21-13 30-30m28 3q12 14 37 18" />
      <path d="M62 9v29L37 51m25-13 25 13" stroke-width="11" />
      <path d="M62 9v29L37 51m25-13 25 13" stroke="#ffedd0" stroke-width="6" />
      <path d="M58 16h8m-8 9h8M25 47l8 3-5 8m71-11-8 3 5 8" />
    </g>
    <g v-else-if="subject === 'calculus'">
      <path d="M20 88V8l-8 9m8-9 8 9M6 78h110l-9-8m9 8-9 8" />
      <path d="M82 46v32" stroke-dasharray="4 5" />
      <path d="M5 30.8Q54.5 110 104 11" stroke="#6652ce" stroke-width="5" />
      <path d="M51 83.4 113 9" stroke="#d25227" stroke-width="4" />
      <circle cx="82" cy="46.2" r="6" fill="#ffcf54" />
    </g>
    <g v-else-if="subject === 'linear-algebra'">
      <path d="m18 82 25-55 61-12-25 55Z" fill="#def0ff" stroke-dasharray="4 6" />
      <path d="M18 82 43 27m-13 7 13-7 3 15" stroke="#3875c6" stroke-width="5" />
      <path d="M18 82 79 70m-13-7 13 7-9 12" stroke="#d75732" stroke-width="5" />
      <path d="M18 82 104 15m-17 1 17-1-5 16" stroke-width="4" />
      <circle cx="18" cy="82" r="6" fill="white" />
    </g>
    <g v-else-if="subject === 'discrete'">
      <path d="M14 44 41 16l22 31-23 31ZM41 16 40 78M63 47l24-32 23 25-21 36ZM87 15l2 61" />
      <circle cx="14" cy="44" r="10" fill="#77c3fa" />
      <circle cx="41" cy="16" r="10" fill="#ffcf54" />
      <circle cx="40" cy="78" r="10" fill="#ffcf54" />
      <circle cx="63" cy="47" r="12" fill="#ff7487" />
      <circle cx="87" cy="15" r="10" fill="#77c3fa" />
      <circle cx="89" cy="76" r="10" fill="#77c3fa" />
      <circle cx="110" cy="40" r="10" fill="#ffcf54" />
    </g>
    <g v-else-if="subject === 'measurement'">
      <path d="M10 58a52 52 0 0 1 104 0v19q0 9-9 9H19q-9 0-9-9Z" fill="#70bdf3" />
      <path d="M18 58a44 44 0 0 1 88 0v13H18Z" fill="#fffcf4" />
      <path d="M25 57h7m-4-14 4 2m4-14 5 5m7-13 2 4m12-7v8m14-5-2 4m23 16-4 2m6 12h-7" />
      <path d="m58 53 33-24-24 34Z" fill="#ff745e" />
      <circle cx="62" cy="58" r="7" fill="#ffcf54" />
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
