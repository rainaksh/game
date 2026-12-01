import * as THREE from 'three';
import {createContactShadowTexture} from './texturesAndMaterials.ts';

export type AvatarAction =
  | 'idle'
  | 'walk'
  | 'wave'
  | 'dance'
  | 'laugh'
  | 'cheer'
  | 'heart'
  | 'hug'
  | 'kiss'
  | 'combat';

export interface JointOverrides {
  headYaw: number;
  headPitch: number;
  torsoLean: number;
  torsoTwist: number;
  leftShoulder: number;
  rightShoulder: number;
  leftElbow: number;
  rightElbow: number;
  leftHip: number;
  rightHip: number;
  leftKnee: number;
  rightKnee: number;
}

export interface AvatarRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  blushLeft: THREE.Mesh;
  blushRight: THREE.Mesh;
  blushMat: THREE.MeshStandardMaterial;
  shadowDisc: THREE.Mesh;
}

export interface AvatarPalette {
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  accentColor: number;
  hasCrown?: boolean;
}

export function buildAvatarRig(palette: AvatarPalette): AvatarRig {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skinColor,
    roughness: 0.65,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: palette.shirtColor,
    roughness: 0.6,
    metalness: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: palette.pantsColor,
    roughness: 0.72,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: palette.hairColor,
    roughness: 0.5,
    metalness: 0.1,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accentColor,
    roughness: 0.35,
    metalness: 0.35,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.2,
  });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    roughness: 0.8,
    transparent: true,
    opacity: 0.18,
  });

  // Ground contact shadow
  const shadowTex = createContactShadowTexture();
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.008;
  root.add(shadowDisc);

  // Pelvis sits at y = 0.78 (exact leg height = 0.78 so shoes touch y = 0)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.78, 0);
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.18, 0.16, 16),
    pantsMat
  );
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  const chestMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.185, 0.26, 8, 16),
    shirtMat
  );
  chestMesh.position.y = 0.23;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  const collarAccent = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.025, 8, 20),
    accentMat
  );
  collarAccent.rotation.x = Math.PI / 2;
  collarAccent.position.set(0, 0.42, 0.01);
  torso.add(collarAccent);

  // Neck + Head
  const neck = new THREE.Group();
  neck.position.set(0, 0.45, 0);
  torso.add(neck);

  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.07, 0.1, 12),
    skinMat
  );
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.24, 0);
  neck.add(head);

  const headSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 20),
    skinMat
  );
  headSphere.castShadow = true;
  head.add(headSphere);

  // Hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.232, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.rotation.x = -0.22;
  hairCap.position.set(0, 0.02, -0.015);
  hairCap.castShadow = true;
  head.add(hairCap);

  // Eyes (+Z is forward)
  const eyeGeo = new THREE.SphereGeometry(0.026, 12, 10);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.075, 0.01, 0.2);
  head.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.075, 0.01, 0.2);
  head.add(rightEye);

  const eyeSparkMat = new THREE.MeshBasicMaterial({color: 0xffffff});
  const sparkGeo = new THREE.SphereGeometry(0.009, 8, 8);
  const lSpark = new THREE.Mesh(sparkGeo, eyeSparkMat);
  lSpark.position.set(-0.068, 0.02, 0.221);
  head.add(lSpark);
  const rSpark = new THREE.Mesh(sparkGeo, eyeSparkMat);
  rSpark.position.set(0.082, 0.02, 0.221);
  head.add(rSpark);

  // Blush cheeks
  const blushGeo = new THREE.SphereGeometry(0.032, 10, 8);
  blushGeo.scale(1.2, 0.65, 0.4);
  const blushLeft = new THREE.Mesh(blushGeo, blushMat);
  blushLeft.position.set(-0.125, -0.04, 0.178);
  head.add(blushLeft);

  const blushRight = new THREE.Mesh(blushGeo, blushMat);
  blushRight.position.set(0.125, -0.04, 0.178);
  head.add(blushRight);

  if (palette.hasCrown) {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.07, 0.07, 6),
      new THREE.MeshStandardMaterial({
        color: 0xffe500,
        metalness: 0.75,
        roughness: 0.22,
      })
    );
    crown.position.set(0, 0.26, 0);
    head.add(crown);
  }

  // Arms
  function createArm(side: -1 | 1) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.235, 0.37, 0);
    torso.add(shoulder);

    const shoulderJoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 12, 10),
      shirtMat
    );
    shoulder.add(shoulderJoint);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, 0.19, 6, 12),
      shirtMat
    );
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.042, 0.18, 6, 12),
      skinMat
    );
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 12, 10),
      skinMat
    );
    hand.position.y = -0.25;
    hand.castShadow = true;
    elbow.add(hand);

    return {shoulder, elbow};
  }

  const leftArm = createArm(-1);
  const rightArm = createArm(1);

  // Legs (total downward reach = 0.78 to match pelvis y = 0.78)
  function createLeg(side: -1 | 1) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, -0.04, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.24, 6, 12),
      pantsMat
    );
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.35, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.056, 0.23, 6, 12),
      pantsMat
    );
    shin.position.y = -0.16;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.09, 0.2),
      shoeMat
    );
    shoe.position.set(0, -0.34, 0.035);
    shoe.castShadow = true;
    knee.add(shoe);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.126, 0.025, 0.208),
      accentMat
    );
    sole.position.set(0, -0.378, 0.035);
    knee.add(sole);

    return {hip, knee};
  }

  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);

  return {
    root,
    pelvis,
    torso,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    blushLeft,
    blushRight,
    blushMat,
    shadowDisc,
  };
}

