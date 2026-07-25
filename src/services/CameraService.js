import { CAMERA_CONFIG } from '../utils/config.js';
import { logError } from '../utils/common.js';

export class CameraService {
  constructor() {
    this.stream = null;
    this.video = null;
    this.canvas = null;
    this.config = CAMERA_CONFIG;
    this.devices = [];
    this.fps = CAMERA_CONFIG.defaultFps;
    this.cameraType = 'default';
  }

  setVideoElement(videoElement) {
    this.video = videoElement;
  }

  setCanvasElement(canvasElement) {
    this.canvas = canvasElement;
  }

  setCameraType(cameraType) {
    this.cameraType = cameraType;
  }

  async loadCameras() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    this.devices = devices.filter((device) => device.kind === 'videoinput');
    return this.devices;
  }

  getConstraints(selectedCameraId) {
    const video = {
      ...this.config.resolution,
      frameRate: { ideal: this.fps, max: this.fps }
    };

    const isDeviceId = selectedCameraId && !(selectedCameraId in this.config.facingModes);
    if (isDeviceId) {
      video.deviceId = { exact: selectedCameraId };
    } else {
      video.facingMode = this.config.facingModes[selectedCameraId] ?? this.config.facingModes.default;
    }

    return { video, audio: false };
  }

  async startCamera(selectedCameraId) {
    const target = selectedCameraId ?? this.cameraType;
    this.cameraType = target;
    this.stopCamera();

    this.stream = await navigator.mediaDevices.getUserMedia(this.getConstraints(target));

    if (this.video) {
      this.video.srcObject = this.stream;
      await this.video.play();
    }

    await this.loadCameras();
    return this.stream;
  }

  stopCamera() {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;

    if (this.video) {
      this.video.srcObject = null;
    }
  }

  setFPS(fps) {
    this.fps = Number(fps) || this.config.defaultFps;

    const track = this.stream?.getVideoTracks()[0];
    track?.applyConstraints({ frameRate: { ideal: this.fps, max: this.fps } })
      .catch((error) => logError('Perangkat tidak mendukung perubahan frame rate', error));

    return this.fps;
  }

  getFrameInterval() {
    return 1000 / this.fps;
  }

  /** Center-crop frame video ke kanvas persegi, sesuai cara Teachable Machine mengambil sampel. */
  captureFrame(size) {
    if (!this.isReady() || !this.canvas) return null;

    const { videoWidth, videoHeight } = this.video;
    const side = Math.min(videoWidth, videoHeight);

    this.canvas.width = size;
    this.canvas.height = size;

    const context = this.canvas.getContext('2d');
    context.drawImage(
      this.video,
      (videoWidth - side) / 2,
      (videoHeight - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size
    );

    return this.canvas;
  }

  isActive() {
    return Boolean(this.stream?.active);
  }

  isReady() {
    return Boolean(this.video && this.video.readyState >= 2 && this.video.videoWidth > 0);
  }
}
