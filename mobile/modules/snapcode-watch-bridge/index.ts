import type { EventSubscription } from 'expo-modules-core';
import SnapCodeWatchBridgeModule, {
  WatchCommand,
  WatchCommandEvent,
} from './src/SnapCodeWatchBridgeModule';

export type { WatchCommand, WatchCommandEvent };

export function activateWatchBridge(): void {
  SnapCodeWatchBridgeModule?.activate();
}

export function updateWatchState(photoCount: number, status: string): void {
  SnapCodeWatchBridgeModule?.updateState(photoCount, status);
}

export function addWatchCommandListener(
  listener: (event: WatchCommandEvent) => void
): EventSubscription | null {
  return (
    SnapCodeWatchBridgeModule?.addListener('onWatchCommand', listener) ?? null
  );
}