function damp(curr: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.damp(curr, target, lambda, dt);
}

export interface InteractionPoseTargets {
  lShX: number;
  lShZ: number;
  lElX: number;
  rShX: number;
  rShZ: number;
  rElX: number;
  lHipX: number;
  lKneeX: number;
  rHipX: number;
  rKneeX: number;
  torsoX: number;
  torsoY: number;
  torsoZ: number;
  headX: number;
  headY: number;
  headZ: number;
  pelvisY: number;
  blushOpacity: number;
}

const pTargets: InteractionPoseTargets = {
  lShX: 0,
  lShZ: 0.14,
  lElX: -0.15,
  rShX: 0,
  rShZ: -0.14,
  rElX: -0.15,
  lHipX: 0,
  lKneeX: 0,
  rHipX: 0,
  rKneeX: 0,
  torsoX: 0,
  torsoY: 0,
  torsoZ: 0,
  headX: 0,
  headY: 0,
  headZ: 0,
  pelvisY: 0.78,
  blushOpacity: 0.16,
};

function applyPose(rig: AvatarRig, t: InteractionPoseTargets, dt: number) {
  const spd = 11;
  rig.pelvis.position.y = damp(rig.pelvis.position.y, t.pelvisY, spd, dt);
  rig.torso.rotation.x = damp(rig.torso.rotation.x, t.torsoX, spd, dt);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, t.torsoY, spd, dt);
  rig.torso.rotation.z = damp(rig.torso.rotation.z, t.torsoZ, spd, dt);
  rig.head.rotation.x = damp(rig.head.rotation.x, t.headX, spd, dt);
  rig.head.rotation.y = damp(rig.head.rotation.y, t.headY, spd, dt);
  rig.head.rotation.z = damp(rig.head.rotation.z, t.headZ, spd, dt);

  rig.leftShoulder.rotation.x = damp(rig.leftShoulder.rotation.x, t.lShX, spd, dt);
  rig.leftShoulder.rotation.z = damp(rig.leftShoulder.rotation.z, t.lShZ, spd, dt);
  rig.leftElbow.rotation.x = damp(rig.leftElbow.rotation.x, t.lElX, spd, dt);

  rig.rightShoulder.rotation.x = damp(rig.rightShoulder.rotation.x, t.rShX, spd, dt);
  rig.rightShoulder.rotation.z = damp(rig.rightShoulder.rotation.z, t.rShZ, spd, dt);
  rig.rightElbow.rotation.x = damp(rig.rightElbow.rotation.x, t.rElX, spd, dt);

  rig.leftHip.rotation.x = damp(rig.leftHip.rotation.x, t.lHipX, spd, dt);
  rig.leftKnee.rotation.x = damp(rig.leftKnee.rotation.x, t.lKneeX, spd, dt);
  rig.rightHip.rotation.x = damp(rig.rightHip.rotation.x, t.rHipX, spd, dt);
  rig.rightKnee.rotation.x = damp(rig.rightKnee.rotation.x, t.rKneeX, spd, dt);

  rig.blushMat.opacity = damp(rig.blushMat.opacity, t.blushOpacity, 8, dt);
}

