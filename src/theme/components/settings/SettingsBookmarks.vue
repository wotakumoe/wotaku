<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useBookmarks } from '../../composables/use-bookmarks'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { enabledPref: bookmarks } = useBookmarks()
</script>

<template>
  <SettingsSegmentedField
    v-model="bookmarks"
    title="Bookmarks"
    icon="i-hugeicons:bookmark-01"
    help="Shows the bookmarks button in the navbar and adds Bookmark option to each section menu."
    :items="ON_OFF_OPTIONS"
  />
</template>
