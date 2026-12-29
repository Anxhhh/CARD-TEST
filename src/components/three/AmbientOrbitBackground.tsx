import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { NOID_SPACESHIP_DOTS } from '../../data/noidSpaceshipDots';

interface AmbientOrbitBackgroundProps {
  pulseSignal?: number;
}

interface Meteor {
  line: THREE.Line;
  head: THREE.Sprite;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  length: number;
  life: number;
  maxLife: number;
}

function createGlowTexture(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(0.72, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

export function AmbientOrbitBackground({ pulseSignal = 0 }: AmbientOrbitBackgroundProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pulseRef = useRef(0);

  useEffect(() => {
    if (pulseSignal > 0) pulseRef.current = 1.0;
  }, [pulseSignal]);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040406, 0.02);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    camera.position.set(0, 0, 15.5);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const starWhite = createGlowTexture('rgba(255,255,255,0.95)', 'rgba(218,224,242,0.52)', 'rgba(180,190,220,0.06)');
    const starRed = createGlowTexture('rgba(255,215,220,0.95)', 'rgba(255,30,45,0.52)', 'rgba(255,16,32,0.05)');

    // Volumetric horizon crimson glow shader
    const nebulaGeo = new THREE.PlaneGeometry(82, 48, 1, 1);
    const nebulaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uBoost: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBoost;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - vec2(0.5, 0.02);
          float horizon = exp(-length(p * vec2(1.05, 2.7)) * (2.6 - uBoost * 0.45));
          float wave = 0.9 + 0.1 * sin(vUv.x * 7.5 + uTime * 0.55);
          vec2 q = vUv - vec2(0.84, 0.86);
          float corner = exp(-length(q * vec2(1.8, 2.2)) * 3.1) * 0.35;
          vec3 col = vec3(1.0, 0.09, 0.15) * (horizon * 0.34 * wave + corner * 0.5 + uBoost * 0.08 * horizon);
          float alpha = clamp(horizon * 0.55 + corner * 0.32, 0.0, 0.72);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const nebula = new THREE.Mesh(nebulaGeo, nebulaMat);
    nebula.position.z = -18;
    scene.add(nebula);

    // Floating starfield dust
    const count = 420;
    const positions = new Float32Array(count * 3);
    const basePos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 34;
      const y = (Math.random() - 0.5) * 22;
      const z = -14 + Math.random() * 18;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      basePos[i * 3] = x;
      basePos[i * 3 + 1] = y;
      basePos[i * 3 + 2] = z;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.12,
      map: starWhite,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // Subtle NOID 185-dot constellation watermark in deep space
    const dotPos = new Float32Array(NOID_SPACESHIP_DOTS.length * 3);
    NOID_SPACESHIP_DOTS.forEach(([dx, dy], i) => {
      dotPos[i * 3] = (dx - 0.5) * 18;
      dotPos[i * 3 + 1] = (0.5 - dy) * 7.5;
      dotPos[i * 3 + 2] = -11;
    });
    const constGeo = new THREE.BufferGeometry();
    constGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
    const constMat = new THREE.PointsMaterial({
      size: 0.19,
      map: starRed,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const constellation = new THREE.Points(constGeo, constMat);
    constellation.position.set(0, -1.6, 0);
    scene.add(constellation);

    // Occasional meteors
    const meteors: Meteor[] = [];
    const meteorGroup = new THREE.Group();
    scene.add(meteorGroup);
    let nextMeteor = 1.6;

    const spawnMeteor = () => {
      const startX = -14 + Math.random() * 20;
      const startY = 8 + Math.random() * 4;
      const z = -6 - Math.random() * 6;
      const pos = new THREE.Vector3(startX, startY, z);
      const vel = new THREE.Vector3(6 + Math.random() * 5, -3.5 - Math.random() * 3, 0);
      const geo = new THREE.BufferGeometry().setFromPoints([pos.clone(), pos.clone()]);
      const mat = new THREE.LineBasicMaterial({ color: 0xff3b49, transparent: true, opacity: 0.7 });
      const line = new THREE.Line(geo, mat);
      const hMat = new THREE.SpriteMaterial({
        map: starRed,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const head = new THREE.Sprite(hMat);
      head.scale.set(0.45, 0.45, 1);
      meteorGroup.add(line, head);
      meteors.push({ line, head, pos, vel, length: 1.6 + Math.random() * 1.4, life: 0, maxLife: 1.1 + Math.random() * 0.7 });
    };

    const mouse = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let raf = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      pulseRef.current = Math.max(0, pulseRef.current - dt * 1.25);
      nebulaMat.uniforms.uTime.value = t;
      nebulaMat.uniforms.uBoost.value = pulseRef.current;

      camera.position.x += (mouse.x * 0.45 - camera.position.x) * 0.04;
      camera.position.y += (mouse.y * 0.3 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, -4);

      constellation.rotation.y = Math.sin(t * 0.14) * 0.09 + mouse.x * 0.04;
      constMat.opacity = 0.14 + pulseRef.current * 0.28 + Math.sin(t * 0.9) * 0.03;

      const attr = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        attr.setY(i, basePos[i * 3 + 1] + Math.sin(t * 0.35 + i * 0.4) * 0.18);
      }
      attr.needsUpdate = true;

      nextMeteor -= dt;
      if (nextMeteor <= 0 && meteors.length < 3) {
        spawnMeteor();
        nextMeteor = 2.8 + Math.random() * 3.8;
      }
      if (pulseRef.current > 0.85 && meteors.length < 4) {
        spawnMeteor();
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.life += dt;
        if (m.life >= m.maxLife) {
          meteorGroup.remove(m.line, m.head);
          m.line.geometry.dispose();
          (m.line.material as THREE.Material).dispose();
          (m.head.material as THREE.Material).dispose();
          meteors.splice(i, 1);
          continue;
        }
        m.pos.addScaledVector(m.vel, dt);
        m.head.position.copy(m.pos);
        const tail = m.pos.clone().addScaledVector(m.vel.clone().normalize(), -m.length);
        const lAttr = m.line.geometry.attributes.position as THREE.BufferAttribute;
        lAttr.setXYZ(0, m.pos.x, m.pos.y, m.pos.z);
        lAttr.setXYZ(1, tail.x, tail.y, tail.z);
        lAttr.needsUpdate = true;
        const p = m.life / m.maxLife;
        const fade = p < 0.18 ? p / 0.18 : 1 - (p - 0.18) / 0.82;
        (m.line.material as THREE.LineBasicMaterial).opacity = fade * 0.72;
        (m.head.material as THREE.SpriteMaterial).opacity = fade * 0.9;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      nebulaGeo.dispose();
      nebulaMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      constGeo.dispose();
      constMat.dispose();
      starWhite.dispose();
      starRed.dispose();
      meteors.forEach((m) => {
        m.line.geometry.dispose();
        (m.line.material as THREE.Material).dispose();
        (m.head.material as THREE.Material).dispose();
      });
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={ref} className="pointer-events-none fixed inset-0 z-0" aria-hidden="true" />;
}
