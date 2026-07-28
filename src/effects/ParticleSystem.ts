/**
 * Particle system — trailing particles for cursor and orbital particles for cube.
 */
import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  private scene: THREE.Scene;
  private particles: Particle[] = [];
  private maxParticles: number = 200;
  private geometry: THREE.SphereGeometry;
  private material: THREE.MeshBasicMaterial;

  // Trail settings
  private trailSpawnRate: number = 0;
  private trailAccumulator: number = 0;

  // Orbital settings
  private orbitalParticles: Particle[] = [];
  private orbitalCenter: THREE.Vector3 = new THREE.Vector3();
  private orbitalActive: boolean = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Shared geometry for all particles
    this.geometry = new THREE.SphereGeometry(0.015, 6, 6);
    this.material = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  /** Emit trail particles from cursor position */
  emitTrail(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    dt: number,
    intensity: number = 1
  ): void {
    this.trailAccumulator += dt * 30 * intensity;

    while (this.trailAccumulator >= 1) {
      this.trailAccumulator -= 1;
      if (this.particles.length >= this.maxParticles) {
        // Recycle oldest
        const oldest = this.particles.shift()!;
        this.scene.remove(oldest.mesh);
        oldest.mesh.geometry = undefined as any;
      }

      const mat = this.material.clone();
      mat.color.setHSL(0.52, 0.8, 0.6 + Math.random() * 0.2);
      mat.opacity = 0.8;

      const mesh = new THREE.Mesh(this.geometry, mat);
      const spread = 0.02;
      mesh.position.copy(position);
      mesh.position.x += (Math.random() - 0.5) * spread;
      mesh.position.y += (Math.random() - 0.5) * spread;
      mesh.position.z += (Math.random() - 0.5) * spread;

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 0.3 + velocity.x * 0.1,
        (Math.random() - 0.5) * 0.3 + velocity.y * 0.1,
        (Math.random() - 0.5) * 0.3 + velocity.z * 0.1
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity: vel,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.4,
      });
    }
  }

  /** Start orbital particles around cube */
  startOrbital(center: THREE.Vector3): void {
    this.orbitalActive = true;
    this.orbitalCenter.copy(center);

    // Spawn orbital particles
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const radius = 0.5 + Math.random() * 0.3;
      const mat = this.material.clone();
      mat.color.setHSL(0.52, 0.7, 0.65);
      mat.opacity = 0.7;

      const mesh = new THREE.Mesh(this.geometry, mat);
      mesh.position.set(
        center.x + Math.cos(angle) * radius,
        center.y + (Math.random() - 0.5) * 0.4,
        center.z + Math.sin(angle) * radius
      );

      this.scene.add(mesh);
      this.orbitalParticles.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 999, // persistent
      });
    }
  }

  /** Stop orbital particles */
  stopOrbital(): void {
    this.orbitalActive = false;
    for (const p of this.orbitalParticles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.orbitalParticles = [];
  }

  /** Emit a burst of particles (for release effect) */
  emitBurst(position: THREE.Vector3, count: number = 30): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) {
        const oldest = this.particles.shift()!;
        this.scene.remove(oldest.mesh);
      }

      const mat = this.material.clone();
      mat.color.setHSL(0.52, 0.9, 0.6 + Math.random() * 0.3);
      mat.opacity = 1;

      const mesh = new THREE.Mesh(this.geometry, mat);
      mesh.position.copy(position);
      this.scene.add(mesh);

      const speed = 1 + Math.random() * 2;
      const dir = new THREE.Vector3(
        (Math.random() - 0.5),
        (Math.random() - 0.5),
        (Math.random() - 0.5)
      ).normalize();

      this.particles.push({
        mesh,
        velocity: dir.multiplyScalar(speed),
        life: 0,
        maxLife: 0.5 + Math.random() * 0.5,
      });
    }
  }

  /** Update all particles */
  update(deltaTime: number): void {
    // Update trail particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += deltaTime;

      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }

      const lifeRatio = p.life / p.maxLife;
      p.mesh.position.add(p.velocity.clone().multiplyScalar(deltaTime));
      p.velocity.multiplyScalar(0.95); // slow down

      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 1 - lifeRatio;
      p.mesh.scale.setScalar(1 - lifeRatio * 0.5);
    }

    // Update orbital particles
    if (this.orbitalActive) {
      const time = performance.now() * 0.001;
      for (let i = 0; i < this.orbitalParticles.length; i++) {
        const p = this.orbitalParticles[i];
        const angle = (i / this.orbitalParticles.length) * Math.PI * 2 + time * 1.5;
        const radius = 0.5 + Math.sin(time * 2 + i) * 0.1;

        p.mesh.position.x = this.orbitalCenter.x + Math.cos(angle) * radius;
        p.mesh.position.y = this.orbitalCenter.y + Math.sin(time * 3 + i * 0.5) * 0.15;
        p.mesh.position.z = this.orbitalCenter.z + Math.sin(angle) * radius;

        // Pulse opacity
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.4 + Math.sin(time * 4 + i) * 0.3;
      }
    }
  }

  updateOrbitalCenter(center: THREE.Vector3): void {
    this.orbitalCenter.copy(center);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.stopOrbital();
  }
}
