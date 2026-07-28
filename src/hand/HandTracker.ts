/**
 * MediaPipe Hand Landmarker wrapper.
 * Tracks up to two hands via webcam and provides 21 landmarks per hand.
 */
import {
  FilesetResolver,
  HandLandmarker,
  HandLandmarkerResult,
  DrawingUtils,
} from '@mediapipe/tasks-vision';

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export type LandmarkArray = LandmarkPoint[];

export interface SingleHandData {
  landmarks: LandmarkArray;
  isDetected: boolean;
  handedness: string;
  index: number;
}

export interface BothHandsData {
  hands: SingleHandData[];
  detectedCount: number;
}

export class HandTracker {
  private handLandmarker: HandLandmarker | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private animationFrameId: number | null = null;
  private latestResult: BothHandsData = {
    hands: [
      { landmarks: [], isDetected: false, handedness: 'Right', index: 0 },
      { landmarks: [], isDetected: false, handedness: 'Left', index: 1 },
    ],
    detectedCount: 0,
  };

  private drawingUtils: DrawingUtils | null = null;
  private debugCanvas: HTMLCanvasElement | null = null;
  private debugCtx: CanvasRenderingContext2D | null = null;
  public debugVisible: boolean = false;

  /** Initialize MediaPipe hand landmarker for 2 hands */
  async initialize(): Promise<void> {
    const vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
    );

    this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  /** Start the webcam stream */
  async startCamera(): Promise<HTMLVideoElement> {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, facingMode: 'user' },
    });

    this.videoElement = document.createElement('video');
    this.videoElement.srcObject = stream;
    this.videoElement.autoplay = true;
    this.videoElement.playsInline = true;
    this.videoElement.muted = true;
    await this.videoElement.play();

    // Set up debug canvas
    this.debugCanvas = document.getElementById('debug-canvas') as HTMLCanvasElement;
    if (this.debugCanvas) {
      this.debugCanvas.width = 640;
      this.debugCanvas.height = 480;
      this.debugCtx = this.debugCanvas.getContext('2d');
      this.drawingUtils = new DrawingUtils(this.debugCtx!);
    }

    return this.videoElement;
  }

  /** Begin continuous tracking loop */
  startTracking(): void {
    if (!this.handLandmarker || !this.videoElement) return;

    const processFrame = (): void => {
      if (!this.handLandmarker || !this.videoElement || this.videoElement.readyState < 2) {
        this.animationFrameId = requestAnimationFrame(processFrame);
        return;
      }

      const now = performance.now();
      const result: HandLandmarkerResult = this.handLandmarker.detectForVideo(
        this.videoElement,
        now
      );

      // Reset both hand slots
      const hands: SingleHandData[] = [
        { landmarks: [], isDetected: false, handedness: 'Right', index: 0 },
        { landmarks: [], isDetected: false, handedness: 'Left', index: 1 },
      ];

      let detectedCount = 0;

      for (let i = 0; i < result.landmarks.length && i < 2; i++) {
        hands[i] = {
          landmarks: result.landmarks[i] as LandmarkArray,
          isDetected: true,
          handedness: result.handednesses[i]?.[0]?.categoryName ?? (i === 0 ? 'Right' : 'Left'),
          index: i,
        };
        detectedCount++;
      }

      this.latestResult = { hands, detectedCount };

      // Draw debug overlay
      if (this.debugVisible && this.debugCtx && this.drawingUtils && this.debugCanvas) {
        this.debugCtx.clearRect(0, 0, this.debugCanvas.width, this.debugCanvas.height);
        for (let i = 0; i < detectedCount; i++) {
          const lm = hands[i].landmarks;
          if (lm.length > 0) {
            const colors = ['#22d3ee', '#f472b6'];
            this.drawingUtils.drawConnectors(
              lm as any,
              HandLandmarker.HAND_CONNECTIONS,
              { color: colors[i], lineWidth: 2 }
            );
            this.drawingUtils.drawLandmarks(lm as any, {
              color: colors[i],
              lineWidth: 1,
              radius: 3,
            });
          }
        }
      }

      this.animationFrameId = requestAnimationFrame(processFrame);
    };

    this.animationFrameId = requestAnimationFrame(processFrame);
  }

  /** Get latest tracking data for both hands */
  getTrackingData(): BothHandsData {
    return this.latestResult;
  }

  /** Toggle debug landmark overlay */
  toggleDebug(): void {
    this.debugVisible = !this.debugVisible;
    if (this.debugCanvas) {
      this.debugCanvas.classList.toggle('visible', this.debugVisible);
    }
  }

  /** Clean up */
  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    if (this.videoElement?.srcObject) {
      const tracks = (this.videoElement.srcObject as MediaStream).getTracks();
      tracks.forEach((t) => t.stop());
    }
  }
}
