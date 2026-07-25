import { pipeline } from '@huggingface/transformers';
import { TEXT_MODEL_CONFIG, TONE_CONFIG, buildFactPrompt } from '../utils/config.js';
import { isWebGPUSupported, logError } from '../utils/common.js';

export class RootFactsService {
  constructor() {
    this.generator = null;
    this.isModelLoaded = false;
    this.isGenerating = false;
    this.config = TEXT_MODEL_CONFIG;
    this.currentBackend = null;
    this.currentTone = TONE_CONFIG.defaultTone;
  }

  async loadModel(onProgress) {
    const devices = isWebGPUSupported() ? ['webgpu', 'wasm'] : ['wasm'];

    for (const device of devices) {
      try {
        this.generator = await pipeline(this.config.task, this.config.modelId, {
          device,
          dtype: this.config.dtype,
          progress_callback: (event) => {
            if (event.status === 'progress' && typeof event.progress === 'number') {
              onProgress?.(event.progress / 100);
            }
          }
        });

        this.currentBackend = device;
        this.isModelLoaded = true;
        return device;
      } catch (error) {
        logError(`Model bahasa gagal dimuat pada backend ${device}`, error);
      }
    }

    throw new Error('Model bahasa gagal dimuat pada semua backend');
  }

  setTone(tone) {
    const isKnown = TONE_CONFIG.availableTones.some((option) => option.value === tone);
    this.currentTone = isKnown ? tone : TONE_CONFIG.defaultTone;
    return this.currentTone;
  }

  async generateFacts(vegetableName) {
    if (!this.isReady() || this.isGenerating) return null;

    this.isGenerating = true;
    try {
      const prompt = buildFactPrompt(vegetableName, this.currentTone);
      const output = await this.generator(prompt, this.config.generation);
      return output?.[0]?.generated_text?.trim() || null;
    } finally {
      this.isGenerating = false;
    }
  }

  isReady() {
    return this.isModelLoaded && this.generator !== null;
  }
}
