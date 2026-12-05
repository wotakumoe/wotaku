<script setup lang="ts">
import { NuInputHighlight, NuInputHorizontalRadioGroup } from '@nolebase/ui'
import { computed, ref } from 'vue'
import MenuHelp from '../settings/MenuHelp.vue'
import MenuTitle from '../settings/MenuTitle.vue'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const menuTitleElementRef = ref<HTMLDivElement>()
const isMenuHelpPoppedUp = ref(false)

const options = [
  {
    value: 'on',
    title: 'On',
    ariaLabel: 'On',
    text: 'ON',
    name: 'ShowUpdated'
  },
  {
    value: 'off',
    title: 'Off',
    ariaLabel: 'Off',
    text: 'OFF',
    name: 'ShowUpdated'
  }
]

const showUpdated = computed({
  get: () => props.modelValue ? 'on' : 'off',
  set: (value: string) => emit('update:modelValue', value === 'on')
})
</script>

<template>
  <div class="ext-updated-filter" role="radiogroup">
    <div ref="menuTitleElementRef" relative flex items-center mb-2>
      <MenuTitle
        title="Show last updated"
        aria-label="Show last updated"
        flex="1"
        pr-4
      >
        <template #icon>
          <span i-lucide:clock-fading mr-1 aria-hidden="true" />
        </template>
      </MenuTitle>
      <MenuHelp
        v-model:is-popped-up="isMenuHelpPoppedUp"
        :menu-title-element-ref="menuTitleElementRef"
      >
        <h4 text-md mb-1 font-semibold>Show Last Updated</h4>
        <p text="sm" mb-2 max-w-100>
          Shows how long ago each repository was last updated, in hours or days.
          Hover or tap the clock for the exact date and time.
        </p>
      </MenuHelp>
    </div>
    <NuInputHighlight :active="isMenuHelpPoppedUp" class="rounded-md">
      <NuInputHorizontalRadioGroup
        v-model="showUpdated"
        bg="$vp-nolebase-enhanced-readabilities-menu-background-color"
        text="sm $vp-nolebase-enhanced-readabilities-menu-text-color"
        :options="options"
      />
    </NuInputHighlight>
  </div>
</template>