export function animateSoloCharacter(
  rig: AvatarRig,
  action: AvatarAction,
  elapsed: number,
  dt: number,
  joints: JointOverrides,
  isMoving: boolean
): void {
  const effectiveAction: AvatarAction = isMoving ? 'walk' : action;

  pTargets.lShX = 0;
  pTargets.lShZ = 0.14;
  pTargets.lElX = -0.15;
  pTargets.rShX = 0;
  pTargets.rShZ = -0.14;
  pTargets.rElX = -0.15;
  pTargets.lHipX = 0;
  pTargets.lKneeX = 0;
  pTargets.rHipX = 0;
  pTargets.rKneeX = 0;
  pTargets.torsoX = 0;
  pTargets.torsoY = 0;
  pTargets.torsoZ = 0;
  pTargets.headX = 0;
  pTargets.headY = 0;
  pTargets.headZ = 0;
  pTargets.pelvisY = 0.78;
  pTargets.blushOpacity = 0.16;

  if (effectiveAction === 'idle') {
    const breath = Math.sin(elapsed * 2.2);
    pTargets.pelvisY = 0.78 + breath * 0.012;
    pTargets.lShZ = 0.14 + breath * 0.025;
    pTargets.rShZ = -0.14 - breath * 0.025;
    pTargets.headY = Math.sin(elapsed * 0.9) * 0.12;
  } else if (effectiveAction === 'walk') {
    const s = Math.sin(elapsed * 7.5);
    const c = Math.cos(elapsed * 7.5);
    pTargets.pelvisY = 0.78 + Math.abs(c) * 0.035;
    pTargets.lHipX = s * 0.62;
    pTargets.rHipX = -s * 0.62;
    pTargets.lKneeX = Math.max(0, -c * 0.65);
    pTargets.rKneeX = Math.max(0, c * 0.65);
    pTargets.lShX = -s * 0.52;
    pTargets.rShX = s * 0.52;
    pTargets.lElX = -0.35;
    pTargets.rElX = -0.35;
    pTargets.torsoX = 0.08;
    pTargets.torsoY = s * 0.08;
  } else if (effectiveAction === 'wave') {
    pTargets.pelvisY = 0.78 + Math.sin(elapsed * 3) * 0.015;
    pTargets.rShX = -0.35;
    pTargets.rShZ = -2.45 + Math.sin(elapsed * 8) * 0.32;
    pTargets.rElX = -0.55 - Math.sin(elapsed * 8) * 0.25;
    pTargets.headZ = -0.14;
    pTargets.torsoZ = -0.06;
  } else if (effectiveAction === 'dance') {
    const groove = Math.sin(elapsed * 6.5);
    const bounce = Math.abs(Math.sin(elapsed * 6.5));
    pTargets.pelvisY = 0.73 + bounce * 0.07;
    pTargets.torsoZ = groove * 0.12;
    pTargets.torsoY = groove * 0.22;
    pTargets.lShZ = 0.65 + groove * 0.55;
    pTargets.rShZ = -0.65 + groove * 0.55;
    pTargets.lShX = -0.75;
    pTargets.rShX = -0.75;
    pTargets.lElX = -1.1;
    pTargets.rElX = -1.1;
    pTargets.lHipX = -bounce * 0.16;
    pTargets.lKneeX = bounce * 0.34;
    pTargets.rHipX = -bounce * 0.16;
    pTargets.rKneeX = bounce * 0.34;
    pTargets.headY = -groove * 0.18;
  } else if (effectiveAction === 'laugh') {
    const chuckle = Math.sin(elapsed * 12);
    const bob = Math.abs(Math.sin(elapsed * 6));
    pTargets.pelvisY = 0.76 + bob * 0.03;
    pTargets.torsoX = -0.14 + chuckle * 0.06;
    pTargets.torsoZ = Math.sin(elapsed * 4) * 0.07;
    pTargets.headX = -0.24 + chuckle * 0.09;
    pTargets.headZ = Math.sin(elapsed * 5) * 0.12;
    pTargets.lShX = -0.75 + chuckle * 0.12;
    pTargets.lShZ = -0.32;
    pTargets.lElX = -1.25;
    pTargets.rShX = -0.75 - chuckle * 0.12;
    pTargets.rShZ = 0.32;
    pTargets.rElX = -1.25;
    pTargets.blushOpacity = 0.55;
  } else if (effectiveAction === 'cheer') {
    const hop = Math.abs(Math.sin(elapsed * 7.2));
    const pump = Math.sin(elapsed * 9.5);
    pTargets.pelvisY = 0.77 + hop * 0.11;
    pTargets.torsoX = -0.06;
    pTargets.lShX = -2.4 + pump * 0.28;
    pTargets.lShZ = 0.42 + pump * 0.15;
    pTargets.lElX = -0.25;
    pTargets.rShX = -2.4 - pump * 0.28;
    pTargets.rShZ = -0.42 - pump * 0.15;
    pTargets.rElX = -0.25;
    pTargets.lHipX = -hop * 0.14;
    pTargets.lKneeX = hop * 0.32;
    pTargets.rHipX = -hop * 0.14;
    pTargets.rKneeX = hop * 0.32;
    pTargets.headX = -0.14;
    pTargets.blushOpacity = 0.38;
  } else if (effectiveAction === 'heart') {
    const sway = Math.sin(elapsed * 2.6);
    pTargets.pelvisY = 0.78 + Math.abs(sway) * 0.018;
    pTargets.torsoZ = sway * 0.08;
    pTargets.lShX = -0.25;
    pTargets.lShZ = 2.45;
    pTargets.lElX = -1.35;
    pTargets.rShX = -0.25;
    pTargets.rShZ = -2.45;
    pTargets.rElX = -1.35;
    pTargets.headZ = sway * 0.12;
    pTargets.blushOpacity = 0.72;
  }

  // Blend all 12 manual body-part joint rig sliders on top
  pTargets.headY += joints.headYaw;
  pTargets.headX += joints.headPitch;
  pTargets.torsoX += joints.torsoLean;
  pTargets.torsoY += joints.torsoTwist;
  pTargets.lShX -= joints.leftShoulder;
  pTargets.rShX -= joints.rightShoulder;
  pTargets.lElX -= joints.leftElbow;
  pTargets.rElX -= joints.rightElbow;
  pTargets.lHipX -= joints.leftHip;
  pTargets.rHipX -= joints.rightHip;
  pTargets.lKneeX += joints.leftKnee;
  pTargets.rKneeX += joints.rightKnee;

  applyPose(rig, pTargets, dt);
}

