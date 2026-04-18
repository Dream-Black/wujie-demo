/// <reference types="vite/client" />

interface WujieBus {
  $on: (event: string, callback: (...args: unknown[]) => void) => void
  $off: (event: string, callback: (...args: unknown[]) => void) => void
  $emit: (event: string, ...args: unknown[]) => void
}

interface WujieInstance {
  mount: () => void
  bus: WujieBus
  props?: Record<string, unknown>
}

declare interface Window {
  __WUJIE?: WujieInstance
  __WUJIE_MOUNT?: () => void
  __WUJIE_UNMOUNT?: () => void
  $wujie?: WujieInstance
}
