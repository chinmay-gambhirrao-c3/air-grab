/**
 * Scene manager — holds the Three.js scene and floor.
 */
import * as THREE from 'three';

export class AirGrabScene {
  public scene: THREE.Scene;
  private floor: THREE.Mesh | null = null;

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050505);
    this.scene.fog = new THREE.FogExp2(0x050505, 0.08);
  }

  /** Create the ground plane */
  createFloor(): void {
    const geometry = new THREE.PlaneGeometry(40, 40);
    const material = new THREE.MeshStandardMaterial({
      color: 0x0a0a0f,
      roughness: 0.85,
      metalness: 0.1,
    });

    this.floor = new THREE.Mesh(geometry, material);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -0.5;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
  }

  /** Add a subtle grid overlay */
  createGrid(): void {
    const grid = new THREE.GridHelper(20, 40, 0x111118, 0x0a0a12);
    grid.position.y = -0.49;
    grid.material.transparent = true;
    grid.material.opacity = 0.3;
    this.scene.add(grid);
  }

  dispose(): void {
    this.scene.clear();
  }
}
