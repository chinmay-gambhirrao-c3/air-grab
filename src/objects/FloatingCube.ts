/**
 * Floating cube — glass-like material, rounded edges, breathing animation.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { oscillate } from '../utils/math';

export class FloatingCube {
  public mesh: THREE.Mesh;
  public position: THREE.Vector3;
  public velocity: THREE.Vector3 = new THREE.Vector3();
  private baseY: number;
  private time: number = 0;
  private breathSpeed: number = 1.2;
  private breathAmount: number = 0.05;
  private floatAmount: number = 0.15;
  private rotationSpeed: number = 0.3;

  // Visual state
  private baseScale: THREE.Vector3 = new THREE.Vector3(1, 1, 1);
  private targetGlow: number = 0;
  private currentGlow: number = 0;
  public isGrabbed: boolean = false;

  // Color cycling
  private hue: number = 0.52; // cyan-ish
  private targetHue: number = 0.52;

  constructor(scene: THREE.Scene) {
    this.baseY = 0.5;

    // Rounded box geometry for smooth edges
    const geometry = new RoundedBoxGeometry(0.8, 0.8, 0.8, 4, 0.12);

    // Glass-like material with custom shader for glow
    const material = new THREE.MeshPhysicalMaterial({
      color: 0x88ddff,
      metalness: 0.1,
      roughness: 0.05,
      transmission: 0.6,
      thickness: 0.5,
      transparent: true,
      opacity: 0.92,
      envMapIntensity: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.5,
      side: THREE.FrontSide,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.position.set(0, this.baseY, 0);
    this.position = this.mesh.position.clone();

    scene.add(this.mesh);
  }

  /** Animate idle floating and breathing */
  updateIdle(deltaTime: number): void {
    if (this.isGrabbed) return;

    this.time += deltaTime;

    // Sine wave float
    const floatY = oscillate(this.time, this.breathSpeed, this.floatAmount);
    const floatX = oscillate(this.time, 0.7, 0.03, 1.5);

    // Breathe scale
    const breathe = 1 + oscillate(this.time, this.breathSpeed, this.breathAmount);

    this.mesh.position.x = this.position.x + floatX;
    this.mesh.position.y = this.baseY + floatY;
    this.mesh.position.z = this.position.z;

    // Slow rotation
    this.mesh.rotation.y += this.rotationSpeed * deltaTime;
    this.mesh.rotation.x += this.rotationSpeed * 0.3 * deltaTime;

    // Scale breathing
    this.mesh.scale.setScalar(breathe);
  }

  /** Set cube position directly (used during grab) */
  setPosition(x: number, y: number, z: number): void {
    this.position.set(x, y, z);
    this.mesh.position.set(x, y, z);
  }

  /** Set cube rotation (from hand orientation) */
  setRotation(x: number, y: number, z: number): void {
    this.mesh.rotation.x += x;
    this.mesh.rotation.y += y;
    this.mesh.rotation.z += z;
  }

  /** Apply momentum velocity after release */
  applyVelocity(dt: number): void {
    this.position.add(this.velocity.clone().multiplyScalar(dt));
    this.mesh.position.copy(this.position);
  }

  /** Update glow intensity */
  updateGlow(dt: number): void {
    this.currentGlow += (this.targetGlow - this.currentGlow) * dt * 3;
    const mat = this.mesh.material as THREE.MeshPhysicalMaterial;
    mat.emissiveIntensity = this.currentGlow;
    mat.emissive.setHSL(this.hue, 0.8, 0.5 + this.currentGlow * 0.2);
  }

  setGrabbed(grabbed: boolean): void {
    this.isGrabbed = grabbed;
    this.targetGlow = grabbed ? 2.0 : 0.3;
    this.mesh.scale.setScalar(grabbed ? 1.1 : 1.0);
  }

  setHoverGlow(hovering: boolean): void {
    if (!this.isGrabbed) {
      this.targetGlow = hovering ? 0.5 : 0.2;
    }
  }

  /** Cycle color (double pinch) */
  cycleColor(): void {
    this.targetHue = (this.targetHue + 0.15) % 1.0;
  }

  reset(): void {
    this.position.set(0, this.baseY, 0);
    this.mesh.position.set(0, this.baseY, 0);
    this.velocity.set(0, 0, 0);
    this.isGrabbed = false;
    this.targetGlow = 0.2;
    this.mesh.scale.setScalar(1);
    this.mesh.rotation.set(0, 0, 0);
    this.targetHue = 0.52;
  }

  updateColor(dt: number): void {
    this.hue += (this.targetHue - this.hue) * dt * 2;
    const mat = this.mesh.material as THREE.MeshPhysicalMaterial;
    const c = new THREE.Color().setHSL(this.hue, 0.6, 0.6);
    mat.color.lerp(c, dt * 2);
  }

  /** Get bounding sphere radius for proximity check */
  getBoundingRadius(): number {
    return 0.6;
  }
}
