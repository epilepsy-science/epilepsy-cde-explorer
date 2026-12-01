/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** CDE release flow (see src/api/cdeRelease.ts). All are guesses for now. */
  readonly VITE_CDE_RELEASE_MOCK?: string;
  readonly VITE_CDE_MANAGEMENT_ORG_ID?: string;
  readonly VITE_PENNSIEVE_API_URL?: string;
  readonly VITE_CDE_SERVICE_URL?: string;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
