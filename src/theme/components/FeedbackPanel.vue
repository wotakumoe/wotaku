<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  feedbackOptions,
  type FeedbackType,
  getFeedbackOption
} from '../../shared/types/feedback'

export interface CelebrationParticle {
  icon: string
  left: string
  delay: string
  duration: string
  size: string
  opacity: string
  z: number
  blur: string
}

const props = withDefaults(
  defineProps<{
    content: string
    name: string
    type?: FeedbackType['type']
    fixedType?: FeedbackType['type']
    disabled: boolean
    loading: boolean
    success: boolean
    error: unknown
    prompt: string
    hideRules?: boolean
    celebrationIcons: CelebrationParticle[]
  }>(),
  {
    type: undefined,
    fixedType: undefined,
    hideRules: false
  }
)

const emit = defineEmits<{
  'update:content': [value: string]
  'update:name': [value: string]
  'update:type': [value: FeedbackType['type']]
  submit: []
}>()

const textareaRef = ref<HTMLTextAreaElement>()
const typeRootRef = ref<HTMLDivElement>()
const typeOpen = ref(false)

const typePlaceholder = {
  label: 'Feedback type',
  icon: undefined as string | undefined,
  value: undefined
} as const

const selectedType = computed(
  () => (props.type ? getFeedbackOption(props.type) : undefined) ?? typePlaceholder
)

const contentModel = computed({
  get: () => props.content,
  set: (value: string) => emit('update:content', value)
})
const nameModel = computed({
  get: () => props.name,
  set: (value: string) => emit('update:name', value)
})

function selectFeedbackType(type: FeedbackType['type']) {
  emit('update:type', type)
  typeOpen.value = false
}

function onTypeDocClick(event: MouseEvent) {
  if (typeRootRef.value && !typeRootRef.value.contains(event.target as Node)) {
    typeOpen.value = false
  }
}

function focusInput() {
  textareaRef.value?.focus({ preventScroll: true })
}

function closeTypePicker() {
  typeOpen.value = false
}

defineExpose({ focusInput, closeTypePicker })

onMounted(() => {
  document.addEventListener('click', onTypeDocClick, true)
})
onUnmounted(() => {
  document.removeEventListener('click', onTypeDocClick, true)
})
</script>

<template>
  <Transition name="fade" mode="out-in">
    <div v-if="!success">
      <textarea
        ref="textareaRef"
        v-model="contentModel"
        autofocus
        class="feedback-textarea"
        :placeholder="prompt"
      />

      <div class="feedback-row" :class="{ 'feedback-row--fixed-type': fixedType }">
        <input
          v-model="nameModel"
          maxlength="50"
          class="feedback-name"
          placeholder="Name (optional)"
        />
        <div
          v-if="!fixedType"
          ref="typeRootRef"
          class="fb-type-select"
          :class="{ 'fb-type-select--open': typeOpen }"
        >
          <button
            type="button"
            class="fb-type-trigger"
            :class="{ 'fb-type-trigger--placeholder': !type }"
            aria-haspopup="listbox"
            :aria-expanded="typeOpen"
            :aria-label="`Feedback type: ${selectedType.label}`"
            @click="typeOpen = !typeOpen"
          >
            <span
              v-if="selectedType.icon"
              :class="selectedType.icon"
              class="fb-type-icon"
              aria-hidden="true"
            />
            <span class="fb-type-label">{{ selectedType.label }}</span>
            <span
              class="fb-type-chevron i-hugeicons:chevron-down"
              :class="{ 'fb-type-chevron--open': typeOpen }"
              aria-hidden="true"
            />
          </button>

          <div v-show="typeOpen" class="fb-type-options" role="listbox">
            <button
              v-for="item in feedbackOptions"
              :key="item.value"
              type="button"
              role="option"
              class="fb-type-option"
              :class="{ 'fb-type-option--selected': type === item.value }"
              :aria-selected="type === item.value"
              :aria-label="item.label"
              @click="selectFeedbackType(item.value)"
            >
              <span :class="item.icon" class="fb-type-icon" aria-hidden="true" />
              <span class="fb-type-label">{{ item.label }}</span>
            </button>
          </div>
        </div>
        <button
          type="submit"
          class="feedback-send"
          :disabled="disabled || loading"
          @click="emit('submit')"
        >
          {{ loading ? 'Sending...' : 'Send' }}
          <span class="i-hugeicons:mail-check" />
        </button>
      </div>
      <p v-if="error" class="text-red-400 text-sm mt-1">
        Failed to send: {{ String(error) }}
      </p>
      <div v-if="!hideRules" class="tip custom-block mt-2">
        <p class="custom-block-title">README</p>
        <p>
          Read the
          <a
            href="https://i.wotaku.wiki/p/rules"
            target="_blank"
            rel="noopener noreferrer"
            ><strong>RULES</strong></a
          >
          before submitting URLs. If you want a reply to your feedback, feel free to join
          our
          <a
            href="https://discord.gg/wZMuSGpZ8s"
            target="_blank"
            rel="noopener noreferrer"
            >Discord server.</a
          >
        </p>
      </div>
    </div>
    <div v-else class="feedback-success">
      <p class="heading">Thanks for your feedback!</p>
      <span
        v-for="(item, i) in celebrationIcons"
        :key="i"
        class="fb-celebrate"
        :class="item.icon"
        aria-hidden="true"
        :style="{
          left: item.left,
          width: item.size,
          height: item.size,
          zIndex: item.z,
          filter: `blur(${item.blur})`,
          '--fb-peak': item.opacity,
          animationDelay: item.delay,
          animationDuration: item.duration
        }"
      />
    </div>
  </Transition>
