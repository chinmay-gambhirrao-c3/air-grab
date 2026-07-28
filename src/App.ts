/**
 * App.ts — Main orchestrator for Air Grab.
 * Supports dual-hand tracking with cube passing between hands.
 */
import * as THREE from 'three';

import { AirGrabScene } from './scene/Scene';
import { AirGrabCamera } from './scene/Camera';
import { AirGrabRenderer } from './scene/Renderer';
import { AirGrabLights } from './scene/Lights';
import { HandTracker, SingleHandData } from './hand/HandTracker';
import { GestureDetector, GestureType } from './hand/GestureDetector';
import { FloatingCube } from './objects/FloatingCube';
import { CursorGlow } from './effects/CursorGlow';
import { ParticleSystem } from './effects/ParticleSystem';
import { Vector3Smoother, MomentumTracker } from './utils/smoothing';
import { mapRange, dist2D } from './utils/math';

// UI element references
let fpsDisplay: HTMLElement;
let trackingDisplay: HTMLElement;
let gestureDisplay: HTMLElement;

/** Per-hand tracking state */
interface HandState {
  positionSmoother: Vector3Smoother;
  gestureDetector: GestureDetector;
  cursorGlow: CursorGlow;
  handPosition3D: THREE.Vector3;
  prevHandPosition: THREE.Vector3;
  handVelocity: THREE.Vector3;
  lastGesture: GestureType;
  lastGrabTime: number;
}

export class App {
  // Core systems
  private scene: AirGrabScene;
  private camera: AirGrabCamera;
  private renderer: AirGrabRenderer;
  private lights: AirGrabLights;
  private handTracker: HandTracker;

  // Objects & effects
  private cube: FloatingCube;
  private particles: ParticleSystem;

  // Per-hand state (index 0 = first detected, index 1 = second detected)
  private handStates: HandState[] = [];

  // Cube ownership: -1 = free, 0 or 1 = index into handStates
  private cubeOwner: number = -1;

  // Smoothing for the cube follow position
  private cubeFollowSmoother: Vector3Smoother;
  private momentum: MomentumTracker;

  // State
  private isRunning: boolean = false;
  private clock: THREE.Clock;
  private doublePinchWindow: number = 500;

  // Canvas element
  private canvas: HTMLCanvasElement;

  // Grab tuning
  private grabRadius: number = 2.5;
  private cubeFollowSpeed: number = 0.15;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    // Initialize scene components
    this.scene = new AirGrabScene();
    this.camera = new AirGrabCamera();
    this.renderer = new AirGrabRenderer(canvas);
    this.lights = new AirGrabLights(this.scene.scene);

    // Initialize hand tracking (will track 2 hands)
    this.handTracker = new HandTracker();

    // Create 3D objects
    this.scene.createFloor();
    this.scene.createGrid();
    this.cube = new FloatingCube(this.scene.scene);

    // Create effects
    this.particles = new ParticleSystem(this.scene.scene);

    // Create per-hand state
    this.initHandStates();

    // Initialize smoothing
    this.cubeFollowSmoother = new Vector3Smoother(0.6);
    this.momentum = new MomentumTracker(0.92);

    // Clock
    this.clock = new THREE.Clock();

    // Setup renderer composer
    this.renderer.setupComposer(this.scene.scene, this.camera.camera);

    // Load environment
    this.lights.loadEnvironment(this.scene.scene);

    // UI references
    fpsDisplay = document.getElementById('fps-value')!;
    trackingDisplay = document.getElementById('tracking-value')!;
    gestureDisplay = document.getElementById('gesture-value')!;

