// game.js – Equestrian Simulator
if (typeof THREE === 'undefined') {
  console.error('Three.js not loaded — game cannot start.');
} else
(function () {
  'use strict';

  // ─── GAME STATE ──────────────────────────────────────────────────────────
  const state = {
    mode: null,       // 'dressage' | 'jumping'
    level: 0,
    score: 0,
    faults: 0,
    time: 0,
    moveIndex: 0,
    moves: [],
    jumpsData: null,
    currentFence: 0,
    running: false,
    finished: false,
  };

  // ─── THREE.JS GLOBALS ────────────────────────────────────────────────────
  let scene, camera, renderer, clock;
  let fenceMeshes = [];
  let animId = null;

  // Player first-person state
  const player = { x: 0, z: 28, angle: Math.PI };
  const SPEED = 8;
  const TURN_SPEED = 2.0;

  // ─── DRESSAGE DATA ───────────────────────────────────────────────────────
  // Standard 20 × 60 m arena; Three.js X/Z coords centred at origin
  const LETTERS = {
    A: { x:  0,   z:  28  },
    K: { x: -6,   z:  22  },
    E: { x: -9,   z:   0  },
    H: { x: -6,   z: -22  },
    C: { x:  0,   z: -28  },
    M: { x:  6,   z: -22  },
    B: { x:  9,   z:   0  },
    F: { x:  6,   z:  22  },
    X: { x:  0,   z:   0  },
    D: { x:  0,   z:  14  },
    G: { x:  0,   z: -14  },
  };

  const DRESSAGE_TESTS = [
    {
      name: 'Intro Test A',
      moves: [
        { label: 'A – Enter at working trot',  letter: 'A' },
        { label: 'X – Halt, salute',           letter: 'X' },
        { label: 'C – Track right',            letter: 'C' },
        { label: 'B – Circle right 20 m',      letter: 'B' },
        { label: 'K – Working canter',         letter: 'K' },
        { label: 'A – Circle left 20 m',       letter: 'A' },
        { label: 'F – Working trot',           letter: 'F' },
        { label: 'X – Halt, salute',           letter: 'X' },
        { label: 'G – Leave arena at A',       letter: 'G' },
      ],
    },
    {
      name: 'Preliminary Test 1',
      moves: [
        { label: 'A – Enter at working trot',  letter: 'A' },
        { label: 'X – Halt, salute',           letter: 'X' },
        { label: 'C – Track left',             letter: 'C' },
        { label: 'E – Circle left 20 m',       letter: 'E' },
        { label: 'A – Down centre line',       letter: 'A' },
        { label: 'D – Working canter right',   letter: 'D' },
        { label: 'B – Circle right 20 m',      letter: 'B' },
        { label: 'H – Working trot',           letter: 'H' },
        { label: 'C – Halt',                   letter: 'C' },
        { label: 'X – Leave arena',            letter: 'X' },
      ],
    },
  ];

  // ─── JUMPING DATA ────────────────────────────────────────────────────────
  const JUMP_COURSES = [
    {
      name: 'Starter Course',
      fences: [
        { x:  0,  z:  20, dir: Math.PI,       height: 0.6, label: '1'  },
        { x: -7,  z:  10, dir: Math.PI / 2,   height: 0.6, label: '2'  },
        { x:  0,  z:   0, dir: 0,             height: 0.7, label: '3'  },
        { x:  7,  z: -10, dir: -Math.PI / 2,  height: 0.7, label: '4'  },
        { x:  0,  z: -20, dir: Math.PI,       height: 0.8, label: '5'  },
        { x: -7,  z:   0, dir: Math.PI / 2,   height: 0.8, label: '6'  },
      ],
    },
    {
      name: 'Novice Course',
      fences: [
        { x:  0,  z:  22, dir: Math.PI,       height: 0.8, label: '1'  },
        { x: -7,  z:  14, dir: Math.PI / 2,   height: 0.8, label: '2'  },
        { x:  6,  z:   6, dir: -Math.PI / 4,  height: 0.9, label: '3'  },
        { x:  0,  z:  -4, dir: 0,             height: 0.9, label: '4'  },
        { x: -6,  z: -10, dir: Math.PI / 2,   height: 1.0, label: '5'  },
        { x:  7,  z: -16, dir: -Math.PI / 2,  height: 1.0, label: '6a' },
        { x:  7,  z: -20, dir: -Math.PI / 2,  height: 1.0, label: '6b' },
        { x:  0,  z: -25, dir: Math.PI,       height: 1.1, label: '7'  },
      ],
    },
  ];

  // ─── DOM REFS ────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const menuEl         = $('menu');
  const hudEl          = $('hud');
  const resultsEl      = $('results');
  const gameCanvas     = $('game-canvas');
  const scoreEl        = $('score');
  const timerEl        = $('timer');
  const moveLabelEl    = $('move-label');
  const moveListEl     = $('move-list');
  const centerMsgEl    = $('center-msg');
  const compassDirEl   = $('compass-dir');
  const minimapCanvas  = $('minimap');
  const mmCtx          = minimapCanvas.getContext('2d');
  const levelSel       = $('level-select');
  const levelBtns      = $('level-buttons');
  const startBtn       = $('start-btn');
  const retryBtn       = $('retry-btn');
  const menuBtn        = $('menu-btn');
  const resultsTitleEl = $('results-title');
  const resultsBodyEl  = $('results-body');

  // ─── KEYBOARD ────────────────────────────────────────────────────────────
  const keys = {};
  document.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space' && state.running && !state.finished) {
      e.preventDefault();
      if (state.mode === 'jumping') attemptJump();
    }
    if (e.code === 'Escape') document.exitPointerLock && document.exitPointerLock();
  });
  document.addEventListener('keyup', e => { keys[e.code] = false; });

  // ─── MENU INTERACTION ────────────────────────────────────────────────────
  let selectedMode  = null;
  let selectedLevel = 0;

  document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedMode = card.dataset.mode;

      const list = selectedMode === 'dressage' ? DRESSAGE_TESTS : JUMP_COURSES;
      levelBtns.innerHTML = '';
      list.forEach((t, i) => {
        const btn = document.createElement('button');
        btn.textContent = t.name;
        btn.addEventListener('click', () => {
          document.querySelectorAll('#level-buttons button').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          selectedLevel = i;
          startBtn.style.display = 'inline-block';
        });
        levelBtns.appendChild(btn);
      });

      levelSel.style.display = 'block';
      startBtn.style.display = 'none';
      selectedLevel = 0;
    });
  });

  startBtn.addEventListener('click', startGame);
  retryBtn.addEventListener('click', () => { resultsEl.classList.add('hidden'); startGame(); });
  menuBtn.addEventListener('click',  () => { resultsEl.classList.add('hidden'); showMenu(); });

  // ─── SHOW / HIDE UI ──────────────────────────────────────────────────────
  function showMenu() {
    menuEl.style.display = 'flex';
    hudEl.classList.add('hidden');
    gameCanvas.style.display = 'none';
    stopGame();
  }

  function hideMenu() {
    menuEl.style.display = 'none';
    hudEl.classList.remove('hidden');
    gameCanvas.style.display = 'block';
  }

  // ─── START ───────────────────────────────────────────────────────────────
  function startGame() {
    // Reset state
    state.mode        = selectedMode;
    state.level       = selectedLevel;
    state.score       = 0;
    state.faults      = 0;
    state.time        = 0;
    state.moveIndex   = 0;
    state.finished    = false;
    state.jumpsData   = null;
    state.currentFence = 0;

    if (state.mode === 'dressage') {
      state.moves = DRESSAGE_TESTS[state.level].moves.slice();
    } else {
      state.jumpsData = JUMP_COURSES[state.level].fences.map(f => ({ ...f, cleared: false, knocked: false }));
    }

    // Reset player
    player.x     = 0;
    player.z     = 28;
    player.angle = Math.PI;

    hideMenu();
    initScene();
    buildWorld();
    updateHUD();

    state.running = true;
    jumpAnim.active = false;
    jumpAnim.y      = 0;
    jumpAnim.vy     = 0;
    bobTime = 0;

    // Pointer lock
    gameCanvas.addEventListener('click', requestLock);
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('mousemove', onMouseMove);

    clock.start();
    animate();
  }

  function stopGame() {
    state.running = false;
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    document.exitPointerLock && document.exitPointerLock();
    gameCanvas.removeEventListener('click', requestLock);
    document.removeEventListener('pointerlockchange', onLockChange);
    document.removeEventListener('mousemove', onMouseMove);
  }

  // ─── THREE.JS SCENE ──────────────────────────────────────────────────────
  function initScene() {
    if (renderer) renderer.dispose();

    scene    = new THREE.Scene();
    scene.background = new THREE.Color(0x7ec8e3);
    scene.fog = new THREE.Fog(0x7ec8e3, 40, 130);

    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.rotation.order = 'YXZ';
    camera.position.set(player.x, 1.6, player.z);

    renderer = new THREE.WebGLRenderer({ canvas: gameCanvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    clock = new THREE.Clock();

    // Lighting
    scene.add(new THREE.AmbientLight(0xfff4d6, 0.65));
    const sun = new THREE.DirectionalLight(0xffe4a0, 1.3);
    sun.position.set(25, 50, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far  = 150;
    sun.shadow.camera.left = sun.shadow.camera.bottom = -50;
    sun.shadow.camera.right = sun.shadow.camera.top   =  50;
    scene.add(sun);

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    fenceMeshes = [];
  }

  // ─── WORLD BUILDER ───────────────────────────────────────────────────────
  function buildWorld() {
    buildGround();
    buildArenaBorder();
    buildLetterMarkers();
    buildStands();
    buildTrees();
    if (state.mode === 'jumping') buildFences();
  }

  function buildGround() {
    // Arena surface
    const arena = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 60),
      new THREE.MeshLambertMaterial({ color: 0xd2a96a })
    );
    arena.rotation.x = -Math.PI / 2;
    arena.receiveShadow = true;
    scene.add(arena);

    // Surrounding grass
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 300),
      new THREE.MeshLambertMaterial({ color: 0x3d7a3d })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.02;
    scene.add(grass);
  }

  function buildArenaBorder() {
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const grey  = new THREE.MeshLambertMaterial({ color: 0xbbbbbb });

    // Rails — long sides
    [[-10.2, 0, 0], [10.2, 0, 0]].forEach(([x]) => {
      [0.45, 0.85].forEach(y => {
        const r = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 60), white);
        r.position.set(x, y, 0);
        r.castShadow = true;
        scene.add(r);
      });
    });

    // Rails — short sides
    [[0, 0, 28.3], [0, 0, -28.3]].forEach(([x, , z]) => {
      [0.45, 0.85].forEach(y => {
        const r = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.10, 0.12), white);
        r.position.set(x, y, z);
        scene.add(r);
      });
    });

    // Posts — long sides every 6 m
    for (let z = -30; z <= 30; z += 6) {
      [-10.5, 10.5].forEach(x => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.18), grey);
        p.position.set(x, 0.5, z);
        scene.add(p);
      });
    }
    // Posts — short sides
    for (let x = -10; x <= 10; x += 5) {
      [28.5, -28.5].forEach(z => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.18), grey);
        p.position.set(x, 0.5, z);
        scene.add(p);
      });
    }
  }

  function buildLetterMarkers() {
    const boardMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const poleMat  = new THREE.MeshLambertMaterial({ color: 0x777777 });

    Object.entries(LETTERS).forEach(([, pos]) => {
      const px = pos.x === 0 ? pos.x : pos.x * 1.08;
      const pz = (pos.z > 25 || pos.z < -25) ? pos.z * 1.03 : pos.z;

      const pole  = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8), poleMat);
      pole.position.set(px, 0.55, pz);
      scene.add(pole);

      const board = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.07), boardMat);
      board.position.set(px, 0.9, pz);
      scene.add(board);
    });
  }

  function buildFences() {
    const course = JUMP_COURSES[state.level];
    fenceMeshes = [];

    const COLORS = [0xff3300, 0x0055cc, 0x00aa44, 0xcc6600, 0x990099, 0xcc0033, 0x006677, 0xaa4400];

    course.fences.forEach((fence, i) => {
      const grp = new THREE.Group();
      const h = fence.height;
      const w = 3.0;
      const col = COLORS[i % COLORS.length];

      const stdMat  = new THREE.MeshLambertMaterial({ color: col });
      const poleMat = new THREE.MeshLambertMaterial({ color: i % 2 === 0 ? col : 0xffffff });

      // Standards
      [-w / 2, w / 2].forEach(ox => {
        const std = new THREE.Mesh(new THREE.BoxGeometry(0.12, h + 0.35, 0.12), stdMat);
        std.position.set(ox, (h + 0.35) / 2, 0);
        std.castShadow = true;
        grp.add(std);
      });

      // Pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, w, 12), poleMat);
      pole.rotation.z = Math.PI / 2;
      pole.position.set(0, h, 0);
      pole.castShadow = true;
      grp.add(pole);

      // Ground rail
      const ground = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, w, 10), poleMat);
      ground.rotation.z = Math.PI / 2;
      ground.position.set(0, 0.06, 0);
      grp.add(ground);

      // Number board
      const numMat = new THREE.MeshLambertMaterial({ color: 0xffcc00 });
      const numSign = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 0.06), numMat);
      numSign.position.set(-w / 2 - 0.28, h * 0.55, 0);
      grp.add(numSign);

      grp.position.set(fence.x, 0, fence.z);
      grp.rotation.y = fence.dir;
      scene.add(grp);

      fenceMeshes.push({ grp, poleRef: pole, cleared: false, knocked: false });
    });
  }

  function buildStands() {
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a6a4a });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
    // Simple spectator stand on one long side
    const stand = new THREE.Mesh(new THREE.BoxGeometry(20, 3, 4), mat);
    stand.position.set(0, 1.5, -34);
    scene.add(stand);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(21, 0.3, 4.5), roofMat);
    roof.position.set(0, 3.15, -34);
    scene.add(roof);
  }

  function buildTrees() {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3a1e });
    const leafMats = [
      new THREE.MeshLambertMaterial({ color: 0x2d6a2d }),
      new THREE.MeshLambertMaterial({ color: 0x3a7a30 }),
      new THREE.MeshLambertMaterial({ color: 0x256025 }),
    ];
    const spots = [
      [-18, 28], [-18, 0], [-18, -28],
      [18, 28],  [18, 0],  [18, -28],
      [-14, 35], [14, 35], [-14, -35], [14, -35],
      [-22, 15], [22, 15], [-22, -15], [22, -15],
    ];
    spots.forEach(([x, z], i) => {
      const h = 3 + (i % 3) * 0.5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, h, 8), trunkMat);
      trunk.position.set(x, h / 2, z);
      trunk.castShadow = true;
      scene.add(trunk);

      const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.8 + (i % 2) * 0.4, 4.5, 8), leafMats[i % 3]);
      leaves.position.set(x, h + 2, z);
      leaves.castShadow = true;
      scene.add(leaves);
    });
  }

  // ─── HUD ─────────────────────────────────────────────────────────────────
  function updateHUD() {
    if (state.mode === 'dressage') {
      scoreEl.textContent = state.score.toFixed(1);
      const move = state.moves[state.moveIndex];
      moveLabelEl.textContent = move ? move.label : 'Finish!';
      rebuildMoveList();
    } else {
      scoreEl.textContent = state.faults + ' faults';
      const f = state.jumpsData && state.jumpsData[state.currentFence];
      moveLabelEl.textContent = f && !state.finished ? `Fence ${f.label} →` : state.finished ? 'Course complete!' : '';
      rebuildFenceList();
    }
  }

  function rebuildMoveList() {
    moveListEl.innerHTML = '';
    state.moves.forEach((m, i) => {
      const li = document.createElement('li');
      li.textContent = m.label;
      li.className = i < state.moveIndex ? 'done' : i === state.moveIndex ? 'active' : '';
      moveListEl.appendChild(li);
    });
  }

  function rebuildFenceList() {
    moveListEl.innerHTML = '';
    if (!state.jumpsData) return;
    state.jumpsData.forEach((f, i) => {
      const li = document.createElement('li');
      li.textContent = `Fence ${f.label}`;
      li.className = f.knocked ? 'missed' : f.cleared ? 'done' : i === state.currentFence ? 'active' : '';
      moveListEl.appendChild(li);
    });
  }

  // ─── COMPASS ─────────────────────────────────────────────────────────────
  const DIR_LABELS = ['N','NE','E','SE','S','SW','W','NW'];
  function updateCompass() {
    const a = ((player.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const idx = Math.round(a / (Math.PI / 4)) % 8;
    compassDirEl.textContent = DIR_LABELS[idx];
  }

  // ─── MINIMAP ─────────────────────────────────────────────────────────────
  function drawMinimap() {
    const W = minimapCanvas.width;
    const H = minimapCanvas.height;
    mmCtx.clearRect(0, 0, W, H);

    // Arena sand
    mmCtx.fillStyle = '#d2a96a';
    mmCtx.fillRect(6, 4, W - 12, H - 8);
    mmCtx.strokeStyle = '#888';
    mmCtx.lineWidth = 1.5;
    mmCtx.strokeRect(6, 4, W - 12, H - 8);

    function toMM(wx, wz) {
      return {
        mx: (wx / 20 * 0.85 + 0.5) * W,
        my: (wz / 60 * 0.85 + 0.5) * H,
      };
    }

    // Letter labels
    mmCtx.fillStyle = 'rgba(201,168,76,0.75)';
    mmCtx.font = '7px sans-serif';
    mmCtx.textAlign = 'center';
    Object.entries(LETTERS).forEach(([letter, pos]) => {
      const { mx, my } = toMM(pos.x, pos.z);
      mmCtx.fillText(letter, mx, my + 3);
    });

    // Fences
    if (state.mode === 'jumping' && state.jumpsData) {
      state.jumpsData.forEach((f, i) => {
        const { mx, my } = toMM(f.x, f.z);
        mmCtx.fillStyle = f.knocked ? '#f44' : f.cleared ? '#4f4' : i === state.currentFence ? '#fc0' : '#aaa';
        mmCtx.fillRect(mx - 3, my - 2, 6, 4);
      });
    }

    // Player triangle
    const { mx: px, my: pz } = toMM(player.x, player.z);
    mmCtx.save();
    mmCtx.translate(px, pz);
    mmCtx.rotate(player.angle);
    mmCtx.fillStyle = '#fff';
    mmCtx.strokeStyle = '#333';
    mmCtx.lineWidth = 0.8;
    mmCtx.beginPath();
    mmCtx.moveTo(0, -6);
    mmCtx.lineTo(3.5, 4);
    mmCtx.lineTo(-3.5, 4);
    mmCtx.closePath();
    mmCtx.fill();
    mmCtx.stroke();
    mmCtx.restore();
  }

  // ─── POINTER LOCK ────────────────────────────────────────────────────────
  let pointerLocked = false;

  function requestLock() {
    if (!state.finished) gameCanvas.requestPointerLock();
  }

  function onLockChange() {
    pointerLocked = document.pointerLockElement === gameCanvas;
  }

  function onMouseMove(e) {
    if (!pointerLocked || state.finished) return;
    player.angle  += e.movementX * 0.003;
    camera.rotation.x = Math.max(-0.75, Math.min(0.75, camera.rotation.x - e.movementY * 0.003));
  }

  // ─── JUMP ANIMATION ──────────────────────────────────────────────────────
  const jumpAnim = { active: false, y: 0, vy: 0 };

  function attemptJump() {
    if (!jumpAnim.active) {
      jumpAnim.active = true;
      jumpAnim.vy = 5.2;
    }
  }

  function tickJump(dt) {
    if (jumpAnim.active) {
      jumpAnim.vy -= 14 * dt;
      jumpAnim.y  += jumpAnim.vy * dt;
      if (jumpAnim.y <= 0) {
        jumpAnim.y  = 0;
        jumpAnim.vy = 0;
        jumpAnim.active = false;
      }
    }
  }

  // ─── FENCE COLLISION ─────────────────────────────────────────────────────
  function checkFences() {
    if (!state.jumpsData || state.currentFence >= state.jumpsData.length) return;
    const f = state.jumpsData[state.currentFence];
    if (f.cleared || f.knocked) return;

    const dx = player.x - f.x;
    const dz = player.z - f.z;
    if (dx * dx + dz * dz < 2.5 * 2.5) {
      if (jumpAnim.active || jumpAnim.y > f.height * 0.4) {
        // Cleared
        f.cleared = true;
        state.score += 10;
        state.currentFence++;
        showMsg('Clear! ✓', '#4caf50');
        if (state.currentFence >= state.jumpsData.length) finishGame();
      } else {
        // Knock-down
        f.knocked = true;
        state.faults += 4;
        if (fenceMeshes[state.currentFence]) {
          fenceMeshes[state.currentFence].poleRef.position.y = 0.08;
        }
        state.currentFence++;
        showMsg('Knockdown  +4 faults', '#f44336');
        if (state.currentFence >= state.jumpsData.length) finishGame();
      }
      updateHUD();
    }
  }

  // ─── DRESSAGE MARKER CHECK ───────────────────────────────────────────────
  function checkDressageMarker() {
    if (state.moveIndex >= state.moves.length) return;
    const move = state.moves[state.moveIndex];
    const tgt  = LETTERS[move.letter];
    if (!tgt) return;

    const dx = player.x - tgt.x;
    const dz = player.z - tgt.z;
    if (dx * dx + dz * dz < 2.8 * 2.8) {
      const dist = Math.sqrt(dx * dx + dz * dz);
      const pts  = 5 + (1 - dist / 2.8) * 5; // 5–10 pts
      state.score += pts;
      state.moveIndex++;
      showMsg(move.label.split('–')[0].trim() + ' ✓', '#c9a84c');
      if (state.moveIndex >= state.moves.length) finishGame();
      updateHUD();
    }
  }

  // ─── CENTER MESSAGE ──────────────────────────────────────────────────────
  let msgTimer;
  function showMsg(text, color) {
    centerMsgEl.textContent = text;
    centerMsgEl.style.color = color || '#fff';
    centerMsgEl.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => centerMsgEl.classList.remove('show'), 1800);
  }

  // ─── FINISH ──────────────────────────────────────────────────────────────
  function finishGame() {
    state.finished = true;
    state.running  = false;
    document.exitPointerLock && document.exitPointerLock();
    setTimeout(showResults, 1300);
  }

  function showResults() {
    resultsEl.classList.remove('hidden');
    if (state.mode === 'dressage') {
      const test = DRESSAGE_TESTS[state.level];
      const pct  = (state.score / (state.moves.length * 10) * 100).toFixed(1);
      resultsTitleEl.textContent = 'Test Complete!';
      resultsBodyEl.innerHTML = `
        <div class="result-row"><span>${test.name}</span></div><br>
        <div class="result-row"><span>Score</span><span>${state.score.toFixed(1)} pts</span></div>
        <div class="result-row"><span>Percentage</span><span>${pct}%</span></div>
        <div class="result-row"><span>Movements</span><span>${state.moveIndex}/${state.moves.length}</span></div>
        <div class="result-row"><span>Time</span><span>${state.time.toFixed(1)} s</span></div>
      `;
    } else {
      const course = JUMP_COURSES[state.level];
      const clears = state.jumpsData.filter(f => f.cleared && !f.knocked).length;
      resultsTitleEl.textContent = state.faults === 0 ? 'Clear Round!' : 'Round Complete';
      resultsBodyEl.innerHTML = `
        <div class="result-row"><span>${course.name}</span></div><br>
        <div class="result-row"><span>Faults</span><span>${state.faults}</span></div>
        <div class="result-row"><span>Fences Cleared</span><span>${clears}/${state.jumpsData.length}</span></div>
        <div class="result-row"><span>Time</span><span>${state.time.toFixed(1)} s</span></div>
      `;
    }
  }

  // ─── MAIN LOOP ───────────────────────────────────────────────────────────
  let bobTime = 0;

  function animate() {
    if (!state.running && !state.finished) return;
    animId = requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    if (!state.finished) state.time += dt;

    if (!state.finished) {
      // Turn
      const turnDir = (keys['KeyA'] || keys['ArrowLeft']) ? -1 : (keys['KeyD'] || keys['ArrowRight']) ? 1 : 0;
      player.angle += turnDir * TURN_SPEED * dt;

      // Move
      const fwd = (keys['KeyW'] || keys['ArrowUp']) ? 1 : (keys['KeyS'] || keys['ArrowDown']) ? -1 : 0;
      if (fwd !== 0) {
        const nx = player.x + Math.sin(player.angle) * fwd * SPEED * dt;
        const nz = player.z + Math.cos(player.angle) * fwd * SPEED * dt;
        player.x = Math.max(-9.4, Math.min(9.4, nx));
        player.z = Math.max(-27.4, Math.min(27.4, nz));
        bobTime += dt * 8;
      }

      // Camera position
      camera.position.x = player.x;
      camera.position.z = player.z;
      camera.rotation.y = -player.angle;

      // Mode-specific
      if (state.mode === 'jumping') {
        tickJump(dt);
        camera.position.y = 1.6 + jumpAnim.y + (fwd !== 0 ? Math.sin(bobTime) * 0.04 : 0);
        checkFences();
      } else {
        camera.position.y = 1.6 + (fwd !== 0 ? Math.sin(bobTime) * 0.04 : 0);
        checkDressageMarker();
      }
    }

    // HUD ticker
    scoreEl.textContent = state.mode === 'dressage' ? state.score.toFixed(1) : state.faults + ' faults';
    timerEl.textContent = state.time.toFixed(1);

    updateCompass();
    drawMinimap();
    renderer.render(scene, camera);
  }

})();
