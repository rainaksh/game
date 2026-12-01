import * as THREE from 'three';
import {
  createLinenWallTexture,
  createWoodFloorTexture,
  createWovenRugTexture,
} from './texturesAndMaterials.ts';

export function buildCozyRoomShell(): {
  shell: THREE.Group;
  floorPlaneMesh: THREE.Mesh;
  neonWallMat: THREE.MeshStandardMaterial;
} {
  const shell = new THREE.Group();

  const floorTex = createWoodFloorTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const floorPlaneMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 8.6),
    floorMat
  );
  floorPlaneMesh.rotation.x = -Math.PI / 2;
  floorPlaneMesh.receiveShadow = true;
  floorPlaneMesh.name = 'roomFloor';
  shell.add(floorPlaneMesh);

  // Subtle room perimeter frame rim
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.5,
    metalness: 0.1,
  });
  const wallTex = createLinenWallTexture();
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.9,
    metalness: 0.02,
  });

  // Back wall (-Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.6, 4.0, 0.18), wallMat);
  backWall.position.set(0, 2.0, -4.3);
  backWall.receiveShadow = true;
  shell.add(backWall);

  // Left wall (-X)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.0, 8.6), wallMat);
  leftWall.position.set(-4.3, 2.0, 0);
  leftWall.receiveShadow = true;
  shell.add(leftWall);

  // Baseboards
  const backBaseboard = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 0.18, 0.22),
    trimMat
  );
  backBaseboard.position.set(0, 0.09, -4.27);
  shell.add(backBaseboard);

  const leftBaseboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.18, 8.6),
    trimMat
  );
  leftBaseboard.position.set(-4.27, 0.09, 0);
  shell.add(leftBaseboard);

  // Framed daylight window on Left Wall
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.35,
  });
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.75, 2.3),
    frameMat
  );
  windowFrame.position.set(-4.2, 2.25, -0.4);
  shell.add(windowFrame);

  const windowGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 1.5),
    new THREE.MeshBasicMaterial({color: 0xe0f2fe})
  );
  windowGlow.rotation.y = Math.PI / 2;
  windowGlow.position.set(-4.15, 2.25, -0.4);
  shell.add(windowGlow);

  // Decorative LED wall neon bar on Back Wall
  const neonWallMat = new THREE.MeshStandardMaterial({
    color: 0x2874f0,
    emissive: 0x2874f0,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const neonBar = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.09, 0.08),
    neonWallMat
  );
  neonBar.position.set(0, 3.2, -4.18);
  shell.add(neonBar);

  return {shell, floorPlaneMesh, neonWallMat};
}

