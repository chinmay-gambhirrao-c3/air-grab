/**
 * Scene lighting — HDR-like environment with soft shadows.
 */
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export class AirGrabLights {
  public ambientLight: THREE.AmbientLight;
  public directionalLight: THREE.DirectionalLight;
  public pointLight1: THREE.PointLight;
  public pointLight2: THREE.PointLight;
  public spotLight: THREE.SpotLight;

  constructor(scene: THREE.Scene) {
    // Subtle ambient fill
    this.ambientLight = new THREE.AmbientLight(0x112233, 0.4);
    scene.add(this.ambientLight);

    // Main directional light with shadows
    this.directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
    this.directionalLight.position.set(5, 8, 3);
    this.directionalLight.castShadow = true;
    this.directionalLight.shadow.mapSize.width = 2048;
    this.directionalLight.shadow.mapSize.height = 2048;
    this.directionalLight.shadow.camera.near = 0.1;
    this.directionalLight.shadow.camera.far = 30;
    this.directionalLight.shadow.camera.left = -5;
    this.directionalLight.shadow.camera.right = 5;
    this.directionalLight.shadow.camera.top = 5;
    this.directionalLight.shadow.camera.bottom = -5;
    this.directionalLight.shadow.bias = -0.001;
    this.directionalLight.shadow.radius = 4;
    scene.add(this.directionalLight);

    // Accent point light (cyan tint)
    this.pointLight1 = new THREE.PointLight(0x22d3ee, 2, 12, 1);
    this.pointLight1.position.set(-3, 3, 2);
    scene.add(this.pointLight1);

    // Secondary accent (warm)
    this.pointLight2 = new THREE.PointLight(0xff6b35, 1.0, 10, 1);
    this.pointLight2.position.set(3, 2, -2);
    scene.add(this.pointLight2);

    // Top spot for dramatic floor lighting
    this.spotLight = new THREE.SpotLight(0xffffff, 0.8, 15, Math.PI / 6, 0.5, 1);
    this.spotLight.position.set(0, 10, 0);
    this.spotLight.castShadow = true;
    this.spotLight.shadow.mapSize.width = 1024;
    this.spotLight.shadow.mapSize.height = 1024;
    scene.add(this.spotLight);
  }

  /** Attempt to load an HDR environment map for realistic reflections */
  async loadEnvironment(scene: THREE.Scene): Promise<void> {
    try {
      const pmremGenerator = new THREE.PMREMGenerator(
        (scene as any).renderer || new THREE.WebGLRenderer()
      );
      // Create a procedural environment instead of loading HDR
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x050510);

      // Add some colored lights to the env scene for reflections
      const envLight1 = new THREE.PointLight(0x22d3ee, 5, 20);
      envLight1.position.set(3, 3, 3);
      envScene.add(envLight1);

      const envLight2 = new THREE.PointLight(0x8b5cf6, 3, 20);
      envLight2.position.set(-3, 2, -3);
      envScene.add(envLight2);

      const envLight3 = new THREE.PointLight(0xffffff, 2, 20);
      envLight3.position.set(0, 5, 0);
      envScene.add(envLight3);

      const envMap = pmremGenerator.fromScene(envScene, 0.04).texture;
      scene.environment = envMap;
      pmremGenerator.dispose();
    } catch {
      // Environment loading is optional — fallback to lights-only
      console.warn('Environment map generation skipped');
    }
  }
}
