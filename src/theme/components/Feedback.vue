<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core'
import { useRouter, withBase } from '@/theme/shared/client'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { type FeedbackType } from '../../shared/types/feedback'
import { resolvePrompts } from '../shared/feedback-prompts'
import FeedbackPanel from './FeedbackPanel.vue'
import MobileSheet from './MobileSheet.vue'
import SectionMenu from './SectionMenu.vue'

const props = withDefaults(
  defineProps<{
    heading?: string
    open?: boolean
    hideTrigger?: boolean
    hideRules?: boolean
    fixedType?: FeedbackType['type']
    returnFocus?: HTMLElement | null
  }>(),
  {
    // Preserve undefined for uncontrolled usage.
    open: undefined,
    returnFocus: null
  }
)
const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const sluggify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/--+/g, '-')
    .replace(/(^-+|-+$)/g, '')
    .substring(0, 60)

const getURL = (heading?: string) => {
  const root =
    typeof window === 'undefined' ? 'https://wotaku.wiki' : window.location.origin
  return `${root}${withBase(router.route.path)}${heading ? `#${sluggify(heading)}` : ''}`
}

const router = useRouter()

/**
 * Resolve the prompt pool once on mount.
 * Re-evaluates reactively if the route changes (SPA navigation).
 */
const promptPool = computed(() => resolvePrompts(router.route.path))

function getPrompt(): string {
  const pool = promptPool.value
  return pool[Math.floor(Math.random() * pool.length)]
}

const loading = ref<boolean>(false)
const error = ref<unknown>(null)
const success = ref<boolean>(false)

// Generate or retrieve stable visitor ID from localStorage
function getVisitorId(): string {
  const key = 'wotaku_visitor_id'
  let id = localStorage.getItem(key)

  if (!id || id.length !== 32) {
    id = crypto.randomUUID().replace(/-/g, '').slice(0, 32)
    localStorage.setItem(key, id)
  }

  return id
}

const isDisabled = computed(() => {
  return (
    !feedback.type ||
    !feedback.content.length ||
    feedback.content.length < 5 ||
    feedback.content.length > 2000
  )
})

// prettier-ignore
const feedback = reactive<
  Pick<FeedbackType, 'content' | 'page'> & Partial<Pick<FeedbackType, 'type' | 'name'>>
>({
  page: getURL(props.heading),
  content: '',
  name: '',
  type: props.fixedType
})

async function handleSubmit() {
  if (!feedback.type) return

  loading.value = true
  success.value = true
  error.value = null

  const body = {
    content: feedback.content,
    type: feedback.type!,
    page: feedback.page,
    visitorId: getVisitorId(),
    ...(props.heading && { heading: props.heading }),
    ...(feedback.name && { name: feedback.name })
  }

  try {
    const response = await fetch(withBase('/api/feedback'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    })

    const data = await response.json()

    if (data.error) {
      success.value = false
      error.value = data.error
    }
  } catch (err) {
    success.value = false
    error.value = err
  } finally {
    loading.value = false
  }
}

const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 959px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)

const localCardShown = ref<boolean>(false)
const isCardShown = computed({
  get: () => props.open ?? localCardShown.value,
  set: (value: boolean) => {
    if (props.open === undefined) localCardShown.value = value
    else emit('update:open', value)
  }
})
const prompt = computed(() => getPrompt())
const toggleCard = () => {
  isCardShown.value = !isCardShown.value
}

const panelRef = ref<InstanceType<typeof FeedbackPanel>>()
const standaloneTriggerRef = ref<HTMLButtonElement | null>(null)
const sectionMenuTrigger = ref<HTMLElement | null>(null)
const sheetReturnFocus = computed(
  () =>
    props.returnFocus ?? sectionMenuTrigger.value ?? standaloneTriggerRef.value ?? null
)

// Keep success visible while closing; reset on next open.
const resetOnOpen = ref(false)

function resetFeedback() {
  success.value = false
  feedback.content = ''
  feedback.type = props.fixedType
  error.value = null
}

