import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import gsap from 'gsap';
import { sceneTurbinesOf, farmBoundary, DEFAULT_FARM } from '../mock/data.js';
import { statusMeta, farmById } from '../mock/farm.js';

const STATUS_COLOR = Object.fromEntries(
  Object.entries(statusMeta).map(([k, v]) => [k, new THREE.Color(v.color)]),
);

/* ---------- 小工具：canvas 生成贴图 ---------- */
function glowTexture(color = '#35E0E6') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color);
  g.addColorStop(0.25, color + 'AA');
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ---------- 风机模型（程序化建模，尺寸按真实机型比例） ---------- */
function buildTurbine(status) {
  const group = new THREE.Group();
  const color = STATUS_COLOR[status] || STATUS_COLOR.run;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xcfd8e3, roughness: 0.55, metalness: 0.35 });
  // 塔筒
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.4, 62, 12), bodyMat);
  tower.position.y = 31;
  group.add(tower);
  // 机舱
  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 9), bodyMat);
  nacelle.position.set(0, 62.5, 1.5);
  group.add(nacelle);
  // 桨叶转子
  const rotor = new THREE.Group();
  rotor.position.set(0, 62.5, 6.2);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 12), bodyMat);
  rotor.add(hub);
  const bladeGeo = new THREE.PlaneGeometry(2.0, 30, 1, 6);
  const pos = bladeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const k = (y + 15) / 30;
    pos.setX(i, pos.getX(i) * (1 - k * 0.8));
  }
  bladeGeo.translate(0, 15 + 1.2, 0);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(bladeGeo, bladeMat);
    b.rotation.z = (i * Math.PI * 2) / 3;
    rotor.add(b);
  }
  group.add(rotor);

  // 状态光环（地面）
  const ringGeo = new THREE.RingGeometry(6, 8.5, 48);
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.15;
  group.add(ring);

  // 严重缺陷外扩警示环（缺陷等级 严重/危急）
  const warnGeo = new THREE.RingGeometry(11, 13.4, 64);
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const warnRing = new THREE.Mesh(warnGeo, warnMat);
  warnRing.rotation.x = -Math.PI / 2;
  warnRing.position.y = 0.3;
  group.add(warnRing);

  // 光柱
  const pillarGeo = new THREE.CylinderGeometry(2.2, 2.2, 130, 16, 1, true);
  const pillarMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: color }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
      void main() {
        float a = pow(1.0 - vUv.y, 2.2);
        a *= 0.55 + 0.25 * sin(uTime * 2.0 + vUv.y * 10.0);
        gl_FragColor = vec4(uColor, a * 0.75);
      }`,
  });
  const pillar = new THREE.Mesh(pillarGeo, pillarMat);
  pillar.position.y = 130;
  group.add(pillar);

  // 顶部辉光
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('#' + color.getHexString()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9,
  }));
  glow.scale.setScalar(22);
  glow.position.y = 132;
  group.add(glow);

  // 不可见拾取柱体（扩大点击命中范围）
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(20, 20, 150, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 70;
  group.add(hitProxy);

  group.userData.rotor = rotor;
  group.userData.ring = ring;
  group.userData.warnRing = warnRing;
  group.userData.pillarMat = pillarMat;
  return group;
}

/* ---------- 主场景类 ---------- */
export class WindFarmScene {
  constructor(container, labelContainer, { onSelect, farmId = DEFAULT_FARM } = {}) {
    this.container = container;
    this.onSelect = onSelect || (() => {});
    this.farmId = farmId;
    this.turbines = [];
    this.clock = new THREE.Clock();
    this.mode = 'overview';
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();

    const w = container.clientWidth;
    const h = container.clientHeight;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x06121f, 1200, 3200);

    this.camera = new THREE.PerspectiveCamera(46, w / h, 1, 8000);
    this.camera.position.set(0, 1500, 2200);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(w, h);
    container.appendChild(this.labelRenderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 30, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 60;
    this.controls.maxDistance = 2600;
    this.controls.autoRotate = false;

    this._buildLights();
    this._buildGround();
    this._rebuildFarm();
    this._buildPatrolRoute();
    this._bindEvents();
    this._animateIntro();
    this._loop = this._loop.bind(this);
    this.renderer.setAnimationLoop(this._loop);
  }

  _buildLights() {
    this.scene.add(new THREE.AmbientLight(0x88aacc, 1.4));
    const key = new THREE.DirectionalLight(0xbfe8ff, 2.2);
    key.position.set(300, 600, 200);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x1e628d, 1.6);
    rim.position.set(-400, 300, -300);
    this.scene.add(rim);
  }

  /** 发光网格地面 + 扫描扩散环 */
  _buildGround() {
    const geo = new THREE.CircleGeometry(1600, 96);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vPos;
        void main() {
          float r = length(vPos);
          float ring = smoothstep(0.92, 1.0, sin(r * 0.08) * 0.5 + 0.5);
          float gx = smoothstep(0.96, 1.0, sin(vPos.x * 0.08) * 0.5 + 0.5);
          float gz = smoothstep(0.96, 1.0, sin(vPos.y * 0.08) * 0.5 + 0.5);
          float scan = smoothstep(0.0, 26.0, abs(r - mod(uTime * 100.0, 1600.0)));
          float scanGlow = (1.0 - scan) * 0.5;
          vec3 base = mix(vec3(0.016, 0.06, 0.11), vec3(0.02, 0.11, 0.17), 1.0 - r / 1600.0);
          vec3 col = base + vec3(0.1, 0.75, 0.8) * (ring * 0.10 + (gx + gz) * 0.05 + scanGlow);
          float alpha = smoothstep(1600.0, 1150.0, r) * 0.96;
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
    this.groundMat = mat;
  }

  /**
   * 彻底销毁一个分组：几何/材质释放 + CSS2D 标签 DOM 摘除。
   * 注意：CSS2DObject 的 'removed' 监听只在它被直接 remove 时触发，
   * 挂在子对象上的标签不会随之清理，必须手动摘 DOM，否则切换风场会不断堆叠标签。
   */
  _purgeGroup(group) {
    if (!group) return;
    group.traverse((o) => {
      if (o.isCSS2DObject && o.element && o.element.parentNode) {
        o.element.parentNode.removeChild(o.element);
      }
      o.geometry?.dispose?.();
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of list) { m.map?.dispose?.(); m.dispose?.(); }
      }
    });
  }

  /** 场区边界（随风场规模自适应） */
  _rebuildBoundary() {
    if (this.borderGroup) {
      this.scene.remove(this.borderGroup);
      this.borderGroup.traverse((o) => { o.geometry?.dispose?.(); });
    }
    this.borderGroup = new THREE.Group();
    const b = farmBoundary(this.farmId);
    const pts = [];
    const N = 64;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const jitter = 1 + Math.sin(i * 3.7) * 0.05;
      pts.push(new THREE.Vector3(
        b.cx + Math.cos(a) * b.rx * jitter,
        0.4,
        b.cz + Math.sin(a) * b.rz * jitter,
      ));
    }
    const borderGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const border = new THREE.Line(borderGeo, new THREE.LineBasicMaterial({ color: 0x35e0e6, transparent: true, opacity: 0.85 }));
    this.borderGroup.add(border);
    const glow = new THREE.Line(borderGeo.clone(), new THREE.LineBasicMaterial({ color: 0x1e628d, transparent: true, opacity: 0.35 }));
    glow.scale.set(1.05, 1, 1.05);
    this.borderGroup.add(glow);
    this.scene.add(this.borderGroup);
    this.boundary = b;
  }

  /** 构建当前风场的机组阵列（含升压站与飞线） */
  _rebuildFarm() {
    if (this.farmGroup) {
      this.scene.remove(this.farmGroup);
      this._purgeGroup(this.farmGroup);
    }
    this.farmGroup = new THREE.Group();
    this.turbines = [];
    this.flyMovers = [];

    const label = (text, cls) => {
      const div = document.createElement('div');
      div.className = cls;
      div.textContent = text;
      return new CSS2DObject(div);
    };

    const list = sceneTurbinesOf(this.farmId);
    for (const t of list) {
      const g = buildTurbine(t.status);
      g.position.set(t.x, 0, t.z);
      g.userData.turbine = t;
      this.farmGroup.add(g);
      this.turbines.push(g);
      const l = label(t.id, 'turbine-label turbine-label--' + t.status);
      l.position.set(0, 138, 0);
      g.add(l);
    }

    // 升压站 + 调度中心（置于阵列南侧外缘）
    const b = farmBoundary(this.farmId);
    const subPos = new THREE.Vector3(b.cx, 0, b.cz + b.rz + 220);
    const sub = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x9fb6c9, roughness: 0.5, metalness: 0.4, emissive: 0x1e628d, emissiveIntensity: 0.5 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(46, 22, 30), mat);
    b1.position.y = 11;
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(24, 34, 20), mat);
    b2.position.set(30, 17, 4);
    sub.add(b1, b2);
    sub.position.copy(subPos);
    const subGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#ACF1FF'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    subGlow.scale.setScalar(60);
    subGlow.position.y = 40;
    sub.add(subGlow);
    const subLabel = label('升压站 · 调度中心', 'substation-label');
    subLabel.position.set(15, 52, 0);
    sub.add(subLabel);
    this.farmGroup.add(sub);
    this.substation = sub;

    // 飞线：每 3 台抽 1 台 → 升压站，流动光点
    for (let i = 0; i < this.turbines.length; i += 3) {
      const tg = this.turbines[i];
      const from = tg.position.clone().setY(64);
      const to = subPos.clone().setY(34);
      const mid = from.clone().lerp(to, 0.5).setY(170 + Math.random() * 60);
      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)),
        new THREE.LineBasicMaterial({ color: 0x35e0e6, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      this.farmGroup.add(line);
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#ACF1FF'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      dot.scale.setScalar(10);
      this.farmGroup.add(dot);
      this.flyMovers.push({ curve, dot, offset: Math.random() });
    }

    // 场区名称大标签
    const farmLabel = label(farmById[this.farmId]?.name || '', 'farm-label');
    farmLabel.position.set(b.cx, 210, b.cz - b.rz - 120);
    this.farmGroup.add(farmLabel);

    this.scene.add(this.farmGroup);
    this._rebuildBoundary();
  }

  /** 切换风场：重建机组阵列，相机回到总览机位 */
  setFarm(farmId) {
    this.farmId = farmId;
    this.closeDetail();
    this._rebuildFarm();
    this._buildPatrolRoute();
    this.setMode(this.mode);
    this.resetView();
    this.onSelect(null, null);
  }

  /** 智慧巡检航线（默认隐藏） */
  _buildPatrolRoute() {
    if (this.routeGroup) {
      this.scene.remove(this.routeGroup);
      this._purgeGroup(this.routeGroup);
    }
    this.routeGroup = new THREE.Group();
    const pts = this.turbines.filter((_, i) => i % 2 === 0).map((g) => g.position.clone().setY(80));
    if (pts.length < 2) { this.routeLine = null; this.drone = null; return; }
    this.routeCurve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.BufferGeometry().setFromPoints(this.routeCurve.getPoints(400));
    this.routeLine = new THREE.Line(geo, new THREE.LineDashedMaterial({
      color: 0xffb020, dashSize: 10, gapSize: 6, transparent: true, opacity: 0.9,
    }));
    this.routeLine.computeLineDistances();
    this.routeLine.visible = false;
    this.routeGroup.add(this.routeLine);

    this.drone = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 3), new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0x7a5200 }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#FFB020'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(14);
    this.drone.add(body, glow);
    this.drone.visible = false;
    this.routeGroup.add(this.drone);
    this.scene.add(this.routeGroup);
    this.routeT = 0;
  }

  _animateIntro() {
    gsap.to(this.camera.position, {
      x: 0, y: 620, z: 1350, duration: 2.6, ease: 'power3.inOut',
      onUpdate: () => this.camera.lookAt(this.controls.target),
      onComplete: () => { this.controls.autoRotate = true; this.controls.autoRotateSpeed = 0.55; },
    });
    this.controls.addEventListener('start', () => {
      this.controls.autoRotate = false;
    });
  }

  setMode(mode) {
    this.mode = mode;
    const patrol = mode === 'patrol';
    if (this.routeLine) this.routeLine.visible = patrol;
    if (this.drone) this.drone.visible = patrol;
    if (this.farmGroup) this.farmGroup.visible = mode !== 'cloud';
  }

  focusTurbine(turbineGroup) {
    this.controls.autoRotate = false;
    const p = turbineGroup.position;
    const camPos = new THREE.Vector3(p.x + 110, 110, p.z + 150);
    gsap.to(this.camera.position, { x: camPos.x, y: camPos.y, z: camPos.z, duration: 1.6, ease: 'power2.inOut' });
    gsap.to(this.controls.target, { x: p.x, y: 45, z: p.z, duration: 1.6, ease: 'power2.inOut' });
  }

  closeDetail() {
    if (this.controls) this.controls.autoRotate = false;
  }

  resetView() {
    this.controls.autoRotate = false;
    gsap.to(this.camera.position, { x: 0, y: 620, z: 1350, duration: 1.6, ease: 'power2.inOut' });
    gsap.to(this.controls.target, {
      x: 0, y: 30, z: 0, duration: 1.6, ease: 'power2.inOut',
      onComplete: () => { this.controls.autoRotate = true; },
    });
  }

  _bindEvents() {
    this._onClick = (e) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this._pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this._raycaster.setFromCamera(this._pointer, this.camera);
      const hits = this._raycaster.intersectObjects(this.turbines, true);
      let root = null;
      if (hits.length) {
        let o = hits[0].object;
        while (o && !o.userData.turbine) o = o.parent;
        root = o;
      }
      this.onSelect(root ? root.userData.turbine : null, root);
    };
    this.renderer.domElement.addEventListener('click', this._onClick);

    this._onResize = () => {
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.labelRenderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
  }

  _loop() {
    const dt = this.clock.getDelta();
    const t = this.clock.elapsedTime;
    if (this.groundMat) this.groundMat.uniforms.uTime.value = t;

    for (const g of this.turbines) {
      const tb = g.userData.turbine;
      if (tb.status === 'run') g.userData.rotor.rotation.z += dt * (1.2 + parseFloat(tb.windSpeed) * 0.18);
      g.userData.pillarMat.uniforms.uTime.value = t + g.position.x * 0.01;
      if (tb.status === 'fault') {
        const s = 1 + Math.sin(t * 4) * 0.18;
        g.userData.ring.scale.setScalar(s);
        g.userData.ring.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(t * 4));
      }
      // 严重/危急缺陷机位：外扩警示环呼吸
      const hasSevere = tb.worstLevel === '危急' || tb.worstLevel === '严重';
      const wr = g.userData.warnRing;
      if (hasSevere) {
        wr.material.opacity = 0.25 + 0.35 * Math.abs(Math.sin(t * 1.6));
        const k = 1 + 0.1 * Math.sin(t * 1.6);
        wr.scale.setScalar(k);
      } else {
        wr.material.opacity = 0;
      }
    }

    if (this.flyMovers) {
      for (const m of this.flyMovers) {
        const u = (t * 0.12 + m.offset) % 1;
        m.dot.position.copy(m.curve.getPoint(u));
        m.dot.material.opacity = Math.sin(u * Math.PI);
      }
    }

    if (this.mode === 'patrol' && this.drone && this.routeCurve) {
      this.routeT = (this.routeT + dt * 0.02) % 1;
      this.drone.position.copy(this.routeCurve.getPoint(this.routeT));
      const ahead = this.routeCurve.getPoint((this.routeT + 0.01) % 1);
      this.drone.lookAt(ahead);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this._onResize);
    this.renderer.domElement.removeEventListener('click', this._onClick);
    this._purgeGroup(this.farmGroup);
    this._purgeGroup(this.routeGroup);
    this._purgeGroup(this.borderGroup);
    this.controls?.dispose?.();
    this.renderer.dispose();
  }
}