    // Keyboard shortcuts
    window.addEventListener('keydown', this.onKeyDown);
  }

  /** Create per-hand tracking state with its own smoother, gesture detector, and cursor */
  private initHandStates(): void {
    const colors = [0x22d3ee, 0xf472b6]; // cyan for hand 0, pink for hand 1

    for (let i = 0; i < 2; i++) {
      const cursor = new CursorGlow(colors[i]);
      this.scene.scene.add(cursor.mesh);

      this.handStates.push({
        positionSmoother: new Vector3Smoother(0.6),
        gestureDetector: new GestureDetector(),
        cursorGlow: cursor,
        handPosition3D: new THREE.Vector3(),
        prevHandPosition: new THREE.Vector3(),
        handVelocity: new THREE.Vector3(),
        lastGesture: GestureType.NONE,
        lastGrabTime: 0,
      });
    }
  }

  /** Initialize and start everything */
  async start(): Promise<void> {
    try {
      this.updateUI('loading');

      await this.handTracker.initialize();

      const videoEl = await this.handTracker.startCamera();
      this.showWebcamPreview(videoEl);

      this.handTracker.startTracking();

      this.cube.setHoverGlow(false);
      this.cube.setGrabbed(false);

      this.updateUI('ready');

      this.isRunning = true;
      this.animate();
    } catch (error) {
      console.error('Failed to start Air Grab:', error);
      this.updateUI('error');
    }
  }

  /** Main animation loop */
  private animate = (): void => {
    if (!this.isRunning) return;
    requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // Get latest hand data for both hands
    const trackingData = this.handTracker.getTrackingData();

    let anyDetected = false;
    let detectedNames: string[] = [];

    // Process each hand
    for (let i = 0; i < 2; i++) {
      const handData = trackingData.hands[i];
      const state = this.handStates[i];

      if (handData.isDetected) {
        anyDetected = true;
        detectedNames.push(handData.handedness);
        this.processHand(handData, state, dt);
      } else {
        state.cursorGlow.setVisible(false);
      }
    }

    // Update tracking UI
    if (anyDetected) {
      trackingDisplay.textContent = detectedNames.join(' + ');
      trackingDisplay.style.color = 'rgba(34, 211, 238, 0.7)';
    } else {
      trackingDisplay.textContent = 'Searching...';
      trackingDisplay.style.color = 'rgba(255, 255, 255, 0.3)';
    }

    // Update gestures and handle interactions for each hand
    for (let i = 0; i < 2; i++) {
      const handData = trackingData.hands[i];
      const state = this.handStates[i];

      if (handData.isDetected) {
        const gesture = state.gestureDetector.detect(handData.landmarks);
        this.handleHandGesture(i, gesture.type, state, dt);
      } else {
        // Hand lost — if it owned the cube, release it
        if (this.cubeOwner === i) {
          this.releaseCube(state);
        }
        state.lastGesture = GestureType.NONE;
      }
    }

    // Update gesture UI (show primary hand gesture)
    this.updateGestureUI();

    // Update cube
    this.updateCube(dt);

    // Update effects
    for (const state of this.handStates) {
      state.cursorGlow.update(dt);
    }
    this.particles.update(dt);

    // Animate lights
    this.animateLights(elapsed);

    // Update FPS
    this.updateFPS();

    // Render
    this.renderer.render(this.scene.scene, this.camera.camera);
  };

  /** Convert hand landmarks to 3D world position and update cursor */
  private processHand(handData: SingleHandData, state: HandState, dt: number): void {
    const landmarks = handData.landmarks;
    if (!landmarks || landmarks.length < 21) return;

    const indexTip = landmarks[8];

    // Map from MediaPipe [0,1] to world coordinates
    const worldX = mapRange(indexTip.x, 0, 1, 4, -4);
    const worldY = mapRange(indexTip.y, 0, 1, 3.5, -1);
    const worldZ = mapRange(indexTip.z || 0, -0.15, 0.15, 2, -2);

    // Smooth position
    const smoothed = state.positionSmoother.update({ x: worldX, y: worldY, z: worldZ });

    // Compute velocity for momentum
    state.handVelocity.set(
      smoothed.x - state.prevHandPosition.x,
      smoothed.y - state.prevHandPosition.y,
      smoothed.z - state.prevHandPosition.z
    );
    state.prevHandPosition.set(smoothed.x, smoothed.y, smoothed.z);
    state.handPosition3D.set(smoothed.x, smoothed.y, smoothed.z);

    // Update cursor glow
    state.cursorGlow.setVisible(true);
    state.cursorGlow.setPosition(smoothed.x, smoothed.y, smoothed.z);

    // Check proximity to cube for hover glow
    const cubeScreenDist = dist2D(smoothed.x, smoothed.y, this.cube.position.x, this.cube.position.y);
    const isNearCube = cubeScreenDist < this.grabRadius;
    this.cube.setHoverGlow(isNearCube);

    // Emit trail particles
    if (state.handPosition3D.length() > 0) {
      const isGrabbing = state.lastGesture === GestureType.PINCH;
      const intensity = isGrabbing ? 1.5 : 0.8;
      this.particles.emitTrail(
        state.handPosition3D,
        state.handVelocity,
        dt,
        intensity
      );
    }
  }

  /** Handle gesture transitions for a specific hand */
  private handleHandGesture(handIndex: number, gesture: GestureType, state: HandState, dt: number): void {
    const now = performance.now();
    const prevGesture = state.lastGesture;

    // === PINCH STARTED ===
    if (gesture === GestureType.PINCH && prevGesture !== GestureType.PINCH) {
      const cubeDist = state.handPosition3D.distanceTo(this.cube.position);

      if (this.cubeOwner === -1) {
        // Cube is free — try to grab it
        if (cubeDist < this.grabRadius) {
          this.grabCube(handIndex, state);
        }
      } else if (this.cubeOwner !== handIndex) {
        // Another hand owns the cube — try to pass it
        if (cubeDist < this.grabRadius) {
          this.passCube(handIndex, state);
        }
      }
      // else: this hand already owns it, no-op

      // Double pinch detection for color cycle
      if (now - state.lastGrabTime < this.doublePinchWindow) {
        this.cube.cycleColor();
      }
      state.lastGrabTime = now;
    }

    // === PINCH ENDED (RELEASE) ===
    if (gesture !== GestureType.PINCH && prevGesture === GestureType.PINCH) {
      if (this.cubeOwner === handIndex) {
        this.releaseCube(state);
      }
    }

    // === While holding: follow hand ===
    if (this.cubeOwner === handIndex && gesture === GestureType.PINCH) {
      this.cubeFollowSmoother.setFactor(0.75);
      const target = state.handPosition3D;
      const current = this.cube.position;

      // Smooth lerp toward hand position
      const newX = current.x + (target.x - current.x) * this.cubeFollowSpeed;
      const newY = current.y + (target.y - current.y) * this.cubeFollowSpeed;
      const newZ = current.z + (target.z - current.z) * this.cubeFollowSpeed;

      this.cube.setPosition(newX, newY, newZ);

      // Apply hand orientation to cube rotation
      const orientation = state.gestureDetector.estimateHandOrientation(
        this.handTracker.getTrackingData().hands[handIndex].landmarks
      );
      const dampedRot = {
        x: orientation.x * 0.02,
        y: orientation.y * 0.02,
        z: orientation.z * 0.02,
      };
      this.cube.setRotation(dampedRot.x, dampedRot.y, dampedRot.z);

      // Track velocity for momentum on release
      this.momentum.track({ x: target.x, y: target.y, z: target.z });
    }

    state.lastGesture = gesture;
  }

  /** Grab the cube with a hand */
  private grabCube(handIndex: number, state: HandState): void {
    this.cubeOwner = handIndex;
    this.cube.setGrabbed(true);
    this.momentum.reset();
    this.cubeFollowSmoother.reset(
      this.cube.position.x,
      this.cube.position.y,
      this.cube.position.z
    );
    this.particles.startOrbital(this.cube.position.clone());
  }

  /** Pass the cube from one hand to another */
  private passCube(newHandIndex: number, newState: HandState): void {
    const oldHandIndex = this.cubeOwner;

    // Brief energy burst at the transfer point
    this.particles.emitBurst(this.cube.position.clone(), 15);

    // Transfer ownership
    this.cubeOwner = newHandIndex;
    this.momentum.reset();
    this.cubeFollowSmoother.reset(
      this.cube.position.x,
      this.cube.position.y,
      this.cube.position.z
    );

    // Restart orbital particles at new position
    this.particles.stopOrbital();
    this.particles.startOrbital(this.cube.position.clone());

    // Visual feedback — brief extra glow
    this.cube.setGrabbed(true);

    console.log(`Cube passed from hand ${oldHandIndex} to hand ${newHandIndex}`);
  }

  /** Release the cube (apply momentum, clear ownership) */
  private releaseCube(state: HandState): void {
    this.cubeOwner = -1;
    this.cube.setGrabbed(false);
    this.particles.stopOrbital();

    // Transfer hand velocity to cube as momentum
    this.cube.velocity.copy(state.handVelocity).multiplyScalar(15);

    // Energy burst on release
    this.particles.emitBurst(this.cube.position.clone(), 25);
  }

  /** Update cube state each frame */
  private updateCube(dt: number): void {
    if (!this.cube.isGrabbed) {
      this.cube.updateIdle(dt);
    }
    this.cube.updateGlow(dt);
    this.cube.updateColor(dt);

    // Momentum decay when not grabbed
    if (!this.cube.isGrabbed && this.cube.velocity.length() > 0.01) {
      this.cube.velocity.multiplyScalar(0.96);
      this.cube.applyVelocity(dt);
    }
  }

  /** Animate lights for dynamic feel */
  private animateLights(time: number): void {
    const pl1 = this.lights.pointLight1;
    pl1.position.x = Math.sin(time * 0.5) * 3;
    pl1.position.z = Math.cos(time * 0.3) * 3;
    pl1.intensity = 2 + Math.sin(time * 2) * 0.5;

    const pl2 = this.lights.pointLight2;
    pl2.position.x = Math.cos(time * 0.4) * 3;
    pl2.position.z = Math.sin(time * 0.6) * 2;
  }

  /** Show webcam in corner preview */
  private showWebcamPreview(video: HTMLVideoElement): void {
    const container = document.getElementById('webcam-preview');
    if (container) {
      container.appendChild(video);
    }
  }

  /** Update gesture display */
  private updateGestureUI(): void {
    const labels: Record<string, string> = {
      [GestureType.OPEN_HAND]: 'Open Hand',
      [GestureType.PINCH]: 'Pinch',
      [GestureType.RELEASE]: 'Release',
      [GestureType.NONE]: 'Tracking...',
    };

    // Show the most interesting gesture across both hands
    let bestGesture = GestureType.NONE;
    for (const state of this.handStates) {
      if (state.lastGesture === GestureType.PINCH) {
        bestGesture = GestureType.PINCH;
        break;
      }
      if (state.lastGesture === GestureType.OPEN_HAND) {
        bestGesture = GestureType.OPEN_HAND;
      }
    }

    const ownerText = this.cubeOwner >= 0 ? ` (Hand ${this.cubeOwner + 1})` : '';
    gestureDisplay.textContent = (labels[bestGesture] || '—') + (bestGesture === GestureType.PINCH ? ownerText : '');
  }

  /** FPS counter */
  private frameCount: number = 0;
  private lastFpsUpdate: number = 0;
  private updateFPS(): void {
    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsUpdate >= 1000) {
      fpsDisplay.textContent = `${this.frameCount} FPS`;
      this.frameCount = 0;
      this.lastFpsUpdate = now;
    }
  }

  /** UI state management */
  private updateUI(state: string): void {
    const hint = document.getElementById('hint');
    if (!hint) return;

    switch (state) {
      case 'loading':
        hint.textContent = 'Initializing hand tracking...';
        break;
      case 'ready':
        hint.textContent = 'Pinch = grab  |  Two hands = pass cube  |  Space = debug  |  Double pinch = color';
        break;
      case 'error':
        hint.textContent = 'Failed to initialize. Please allow webcam access and refresh.';
        break;
    }
  }

  /** Keyboard handler */
  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      e.preventDefault();
      this.handTracker.toggleDebug();
    }
    if (e.code === 'KeyD') {
      this.handTracker.toggleDebug();
    }
    if (e.code === 'KeyR') {
      this.cube.reset();
      this.cubeOwner = -1;
      this.momentum.reset();
      this.particles.stopOrbital();
    }
  };

  /** Clean up everything */
  dispose(): void {
    this.isRunning = false;
    this.handTracker.stop();
    this.particles.dispose();
    for (const state of this.handStates) {
      state.cursorGlow.dispose();
    }
    this.cube.mesh.geometry.dispose();
    (this.cube.mesh.material as THREE.Material).dispose();
    this.scene.dispose();
    this.camera.dispose();
    this.renderer.dispose();
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