watch(isCardShown, (open) => {
  if (!open) panelRef.value?.closeTypePicker()
})

watch(
  () => [isCardShown.value, success.value] as const,
  ([open, done]) => {
    if (!open && done) resetOnOpen.value = true
    else if (open && resetOnOpen.value) {
      resetFeedback()
      resetOnOpen.value = false
    }
  }
)

function onSheetOpenChange(value: boolean) {
  isCardShown.value = value
}

function onSheetOpenAutoFocus(event: Event) {
  event.preventDefault()
  void nextTick(() => panelRef.value?.focusInput())
}

function onSectionMenuFeedback(trigger: HTMLElement | null) {
  sectionMenuTrigger.value = trigger
  toggleCard()
}

// Success celebration: floating twemoji, single ~3s burst with random lanes.
// Pick an icon + depth layer here; size/opacity/timing derive from the layer.
type CelebrateLayer = 'front' | 'mid' | 'back'

const CELEBRATE_ICONS: { icon: string; layer: CelebrateLayer }[] = [
  { icon: 'i-twemoji-red-heart', layer: 'front' },
  { icon: 'i-twemoji-growing-heart', layer: 'front' },
  { icon: 'i-twemoji-green-heart', layer: 'front' },
  { icon: 'i-twemoji-yellow-heart', layer: 'mid' },
  { icon: 'i-twemoji-folded-hands', layer: 'mid' },
  { icon: 'i-twemoji-purple-heart', layer: 'mid' },
  { icon: 'i-twemoji-beating-heart', layer: 'mid' },
  { icon: 'i-twemoji-orange-heart', layer: 'back' },
  { icon: 'i-twemoji-blue-heart', layer: 'back' },
  { icon: 'i-twemoji-brown-heart', layer: 'back' },
  { icon: 'i-twemoji-white-heart', layer: 'back' },
  { icon: 'i-twemoji-black-heart', layer: 'back' },
  { icon: 'i-twemoji-sparkling-heart', layer: 'back' },
  { icon: 'i-twemoji-glowing-star', layer: 'back' }
]

const LAYER_STYLE = {
  front: {
    minSize: 24,
    maxSize: 30,
    minOpacity: 0.95,
    maxOpacity: 1,
    z: 2,
    blur: '0px',
    minDuration: 1.9,
    maxDuration: 2.1
  },
  mid: {
    minSize: 16,
    maxSize: 22,
    minOpacity: 0.8,
    maxOpacity: 0.9,
    z: 0,
    blur: '0px',
    minDuration: 2,
    maxDuration: 2.3
  },
  back: {
    minSize: 12,
    maxSize: 15,
    minOpacity: 0.4,
    maxOpacity: 0.55,
    z: 0,
    blur: '1px',
    minDuration: 2.1,
    maxDuration: 2.3
  }
} as const

interface CelebrationParticle {
  icon: string
  left: string
  delay: string
  duration: string
  size: string
  opacity: string
  z: number
  blur: string
}

function makeParticle(
  def: (typeof CELEBRATE_ICONS)[number],
  index: number,
  randomize: boolean
): CelebrationParticle {
  const style = LAYER_STYLE[def.layer]
  const pick = (min: number, max: number) =>
    randomize ? min + Math.random() * (max - min) : (min + max) / 2
  return {
    icon: def.icon,
    left: randomize
      ? `${(2 + Math.random() * 92).toFixed(1)}%`
      : `${(((index + 0.5) / CELEBRATE_ICONS.length) * 100).toFixed(1)}%`,
    delay: `${pick(0, 0.7).toFixed(2)}s`,
    duration: `${pick(style.minDuration, style.maxDuration).toFixed(2)}s`,
    size: `${Math.round(pick(style.minSize, style.maxSize))}px`,
    opacity: `${pick(style.minOpacity, style.maxOpacity).toFixed(2)}`,
    z: style.z,
    blur: style.blur
  }
}