export function buildDecorItemMesh(
  decorKey: string,
  colorHex: string,
  instanceId: string
): THREE.Group {
  const group = new THREE.Group();
  group.userData = {instanceId, decorKey, colorHex};

  const accentColor = new THREE.Color(colorHex || '#2874F0');
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.65,
    metalness: 0.08,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xa16207,
    roughness: 0.65,
    metalness: 0.05,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.72,
  });

  if (decorKey === 'cozy_rug') {
    const rugTex = createWovenRugTexture(colorHex || '#DBEAFE');
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.58, 0.03, 36),
      new THREE.MeshStandardMaterial({
        map: rugTex,
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    rug.position.y = 0.015;
    rug.receiveShadow = true;
    group.add(rug);
  } else if (decorKey === 'velvet_sofa') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.32, 0.92), accentMat);
    base.position.y = 0.24;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, 0.22), accentMat);
    back.position.set(0, 0.56, -0.35);
    back.castShadow = true;
    group.add(back);

    const armGeo = new THREE.BoxGeometry(0.2, 0.44, 0.92);
    const leftArm = new THREE.Mesh(armGeo, accentMat);
    leftArm.position.set(-0.96, 0.42, 0);
    leftArm.castShadow = true;
    group.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, accentMat);
    rightArm.position.set(0.96, 0.42, 0);
    rightArm.castShadow = true;
    group.add(rightArm);

    // Legs flush on y = 0
    const legGeo = new THREE.CylinderGeometry(0.03, 0.02, 0.1, 8);
    for (const [lx, lz] of [
      [-0.92, -0.36],
      [0.92, -0.36],
      [-0.92, 0.36],
      [0.92, 0.36],
    ]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, 0.05, lz);
      group.add(leg);
    }

    // Two contrast throw pillows
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xffe500,
      roughness: 0.85,
    });
    const pillowGeo = new THREE.BoxGeometry(0.32, 0.28, 0.12);
    const p1 = new THREE.Mesh(pillowGeo, pillowMat);
    p1.position.set(-0.62, 0.5, -0.18);
    p1.rotation.set(-0.2, 0.25, 0.08);
    group.add(p1);
    const p2 = new THREE.Mesh(pillowGeo, pillowMat);
    p2.position.set(0.62, 0.5, -0.18);
    p2.rotation.set(-0.2, -0.25, -0.08);
    group.add(p2);
  } else if (decorKey === 'coffee_table') {
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.06, 24),
      accentMat
    );
    top.position.y = 0.38;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    const legGeo = new THREE.CylinderGeometry(0.028, 0.022, 0.36, 8);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(legGeo, darkMetalMat);
      leg.position.set(Math.cos(ang) * 0.36, 0.18, Math.sin(ang) * 0.36);
      group.add(leg);
    }

    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.05, 0.1, 12),
      new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.2})
    );
    mug.position.set(0.14, 0.46, 0.08);
    group.add(mug);
  } else if (decorKey === 'floor_lamp') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.04, 18),
      darkMetalMat
    );
    base.position.y = 0.02;
    group.add(base);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.55, 10),
      darkMetalMat
    );
    pole.position.y = 0.78;
    pole.castShadow = true;
    group.add(pole);

    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.26, 0.34, 18, 1, true),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.6,
      })
    );
    shade.position.y = 1.6;
    group.add(shade);
  } else if (decorKey === 'monstera_plant') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.36, 16),
      new THREE.MeshStandardMaterial({color: 0xf8fafc, roughness: 0.45})
    );
    pot.position.y = 0.18;
    pot.castShadow = true;
    group.add(pot);

    const leafMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI * 2) / 6;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6),
        leafMat
      );
      stem.position.set(Math.cos(ang) * 0.11, 0.5, Math.sin(ang) * 0.11);
      stem.rotation.z = -Math.cos(ang) * 0.45;
      stem.rotation.x = Math.sin(ang) * 0.45;
      group.add(stem);

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 8),
        leafMat
      );
      leaf.scale.set(1.2, 0.16, 0.85);
      leaf.position.set(Math.cos(ang) * 0.26, 0.66 + (i % 2) * 0.08, Math.sin(ang) * 0.26);
      leaf.rotation.y = -ang;
      leaf.castShadow = true;
      group.add(leaf);
    }
  } else if (decorKey === 'decor_gaming_desk') {
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.78), darkMetalMat);
    deskTop.position.y = 0.76;
    deskTop.castShadow = true;
    group.add(deskTop);

    const legGeo = new THREE.BoxGeometry(0.07, 0.74, 0.7);
    const lLeg = new THREE.Mesh(legGeo, darkMetalMat);
    lLeg.position.set(-0.72, 0.37, 0);
    group.add(lLeg);
    const rLeg = new THREE.Mesh(legGeo, darkMetalMat);
    rLeg.position.set(0.72, 0.37, 0);
    group.add(rLeg);

    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: accentColor,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const mon1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.04), screenMat);
    mon1.position.set(-0.34, 1.05, -0.18);
    mon1.rotation.y = 0.18;
    group.add(mon1);
    const mon2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.04), screenMat);
    mon2.position.set(0.34, 1.05, -0.18);
    mon2.rotation.y = -0.18;
    group.add(mon2);
  } else if (decorKey === 'decor_bookshelf') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.75, 0.42), accentMat);
    frame.position.y = 0.875;
    frame.castShadow = true;
    group.add(frame);

    const bookColors = [0x2874f0, 0xfb641b, 0xffe500, 0x10b981];
    for (let s = 0; s < 3; s++) {
      const y = 0.36 + s * 0.48;
      for (let b = 0; b < 4; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.28, 0.28),
          new THREE.MeshStandardMaterial({
            color: bookColors[(s + b) % bookColors.length],
            roughness: 0.65,
          })
        );
        book.position.set(-0.32 + b * 0.15, y, 0.12);
        group.add(book);
      }
    }
  } else if (decorKey === 'decor_arcade') {
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.65, 0.68),
      accentMat
    );
    cabinet.position.y = 0.825;
    cabinet.castShadow = true;
    group.add(cabinet);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.42),
      new THREE.MeshBasicMaterial({color: 0x38bdf8})
    );
    screen.position.set(0, 1.18, 0.345);
    group.add(screen);

    const marquee = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.18, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xffe500,
        emissive: 0xffe500,
        emissiveIntensity: 0.85,
      })
    );
    marquee.position.set(0, 1.54, 0.34);
    group.add(marquee);
  } else if (decorKey === 'decor_rose_arch') {
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
    });
    const leftPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 2.0, 12),
      archMat
    );
    leftPost.position.set(-0.92, 1.0, 0);
    leftPost.castShadow = true;
    group.add(leftPost);

    const rightPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 2.0, 12),
      archMat
    );
    rightPost.position.set(0.92, 1.0, 0);
    rightPost.castShadow = true;
    group.add(rightPost);

    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.07, 10, 28, Math.PI),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      })
    );
    arc.position.set(0, 2.0, 0);
    group.add(arc);
  } else if (decorKey === 'decor_king_bed') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.3, 2.1), woodMat);
    frame.position.y = 0.15;
    frame.castShadow = true;
    group.add(frame);

    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.24, 1.98),
      new THREE.MeshStandardMaterial({color: 0xf8fafc, roughness: 0.85})
    );
    mattress.position.y = 0.4;
    group.add(mattress);

    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(1.64, 0.12, 1.25),
      accentMat
    );
    blanket.position.set(0, 0.48, 0.34);
    blanket.castShadow = true;
    group.add(blanket);

    const headboard = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.95, 0.14),
      accentMat
    );
    headboard.position.set(0, 0.56, -0.98);
    headboard.castShadow = true;
    group.add(headboard);
  }

  return group;
}
