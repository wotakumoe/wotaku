<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type { NavActionsPlacement } from '../../shared/nav-actions'
import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import NavActionsList from './NavActionsList.vue'

const props = withDefaults(
  defineProps<{
    placement?: NavActionsPlacement
  }>(),
  { placement: 'navbar' }
)

const { island } = useMobileNavigation()
</script>

<template>
  <Teleport
    v-if="island && props.placement !== 'sidebar'"
    to="#mobile-island-actions"
    defer
  >
    <NavActionsList :placement="props.placement" />
  </Teleport>
  <NavActionsList v-else :placement="props.placement" />
</template>
