// Renderer, Licht, Wasser, Himmel und Wolken
import {
  ACESFilmicToneMapping,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  GEO,
  Group,
  HemisphereLight,
  ISLAND_RINGS,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  OrbitControls,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Raycaster,
  SHARED_GEOS,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Vector4,
  WATER_Y,
  WebGLRenderer,
  apFlagLabel,
  coastFactorAt,
  coastNoise,
  coastTerrainY,
  coastWaterlineR,
  coastWobble,
  createProceduralEnvMap,
  createStylizedTextures,
  hash2,
  islandMeshY,
  islandProfileY,
  makeBoulderGeometry,
  makeIslandTerrainMaterial,
  makeOrganicCylinder,
  makeRockSurfaceTextures,
  makeSoftIsland,
  phaseFlagLabel,
  projectFlagLabel,
  pulseValue,
  smooth01,
} from './scene-common.js';

export const environmentMethods = {
  _initRenderer() {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 800;

    this.scene = new Scene();
    this.scene.background = new Color('#9bcbe8');
    this.scene.fog = new FogExp2('#9bcbe8', 0.0022);

    this.camera = new PerspectiveCamera(42, w / h, 0.5, 4000);
    this.camera.position.set(0, 68, 92);

    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.scene.environment = createProceduralEnvMap(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    // Merkt sich, dass der Nutzer die Ansicht selbst verändert hat (Drehen, Neigen, Zoomen, Verschieben)
    this._userAdjustedView = false;
    this.controls.addEventListener('start', () => { this._userAdjustedView = true; });
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = 0.16;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 210;
    this.controls.target.set(0, 1.5, 2);

    this.controls.addEventListener('start', () => {
      this.cameraAnim = null;
    });
    this._clearDampingRest = () => {
      const c = this.controls;
      if (c._sphericalDelta) c._sphericalDelta.set(0, 0, 0);
      if (c._panOffset) c._panOffset.set(0, 0, 0);
      this._zoomRest = 0;
    };

    // Mausrad/Trackpad: OrbitControls dämpft nur Drehen und Verschieben, Zoom springt pro Rad-Ereignis.
    // Deshalb Zoom als Restweg (log. Abstand) sammeln; die Render-Schleife baut ihn weich ab (_stepZoom).
    this._zoomRest = 0;
    this.controls._handleMouseWheel = (ev) => {
      const c = this.controls;
      const dist = this.camera.position.distanceTo(c.target);
      const next = this._zoomRest - Math.log(0.95) * c.zoomSpeed * ev.deltaY * 0.01;
      // Am Anschlag nichts aufstauen, sonst reagiert die Gegenrichtung verzögert
      this._zoomRest = MathUtils.clamp(next, Math.log(c.minDistance / dist), Math.log(c.maxDistance / dist));
    };
    // Die Controls rufen update() auch in eigenen Eingabe-Handlern auf; ohne dies bliebe so ein Schritt ungezeichnet
    this.controls.addEventListener('change', () => { this._needsRender = true; });
  },

  _initLights() {
    const hemi = new HemisphereLight(0xd4ecff, 0x6b7c54, 1.05);
    this.scene.add(hemi);

    const sun = new DirectionalLight(0xffe2ad, 2.75);
    sun.position.set(-62, 58, 48);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 12;
    sun.shadow.camera.far = 240;
    const d = 78;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.04;
    this.scene.add(sun);

    const rim = new DirectionalLight(0x9bd4ff, 0.48);
    rim.position.set(58, 34, -46);
    this.scene.add(rim);
  },

  _buildWater() {
    const maxIslands = 32;
    const islandArr = Array.from({ length: maxIslands }, () => new Vector4(9999, 9999, 0.1, 0));
    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new Vector3(-0.62, 0.56, 0.54).normalize() },
      uDeepColor: { value: new Color('#13658a') },
      uMidColor: { value: new Color('#1c84a8') },
      uShallowColor: { value: new Color('#44cbd6') },
      uSkyColor: { value: new Color('#f3dcba') },
      uSunColor: { value: new Color('#fff0c8') },
      uIslands: { value: islandArr },
      uIslandCount: { value: 0 },
    };
    const vert = `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;
    const frag = `
      precision highp float;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeepColor;
      uniform vec3 uMidColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform vec4 uIslands[32];
      uniform int uIslandCount;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float t = uTime * 0.42;
        // Kachelfreie organische Wellen-Normalen aus Multi-Oktaven-Noise
        float n1 = fbm(wp * 0.075 + vec2(t * 0.35, t * 0.22));
        float n2 = fbm(wp * 0.16 - vec2(t * 0.28, -t * 0.31));
        float n3 = fbm(wp * 0.34 + vec2(-t * 0.18, t * 0.40));
        float eps = 0.35;
        float hL = fbm((wp + vec2(-eps, 0.0)) * 0.11 + vec2(t * 0.3, t * 0.2));
        float hR = fbm((wp + vec2( eps, 0.0)) * 0.11 + vec2(t * 0.3, t * 0.2));
        float hD = fbm((wp + vec2(0.0, -eps)) * 0.11 + vec2(t * 0.3, t * 0.2));
        float hU = fbm((wp + vec2(0.0,  eps)) * 0.11 + vec2(t * 0.3, t * 0.2));
        vec3 N = normalize(vec3((hL - hR) * 0.52, 1.0, (hD - hU) * 0.52));
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Abstand zur nächsten Insel (Haupt- & Nebeninseln) für türkises Flachwasser + organischen Küstenschaum
        float minDist = 999.0;
        for (int i = 0; i < 32; i++) {
          if (i >= uIslandCount) break;
          vec4 isl = uIslands[i];
          float d = length(wp - isl.xy) - isl.z;
          minDist = min(minDist, d);
        }
        float coastNoise = (n1 - 0.5) * 1.65 + (n2 - 0.5) * 0.85;
        float dMod = minDist + coastNoise;
        float shallow = 1.0 - smoothstep(0.2, 6.2, dMod);

        vec3 baseCol = mix(uDeepColor, uMidColor, clamp(n1 * 0.7 + n2 * 0.4, 0.0, 1.0));
        baseCol = mix(baseCol, uShallowColor, shallow * 0.88);

        // Sanfte diffuse Sonnenbeleuchtung + Fresnel-Himmelsspiegelung
        float diff = max(dot(N, uSunDir), 0.0);
        baseCol *= (0.78 + 0.32 * diff);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        baseCol = mix(baseCol, uSkyColor * 1.05, clamp(fresnel * 0.58, 0.0, 0.62));

        // Warm-goldener Sonnenglanz (Specular) aus links-oben
        vec3 H = normalize(uSunDir + V);
        float sparkle = 0.65 + 0.35 * vnoise(wp * 1.7 + vec2(t * 0.9, -t * 0.6));
        float spec1 = pow(max(dot(N, H), 0.0), 140.0) * 1.35 * sparkle + pow(max(dot(N, H), 0.0), 60.0) * 0.35;
        float spec2 = pow(max(dot(N, H), 0.0), 18.0) * 0.16 * (0.6 + 0.4 * n3);
        baseCol += uSunColor * (spec1 + spec2);

        // Organisch ausgefranster weißer Küstenschaum (atmet sanft über uTime)
        float wavePulse = sin(uTime * 1.6 - minDist * 2.2) * 0.25;
        float foamBand1 = (1.0 - smoothstep(-0.3, 1.35, dMod + wavePulse)) * smoothstep(-1.4, -0.1, dMod);
        float foamBand2 = smoothstep(0.62, 0.95, sin((dMod - uTime * 0.55) * 3.8) * (0.55 + 0.45 * n3)) * (1.0 - smoothstep(0.4, 2.4, dMod)) * 0.7;
        float foamMask = clamp((foamBand1 * 0.85 + foamBand2 * 0.42) * smoothstep(0.28, 0.66, n2 * 0.7 + n3 * 0.5), 0.0, 0.92);
        baseCol = mix(baseCol, vec3(0.95, 0.98, 1.0), foamMask);

        // Weicher Horizont-Nebelübergang (kein harter Rand)
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(camDist * 0.0022, 2.0));
        baseCol = mix(baseCol, uSkyColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(baseCol, 1.0);
      }
    `;
    const waterGeo = new PlaneGeometry(6000, 6000, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: vert,
      fragmentShader: frag,
    });
    this.waterMesh = new Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = -0.16;
    this.waterMesh.raycast = () => {};
    this.scene.add(this.waterMesh);
    this.gridMesh = null;
  },

  // Prozedurale Himmelskuppel: warmer Horizont -> tiefes Himmelblau, sanfte Sonnenscheibe (links oben)
  _buildSkyDome() {
    const geo = new SphereGeometry(300, 48, 24);
    const mat = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new Color('#2f74c0') },
        uMid: { value: new Color('#7fb6e4') },
        uHorizon: { value: new Color('#f6dfbb') },
        uSunDir: { value: new Vector3(-0.62, 0.42, -0.66).normalize() },
        uSunColor: { value: new Color('#fff3d2') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        void main() {
          float h = clamp(vDir.y, -0.1, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.22, h));
          col = mix(col, uTop, smoothstep(0.2, 0.85, h));
          float sd = max(dot(normalize(vDir), uSunDir), 0.0);
          float disk = smoothstep(0.9986, 0.9994, sd);
          float glow = pow(sd, 48.0) * 0.55 + pow(sd, 6.0) * 0.12;
          col += uSunColor * (disk * 1.2 + glow);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new Mesh(geo, mat);
    this.skyDome.renderOrder = -10;
    this.skyDome.raycast = () => {};
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);
  },

  // Feine, luftige, geschichtete Kumulus-Wolken aus weichen Canvas-Sprites (helle Sonnenoberseite), driften langsam
  _buildClouds() {
    this._buildSkyDome();
    this.clouds = [];
    const c = document.createElement('canvas');
    c.width = 256; c.height = 160;
    const ctx = c.getContext('2d');
    let seed = 777;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const puff = (x, y, r, inner, outer) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, inner);
      g.addColorStop(0.55, outer);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    // Unterseite leicht bläulich-grau, Oberseite strahlend weiß (Sonne)
    const base = [[128, 100, 46], [84, 106, 36], [172, 104, 38], [108, 84, 40], [150, 80, 42], [60, 112, 24], [196, 112, 24]];
    for (const [x, y, r] of base) puff(x + 2, y + 8, r, 'rgba(196,206,222,0.55)', 'rgba(210,218,230,0.25)');
    for (const [x, y, r] of base) puff(x, y - 4, r * 0.92, 'rgba(255,255,255,0.95)', 'rgba(255,252,246,0.5)');
    for (let i = 0; i < 14; i++) puff(50 + rnd() * 156, 70 + rnd() * 30, 10 + rnd() * 16, 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0.2)');
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const spots = [[-80, 70, -120, 60], [50, 78, -140, 72], [-10, 86, -170, 66], [120, 66, -110, 54], [-140, 74, -60, 62], [20, 82, 150, 70], [-60, 72, 160, 58], [140, 68, 90, 50]];
    spots.forEach((sp, i) => {
      const mat = new SpriteMaterial({ map: tex, transparent: true, opacity: 0.82, depthWrite: false, fog: false });
      const spr = new Sprite(mat);
      spr.position.set(sp[0], sp[1], sp[2]);
      spr.scale.set(sp[3], sp[3] * 0.6, 1);
      spr.raycast = () => {};
      spr.userData = { isCloud: true };
      spr.renderOrder = -5;
      this.scene.add(spr);
      this.clouds.push({ mesh: spr, baseX: sp[0], speed: 0.3 + (i % 3) * 0.1 });
    });
  },
};
