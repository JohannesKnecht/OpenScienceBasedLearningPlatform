<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router'
import DatesDemo from '../components/DatesDemo.vue'
import MethodArt from '../components/MethodArt.vue'
import { t } from '../lib/language'

const hasBackup = useRouter().hasRoute('backup')
const studies = [
  {
    title: t('Recalling something beats reading it again'),
    names: 'Roediger, Karpicke 2006',
    url: 'https://doi.org/10.1111/j.1467-9280.2006.01693.x',
  },
  {
    title: t('Gaps between the questions keep the knowledge longer'),
    names: 'Cepeda, Vul, Rohrer, Wixted, Pashler 2008',
    url: 'https://doi.org/10.1111/j.1467-9280.2008.02209.x',
  },
  {
    title: t('Solved examples help beginners'),
    names: 'Sweller, Cooper 1985',
    url: 'https://doi.org/10.1207/s1532690xci0201_3',
  },
  {
    title: t('Which ways of learning work best'),
    names: 'Dunlosky, Rawson, Marsh, Nathan, Willingham 2013',
    url: 'https://doi.org/10.1177/1529100612453266',
  },
]
</script>

<template>
  <article class="method">
    <header>
      <div>
        <p class="eyebrow">{{ t('How it works') }}</p>
        <h1 class="page-title">{{ t('Why the app works this way') }}</h1>
        <p>{{ t('You learn a little every day. The app thinks about what comes next.') }}</p>
      </div>
      <MethodArt class="illustration" />
    </header>

    <section>
      <h2>{{ t('One new thing at a time') }}</h2>
      <p>
        {{
          t(
            'Nobody can keep many new things in mind at once. So each lesson brings only one. You do something on every screen. At the end you solve a problem alone.',
          )
        }}
        {{ t('Some older lessons are still longer. We are dividing them step by step.') }}
      </p>
    </section>

    <section>
      <h2>{{ t('One round at a time') }}</h2>
      <p>
        {{
          t(
            'Each time you press Start, you do one round. It asks a few questions about earlier lessons and usually brings one new lesson.',
          )
        }}
      </p>
      <p>
        {{
          t(
            'A round asks about at most eight lessons, also after a holiday. If many questions wait, some rounds bring nothing new. So you keep what the next lessons need.',
          )
        }}
      </p>
    </section>

    <section>
      <h2>{{ t('Questions on later days') }}</h2>
      <p>
        {{
          t(
            'What we only read is soon forgotten. What we had to recall stays longer. So the app asks you about each lesson again on later days.',
          )
        }}
      </p>
      <p>
        {{
          t(
            'Each lesson has one date for the next question. Each right answer doubles the time until then. After mistakes it grows a little slower.',
          )
        }}
      </p>
      <DatesDemo />
    </section>

    <section>
      <h2>{{ t('Mistakes help') }}</h2>
      <p>
        {{
          t(
            'A mistake shows what you still need. You see the reason, and the app asks you something similar in the same round. The next day it asks again. If that fails too, it is time to go through the lesson once more.',
          )
        }}
      </p>
    </section>

    <section>
      <h2>{{ t('Every lesson builds on earlier ones') }}</h2>
      <p>
        {{
          t(
            'Each lesson should use only what earlier lessons have taught. Some older lessons still need a little arithmetic. We are replacing them step by step.',
          )
        }}
      </p>
      <RouterLink to="/graph">{{ t('See how the lessons build on each other →') }}</RouterLink>
    </section>

    <section v-if="hasBackup">
      <h2>{{ t('Your progress stays with you') }}</h2>
      <p>
        {{
          t(
            'The app saves your progress in this browser and nowhere else. Save a copy before you change your device.',
          )
        }}
      </p>
      <RouterLink to="/backup">{{ t('Save a copy →') }}</RouterLink>
    </section>

    <section>
      <h2>{{ t('What we know and what we do not know') }}</h2>
      <p>{{ t('These ideas come from studies with many learners:') }}</p>
      <ul>
        <li v-for="study in studies" :key="study.url">
          {{ study.title }}
          <a :href="study.url" target="_blank" rel="noopener noreferrer">{{ study.names }}</a>
        </li>
      </ul>
      <p>
        {{
          t(
            'No study has tested this whole app yet. A language model wrote and checked the lessons, so they can contain mistakes.',
          )
        }}
      </p>
    </section>

    <RouterLink class="ui-button primary" to="/learn">{{ t('Start learning') }}</RouterLink>
  </article>
</template>

<style scoped>
.method {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 30px;
  max-width: 44rem;
  margin: 0 auto;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 30%;
  align-items: center;
  gap: 20px;
  padding: clamp(20px, 4vw, 38px);
  border-radius: 24px;
  color: #295543;
  background: #dff5e8;
}
.page-title {
  margin: 10px 0 12px;
  color: #103f31;
  font-size: clamp(27px, 5.4vw, 42px);
  line-height: 1.12;
  text-wrap: balance;
}
header p {
  margin: 0;
}
.illustration {
  width: 100%;
}
section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
h2 {
  font-size: clamp(20px, 3vw, 25px);
}
section p,
ul {
  margin: 0;
}
ul {
  display: grid;
  gap: 8px;
  padding-left: 20px;
}
li a {
  display: block;
  font-size: 14px;
}
section > a {
  justify-self: start;
  padding: 6px 0;
}
.ui-button {
  justify-self: start;
  min-height: 50px;
}
@media (max-width: 540px) {
  header {
    grid-template-columns: minmax(0, 1fr);
  }
  .illustration {
    width: 60%;
  }
}
</style>
