/**
 * Glowing cursor that follows a fingertip.
 * Each hand gets its own instance with a unique color.
 * Neon glow with pulsing animation.
 */
import * as THREE from 'three';

export class CursorGlow {
  public mesh: THREE.Mesh;
  private time: number = 0;
  private pulseSpeed: number = 3;
  private baseIntensity: number = 1.0;

  constructor(color: number = 0x22d3ee) {
    const geometry = new THREE.SphereGeometry(0.08, 16, 16);
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.visible = false;

    // Point light for dynamic illumination
    const light = new THREE.PointLight(color, 0.5, 3, 2);
    this.mesh.add(light);
  }

  /** Update cursor position */
  setPosition(x: number, y: number, z: number): void {
    this.mesh.position.set(x, y, z);
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }

  setIntensity(intensity: number): void {
    this.baseIntensity = intensity;
  }

  update(deltaTime: number): void {
    if (!this.mesh.visible) return;

    this.time += deltaTime;

    // Pulse scale
    const pulse = 1 + Math.sin(this.time * this.pulseSpeed) * 0.15;
    this.mesh.scale.setScalar(pulse * this.baseIntensity);

    // Pulse opacity
    const mat = this.mesh.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.4 + Math.sin(this.time * this.pulseSpeed * 1.5) * 0.2;

    // Pulse light intensity
    const light = this.mesh.children[0] as THREE.PointLight;
    if (light) {
      light.intensity = 0.3 + Math.sin(this.time * this.pulseSpeed * 2) * 0.15;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
