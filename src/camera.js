import * as THREE from 'three';
import { heightAt, WATER_LEVEL } from './noise.js';

const tmp = new THREE.Vector3();
const thirdPos = new THREE.Vector3();
const photoPos = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const lookAhead = new THREE.Vector3();

/** Third-person orbit camera that blends into a first-person viewfinder. */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = Math.PI;
    this.pitch = 0.3;
    this.distance = 7;
    this.targetDistance = 7;
    this.photo = false;
    this.photoT = 0;
    this.zoomFov = 45;
    this.baseFov = 60;
  }

  update(dt, input, player) {
    const sens = this.photo ? 0.0012 * (this.camera.fov / 60) : 0.0025;
    this.yaw -= input.mouse.dx * sens;
    this.pitch += input.mouse.dy * sens;
    const minPitch = this.photo ? -1.3 : -0.4;
    this.pitch = THREE.MathUtils.clamp(this.pitch, minPitch, 1.35);

    if (input.mouse.wheel) {
      if (this.photo) {
        this.zoomFov = THREE.MathUtils.clamp(this.zoomFov + input.mouse.wheel * 0.03, 12, 60);
      } else {
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + input.mouse.wheel * 0.01, 3, 18);
      }
    }
    this.distance += (this.targetDistance - this.distance) * Math.min(1, dt * 8);
    this.photoT += ((this.photo ? 1 : 0) - this.photoT) * Math.min(1, dt * 10);

    const dir = tmp.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    const target = lookTarget.copy(player.position).add({ x: 0, y: 1.5, z: 0 });

    thirdPos.copy(target).addScaledVector(dir, this.distance);
    const floor = Math.max(heightAt(thirdPos.x, thirdPos.z), WATER_LEVEL) + 0.5;
    if (thirdPos.y < floor) thirdPos.y = floor;

    photoPos.copy(player.position).add({ x: 0, y: 1.45, z: 0 }).addScaledVector(dir, -0.35);

    this.camera.position.lerpVectors(thirdPos, photoPos, this.photoT);
    // Looking along -dir equals looking at the player in third person, and forward in first person.
    this.camera.lookAt(lookAhead.copy(this.camera.position).addScaledVector(dir, -10));

    const fov = THREE.MathUtils.lerp(this.baseFov, this.zoomFov, this.photoT);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    player.object.visible = this.photoT < 0.6 && this.distance > 1.2;
  }
}
