import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';

import type { CapturedPhoto, SolveResponse } from '../types';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export async function solveQuestion(
  photos: CapturedPhoto[],
  options: {
    language: string;
    responseMode: 'code-only' | 'code-and-short-explanation';
  }
): Promise<SolveResponse> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not configured');
  }

  if (photos.length === 0) {
    throw new Error('No photos were provided');
  }

  const form = new FormData();

  for (const photo of photos) {
    // Expo's File object is a supported multipart FormData part on iOS.
    // This avoids "Unsupported FormDataPart implementation" in Expo Go/dev builds.
    const file = new File(photo.uri);
    form.append('images', file);
  }

  form.append('language', options.language);
  form.append('responseMode', options.responseMode);

  const response = await fetch(`${API_URL}/api/v1/solve`, {
    method: 'POST',
    body: form,
  });

  const text = await response.text();
  let body: unknown;

  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(
      `Server returned an invalid response (${response.status}): ${text || 'empty body'}`
    );
  }

  if (!response.ok) {
    const errorBody = body as { error?: string; message?: string };
    throw new Error(
      errorBody?.error ??
        errorBody?.message ??
        `Request failed with HTTP ${response.status}`
    );
  }

  return body as SolveResponse;
}
