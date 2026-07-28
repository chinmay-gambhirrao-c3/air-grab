/**
 * Gesture detection from hand landmarks.
 * Detects: OPEN_HAND, PINCH, RELEASE.
 * Designed to be easily extensible for future gestures.
 */
import { LandmarkArray } from './HandTracker';

export enum GestureType {
  OPEN_HAND = 'OPEN_HAND',
  PINCH = 'PINCH',
  RELEASE = 'RELEASE',
  NONE = 'NONE',
}

export interface GestureEvent {
  type: GestureType;
  confidence: number;
  timestamp: number;
}

export interface GestureState {
  currentGesture: GestureType;
  previousGesture: GestureType;
  isGrabbing: boolean;
  pinchDistance: number;
}

/**
 * Calculate Euclidean distance between two landmark points.
 */
function landmarkDistance(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2);
}

export class GestureDetector {
  private pinchThreshold: number = 0.07;
  private openThreshold: number = 0.12;
  private state: GestureState = {
    currentGesture: GestureType.NONE,
    previousGesture: GestureType.NONE,
    isGrabbing: false,
    pinchDistance: 0,
  };

  /** Detect gesture from a set of 21 hand landmarks */
  detect(landmarks: LandmarkArray): GestureEvent {
    if (!landmarks || landmarks.length < 21) {
      return { type: GestureType.NONE, confidence: 0, timestamp: performance.now() };
    }

    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];

    const thumbMcp = landmarks[2];
    const indexMcp = landmarks[5];
    const middleMcp = landmarks[9];
    const ringMcp = landmarks[13];
    const pinkyMcp = landmarks[17];

    // Distance between thumb tip and index tip
    const pinchDist = landmarkDistance(thumbTip, indexTip);
    this.state.pinchDistance = pinchDist;

    // Check if fingers are extended (tip above MCP in y for standard orientation)
    const indexExtended = indexTip.y < indexMcp.y - 0.02;
    const middleExtended = middleTip.y < middleMcp.y - 0.02;
    const ringExtended = ringTip.y < ringMcp.y - 0.02;
    const pinkyExtended = pinkyTip.y < pinkyMcp.y - 0.02;

    const allExtended = indexExtended && middleExtended && ringExtended && pinkyExtended;

    let gesture: GestureType;

    if (pinchDist < this.pinchThreshold) {
      gesture = GestureType.PINCH;
    } else if (allExtended && pinchDist > this.openThreshold) {
      gesture = GestureType.OPEN_HAND;
    } else if (this.state.isGrabbing && pinchDist > this.openThreshold) {
      gesture = GestureType.RELEASE;
    } else {
      gesture = GestureType.NONE;
    }

    // Track grabbing state
    if (gesture === GestureType.PINCH) {
      this.state.isGrabbing = true;
    } else if (gesture === GestureType.RELEASE || gesture === GestureType.OPEN_HAND) {
      this.state.isGrabbing = false;
    }

    const prev = this.state.currentGesture;
    this.state.previousGesture = prev;
    this.state.currentGesture = gesture;

    return {
      type: gesture,
      confidence: gesture === GestureType.NONE ? 0 : 1,
      timestamp: performance.now(),
    };
  }

  getState(): GestureState {
    return { ...this.state };
  }

  /** Get the wrist-to-middle-finger direction for rotation estimation */
  estimateHandOrientation(landmarks: LandmarkArray): { x: number; y: number; z: number } {
    if (!landmarks || landmarks.length < 21) {
      return { x: 0, y: 0, z: 0 };
    }

    const wrist = landmarks[0];
    const middleMcp = landmarks[9];
    const indexMcp = landmarks[5];
    const pinkyMcp = landmarks[17];

    // Compute hand plane normal for approximate orientation
    const v1 = {
      x: middleMcp.x - wrist.x,
      y: middleMcp.y - wrist.y,
      z: middleMcp.z - wrist.z,
    };
    const v2 = {
      x: pinkyMcp.x - indexMcp.x,
      y: pinkyMcp.y - indexMcp.y,
      z: pinkyMcp.z - indexMcp.z,
    };

    // Cross product for rotation
    const cross = {
      x: v1.y * v2.z - v1.z * v2.y,
      y: v1.z * v2.x - v1.x * v2.z,
      z: v1.x * v2.y - v1.y * v2.x,
    };

    return cross;
  }
}
