import * as tf from '@tensorflow/tfjs';
import '@tensorflow/tfjs-backend-webgpu';
import { VISION_MODEL_CONFIG } from '../utils/config.js';
import { isWebGPUSupported, logError, validateModelMetadata } from '../utils/common.js';

export class DetectionService {
  constructor() {
    this.model = null;
    this.labels = [];
    this.config = VISION_MODEL_CONFIG;
    this.backend = null;
  }

  async setupBackend() {
    if (isWebGPUSupported()) {
      try {
        await tf.setBackend('webgpu');
        await tf.ready();
        this.backend = tf.getBackend();
        return this.backend;
      } catch (error) {
        logError('WebGPU gagal diinisialisasi, fallback ke WebGL', error);
      }
    }

    await tf.setBackend('webgl');
    await tf.ready();
    this.backend = tf.getBackend();
    return this.backend;
  }

  async loadModel(onProgress) {
    await this.setupBackend();

    const [model, metadata] = await Promise.all([
      tf.loadLayersModel(this.config.modelUrl, {
        onProgress: (fraction) => onProgress?.(fraction)
      }),
      fetch(this.config.metadataUrl).then((response) => response.json())
    ]);

    if (!validateModelMetadata(metadata)) {
      model.dispose();
      throw new Error('Metadata model tidak valid');
    }

    this.model = model;
    this.labels = metadata.labels;
    this.config = { ...this.config, imageSize: metadata.imageSize ?? this.config.imageSize };

    const warmup = tf.tidy(() =>
      this.model.predict(tf.zeros([1, this.config.imageSize, this.config.imageSize, 3]))
    );
    warmup.dispose();

    return { backend: this.backend, labels: this.labels };
  }

  async predict(imageElement) {
    if (!this.isLoaded() || !imageElement) return null;

    const logits = tf.tidy(() => {
      const { imageSize } = this.config;
      // Teachable Machine menormalisasi piksel ke rentang [-1, 1].
      const input = tf.browser
        .fromPixels(imageElement)
        .resizeBilinear([imageSize, imageSize])
        .toFloat()
        .div(127.5)
        .sub(1)
        .expandDims(0);

      return this.model.predict(input);
    });

    const scores = await logits.data();
    logits.dispose();

    let bestIndex = 0;
    for (let i = 1; i < scores.length; i += 1) {
      if (scores[i] > scores[bestIndex]) bestIndex = i;
    }

    const className = this.labels[bestIndex];

    return {
      className,
      score: scores[bestIndex],
      confidence: Math.round(scores[bestIndex] * 100),
      isValid: Boolean(className)
    };
  }

  isLoaded() {
    return this.model !== null && this.labels.length > 0;
  }

  dispose() {
    this.model?.dispose();
    this.model = null;
    this.labels = [];
  }
}
