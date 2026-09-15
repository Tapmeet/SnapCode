import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';

import type { CapturedPhoto, SolveResponse } from '../types';

const RAW_API_URL = process.env.EXPO_PUBLIC_API_URL?.trim();
const API_URL = RAW_API_URL?.replace(/\/+$/, '');

const MAX_IMAGES = 8;
const REQUEST_TIMEOUT_MS = 90_000;
const MAX_ATTEMPTS = 2;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

class NonRetryableRequestError extends Error {}

function sleep(milliseconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function createFormData(
  photos: CapturedPhoto[],
  options: {
    language: string;
    responseMode: 'code-only' | 'code-and-short-explanation';
  }
): FormData {
  const form = new FormData();

  for (const photo of photos) {
    // Expo's File object is a supported multipart FormData part on iOS.
    // Recreate the form for every retry so a previously consumed request body
    // is never reused.
    form.append('images', new File(photo.uri));
  }

  form.append('language', options.language);
  form.append('responseMode', options.responseMode);
  return form;
}

function parseErrorMessage(text: string, status: number): string {
  if (text) {
    try {
      const body = JSON.parse(text) as { error?: unknown; message?: unknown };
      if (typeof body.error === 'string' && body.error.trim()) {
        return body.error;
      }
      if (typeof body.message === 'string' && body.message.trim()) {
        return body.message;
      }
    } catch {
      // Fall through to the HTTP status message below.
    }
  }

  return `Request failed with HTTP ${status}`;
}

function parseSolveResponse(text: string, status: number): SolveResponse {
  let body: unknown;

  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(
      `Server returned an invalid response (${status}): ${text || 'empty body'}`
    );
  }

  if (!body || typeof body !== 'object') {
    throw new Error('Server returned an invalid solve response');
  }

  const candidate = body as Partial<SolveResponse>;
  if (
    typeof candidate.answer !== 'string' ||
    !candidate.answer.trim() ||
    typeof candidate.model !== 'string' ||
    typeof candidate.imageCount !== 'number'
  ) {
    throw new Error('Server returned an incomplete solve response');
  }

  return candidate as SolveResponse;
}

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

  if (photos.length > MAX_IMAGES) {
    throw new Error(`A maximum of ${MAX_IMAGES} photos can be submitted at once`);
  }

  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${API_URL}/api/v1/solve`, {
        method: 'POST',
        body: createFormData(photos, options),
        signal: controller.signal,
      });

      const text = await response.text();

      if (!response.ok) {
        const message = parseErrorMessage(text, response.status);

        if (attempt < MAX_ATTEMPTS && RETRYABLE_STATUSES.has(response.status)) {
          await sleep(750 * attempt);
          continue;
        }

        throw new NonRetryableRequestError(message);
      }

      return parseSolveResponse(text, response.status);
    } catch (error) {
      lastError = error;

      if (error instanceof NonRetryableRequestError) {
        throw new Error(error.message);
      }

      const wasAborted =
        error instanceof Error &&
        (error.name === 'AbortError' || error.message.toLowerCase().includes('aborted'));

      if (attempt < MAX_ATTEMPTS) {
        await sleep(750 * attempt);
        continue;
      }

      if (wasAborted) {
        throw new Error('The request timed out. Please try again.');
      }

      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to contact the SnapCode server');
}
