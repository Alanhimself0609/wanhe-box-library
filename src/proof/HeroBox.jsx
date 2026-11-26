import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import lidTexUrl from './campaign-textures/lid.webp';
import rimTexUrl from './campaign-textures/rim.webp';
import wallTexUrl from './campaign-textures/wall.webp';

function loadTexture(url, srgb = true, anisotropy = 8) {
  return new Promise((resolve, reject) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      tex => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = anisotropy;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

function buildFoilMaps(image) {
  const w = image.width || 1024;
  const h = image.height || 680;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, w, h);
  const src = ctx.getImageData(0, 0, w, h);
  const metal = ctx.createImageData(w, h);
  const rough = ctx.createImageData(w, h);
  for (let i = 0; i < src.data.length; i += 4) {
    const r = src.data[i];
    const g = src.data[i + 1];
    const b = src.data[i + 2];
    const warm = (r + g) * 0.5 - b;
    const isRedSun = r > 150 && g < 95 && b < 85;
    const isGold = !isRedSun && warm > 36 && r > 135;
    const m = isGold ? Math.min(255, Math.round((warm - 36) * 2.6)) : 0;
    const rf = isGold ? Math.max(48, 200 - m) : isRedSun ? 120 : 212;
    metal.data[i] = metal.data[i + 1] = metal.data[i + 2] = m;
    metal.data[i + 3] = 255;
    rough.data[i] = rough.data[i + 1] = rough.data[i + 2] = rf;
    rough.data[i + 3] = 255;
  }
  const mCanvas = document.createElement('canvas');
  mCanvas.width = w;
  mCanvas.height = h;
  mCanvas.getContext('2d').putImageData(metal, 0, 0);
  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  rCanvas.getContext('2d').putImageData(rough, 0, 0);
  const metalMap = new THREE.CanvasTexture(mCanvas);
  const roughMap = new THREE.CanvasTexture(rCanvas);
  metalMap.needsUpdate = true;
  roughMap.needsUpdate = true;
  return { metalMap, roughMap };
}

function makeFloorGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 20, 256, 256, 250);
  g.addColorStop(0, 'rgba(181, 154, 101, 0.24)');
  g.addColorStop(0.45, 'rgba(30, 74, 62, 0.22)');
  g.addColorStop(1, 'rgba(11, 26, 22, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}

export function HeroBox({ paused }) {
  const host = useRef(null);
  const pausedRef = useRef(paused);
  const dragRef = useRef({ active: false, x: 0, y: 0, yaw: 0, pitch: 0 });
  const [ready, setReady] = useState(false);
  const [fallback, setFallback] = useState(false);
  pausedRef.current = paused;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let dead = false;
    let renderer;
    let pmrem;
    let envRT;
    let raf = 0;
    let ro;
    const disposables = [];

    async function init() {
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: 'low-power'
        });
      } catch {
        if (!dead) setFallback(true);
        return;
      }
      if (dead) {
        renderer.dispose();
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b1a16);
      scene.fog = new THREE.FogExp2(0x0b1a16, 0.00072);

      const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 4500);
      pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      envRT = pmrem.fromScene(room, 0.04);
      room.dispose();
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.85;

      const hemi = new THREE.HemisphereLight(0xf6efe0, 0x162d26, 1.15);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xffe9c2, 2.5);
      key.position.set(-220, 360, 280);
      scene.add(key);
      const sweepRim = new THREE.DirectionalLight(0xffe0a3, 1.9);
      sweepRim.position.set(240, 190, -240);
      scene.add(sweepRim);
      const fill = new THREE.PointLight(0x3a7a68, 1.8, 900);
      fill.position.set(-280, -40, 260);
      scene.add(fill);

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      let lidTex;
      let rimTex;
      let wallTex;
      try {
        [lidTex, rimTex, wallTex] = await Promise.all([
          loadTexture(lidTexUrl, true, maxAniso),
          loadTexture(rimTexUrl, true, maxAniso),
          loadTexture(wallTexUrl, true, maxAniso)
        ]);
      } catch {
        if (!dead) setFallback(true);
        return;
      }
      if (dead) {
        lidTex.dispose();
        rimTex.dispose();
        wallTex.dispose();
        return;
      }
      const { metalMap, roughMap } = buildFoilMaps(lidTex.image);
      disposables.push(lidTex, rimTex, wallTex, metalMap, roughMap);

      const L = 240;
      const W = 160;
      const H = 58;
      const lidH = 24;
      const wallT = 2.4;

      const jadeWallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.05
      });
      const lidRimMat = new THREE.MeshStandardMaterial({
        map: rimTex,
        color: 0xffffff,
        roughness: 0.68,
        metalness: 0.08
      });
      const lidTopMat = new THREE.MeshPhysicalMaterial({
        map: lidTex,
        metalnessMap: metalMap,
        roughnessMap: roughMap,
        metalness: 0.92,
        roughness: 0.88,
        clearcoat: 0.22,
        clearcoatRoughness: 0.52
      });
      const innerPaperMat = new THREE.MeshStandardMaterial({ color: 0xe2dac8, roughness: 0.88 });
      const innerRimMat = new THREE.MeshStandardMaterial({ color: 0x102c24, roughness: 0.86 });

      const goldBandMat = new THREE.MeshStandardMaterial({
        color: 0xc5a66b,
        metalness: 0.85,
        roughness: 0.28
      });
      const ivoryCosmeticMat = new THREE.MeshStandardMaterial({
        color: 0xeae2d2,
        roughness: 0.66,
        metalness: 0.04
      });
      const crimsonGiftMat = new THREE.MeshStandardMaterial({
        color: 0x8b2f28,
        roughness: 0.72,
        metalness: 0.06
      });

      const floorGlowTex = makeFloorGlowTexture();
      const floorGlowMat = new THREE.MeshBasicMaterial({
        map: floorGlowTex,
        transparent: true,
        depthWrite: false
      });
      disposables.push(
        jadeWallMat, lidRimMat, lidTopMat, innerPaperMat, innerRimMat,
        goldBandMat, ivoryCosmeticMat, crimsonGiftMat, floorGlowTex, floorGlowMat
      );

      const addPart = (parent, w, h, d, mat, x, y, z) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        disposables.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        parent.add(mesh);
        return mesh;
      };

      // Main hero tea lidbase box
      const boxGroup = new THREE.Group();
      boxGroup.position.set(16, -24, 18);
      scene.add(boxGroup);

      const baseGroup = new THREE.Group();
      addPart(baseGroup, L, wallT, W, jadeWallMat, 0, -H / 2 + wallT / 2, 0);
      addPart(baseGroup, L - wallT * 2, 1.5, W - wallT * 2, innerPaperMat, 0, -H / 2 + wallT + 0.75, 0);
      addPart(baseGroup, L, H, wallT, [jadeWallMat, jadeWallMat, innerRimMat, jadeWallMat, jadeWallMat, jadeWallMat], 0, 0, W / 2 - wallT / 2);
      addPart(baseGroup, L, H, wallT, [jadeWallMat, jadeWallMat, innerRimMat, jadeWallMat, jadeWallMat, jadeWallMat], 0, 0, -W / 2 + wallT / 2);
      addPart(baseGroup, wallT, H, W - wallT * 2, [jadeWallMat, jadeWallMat, innerRimMat, jadeWallMat, jadeWallMat, jadeWallMat], -L / 2 + wallT / 2, 0, 0);
      addPart(baseGroup, wallT, H, W - wallT * 2, [jadeWallMat, jadeWallMat, innerRimMat, jadeWallMat, jadeWallMat, jadeWallMat], L / 2 - wallT / 2, 0, 0);
      boxGroup.add(baseGroup);

      const lidGroup = new THREE.Group();
      const Lo = L + 5;
      const Wo = W + 5;
      const lidMatArray = [lidRimMat, lidRimMat, lidTopMat, innerPaperMat, lidRimMat, lidRimMat];
      addPart(lidGroup, Lo, 2.2, Wo, lidMatArray, 0, lidH / 2 - 1.1, 0);
      addPart(lidGroup, Lo, lidH - 2.2, wallT, lidRimMat, 0, -1.1, Wo / 2 - wallT / 2);
      addPart(lidGroup, Lo, lidH - 2.2, wallT, lidRimMat, 0, -1.1, -Wo / 2 + wallT / 2);
      addPart(lidGroup, wallT, lidH - 2.2, Wo - wallT * 2, lidRimMat, -Lo / 2 + wallT / 2, -1.1, 0);
      addPart(lidGroup, wallT, lidH - 2.2, Wo - wallT * 2, lidRimMat, Lo / 2 - wallT / 2, -1.1, 0);
      boxGroup.add(lidGroup);

      // Left companion: tall pearl-champagne cosmetic carton with gold belt
      const leftBox = new THREE.Group();
      leftBox.position.set(-285, -18, -145);
      addPart(leftBox, 78, 152, 78, ivoryCosmeticMat, 0, 0, 0);
      addPart(leftBox, 80, 12, 80, goldBandMat, 0, 42, 0);
      scene.add(leftBox);

      // Right companion: boutique cinnabar gift box with gold ribbon band
      const rightBox = new THREE.Group();
      rightBox.position.set(290, -28, -135);
      addPart(rightBox, 130, 86, 130, crimsonGiftMat, 0, 0, 0);
      addPart(rightBox, 134, 18, 134, goldBandMat, 0, 26, 0);
      scene.add(rightBox);

      // Warm golden studio stage disc underneath hero box
      const floorGeo = new THREE.PlaneGeometry(760, 560);
      disposables.push(floorGeo);
      const floorGlow = new THREE.Mesh(floorGeo, floorGlowMat);
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.set(10, -H / 2 - 28, -20);
      scene.add(floorGlow);

      // Subtle floating gold foil dust particles
      const count = 48;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.sin(i * 19.3) * 0.5 + (i % 7 - 3) * 0.08) * 760;
        positions[i * 3 + 1] = -80 + ((i * 37) % 240);
        positions[i * 3 + 2] = -240 + ((i * 53) % 340);
      }
      const particleGeo = new THREE.BufferGeometry();
      particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const particleMat = new THREE.PointsMaterial({
        color: 0xdcc89c,
        size: 3.2,
        transparent: true,
        opacity: 0.45
      });
      disposables.push(particleGeo, particleMat);
      const dust = new THREE.Points(particleGeo, particleMat);
      scene.add(dust);

      const resize = () => {
        if (dead) return;
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        const dist = w < 640 ? 640 : 545;
        camera.position.set(dist * 0.28, dist * 0.34, dist * 0.90);
        camera.lookAt(0, -10, 0);
        camera.updateProjectionMatrix();
      };
      ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      let animT = 0.8;
      let prev = performance.now();
      const renderFrame = now => {
        if (dead) return;
        const dt = Math.min(0.05, (now - prev) / 1000);
        prev = now;
        if (!pausedRef.current) animT += dt;

        const wave = 0.5 - 0.5 * Math.cos(animT * 0.58);
        const lift = 8 + wave * 34;
        lidGroup.position.y = H / 2 - lidH / 2 + lift;
        lidGroup.rotation.z = wave * 0.022;
        boxGroup.rotation.y = -0.32 + Math.sin(animT * 0.34) * 0.24 + dragRef.current.yaw;
        boxGroup.rotation.x = 0.06 + Math.sin(animT * 0.24) * 0.03 + dragRef.current.pitch;

        leftBox.rotation.y = 0.35 + animT * 0.14;
        leftBox.position.y = -16 + Math.sin(animT * 0.5 + 1) * 7;

        rightBox.rotation.y = -0.45 - animT * 0.11;
        rightBox.position.y = -26 + Math.cos(animT * 0.46) * 7;

        sweepRim.position.x = Math.cos(animT * 0.42) * 280;
        sweepRim.position.z = Math.sin(animT * 0.42) * 280;
        dust.rotation.y = animT * 0.03;

        renderer.render(scene, camera);
        raf = requestAnimationFrame(renderFrame);
      };

      if (!dead) {
        setReady(true);
        raf = requestAnimationFrame(renderFrame);
      }
    }

    init();
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      disposables.forEach(item => item.dispose?.());
      envRT?.dispose();
      pmrem?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, []);

  function onDown(e) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current.active = true;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
  }
  function onMove(e) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    dragRef.current.yaw = Math.max(-0.9, Math.min(0.9, dragRef.current.yaw + dx * 0.008));
    dragRef.current.pitch = Math.max(-0.28, Math.min(0.32, dragRef.current.pitch + dy * 0.006));
  }
  function onUp(e) {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  }

  return (
    <div
      className="hero-stage"
      ref={host}
      role="img"
      aria-label="3D 礼盒动态展演舞台，支持拖动旋转视角"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      {(!ready || fallback) && (
        <img
          className="hero-fallback-img"
          src={import.meta.env.BASE_URL + 'campaign/lidbase.webp'}
          alt="青岚山茶礼盒 · 天地盖"
        />
      )}
    </div>
  );
}