export function animateCompanionDuo(
  player: AvatarRig,
  companion: AvatarRig,
  mode: 'hug' | 'kiss' | 'combat',
  elapsed: number,
  dt: number
): void {
  const pulse = Math.sin(elapsed * 4.2);
  const breathe = Math.sin(elapsed * 2.4);

  if (mode === 'hug') {
    // Deep warm mutual embrace with gentle comfort sway
    const sway = Math.sin(elapsed * 1.9) * 0.04;
    pTargets.pelvisY = 0.77 + breathe * 0.01;
    pTargets.torsoX = 0.14;
    pTargets.torsoY = sway;
    pTargets.torsoZ = sway * 0.6;
    pTargets.headX = 0.08;
    pTargets.headZ = 0.21;
    pTargets.headY = -0.26;
    pTargets.lShX = -1.32;
    pTargets.lShZ = -0.52;
    pTargets.lElX = -1.05;
    pTargets.rShX = -1.22;
    pTargets.rShZ = 0.52;
    pTargets.rElX = -1.05;
    pTargets.lHipX = -0.04;
    pTargets.lKneeX = 0.06;
    pTargets.rHipX = 0.04;
    pTargets.rKneeX = 0.04;
    pTargets.blushOpacity = 0.52;
    applyPose(player, pTargets, dt);

    // Companion wraps arms back symmetrically around waist/shoulders
    pTargets.torsoX = 0.13;
    pTargets.torsoY = -sway;
    pTargets.torsoZ = -sway * 0.6;
    pTargets.headZ = -0.21;
    pTargets.headY = 0.26;
    pTargets.lShX = -1.28;
    pTargets.lShZ = -0.46;
    pTargets.lElX = -1.1;
    pTargets.rShX = -1.36;
    pTargets.rShZ = 0.46;
    pTargets.rElX = -1.0;
    pTargets.blushOpacity = 0.64;
    applyPose(companion, pTargets, dt);
  } else if (mode === 'kiss') {
    // Synchronized affectionate lean + cheek tilt + embracing arms
    const leanPulse = Math.max(0, Math.sin(elapsed * 2.2));
    const lean = 0.21 + leanPulse * 0.08;
    pTargets.pelvisY = 0.77 + breathe * 0.008;
    pTargets.torsoX = lean;
    pTargets.torsoY = 0.04;
    pTargets.torsoZ = 0;
    pTargets.headX = -0.06;
    pTargets.headY = 0.15;
    pTargets.headZ = 0.18;
    pTargets.lShX = -1.05;
    pTargets.lShZ = -0.32;
    pTargets.lElX = -0.92;
    pTargets.rShX = -1.05;
    pTargets.rShZ = 0.32;
    pTargets.rElX = -0.92;
    pTargets.lHipX = -0.05;
    pTargets.rHipX = 0.05;
    pTargets.lKneeX = 0.04;
    pTargets.rKneeX = 0.02;
    pTargets.blushOpacity = 0.88;
    applyPose(player, pTargets, dt);

    pTargets.torsoX = lean;
    pTargets.torsoY = -0.04;
    pTargets.headX = -0.04;
    pTargets.headY = -0.15;
    pTargets.headZ = -0.18;
    pTargets.lShX = -1.18;
    pTargets.lShZ = -0.24;
    pTargets.lElX = -1.1;
    pTargets.rShX = -1.18;
    pTargets.rShZ = 0.24;
    pTargets.rElX = -1.1;
    pTargets.blushOpacity = 0.94;
    applyPose(companion, pTargets, dt);
  } else {
    // Realistic 2-player Combat / Ladai Sparring: jab, cross, high roundhouse kick + active counter-guard
    const cycle = (elapsed * 2.8) % 3;
    const phase = cycle % 1;
    const strikeCurve = Math.sin(phase * Math.PI);

    pTargets.pelvisY = 0.72 + Math.abs(pulse) * 0.025;
    pTargets.torsoZ = 0;
    pTargets.headX = -0.1;

    if (cycle < 1) {
      // Phase 1: Left Jab
      pTargets.torsoX = 0.18;
      pTargets.torsoY = -0.42 * strikeCurve;
      pTargets.headY = 0.3 * strikeCurve;
      pTargets.lShX = -1.62 * strikeCurve - 0.65 * (1 - strikeCurve);
      pTargets.lShZ = 0.12;
      pTargets.lElX = -0.08 * strikeCurve - 1.45 * (1 - strikeCurve);
      pTargets.rShX = -0.95;
      pTargets.rShZ = -0.22;
      pTargets.rElX = -1.55;
      pTargets.lHipX = -0.28;
      pTargets.lKneeX = 0.36;
      pTargets.rHipX = 0.24;
      pTargets.rKneeX = 0.22;
    } else if (cycle < 2) {
      // Phase 2: Right Power Cross
      pTargets.torsoX = 0.22;
      pTargets.torsoY = 0.48 * strikeCurve;
      pTargets.headY = -0.34 * strikeCurve;
      pTargets.rShX = -1.68 * strikeCurve - 0.7 * (1 - strikeCurve);
      pTargets.rShZ = -0.12;
      pTargets.rElX = -0.08 * strikeCurve - 1.5 * (1 - strikeCurve);
      pTargets.lShX = -0.95;
      pTargets.lShZ = 0.22;
      pTargets.lElX = -1.55;
      pTargets.lHipX = -0.24;
      pTargets.lKneeX = 0.32;
      pTargets.rHipX = 0.28;
      pTargets.rKneeX = 0.28;
    } else {
      // Phase 3: Martial Front Kick!
      pTargets.torsoX = -0.14 * strikeCurve;
      pTargets.torsoY = 0.22 * strikeCurve;
      pTargets.headY = -0.12 * strikeCurve;
      pTargets.lShX = -1.15;
      pTargets.lShZ = 0.25;
      pTargets.lElX = -1.4;
      pTargets.rShX = -1.15;
      pTargets.rShZ = -0.25;
      pTargets.rElX = -1.4;
      pTargets.lHipX = -0.12;
      pTargets.lKneeX = 0.22;
      pTargets.rHipX = -1.35 * strikeCurve;
      pTargets.rKneeX = 0.18 + (1 - strikeCurve) * 0.7;
    }
    pTargets.blushOpacity = 0.18;
    applyPose(player, pTargets, dt);

    // Companion counters, weaves & throws back quick counter-jab on phase 2
    pTargets.pelvisY = 0.73;
    pTargets.torsoX = cycle >= 1 && cycle < 2 ? 0.16 * strikeCurve : -0.16 * strikeCurve;
    pTargets.torsoY = cycle >= 1 && cycle < 2 ? -0.32 * strikeCurve : pulse * 0.18;
    pTargets.torsoZ = 0.08 * pulse;
    pTargets.headX = -0.16 * strikeCurve;
    pTargets.headY = -pTargets.torsoY * 0.6;
    pTargets.headZ = -0.06 * strikeCurve;
    pTargets.lShX = cycle >= 1 && cycle < 2 ? -1.45 * strikeCurve - 0.6 * (1 - strikeCurve) : -1.25;
    pTargets.lShZ = 0.16;
    pTargets.lElX = cycle >= 1 && cycle < 2 ? -0.2 * strikeCurve - 1.4 * (1 - strikeCurve) : -1.6;
    pTargets.rShX = -1.28;
    pTargets.rShZ = -0.16;
    pTargets.rElX = -1.6;
    pTargets.lHipX = -0.22;
    pTargets.lKneeX = 0.3;
    pTargets.rHipX = 0.2;
    pTargets.rKneeX = 0.24;
    pTargets.blushOpacity = 0.2;
    applyPose(companion, pTargets, dt);
  }
}
