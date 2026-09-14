import { NativeModule, requireOptionalNativeModule } from 'expo';

export type WatchCommand = 'capture' | 'submit' | 'undo' | 'clear' | 'scroll';

export type WatchCommandEvent = {
  command: WatchCommand;
  delta?: number;
};

type WatchEvents = {
  onWatchCommand: (event: WatchCommandEvent) => void;
};

export declare class SnapCodeWatchBridgeModule extends NativeModule<WatchEvents> {
  activate(): void;
  updateState(photoCount: number, status: string): void;
}

export default requireOptionalNativeModule<SnapCodeWatchBridgeModule>(
  'SnapCodeWatchBridge'
);
