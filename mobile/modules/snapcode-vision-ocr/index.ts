import { requireOptionalNativeModule } from 'expo';

type SnapCodeVisionOcrNativeModule = {
  recognizeText(uri: string): Promise<string>;
};

const VisionOcr = requireOptionalNativeModule<SnapCodeVisionOcrNativeModule>(
  'SnapCodeVisionOcr'
);

export function isVisionOcrAvailable(): boolean {
  return Boolean(VisionOcr);
}

export async function recognizeText(uri: string): Promise<string> {
  if (!VisionOcr) {
    throw new Error(
      'Automatic scanning requires the SnapCode native iOS build. It is not available in Expo Go.'
    );
  }

  return VisionOcr.recognizeText(uri);
}