const celebrationIcons = ref<CelebrationParticle[]>(
  CELEBRATE_ICONS.map((def, i) => makeParticle(def, i, false))
)

function rollCelebration() {
  celebrationIcons.value = CELEBRATE_ICONS.map((def, i) => makeParticle(def, i, true))
}

const panelProps = computed(() => ({
  content: feedback.content,
  name: feedback.name ?? '',
  type: feedback.type,
  fixedType: props.fixedType,
  disabled: isDisabled.value,
  loading: loading.value,
  success: success.value,
  error: error.value,
  prompt: prompt.value,
  hideRules: props.hideRules,
  celebrationIcons: celebrationIcons.value
}))

watch(success, (v) => {
  if (v) rollCelebration()
})

onMounted(() => {
  if (success.value) rollCelebration()
})
</script>

<template>
  <template v-if="!props.hideTrigger">
    <SectionMenu
      v-if="props.heading"
      :heading="props.heading"
      @feedback="onSectionMenuFeedback"
    />
    <button
      v-else
      ref="standaloneTriggerRef"
      type="button"
      class="bg-$wotaku-c-default-soft text-primary px2 py1 border-$wotaku-c-default-soft hover:border-primary mt-2 select-none rounded border-2 border-solid font-bold transition-all duration-300"
      :aria-expanded="isCardShown"
      :aria-haspopup="isMobile ? 'dialog' : undefined"
      @click="toggleCard()"
    >
      <span
        aria-hidden="true"
        :class="
          isCardShown === false ? `i-hugeicons:mail-01 mr-2` : `i-hugeicons:mail-x mr-2`
        "
      />
      <span>Send Feedback</span>
    </button>
  </template>

  <MobileSheet
    v-if="isMobile"
    :open="isCardShown"
    title="Send Feedback"
    :return-focus="sheetReturnFocus"
    :stack-level="1"
    fit-content
    :initial-snap-point="0.85"
    body-class="feedback-sheet-body"
    @update:open="onSheetOpenChange"
    @open-auto-focus="onSheetOpenAutoFocus"
  >
    <div class="feedback-wrap feedback-wrap--sheet">
      <FeedbackPanel
        ref="panelRef"
        v-bind="panelProps"
        @update:content="feedback.content = $event"
        @update:name="feedback.name = $event"
        @update:type="feedback.type = $event"
        @submit="handleSubmit"
      />
    </div>
  </MobileSheet>

  <Transition v-else name="fade" mode="out-in">
    <div v-if="isCardShown" class="feedback-wrap">
      <button
        v-if="props.heading"
        type="button"
        class="feedback-close"
        aria-label="Close feedback"
        @click="toggleCard()"
      >
        <span class="i-hugeicons:cancel-01" aria-hidden="true" />
      </button>
      <FeedbackPanel
        ref="panelRef"
        v-bind="panelProps"
        @update:content="feedback.content = $event"
        @update:name="feedback.name = $event"
        @update:type="feedback.type = $event"
        @submit="handleSubmit"
      />
    </div>
  </Transition>
</template>

<style scoped lang="css">
.feedback-wrap {
  position: relative;
  width: 100%;
  margin-top: 1rem;
}

.feedback-wrap--sheet {
  margin-top: 0;
}

.feedback-wrap--sheet :deep(.feedback-textarea) {
  padding-right: 0.9rem;
}

.feedback-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 2px solid var(--wotaku-c-divider);
  border-radius: 8px;
  background-color: var(--wotaku-c-bg-alt);
  color: var(--wotaku-c-text-2);
  cursor: pointer;
  transition:
    color 0.2s,
    border-color 0.2s,
    background-color 0.2s;
}

.feedback-close {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
}

.feedback-close:hover,
.feedback-close:focus-visible {
  border-color: var(--wotaku-c-brand-1);
  background-color: var(--wotaku-c-brand-soft);
  color: var(--wotaku-c-brand-1);
  outline: none;
}

.feedback-close > span {
  width: 16px;
  height: 16px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
