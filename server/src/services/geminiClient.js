import { GoogleGenAI } from '@google/genai';

let _client = null;

export function hasGeminiKey() {
  return Boolean(process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.startsWith('your_'));
}

export function getGeminiClient(apiVersion = 'v1') {
  if (!hasGeminiKey()) return null;
  if (!_client || apiVersion !== 'v1') {
    const instance = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      ...(apiVersion !== 'v1' ? { httpOptions: { apiVersion } } : {}),
    });
    if (apiVersion === 'v1') _client = instance;
    return instance;
  }
  return _client;
}

export const GEMINI_MODELS = {
  text: process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen',
  fast: process.env.GEMINI_FAST_MODEL || 'gemini-3.5-flash-lite',
  embed: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001',
  image: process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1',
  tts: process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
};