</template>

<style scoped lang="css">
.heading {
  font-size: 1.2rem;
  font-weight: 700;
}

.feedback-textarea,
.feedback-name,
.fb-type-trigger {
  border: 2px solid var(--wotaku-c-brand-soft);
  border-radius: 12px;
  background-color: var(--wotaku-c-bg-alt);
  color: var(--wotaku-c-text-1);
  font-size: 14px;
  outline: none;
  transition:
    border-color 0.25s,
    box-shadow 0.25s;
}

.feedback-textarea:hover,
.feedback-name:hover,
.fb-type-trigger:hover {
  border-color: var(--wotaku-c-brand-1);
}

.feedback-textarea:focus,
.feedback-name:focus,
.fb-type-select--open .fb-type-trigger {
  border-color: var(--wotaku-c-brand-1);
  box-shadow: 0 0 0 2px var(--wotaku-c-brand-soft);
}

.feedback-textarea {
  width: 100%;
  min-height: 160px;
  padding: 0.75rem 2.75rem 0.75rem 0.9rem;
  resize: vertical;
}

.feedback-textarea::placeholder {
  font-size: 14px;
  color: var(--wotaku-c-text-2);
  opacity: 0.55;
}

.feedback-name::placeholder {
  font-size: 14px;
  color: var(--wotaku-c-text-2);
  opacity: 0.55;
}

.feedback-row {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: 8px;
  margin-top: 8px;
  align-items: stretch;
}

.feedback-row--fixed-type {
  grid-template-columns: 1fr auto;
}

@media (max-width: 640px) {
  .feedback-row {
    grid-template-columns: 1fr;
  }
}

.feedback-name {
  width: 100%;
  padding: 0.5rem 0.75rem;
  line-height: 1.4;
}

.fb-type-select {
  position: relative;
  width: 100%;
}

.fb-type-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 0.5rem 0.75rem;
  line-height: 1.4;
  cursor: pointer;
}

.fb-type-icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
}

.fb-type-label {
  flex: 1;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fb-type-trigger--placeholder .fb-type-icon,
.fb-type-trigger--placeholder .fb-type-label {
  opacity: 0.55;
}

.fb-type-chevron {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  color: var(--wotaku-c-text-2);
  transition: transform 0.2s ease;
}

.fb-type-chevron--open {
  transform: rotate(180deg);
}

.fb-type-options {
  position: absolute;
  z-index: 20;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  max-height: 240px;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 2px;
  padding: 4px;
  border-radius: 12px;
  border: 2px solid var(--wotaku-c-brand-1);
  background: var(--wotaku-c-bg-elv);
  box-shadow: var(--wotaku-shadow-2);
}

.fb-type-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 8px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--wotaku-c-text-1);
  font-size: 13px;
  width: 100%;
  transition: background-color 0.15s;
}

.fb-type-option:hover,
.fb-type-option:focus-visible {
  background-color: var(--wotaku-c-brand-soft);
  outline: none;
}

.fb-type-option--selected {
  background-color: var(--wotaku-c-brand-soft);
}

.fb-type-option--selected .fb-type-label {
  font-weight: 600;
}

.feedback-send {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.5rem 1rem;
  border: 2px solid var(--wotaku-c-brand-1);
  border-radius: 12px;
  background-color: var(--wotaku-c-brand-1);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  transition:
    filter 0.25s,
    opacity 0.25s;
}

:global(html.dark) .feedback-send {
  color: #000;
}

.feedback-send:hover:not(:disabled) {
  filter: brightness(1.1);
}

.feedback-send:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.feedback-success {
  border: 2px solid var(--wotaku-c-brand-1);
  border-radius: 12px;
  background-color: var(--wotaku-c-bg-alt);
  color: var(--wotaku-c-text-1);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  min-height: 120px;
  padding: 1rem;
  box-shadow: 0 0 0 2px var(--wotaku-c-brand-soft);
  position: relative;
  overflow: hidden;
}

.feedback-success .heading {
  margin: 0;
  position: relative;
  z-index: 1;
}

.fb-celebrate {
  position: absolute;
  bottom: -28px;
  opacity: 0;
  pointer-events: none;
  animation-name: fb-float-up;
  animation-timing-function: linear;
  animation-iteration-count: 1;
}

@keyframes fb-float-up {
  0% {
    transform: translateY(0);
    opacity: 0;
  }
  15% {
    opacity: var(--fb-peak, 0.9);
  }
  70% {
    opacity: var(--fb-peak, 0.9);
  }
  100% {
    transform: translateY(-160px);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fb-celebrate {
    animation: none;
    display: none;
  }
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
