<script setup lang="ts">
import { useId } from 'vue'

const id = useId()
const paint = (name: string) => `url(#${id}-${name})`
</script>

<template>
  <!-- The light from the cabin meets the trail at the edge of the lake. -->
  <svg viewBox="0 0 640 360" aria-hidden="true" fill="none" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient :id="id + '-sky'" x2="0" y2="1">
        <stop stop-color="#155957" />
        <stop offset=".29" stop-color="#70b1a0" />
        <stop offset=".53" stop-color="#ffce88" />
        <stop offset="1" stop-color="#ffdba4" />
      </linearGradient>
      <linearGradient :id="id + '-sun'" x2="0" y2="1">
        <stop stop-color="#fff5bf" />
        <stop offset="1" stop-color="#ffac59" />
      </linearGradient>
      <linearGradient :id="id + '-lake'" x2="0" y2="1">
        <stop stop-color="#94d2b5" />
        <stop offset="1" stop-color="#17766c" />
      </linearGradient>
      <linearGradient :id="id + '-hill'" x2=".28" y2=".94">
        <stop stop-color="#6fb686" />
        <stop offset="1" stop-color="#105a48" />
      </linearGradient>
      <path
        :id="id + '-pine'"
        d="M0 0h3v-14l15 3-10-17 8 2-10-18 6 1-10-21-9 22 5-2-10 18 7-2-10 17 13-3Z"
      />
      <path
        :id="id + '-bird'"
        d="M0 1q7-2 12 4 2-7 11-9"
        stroke="#154d48"
        stroke-width="2.6"
        stroke-linecap="round"
      />
    </defs>
    <path :fill="paint('sky')" d="M0 0h640v360H0z" />
    <g fill="#fff3c8">
      <circle cx="366" cy="139" r="115" opacity=".08" />
      <circle cx="366" cy="139" r="89" opacity=".12" />
      <circle cx="366" cy="139" r="66" :fill="paint('sun')" />
      <path
        opacity=".5"
        d="M398 122h160l-23-3-24-1q-9-9-25-6-21-24-45 0-19 0-24 6ZM148 104h132l-46-5q-14-14-27-4-21-4-31 6Z"
      />
      <path opacity=".54" d="M235 147h115l-29-3q-10-7-32-3-13-3-32 3Z" />
      <path
        d="M181 50l2 7 7 2-7 2-2 7-2-7-7-2 7-2zm281 9 1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5z"
      />
      <circle cx="278" cy="38" r="1.5" />
      <circle cx="552" cy="46" r="2" />
      <circle cx="395" cy="44" r="1.5" />
      <circle cx="219" cy="84" r="1.6" />
    </g>
    <use :href="'#' + id + '-bird'" transform="translate(270 83) rotate(-5)" />
    <use :href="'#' + id + '-bird'" transform="translate(297 63) scale(.7)" />
    <use :href="'#' + id + '-bird'" transform="translate(312 95) scale(.55)" />
    <!-- Successive ridges, sunlit rock faces and snow. -->
    <path fill="#79afa1" d="m0 115 148 15 69-22 66 64 26-11 38 20 57-46 70 31 88-90 78 49v126H0Z" />
    <path
      fill="#498d83"
      d="m0 201 138-54 57 16 17 4 42-38 28 26 8 1 43 40 41-17 30-23 13-3 72-66 26 30 17 11 28 34 37-21 43 7v106H0Z"
    />
    <path
      fill="#aed4b0"
      d="m373 180 32-26 12-1 72-66-25 43-7 18-21 5-20 27-43 13zm-172-5 53-46-15 29-20 15-7 13Z"
    />
    <path
      fill="#ffe7bd"
      d="m439 133 50-46 26 30 17 11 12 15-38-22-6 7-12-19-20 25 3-12zm-207 15 22-19 22 20-20-10-9 12-1-8Z"
    />
    <path
      fill="#2c766c"
      d="m0 123 112 14 54-41 28 32 41 36 20 7 47 29 38 11 64-16 31-23 52-14 40-23 36-9 53-48 24 6v173H0Z"
    />
    <path fill="#215f55" d="m0 96 76 9 81 71 59 9 93 30 110-2 30-13 70-18 121-69v126H0Z" />
    <path :fill="paint('lake')" d="M0 209h515v101H0z" />
    <path fill="#ffe8a6" d="M301 209h120l-82 3 68 2-57 3 32 3-46 3 54 1-73 3 47-5-47-4 36-3Z" />
    <path
      stroke="#bce5bb"
      stroke-width="2"
      stroke-linecap="round"
      d="M233 224h52m-77 9h43m-7 15h64m-42 9h23m48-24h22m-83 6h40"
    />
    <path fill="#1c5947" d="M640 161Q470 174 407 218l-50 13 83 2 200 65Z" />
    <g fill="#1c5947">
      <use
        v-for="i in 13"
        :key="i"
        :href="'#' + id + '-pine'"
        :transform="`translate(${404 + i * 16} ${224 - 3 * i}) scale(${0.23 + (i % 3) * 0.1 + i * 0.027})`"
      />
    </g>
    <path :fill="paint('hill')" d="M640 221q-134-27-216 8c-55 22-115 18-151 47L0 297v63h640Z" />
    <path
      fill="#91bd76"
      d="M579 222c-97-23-128-7-174 9-57 18-110 16-150 52 57-30 123-27 174-46 66-24 92-17 150-15Z"
    />
    <path fill="#368466" d="M640 244q-151-31-219 22c-57 37-99 1-197 53l-32 41h448Z" />
    <path
      fill="#ffd493"
      d="M451 228c-26 17-125 21-111 32s147 2 120 26c-18 17-130 20-128 74h-89c20-61 164-61 198-76 25-11-106-4-117-21-10-18 99-21 122-35Z"
    />
    <g fill="#104e40">
      <use :href="'#' + id + '-pine'" transform="translate(413 235) scale(.86)" />
      <use :href="'#' + id + '-pine'" transform="translate(394 240) scale(.56)" />
      <use :href="'#' + id + '-pine'" transform="translate(503 229) scale(1.33)" />
      <use :href="'#' + id + '-pine'" transform="translate(529 234) scale(.94)" />
    </g>
    <!-- Warm windows are the only light on the near bank. -->
    <g transform="translate(429 186)">
      <path fill="#092f2b" d="m-4 24 20-23h34l21 24-7 2v17H0V26Z" />
      <path fill="#e89048" d="m0 25 16-19 16 19v19H0Z" />
      <path fill="#ffb360" d="M45 30h12v10H45z" />
      <path fill="#fff6b8" d="M10 28h10v16H10zm3-10h6v6h-6z" />
      <path fill="#de5e35" d="M16 1h35l20 24H36z" />
      <path d="M-4 25 16 1l20 24h35" stroke="#0c382f" stroke-width="3.6" stroke-linejoin="round" />
      <path d="M41 10V0h6v15" fill="#134639" />
      <path
        d="M44-4c9-10-9-13 0-23"
        stroke="#fff4d5"
        stroke-width="3"
        opacity=".56"
        stroke-linecap="round"
      />
    </g>
    <path fill="#145948" d="M0 155q91 5 160 60l125 40-55-1 64 35-27 61H0Z" />
    <g fill="#0c473c">
      <use :href="'#' + id + '-pine'" transform="translate(144 247) scale(1.66)" />
      <use :href="'#' + id + '-pine'" transform="translate(194 268) scale(1.25)" />
      <use :href="'#' + id + '-pine'" transform="translate(219 284) scale(.88)" />
      <use :href="'#' + id + '-pine'" transform="translate(542 292) scale(1.2)" />
      <use :href="'#' + id + '-pine'" transform="translate(575 302) scale(2.42)" />
      <path d="M0 214q182 14 276 91L225 360H0Zm640 13q-115 5-152 53l-102 44 14 36h240Z" />
    </g>
    <g fill="#0b3933">
      <use :href="'#' + id + '-pine'" transform="translate(625 282) scale(3.12)" />
      <use :href="'#' + id + '-pine'" transform="translate(510 325) scale(1.28)" />
      <use :href="'#' + id + '-pine'" transform="translate(484 342) scale(.93)" />
      <path d="M0 260c115-24 199 21 267 73l-16 27H0Zm640 0q-175 50-278 100h278Z" />
    </g>
    <path
      stroke="#ffc46c"
      stroke-width="4"
      stroke-linecap="round"
      d="m406 291 1-3m-7 4-1-2m-90-12-2-3m11 4 1-2m144 22-1-3m-19 10 2-4m-9 6v-2m-71 11-2-3"
    />
  </svg>
</template>
