import { computed, readonly, ref } from 'vue';
import {
  canReleaseCdes,
  cdeReleaseBackend,
  type ReleaseOrg,
  type ReleaseResult,
} from '@/api/cdeRelease';

// Module-level state: one org lookup per page load, shared by every caller.
const org = ref<ReleaseOrg | null>(null);
const loaded = ref(false);
const publishing = ref(false);
const lastRelease = ref<ReleaseResult | null>(null);
let loadPromise: Promise<void> | null = null;

function load(): Promise<void> {
  loadPromise ??= cdeReleaseBackend
    .getActiveOrg()
    .then((o) => {
      org.value = o;
    })
    .catch(() => {
      // If the lookup fails, hide the button.
      org.value = null;
    })
    .finally(() => {
      loaded.value = true;
    });
  return loadPromise;
}

export function useCdeRelease() {
  void load();

  const canRelease = computed(() => loaded.value && canReleaseCdes(org.value));

  async function publish(): Promise<ReleaseResult> {
    if (!org.value || !canRelease.value) throw new Error('CDE release is not enabled for this organization.');
    if (publishing.value) throw new Error('A release is already in progress.');
    publishing.value = true;
    try {
      const result = await cdeReleaseBackend.publish(org.value.id);
      lastRelease.value = result;
      return result;
    } finally {
      publishing.value = false;
    }
  }

  return {
    org: readonly(org),
    canRelease,
    publishing: readonly(publishing),
    lastRelease: readonly(lastRelease),
    isMock: cdeReleaseBackend.kind === 'mock',
    publish,
  };
}
