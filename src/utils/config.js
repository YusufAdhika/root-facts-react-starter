export const APP_CONFIG = {
  detectionConfidenceThreshold: 70,
  analyzingDelay: 2000,
  factsGenerationDelay: 2000,
  detectionRetryInterval: 100
};

export const VISION_MODEL_CONFIG = {
  modelUrl: `${import.meta.env.BASE_URL}model/model.json`,
  metadataUrl: `${import.meta.env.BASE_URL}model/metadata.json`,
  imageSize: 224
};

export const TEXT_MODEL_CONFIG = {
  task: 'text2text-generation',
  modelId: 'Xenova/LaMini-Flan-T5-77M',
  dtype: 'q4',
  generation: {
    max_new_tokens: 120,
    temperature: 0.8,
    top_p: 0.9,
    do_sample: true,
    repetition_penalty: 1.3
  }
};

export const CAMERA_CONFIG = {
  defaultFps: 30,
  resolution: { width: { ideal: 1280 }, height: { ideal: 720 } },
  facingModes: { default: 'environment', front: 'user' }
};

export const TONE_CONFIG = {
  availableTones: [
    { value: 'normal', label: 'Normal' },
    { value: 'funny', label: 'Lucu' },
    { value: 'professional', label: 'Profesional' },
    { value: 'casual', label: 'Santai' }
  ],
  defaultTone: 'normal',
  // Prompt dalam bahasa Inggris: model LaMini-Flan-T5 hanya kuat di konteks bahasa Inggris.
  promptStyles: {
    normal: 'Write two sentences of a surprising fun fact about the vegetable "{name}". Be informative and easy to understand.',
    funny: 'Write two sentences of a funny and playful fun fact about the vegetable "{name}". Add light humor and a joke.',
    professional: 'Write two sentences of a scientific fun fact about the vegetable "{name}". Use a formal tone and mention its nutrients or botany.',
    casual: 'Write two sentences of a casual fun fact about the vegetable "{name}", as if you are chatting with a friend.'
  }
};

export const buildFactPrompt = (vegetableName, tone) => {
  const template = TONE_CONFIG.promptStyles[tone] ?? TONE_CONFIG.promptStyles[TONE_CONFIG.defaultTone];
  return template.replace('{name}', vegetableName);
};

export const isValidDetection = (result) => {
  const { detectionConfidenceThreshold } = APP_CONFIG;
  return result && result.isValid && result.confidence >= detectionConfidenceThreshold;
};
