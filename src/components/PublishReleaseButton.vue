<script setup lang="ts">
// Header "Publish" button. It starts the CDE release flow and renders only
// for the management org when its "CDE Release" flag is on (see useCdeRelease).
import { ElMessageBox, ElNotification } from 'element-plus';
import { useCdeRelease } from '@/composables/useCdeRelease';

const { canRelease, publishing, org, isMock, publish } = useCdeRelease();

async function onPublish() {
  try {
    await ElMessageBox.confirm(
      `This publishes a new CDE catalog release for ${org.value?.name ?? 'your organization'}. ` +
        'Everyone who reads the catalog sees the new version.',
      'Publish CDE release?',
      { confirmButtonText: 'Publish', cancelButtonText: 'Cancel', type: 'warning' },
    );
  } catch {
    return; // cancelled
  }

  try {
    const result = await publish();
    ElNotification({
      type: 'success',
      title: isMock ? 'Release started (mock)' : 'Release started',
      message: result.catalog_version
        ? `Catalog version ${result.catalog_version} is ${result.status}.`
        : `Release ${result.release_id} is ${result.status}.`,
    });
  } catch (e) {
    ElNotification({
      type: 'error',
      title: 'Could not publish release',
      message: e instanceof Error ? e.message : String(e),
    });
  }
}
</script>

<template>
  <el-button
    v-if="canRelease"
    type="primary"
    size="small"
    :loading="publishing"
    :title="isMock ? 'Mock backend: no real release happens' : 'Publish a new CDE catalog release'"
    @click="onPublish"
  >
    <el-icon v-if="!publishing"><Upload /></el-icon>
    <span>{{ publishing ? 'Publishing…' : 'Publish' }}</span>
    <span v-if="isMock" class="mock-badge">mock</span>
  </el-button>
</template>

<style lang="scss" scoped>
.mock-badge {
  margin-left: 6px;
  padding: 0 4px;
  border-radius: 3px;
  font-size: 10px;
  text-transform: uppercase;
  background: rgba(255, 255, 255, 0.25);
}
</style>
