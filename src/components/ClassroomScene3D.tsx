import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AppLanguage, BoardLine, LessonStep, RobotGesture, SubjectId } from "../types";

export type ClassroomCameraPreset = "auto" | "wide" | "teacher" | "board";

interface ClassroomScene3DProps {
  gesture: RobotGesture;
  isSpeaking: boolean;
  isListening: boolean;
  isThinking: boolean;
  isAutoTeaching?: boolean;
  stepKey?: string;
  stepProgressRef?: React.MutableRefObject<number>;
  language: AppLanguage;
  subjectId: SubjectId;
  lessonTitle: string;
  step: LessonStep | null;
  customBoard?: {
    title: string;
    lines: BoardLine[];
    example?: string;
  } | null;
  cameraPreset: ClassroomCameraPreset;
  theme: "light" | "dark";
  mouthLevelRef: React.MutableRefObject<number>;
  onTapRobot?: () => void;
}

const _isSoftwareGl = (() => {
  if (typeof document === "undefined") return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

// Pre-allocated helpers to prevent GC in animation loop
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function toneHex(tone: BoardLine["tone"]): string {
  switch (tone) {
    case "yellow":
      return "#FDE047";
    case "blue":
      return "#7DD3FC";
    case "pink":
      return "#F9A8D4";
    case "green":
      return "#86EFAC";
    default:
      return "#F8FAFC";
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = text.split(/\s+/);
  let line = "";
  let linesUsed = 0;
  let curY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const w = ctx.measureText(testLine).width;
    if (w > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[n];
      curY += lineHeight;
      linesUsed += 1;
      if (linesUsed >= maxLines - 1) break;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function countBoardRevealItems(opts: {
  lines: BoardLine[];
  mathProblem?: string;
  mathSteps?: string[];
  mathAnswer?: string;
  example?: string;
}): number {
  const maxLines = opts.mathProblem ? 2 : 6;
  const lineCount = Math.min(opts.lines.length, maxLines);
  if (opts.mathProblem) {
    return (
      lineCount +
      1 +
      Math.min(opts.mathSteps?.length ?? 0, 4) +
      (opts.mathAnswer ? 1 : 0)
    );
  }
  return lineCount + (opts.example ? 1 : 0);
}

function drawBlackboardTexture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    title: string;
    subtitle: string;
    lines: BoardLine[];
    mathProblem?: string;
    mathSteps?: string[];
    mathAnswer?: string;
    example?: string;
    revealCount?: number;
    highlightIndex?: number;
  }
) {
  // Rich chalkboard surface
  const bg = ctx.createRadialGradient(w * 0.45, h * 0.35, 60, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, "#244038");
  bg.addColorStop(1, "#162823");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Faint chalk dust sheen
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Header
  ctx.fillStyle = "#CBD5E1";
  ctx.font = "500 22px 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(opts.subtitle.slice(0, 56), 44, 62);

  ctx.fillStyle = "#FDE047";
  ctx.font = "700 40px 'Outfit', 'Noto Sans Devanagari', sans-serif";
  wrapCanvasText(ctx, opts.title, 44, 114, w - 88, 48, 1);

  ctx.strokeStyle = "rgba(253,224,71,0.38)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(44, 134);
  ctx.lineTo(w - 44, 134);
  ctx.stroke();

  const revealLimit = opts.revealCount ?? Number.POSITIVE_INFINITY;
  const hiIdx = opts.highlightIndex ?? -1;
  let itemIdx = 0;

  let curY = 186;
  const maxLines = opts.mathProblem ? 2 : 6;
  for (let i = 0; i < Math.min(opts.lines.length, maxLines); i++) {
    if (itemIdx >= revealLimit) break;
    const ln = opts.lines[i];
    const fontSize = ln.large ? 38 : 28;
    const isHighlighted = itemIdx === hiIdx;
    if (isHighlighted) {
      ctx.fillStyle = "rgba(253,224,71,0.14)";
      ctx.fillRect(36, curY - fontSize + 4, w - 72, fontSize + 18);
      ctx.fillStyle = "#FDE047";
      ctx.fillRect(36, curY - fontSize + 4, 6, fontSize + 18);
    }
    ctx.fillStyle = toneHex(ln.tone);
    ctx.font = `${ln.large ? 700 : 500} ${fontSize}px ${
      ln.large ? "'IBM Plex Mono', 'Noto Sans Devanagari', sans-serif" : "'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif"
    }`;
    curY = wrapCanvasText(ctx, ln.text, 48, curY, w - 96, fontSize * 1.38, 2);
    curY += 8;
    itemIdx += 1;
  }

  if (opts.mathProblem && itemIdx < revealLimit) {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(42, curY - 12, w - 84, h - curY - 30);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(42, curY - 12, w - 84, h - curY - 30);

    if (itemIdx === hiIdx) {
      ctx.fillStyle = "rgba(253,224,71,0.16)";
      ctx.fillRect(52, curY - 2, w - 104, 52);
    }
    ctx.fillStyle = "#FDE047";
    ctx.font = "700 42px 'IBM Plex Mono', monospace";
    ctx.fillText(opts.mathProblem, 64, curY + 38);
    itemIdx += 1;

    let sy = curY + 84;
    ctx.font = "500 25px 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif";
    const mSteps = (opts.mathSteps ?? []).slice(0, 4);
    for (let idx = 0; idx < mSteps.length; idx++) {
      if (itemIdx >= revealLimit) break;
      if (itemIdx === hiIdx) {
        ctx.fillStyle = "rgba(125,211,252,0.18)";
        ctx.fillRect(52, sy - 26, w - 104, 38);
      }
      ctx.fillStyle = "#F8FAFC";
      sy = wrapCanvasText(ctx, `${idx + 1}. ${mSteps[idx]}`, 64, sy, w - 128, 34, 1);
      sy += 6;
      itemIdx += 1;
    }

    if (opts.mathAnswer && itemIdx < revealLimit) {
      const ay = Math.min(h - 52, sy + 20);
      if (itemIdx === hiIdx) {
        ctx.fillStyle = "rgba(134,239,172,0.18)";
        ctx.fillRect(52, ay - 30, w - 104, 42);
      }
      ctx.fillStyle = "#86EFAC";
      ctx.font = "700 32px 'IBM Plex Mono', 'Noto Sans Devanagari', sans-serif";
      ctx.fillText(`Answer = ${opts.mathAnswer}`, 64, ay);
    }
  } else if (opts.example && itemIdx < revealLimit) {
    const ey = Math.min(h - 62, curY + 14);
    if (itemIdx === hiIdx) {
      ctx.fillStyle = "rgba(134,239,172,0.16)";
      ctx.fillRect(36, ey - 28, w - 72, 46);
    }
    ctx.fillStyle = "#86EFAC";
    ctx.font = "600 26px 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif";
    wrapCanvasText(ctx, opts.example, 48, ey, w - 96, 36, 2);
  }
}

function createWoodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#D6B58B";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8; i++) {
    const y = i * 64;
    const shade = i % 2 === 0 ? "#CFA87A" : "#DAB990";
    ctx.fillStyle = shade;
    ctx.fillRect(0, y, 512, 62);
    ctx.fillStyle = "rgba(110,72,36,0.22)";
    ctx.fillRect(0, y + 62, 512, 2);

    // Subtle grain streaks
    ctx.strokeStyle = "rgba(125,84,42,0.12)";
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      const gy = y + 8 + g * 9;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + (g % 2 ? 3 : -3), 340, gy - (g % 2 ? 2 : -2), 512, gy);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function createLetterBlockTexture(letter: string, bgHex: string, fgHex = "#FFFFFF"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = fgHex;
  ctx.font = "700 72px Outfit, 'Noto Sans Devanagari', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letter, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 118);
  grad.addColorStop(0, "rgba(30,20,10,0.34)");
  grad.addColorStop(0.6, "rgba(30,20,10,0.12)");
  grad.addColorStop(1, "rgba(30,20,10,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

export const ClassroomScene3D: React.FC<ClassroomScene3DProps> = ({
  gesture,
  isSpeaking,
  isListening,
  isThinking,
  isAutoTeaching = false,
  stepKey = "",
  stepProgressRef,
  language,
  subjectId,
  lessonTitle,
  step,
  customBoard,
  cameraPreset,
  theme,
  mouthLevelRef,
  onTapRobot,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const fallbackProgressRef = useRef(0);
  const activeProgressRef = stepProgressRef ?? fallbackProgressRef;

  const stateRef = useRef({
    gesture,
    isSpeaking,
    isListening,
    isThinking,
    isAutoTeaching,
    stepKey,
    subjectId,
    diagramId: step?.diagramId,
    hasMathOrDiagram: Boolean(step?.mathBreakdown || step?.diagramId),
    cameraPreset,
    theme,
  });
  stateRef.current = {
    gesture,
    isSpeaking,
    isListening,
    isThinking,
    isAutoTeaching,
    stepKey,
    subjectId,
    diagramId: step?.diagramId,
    hasMathOrDiagram: Boolean(step?.mathBreakdown || step?.diagramId),
    cameraPreset,
    theme,
  };

  const onTapRobotRef = useRef(onTapRobot);
  onTapRobotRef.current = onTapRobot;

  // Board canvas ref so updating lesson text or reveal count redraws the 3D blackboard immediately!
  const boardDrawRef = useRef<((revealCount?: number, highlightIndex?: number) => void) | null>(null);
  const lastBoardRevealRef = useRef<{ key: string; reveal: number; hi: number }>({
    key: "",
    reveal: -1,
    hi: -2,
  });
  const boardDataRef = useRef({
    language,
    lessonTitle,
    step,
    customBoard,
  });
  boardDataRef.current = { language, lessonTitle, step, customBoard };

  useEffect(() => {
    lastBoardRevealRef.current = { key: "", reveal: -1, hi: -2 };
    boardDrawRef.current?.();
  }, [language, lessonTitle, step, customBoard, stepKey]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#DDE9F7");
    scene.fog = new THREE.Fog("#DDE9F7", 14, 28);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 45);
    camera.position.set(0.35, 2.25, 7.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !_isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(_isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !_isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    // Smooth camera orbit (so kids can gently turn around the 3D room like a video!)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.25, 1.55, -0.5);
    controls.enableDamping = !_isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 3.0;
    controls.maxDistance = 10.5;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.minAzimuthAngle = -0.62;
    controls.maxAzimuthAngle = 0.62;

    let manualOrbitActive = false;
    const onControlStart = () => {
      manualOrbitActive = true;
    };
    controls.addEventListener("start", onControlStart);

    // Environment Reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Warm sunlit classroom lighting rig
    const hemiLight = new THREE.HemisphereLight(0xf2f7ff, 0xcab090, 1.05);
    scene.add(hemiLight);

    const sunKey = new THREE.DirectionalLight(0xfff4d9, 2.0);
    sunKey.position.set(-4.2, 6.2, 5.2);
    sunKey.castShadow = !_isSoftwareGl;
    sunKey.shadow.mapSize.set(1024, 1024);
    const d = 6.5;
    sunKey.shadow.camera.left = -d;
    sunKey.shadow.camera.right = d;
    sunKey.shadow.camera.top = d;
    sunKey.shadow.camera.bottom = -d;
    sunKey.shadow.camera.near = 1;
    sunKey.shadow.camera.far = 20;
    sunKey.shadow.bias = -0.0005;
    sunKey.shadow.normalBias = 0.02;
    scene.add(sunKey);

    const fillRim = new THREE.DirectionalLight(0x93c5fd, 0.78);
    fillRim.position.set(5.5, 4.0, 2.5);
    scene.add(fillRim);

    // === 1. FULL 3D SUNLIT CLASSROOM ROOM ===
    const floorTex = createWoodFloorTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 14),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Back wall
    const backWallMat = new THREE.MeshStandardMaterial({ color: 0xf0f5fb, roughness: 0.94, metalness: 0.0 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 7.0, 0.2), backWallMat);
    backWall.position.set(0, 3.5, -2.25);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Warm oak wainscoting lower wall panel
    const oakMat = new THREE.MeshStandardMaterial({ color: 0xc29362, roughness: 0.62, metalness: 0.05 });
    const darkOakMat = new THREE.MeshStandardMaterial({ color: 0x8d6136, roughness: 0.58, metalness: 0.05 });
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(16, 1.05, 0.24), oakMat);
    wainscot.position.set(0, 0.525, -2.22);
    wainscot.receiveShadow = true;
    scene.add(wainscot);

    const trimRail = new THREE.Mesh(new THREE.BoxGeometry(16, 0.08, 0.3), darkOakMat);
    trimRail.position.set(0, 1.06, -2.19);
    scene.add(trimRail);

    // Side walls (left window wall & right display wall)
    const sideWallMat = new THREE.MeshStandardMaterial({ color: 0xe6eff9, roughness: 0.94 });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 7, 12), sideWallMat);
    leftWall.position.set(-5.6, 3.5, 2.2);
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 7, 12), sideWallMat);
    rightWall.position.set(5.9, 3.5, 2.2);
    scene.add(rightWall);

    // Bright sunlit classroom window on the left wall (switches to deep night sky in Dark/Black mode!)
    const windowGlassMat = new THREE.MeshBasicMaterial({ color: 0xdff3ff });
    const windowGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.3), windowGlassMat);
    windowGlass.rotation.y = Math.PI / 2;
    windowGlass.position.set(-5.45, 2.85, 0.3);
    scene.add(windowGlass);

    const winFrameH = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 3.35), darkOakMat);
    const winFrameTop = winFrameH.clone();
    winFrameTop.position.set(-5.44, 4.02, 0.3);
    scene.add(winFrameTop);
    const winFrameBot = winFrameH.clone();
    winFrameBot.position.set(-5.44, 1.68, 0.3);
    scene.add(winFrameBot);
    const winMullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.08), darkOakMat);
    winMullion.position.set(-5.43, 2.85, 0.3);
    scene.add(winMullion);
    const winCross = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.2), darkOakMat);
    winCross.position.set(-5.43, 2.85, 0.3);
    scene.add(winCross);

    // Rug beneath teaching area for cozy warmth
    const rugMat = new THREE.MeshStandardMaterial({ color: 0xcbe0f7, roughness: 0.95, metalness: 0 });
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.025, 48), rugMat);
    rug.position.set(0.2, 0.015, 0.1);
    rug.scale.set(1.35, 1, 0.85);
    rug.receiveShadow = true;
    scene.add(rug);

    // === 2. WALL-MOUNTED 3D DIGITAL BLACKBOARD (LIVE TEXTURE!) ===
    const boardCanvas = document.createElement("canvas");
    boardCanvas.width = 1024;
    boardCanvas.height = 600;
    const boardCtx = boardCanvas.getContext("2d")!;
    const boardTex = new THREE.CanvasTexture(boardCanvas);
    boardTex.colorSpace = THREE.SRGBColorSpace;
    boardTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const redrawBoard = (revealCount?: number, highlightIndex?: number) => {
      const { language: l, lessonTitle: lt, step: s, customBoard: cb } = boardDataRef.current;
      if (cb) {
        drawBlackboardTexture(boardCtx, boardCanvas.width, boardCanvas.height, {
          title: cb.title,
          subtitle: l === "hi" ? "टीचर का उत्तर बोर्ड" : "Teacher Answer Board",
          lines: cb.lines,
          example: cb.example,
          revealCount,
          highlightIndex,
        });
      } else if (s) {
        drawBlackboardTexture(boardCtx, boardCanvas.width, boardCanvas.height, {
          title: l === "hi" ? s.titleHi : s.titleEn,
          subtitle: lt,
          lines: s.boardLines,
          mathProblem: s.mathBreakdown?.problem,
          mathSteps: s.mathBreakdown?.steps,
          mathAnswer: s.mathBreakdown?.answer,
          revealCount,
          highlightIndex,
        });
      } else {
        drawBlackboardTexture(boardCtx, boardCanvas.width, boardCanvas.height, {
          title: lt,
          subtitle: "Smart Kids AI School",
          lines: [{ text: l === "hi" ? "नमस्ते! आज क्या सीखें?" : "Hello! Ready to learn?", tone: "yellow", large: true }],
          revealCount,
          highlightIndex,
        });
      }
      boardTex.needsUpdate = true;
    };
    boardDrawRef.current = redrawBoard;
    redrawBoard();

    const boardGroup = new THREE.Group();
    boardGroup.position.set(1.32, 2.38, -2.02);
    scene.add(boardGroup);

    const bWidth = 4.65;
    const bHeight = 2.75;

    const boardBack = new THREE.Mesh(
      new THREE.BoxGeometry(bWidth + 0.28, bHeight + 0.28, 0.14),
      darkOakMat
    );
    boardBack.castShadow = true;
    boardBack.receiveShadow = true;
    boardGroup.add(boardBack);

    const boardSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(bWidth, bHeight),
      new THREE.MeshStandardMaterial({
        map: boardTex,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    boardSurface.position.z = 0.075;
    boardGroup.add(boardSurface);

    // Chalk rail + colored 3D chalk sticks + board eraser!
    const chalkTray = new THREE.Mesh(new THREE.BoxGeometry(bWidth + 0.2, 0.08, 0.26), darkOakMat);
    chalkTray.position.set(0, -bHeight / 2 - 0.12, 0.16);
    chalkTray.castShadow = true;
    boardGroup.add(chalkTray);

    const chalkColors = [0xf8fafc, 0xfde047, 0x7dd3fc, 0xf9a8d4];
    chalkColors.forEach((col, i) => {
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
      );
      stick.rotation.z = Math.PI / 2;
      stick.position.set(-1.3 + i * 0.34, -bHeight / 2 - 0.06, 0.2);
      boardGroup.add(stick);
    });

    const boardEraser = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.09, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
    );
    boardEraser.position.set(1.4, -bHeight / 2 - 0.04, 0.2);
    boardGroup.add(boardEraser);

    // === 3. 3D TEACHER DESK, GLOBE, BOOKS & APPLE (left side of room) ===
    const deskGroup = new THREE.Group();
    deskGroup.position.set(-3.2, 0, -0.55);
    deskGroup.rotation.y = 0.24;
    scene.add(deskGroup);

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.92), oakMat);
    deskTop.position.y = 0.98;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    const deskLegGeo = new THREE.BoxGeometry(0.09, 0.96, 0.09);
    [
      [-0.76, 0.48, -0.36],
      [0.76, 0.48, -0.36],
      [-0.76, 0.48, 0.36],
      [0.76, 0.48, 0.36],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(deskLegGeo, darkOakMat);
      leg.position.set(lx, ly, lz);
      leg.castShadow = true;
      deskGroup.add(leg);
    });

    // Spinning 3D Earth Globe on desk!
    const globeStand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 0.05, 24),
      new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.82, roughness: 0.28 })
    );
    globeStand.position.set(-0.46, 1.045, -0.1);
    deskGroup.add(globeStand);

    const globeNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.025, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.28 })
    );
    globeNeck.position.set(-0.46, 1.15, -0.1);
    deskGroup.add(globeNeck);

    const globePivot = new THREE.Group();
    globePivot.position.set(-0.46, 1.44, -0.1);
    deskGroup.add(globePivot);

    const globeOcean = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 28, 22),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.12 })
    );
    globeOcean.castShadow = true;
    globePivot.add(globeOcean);

    // Simplified stylized 3D continents patches
    const landMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });
    const patch1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), landMat);
    patch1.scale.set(1.2, 0.8, 0.35);
    patch1.position.set(0.08, 0.06, 0.2);
    globePivot.add(patch1);
    const patch2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), landMat);
    patch2.scale.set(0.9, 1.3, 0.35);
    patch2.position.set(-0.14, -0.02, 0.16);
    globePivot.add(patch2);
    const patch3 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), landMat);
    patch3.scale.set(1.1, 0.9, 0.35);
    patch3.position.set(-0.04, 0.05, -0.2);
    globePivot.add(patch3);

    // Stacked colorful 3D books on desk
    const bookColors = [0x2563eb, 0xdc2626, 0x059669];
    bookColors.forEach((col, i) => {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.07, 0.34),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      book.position.set(0.32, 1.055 + i * 0.075, 0.12);
      book.rotation.y = (i - 1) * 0.12;
      book.castShadow = true;
      deskGroup.add(book);
    });

    // Shiny red 3D apple on top of books!
    const apple = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 20, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.24, clearcoat: 0.8 })
    );
    apple.scale.set(1.05, 0.94, 1.05);
    apple.position.set(0.34, 1.34, 0.1);
    apple.castShadow = true;
    deskGroup.add(apple);

    const appleLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 })
    );
    appleLeaf.scale.set(1.3, 0.3, 0.6);
    appleLeaf.position.set(0.39, 1.44, 0.1);
    appleLeaf.rotation.z = 0.4;
    deskGroup.add(appleLeaf);

    // 3D Alphabet Toy Blocks near desk floor
    const blockA = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.36, 0.36),
      new THREE.MeshStandardMaterial({ map: createLetterBlockTexture("A", "#2563EB"), roughness: 0.55 })
    );
    blockA.position.set(-2.35, 0.18, 0.42);
    blockA.rotation.y = 0.35;
    blockA.castShadow = true;
    scene.add(blockA);

    const blockB = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.36, 0.36),
      new THREE.MeshStandardMaterial({ map: createLetterBlockTexture("क", "#DC2626"), roughness: 0.55 })
    );
    blockB.position.set(-1.95, 0.18, 0.55);
    blockB.rotation.y = -0.22;
    blockB.castShadow = true;
    scene.add(blockB);

    const blockC = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.34, 0.34),
      new THREE.MeshStandardMaterial({ map: createLetterBlockTexture("5", "#0D9488"), roughness: 0.55 })
    );
    blockC.position.set(-2.16, 0.53, 0.46);
    blockC.rotation.y = 0.18;
    blockC.castShadow = true;
    scene.add(blockC);

    // === 4. DYNAMIC FLOATING 3D SUBJECT MODELS (right side beside blackboard!) ===
    const propStage = new THREE.Group();
    propStage.position.set(3.85, 1.45, -0.35);
    scene.add(propStage);

    // Sleek pedestal under floating 3D science/math models
    const propPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.62, 0.12, 32),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.3 })
    );
    propPedestal.position.set(3.85, 0.06, -0.35);
    propPedestal.receiveShadow = true;
    scene.add(propPedestal);

    const propStandCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, 0.85, 18),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.25 })
    );
    propStandCol.position.set(3.85, 0.52, -0.35);
    scene.add(propStandCol);

    // Model A: LIVE 3D Solar System!
    const solarGroup = new THREE.Group();
    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 28, 22),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.0, roughness: 0.2 })
    );
    solarGroup.add(sunMesh);

    const planetDefs = [
      { r: 0.46, size: 0.055, col: 0x94a3b8, speed: 1.9 },
      { r: 0.64, size: 0.085, col: 0x38bdf8, speed: 1.25 },
      { r: 0.84, size: 0.072, col: 0xf87171, speed: 0.9 },
      { r: 1.05, size: 0.11, col: 0xe9d5ff, speed: 0.58, ring: true },
    ];
    const planetMeshes: Array<{ mesh: THREE.Object3D; r: number; speed: number; angle: number }> = [];
    planetDefs.forEach((pd, i) => {
      const orbit = new THREE.Mesh(
        new THREE.TorusGeometry(pd.r, 0.008, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.45 })
      );
      orbit.rotation.x = Math.PI / 2;
      solarGroup.add(orbit);

      const pPivot = new THREE.Group();
      const pMesh = new THREE.Mesh(
        new THREE.SphereGeometry(pd.size, 18, 14),
        new THREE.MeshStandardMaterial({ color: pd.col, roughness: 0.42 })
      );
      pPivot.add(pMesh);
      if (pd.ring) {
        const satRing = new THREE.Mesh(
          new THREE.TorusGeometry(pd.size * 1.75, 0.018, 8, 28),
          new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.4 })
        );
        satRing.rotation.x = Math.PI * 0.42;
        pPivot.add(satRing);
      }
      solarGroup.add(pPivot);
      planetMeshes.push({ mesh: pPivot, r: pd.r, speed: pd.speed, angle: i * 1.6 });
    });
    solarGroup.rotation.x = 0.25;
    propStage.add(solarGroup);

    // Model B: LIVE 3D Water Cycle (Sun + Cloud + Rain drops + River)
    const waterGroup = new THREE.Group();
    const wcSun = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 20, 16),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.85 })
    );
    wcSun.position.set(-0.42, 0.45, 0);
    waterGroup.add(wcSun);

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
    [
      [0.25, 0.48, 0, 0.18],
      [0.42, 0.52, 0, 0.22],
      [0.58, 0.46, 0, 0.16],
    ].forEach(([cx, cy, cz, cr]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 16, 12), cloudMat);
      puff.position.set(cx, cy, cz);
      waterGroup.add(puff);
    });

    const rainDrops: THREE.Mesh[] = [];
    const dropMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.2 });
    for (let i = 0; i < 6; i++) {
      const drop = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.06, 6, 8), dropMat);
      drop.position.set(0.22 + (i % 3) * 0.16, 0.2 - Math.floor(i / 3) * 0.22, 0);
      waterGroup.add(drop);
      rainDrops.push(drop);
    }

    const riverPool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.72, 0.12, 28),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.18, metalness: 0.3 })
    );
    riverPool.position.set(0, -0.35, 0);
    waterGroup.add(riverPool);
    propStage.add(waterGroup);

    // Model C: LIVE 3D Potted Plant!
    const plantGroup = new THREE.Group();
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.2, 0.36, 24),
      new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.72 })
    );
    pot.position.y = -0.25;
    plantGroup.add(pot);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.045, 0.78, 14),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 })
    );
    stem.position.y = 0.25;
    plantGroup.add(stem);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 });
    const leafL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), leafMat);
    leafL.scale.set(1.4, 0.35, 0.75);
    leafL.position.set(-0.22, 0.18, 0);
    leafL.rotation.z = 0.45;
    plantGroup.add(leafL);
    const leafR = leafL.clone();
    leafR.position.set(0.22, 0.28, 0);
    leafR.rotation.z = -0.45;
    plantGroup.add(leafR);

    const flowerCenter = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    flowerCenter.position.y = 0.68;
    plantGroup.add(flowerCenter);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.48 })
      );
      petal.scale.set(1.1, 0.85, 0.45);
      petal.position.set(Math.cos(a) * 0.16, 0.68 + Math.sin(a) * 0.16, 0);
      plantGroup.add(petal);
    }
    propStage.add(plantGroup);

    // Model D: LIVE 3D Math Geometric Shapes (Default for Math / Tables / General)
    const mathGeoGroup = new THREE.Group();
    const gCube = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.22 })
    );
    gCube.position.set(-0.32, 0.08, 0);
    mathGeoGroup.add(gCube);

    const gCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.46, 20),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.2 })
    );
    gCone.position.set(0.32, 0.22, 0.12);
    mathGeoGroup.add(gCone);

    const gTorus = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.075, 16, 32),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.3, metalness: 0.3 })
    );
    gTorus.position.set(0.05, -0.2, -0.1);
    mathGeoGroup.add(gTorus);
    propStage.add(mathGeoGroup);

    // === 5. FULL-BODY CLASS TEACHER FROM USER PHOTO (/assets/teacher-cutout.png) ===
    const robotRoot = new THREE.Group();
    robotRoot.position.set(-1.35, 0, 0.38);
    scene.add(robotRoot);

    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.35),
      new THREE.MeshBasicMaterial({ map: createShadowDiscTexture(), transparent: true, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.03;
    robotRoot.add(shadowDisc);

    // Subtle speaking / listening studio floor ring beneath teacher's shoes
    const statusRingMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const statusRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 40), statusRingMat);
    statusRing.rotation.x = -Math.PI / 2;
    statusRing.position.y = 0.034;
    robotRoot.add(statusRing);

    const teacherPivot = new THREE.Group();
    robotRoot.add(teacherPivot);

    // Load crisp transparent full-body portrait cutout onto a live 2x canvas for real lip-sync & eye blinks!
    const teacherHeight = 2.68;
    const teacherDefaultAspect = 298 / 1024;
    const teacherGeo = new THREE.PlaneGeometry(teacherHeight * teacherDefaultAspect, teacherHeight, 14, 36);
    teacherGeo.translate(0, teacherHeight / 2, 0); // Anchor bottom cleanly at y = 0 (shoes on floor!)

    const posAttr = teacherGeo.attributes.position as THREE.BufferAttribute;
    const basePositions = new Float32Array(posAttr.array.length);
    basePositions.set(posAttr.array);

    const tCanvas = document.createElement("canvas");
    tCanvas.width = 596;
    tCanvas.height = 2048;
    const tCtx = tCanvas.getContext("2d")!;
    const teacherTex = new THREE.CanvasTexture(tCanvas);
    teacherTex.colorSpace = THREE.SRGBColorSpace;
    teacherTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    teacherTex.minFilter = THREE.LinearMipmapLinearFilter;
    teacherTex.magFilter = THREE.LinearFilter;

    const teacherMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: teacherTex,
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });

    const teacherMesh = new THREE.Mesh(teacherGeo, teacherMat);
    teacherMesh.position.y = 0.028;
    teacherMesh.visible = false;
    teacherPivot.add(teacherMesh);

    // Sleek 3D teaching pointer wand that guides eyes to the live chalk line on the board
    const pointerGroup = new THREE.Group();
    const pointerStick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.018, 1.32, 10),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45, metalness: 0.12 })
    );
    pointerStick.rotation.z = -Math.PI / 2;
    pointerStick.position.x = 0.66;
    pointerGroup.add(pointerStick);

    const pointerTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.5 })
    );
    pointerTip.position.x = 1.32;
    pointerGroup.add(pointerTip);
    pointerGroup.position.set(0.32, 1.62, 0.16);
    pointerGroup.visible = false;
    teacherPivot.add(pointerGroup);

    let teacherImg: HTMLImageElement | null = null;
    let eyelidSkinL = "rgb(192,146,118)";
    let eyelidSkinR = "rgb(186,140,114)";
    let faceDirty = true;

    const sampleRgb = (x: number, y: number, fallback: string) => {
      try {
        const d = tCtx.getImageData(x, y, 1, 1).data;
        if (d[3] > 200) return `rgb(${d[0]},${d[1]},${d[2]})`;
      } catch {
        // ignore readback errors
      }
      return fallback;
    };

    const renderTeacherFace = (mouthOpen: number, blinkAmt: number, tSec: number) => {
      if (!teacherImg) return;
      // Redraw only top 200px face crop (596x400 on 2x canvas) for ultra-fast 60fps animation
      tCtx.clearRect(0, 0, 596, 400);
      tCtx.drawImage(teacherImg, 0, 0, 298, 200, 0, 0, 596, 400);

      // 1. Live Lip-Sync Mouth Animation on her actual lips (x=296, y=290 in 2x coords)
      if (mouthOpen > 0.04) {
        const cx = 296;
        const cy = 290;
        const openH = Math.min(20, mouthOpen * 19.5);
        const wFactor = 0.85 + Math.sin(tSec * 12.8) * 0.15;
        const rx = 34 * wFactor;
        const ry = Math.max(2.5, openH * 0.56);

        // Gently shift her real lower lip & chin sliver downward so her own mouth opens
        tCtx.save();
        tCtx.beginPath();
        tCtx.ellipse(cx, cy + openH * 0.55 + 10, rx + 10, 18, 0.06, 0, Math.PI * 2);
        tCtx.clip();
        tCtx.drawImage(
          teacherImg,
          (cx - (rx + 12)) / 2,
          (cy - 2) / 2,
          (rx * 2 + 24) / 2,
          20,
          cx - (rx + 12),
          cy + openH * 0.65,
          rx * 2 + 24,
          40
        );
        tCtx.restore();

        // Warm natural inner mouth cavity
        tCtx.save();
        tCtx.translate(cx, cy + openH * 0.14);
        tCtx.rotate(0.06);
        tCtx.beginPath();
        tCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        const mGrad = tCtx.createLinearGradient(0, -ry, 0, ry);
        mGrad.addColorStop(0, "#3b1316");
        mGrad.addColorStop(0.55, "#23090c");
        mGrad.addColorStop(1, "#5c2026");
        tCtx.fillStyle = mGrad;
        tCtx.fill();

        // Subtle ivory upper teeth gleam when speaking
        tCtx.beginPath();
        tCtx.ellipse(0, -ry * 0.58, rx * 0.72, Math.max(1.8, ry * 0.36), 0, 0, Math.PI);
        tCtx.fillStyle = "rgba(250,242,235,0.88)";
        tCtx.fill();

        // Soft warm inner tongue hint on wide vowels
        if (mouthOpen > 0.32) {
          tCtx.beginPath();
          tCtx.ellipse(0, ry * 0.58, rx * 0.54, ry * 0.36, 0, Math.PI, Math.PI * 2);
          tCtx.fillStyle = "rgba(168,78,82,0.58)";
          tCtx.fill();
        }
        tCtx.restore();

        // Soft natural bottom lip highlight edge
        tCtx.save();
        tCtx.translate(cx, cy + openH * 0.68);
        tCtx.rotate(0.06);
        tCtx.strokeStyle = "rgba(196,120,112,0.72)";
        tCtx.lineWidth = 3;
        tCtx.beginPath();
        tCtx.arc(0, 0, rx * 0.85, 0.18, Math.PI - 0.18);
        tCtx.stroke();
        tCtx.restore();
      }

      // 2. Natural Eye Blinking over both real eyes (252,202) and (346,210)
      if (blinkAmt > 0.06) {
        const drawLid = (ex: number, ey: number, col: string) => {
          const rx = 26;
          const ry = 13.5 * blinkAmt;
          tCtx.save();
          tCtx.translate(ex, ey);
          tCtx.rotate(0.08);
          tCtx.beginPath();
          tCtx.ellipse(0, -13.5 + ry, rx, Math.max(2, ry + 1.5), 0, 0, Math.PI * 2);
          tCtx.fillStyle = col;
          tCtx.fill();

          // Soft dark eyelash line moving downward during blink
          tCtx.strokeStyle = `rgba(38,24,20,${0.78 * blinkAmt})`;
          tCtx.lineWidth = 2.6;
          tCtx.beginPath();
          tCtx.moveTo(-rx * 0.86, -10 + ry * 1.45);
          tCtx.quadraticCurveTo(0, -7 + ry * 1.85, rx * 0.86, -10 + ry * 1.45);
          tCtx.stroke();
          tCtx.restore();
        };
        drawLid(252, 202, eyelidSkinL);
        drawLid(346, 210, eyelidSkinR);
      }

      teacherTex.needsUpdate = true;
    };

    const imgLoader = new Image();
    imgLoader.crossOrigin = "anonymous";
    imgLoader.onload = () => {
      if (disposed) return;
      teacherImg = imgLoader;
      const aspect = imgLoader.width / Math.max(1, imgLoader.height);
      teacherMesh.scale.x = aspect / teacherDefaultAspect;
      tCtx.clearRect(0, 0, tCanvas.width, tCanvas.height);
      tCtx.drawImage(imgLoader, 0, 0, tCanvas.width, tCanvas.height);
      eyelidSkinL = sampleRgb(248, 178, "rgb(192,146,118)");
      eyelidSkinR = sampleRgb(344, 186, "rgb(186,140,114)");
      teacherTex.needsUpdate = true;
      teacherMesh.visible = true;
      faceDirty = true;
    };
    imgLoader.onerror = (err) => {
      console.error("Failed to load teacher photo cutout:", err);
    };
    imgLoader.src = "/assets/teacher-cutout.png";

    // Clicking the teacher plays her warm greeting!
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const cb = onTapRobotRef.current;
      if (!cb) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(robotRoot.children, true);
      if (hits.length > 0) {
        cb();
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    // Reset manual orbit flag whenever cameraPreset or scene step changes
    let lastPreset = stateRef.current.cameraPreset;
    let lastStepKey = stateRef.current.stepKey;

    if (!_isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let teacherLeanZ = 0, teacherTurnY = 0;
    let teacherPosX = -1.35, teacherPosZ = 0.38;
    let walkPhase = 0;
    let nextBlinkAt = 2.6;
    let blinkTimer = -1;
    let prevMouthDrawn = -1;
    let prevBlinkDrawn = -1;
    let lastFaceDrawTime = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const animate = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const {
        gesture: curGesture,
        isSpeaking: speaking,
        isListening: listening,
        isThinking: thinking,
        isAutoTeaching: autoPlay,
        stepKey: curStepKey,
        diagramId,
        hasMathOrDiagram,
        subjectId: curSubject,
        cameraPreset: preset,
        theme: curTheme,
      } = stateRef.current;

      const prog = Math.min(1, Math.max(0, activeProgressRef.current));
      const isVideoPlaying = autoPlay || speaking;

      // Sync 3D Classroom mood cleanly between White (Light) and Black (Dark) modes!
      const isDark = curTheme === "dark";
      const bgTarget = isDark ? 0x0b1018 : 0xdde9f7;
      (scene.background as THREE.Color).setHex(bgTarget);
      if (scene.fog instanceof THREE.Fog) scene.fog.color.setHex(bgTarget);
      backWallMat.color.setHex(isDark ? 0x161f2e : 0xf0f5fb);
      sideWallMat.color.setHex(isDark ? 0x111827 : 0xe6eff9);
      windowGlassMat.color.setHex(isDark ? 0x10203a : 0xdff3ff);
      rugMat.color.setHex(isDark ? 0x1e293b : 0xcbe0f7);
      hemiLight.intensity = isDark ? 0.55 : 1.05;
      sunKey.intensity = isDark ? 1.15 : 2.0;
      sunKey.color.setHex(isDark ? 0xdbeafe : 0xfff4d9);
      fillRim.intensity = isDark ? 0.95 : 0.78;
      renderer.toneMappingExposure = isDark ? 0.96 : 1.06;

      // Match teacher brightness gently to White/Black classroom lighting
      const brightness = isDark ? 0.92 : 1.0;
      teacherMat.color.setRGB(brightness, brightness, brightness);

      if (preset !== lastPreset || curStepKey !== lastStepKey) {
        if (preset !== lastPreset || preset === "auto") {
          manualOrbitActive = false;
        }
        lastPreset = preset;
        lastStepKey = curStepKey;
      }

      // Line-by-line chalk reveal on the 3D blackboard while class plays like a video
      const bd = boardDataRef.current;
      const totalItems = countBoardRevealItems({
        lines: bd.customBoard ? bd.customBoard.lines : bd.step?.boardLines ?? [],
        mathProblem: bd.customBoard ? undefined : bd.step?.mathBreakdown?.problem,
        mathSteps: bd.customBoard ? undefined : bd.step?.mathBreakdown?.steps,
        mathAnswer: bd.customBoard ? undefined : bd.step?.mathBreakdown?.answer,
        example: bd.customBoard?.example,
      });

      let targetReveal = Number.POSITIVE_INFINITY;
      let targetHi = -1;
      if (isVideoPlaying && totalItems > 0 && prog < 0.96) {
        const revealFrac = Math.min(1, Math.max(0.08, prog / 0.86));
        targetReveal = Math.max(1, Math.min(totalItems, Math.ceil(revealFrac * totalItems)));
        targetHi = targetReveal - 1;
      }

      const lastR = lastBoardRevealRef.current;
      if (
        lastR.key !== curStepKey ||
        lastR.reveal !== targetReveal ||
        lastR.hi !== targetHi
      ) {
        lastBoardRevealRef.current = { key: curStepKey, reveal: targetReveal, hi: targetHi };
        redrawBoard(targetReveal, targetHi);
      }

      // Smooth aspect-aware camera director (fits full teacher + board on phones AND desktop!)
      const narrowScale = camera.aspect < 1.1 ? Math.min(1.65, 1.25 / Math.max(0.68, camera.aspect)) : 1.0;
      let autoBoardShotActive = false;
      if (!manualOrbitActive) {
        let camLerpSpeed = 3.8;
        if (preset === "auto") {
          if (isVideoPlaying) {
            if (prog < 0.2) {
              // Shot 1: Warm teacher intro medium close-up showing moving lips & blinking eyes clearly!
              _camGoalPos.set(teacherPosX + 0.14, 1.98, teacherPosZ + 3.05 * narrowScale);
              _camGoalTarget.set(teacherPosX + 0.02, 1.88, teacherPosZ);
              camLerpSpeed = 2.6;
            } else if (prog < 0.78) {
              // Shot 2: Smooth focus on teacher + blackboard chalk writing (closer for math/diagrams!)
              autoBoardShotActive = true;
              if (hasMathOrDiagram) {
                _camGoalPos.set(0.92, 2.3, 4.75 * narrowScale);
                _camGoalTarget.set(1.05, 2.28, -1.85);
              } else {
                _camGoalPos.set(0.28, 2.04, 5.85 * narrowScale);
                _camGoalTarget.set(0.42, 1.92, -1.2);
              }
              camLerpSpeed = 1.9;
            } else {
              // Shot 3: Wide classroom pull-back showing teacher + full board + 3D model
              _camGoalPos.set(0.28, 2.02, 7.95 * narrowScale);
              _camGoalTarget.set(0.2, 1.56, -0.5);
              camLerpSpeed = 1.85;
            }
          } else {
            // Subtle living breathing pan when idle in Auto video mode
            _camGoalPos.set(0.28 + Math.sin(elapsed * 0.24) * 0.14, 2.02 + Math.sin(elapsed * 0.18) * 0.04, 7.95 * narrowScale);
            _camGoalTarget.set(0.2, 1.56, -0.5);
            camLerpSpeed = 2.2;
          }
        } else if (preset === "teacher") {
          _camGoalPos.set(teacherPosX + 0.16, 1.84, teacherPosZ + 3.25 * narrowScale);
          _camGoalTarget.set(teacherPosX, 1.72, teacherPosZ);
        } else if (preset === "board") {
          _camGoalPos.set(1.28, 2.38, 4.05 * narrowScale);
          _camGoalTarget.set(1.32, 2.35, -2.02);
        } else {
          _camGoalPos.set(0.28, 2.02, 7.95 * narrowScale);
          _camGoalTarget.set(0.2, 1.56, -0.5);
        }
        camera.position.lerp(_camGoalPos, 1 - Math.exp(-camLerpSpeed * dt));
        controls.target.lerp(_camGoalTarget, 1 - Math.exp(-camLerpSpeed * 1.1 * dt));
      }
      controls.update();

      // Rotate decorative globe & floating 3D props
      globePivot.rotation.y += dt * 0.45;
      propStage.position.y = 1.45 + Math.sin(elapsed * 1.9) * 0.08;

      const showSolar = diagramId === "solar_system" || (curSubject === "science" && diagramId !== "water_cycle" && diagramId !== "plant_parts");
      const showWater = diagramId === "water_cycle";
      const showPlant = diagramId === "plant_parts";
      solarGroup.visible = showSolar;
      waterGroup.visible = showWater;
      plantGroup.visible = showPlant;
      mathGeoGroup.visible = !showSolar && !showWater && !showPlant;

      if (showSolar) {
        planetMeshes.forEach((p) => {
          p.angle += dt * p.speed;
          p.mesh.position.set(Math.cos(p.angle) * p.r, 0, Math.sin(p.angle) * p.r);
        });
      }
      if (showWater) {
        waterGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.25;
        rainDrops.forEach((drop, idx) => {
          drop.position.y -= dt * 0.72;
          if (drop.position.y < -0.28) drop.position.y = 0.34 - (idx % 2) * 0.06;
        });
      }
      if (showPlant) {
        plantGroup.rotation.y += dt * 0.55;
      }
      if (mathGeoGroup.visible) {
        mathGeoGroup.rotation.y += dt * 0.5;
        gCube.rotation.x += dt * 0.7;
        gTorus.rotation.x += dt * 0.85;
      }

      // === LIFELIKE 3D ANIMATED TEACHER: WALKING, LIP-SYNC, EYE BLINK, HEAD NOD, LEG STRIDE & POINTER ===
      const mouthLevel = mouthLevelRef.current;

      // 1. Live classroom walking path (she actively moves across the stage during lessons!)
      let targetX = -1.32 + Math.sin(elapsed * 0.42) * 0.14;
      let targetZ = 0.34 + Math.cos(elapsed * 0.31) * 0.06;
      if (isVideoPlaying) {
        if (prog < 0.2) {
          // Walks forward center-left to welcome students
          targetX = -1.14 + Math.sin(prog * 14) * 0.06;
          targetZ = 0.62;
        } else if (prog < 0.76) {
          // Walks right beside the blackboard while explaining each line
          targetX = -0.78 + Math.sin(prog * 9) * 0.1;
          targetZ = -0.22;
        } else {
          // Walks back out to showcase the complete classroom & 3D model
          targetX = -1.42;
          targetZ = 0.34;
        }
      } else if (listening) {
        targetX = -1.12;
        targetZ = 0.56;
      }

      const prevX = teacherPosX;
      const prevZ = teacherPosZ;
      teacherPosX = THREE.MathUtils.damp(teacherPosX, targetX, isVideoPlaying ? 2.4 : 1.4, dt);
      teacherPosZ = THREE.MathUtils.damp(teacherPosZ, targetZ, isVideoPlaying ? 2.4 : 1.4, dt);
      robotRoot.position.set(teacherPosX, 0, teacherPosZ);

      const moveDist = Math.hypot(teacherPosX - prevX, teacherPosZ - prevZ);
      const walkSpeed = Math.min(1, moveDist / Math.max(0.001, dt) * 1.15);
      walkPhase += dt * (2.6 + walkSpeed * 7.2);

      // 2. Natural blinking schedule (every 2.6s - 4.8s)
      let blinkAmt = 0;
      if (elapsed >= nextBlinkAt && blinkTimer < 0) {
        blinkTimer = 0;
      }
      if (blinkTimer >= 0) {
        blinkTimer += dt;
        const blinkDur = 0.17;
        if (blinkTimer <= blinkDur) {
          blinkAmt = Math.sin((blinkTimer / blinkDur) * Math.PI);
        } else {
          blinkTimer = -1;
          nextBlinkAt = elapsed + 2.6 + Math.random() * 2.2;
        }
      }

      // 3. Smooth dynamic lip-sync canvas redraw (throttled cleanly for crisp 60fps!)
      const targetMouth = speaking ? Math.min(1, mouthLevel * 1.25) : 0;
      const mouthChanged = Math.abs(targetMouth - prevMouthDrawn) > 0.045;
      const blinkChanged = Math.abs(blinkAmt - prevBlinkDrawn) > 0.06;
      if (teacherImg && (faceDirty || ((mouthChanged || blinkChanged) && elapsed - lastFaceDrawTime > 0.032))) {
        renderTeacherFace(targetMouth, blinkAmt, elapsed);
        prevMouthDrawn = targetMouth;
        prevBlinkDrawn = blinkAmt;
        lastFaceDrawTime = elapsed;
        faceDirty = false;
      }

      // 4. REAL 3D sculpted vertex animation (curved 3D volume + head nod + breathing + leg stride!)
      const stride = walkSpeed * 0.095;
      const talkNod = speaking ? Math.sin(elapsed * 9.5) * mouthLevel * 0.042 : 0;
      const headSway = speaking ? Math.sin(elapsed * 2.8) * 0.025 : Math.sin(elapsed * 0.9) * 0.012;
      const chestBreath = Math.sin(elapsed * 2.2) * 0.022 + (speaking ? mouthLevel * 0.026 : 0);

      for (let i = 0; i < posAttr.count; i++) {
        const idx = i * 3;
        const bx = basePositions[idx];
        const by = basePositions[idx + 1];
        const bz = basePositions[idx + 2];

        const hNorm = Math.min(1, Math.max(0, by / teacherHeight)); // 0=shoes, 1=top of hair
        const wNorm = Math.min(1, Math.abs(bx) / 0.42);
        // Sculpted gentle 3D rounded contour across torso & face so orbiting looks 3D!
        const round3D = Math.cos(wNorm * Math.PI * 0.46) * (0.045 + Math.sin(hNorm * Math.PI) * 0.075);

        let dx = 0;
        let dy = 0;
        let dz = bz + round3D;

        if (hNorm > 0.78) {
          // Head region: expressive talking nod & tilt
          const hf = (hNorm - 0.78) / 0.22;
          dy += talkNod * hf * 0.35;
          dz += talkNod * hf * 0.85;
          dx += headSway * hf;
        } else if (hNorm > 0.45) {
          // Torso & shoulders: natural breathing & speaking emphasis
          const tf = Math.sin(((hNorm - 0.45) / 0.33) * Math.PI);
          dz += chestBreath * tf;
          dx += Math.sin(elapsed * 2.1) * 0.012 * tf * (speaking ? 1.5 : 0.6);
        } else {
          // Legs & feet: alternating left/right walking stride when crossing classroom!
          const lf = (0.45 - hNorm) / 0.45;
          const sideSign = bx < 0 ? 1 : -1;
          const stepCycle = Math.sin(walkPhase) * sideSign;
          dz += stepCycle * stride * lf;
          dy += Math.max(0, -stepCycle) * stride * 0.42 * lf;
        }

        posAttr.setXYZ(i, bx + dx, by + dy, dz);
      }
      posAttr.needsUpdate = true;

      // 5. Overall body bounce, walking tilt, gentle camera-aware turn & gesture lean
      const walkBob = walkSpeed * Math.abs(Math.sin(walkPhase)) * 0.045;
      const speakBounce = speaking ? mouthLevel * 0.018 : 0;
      const breath = 1 + Math.sin(elapsed * 2.0) * 0.008;
      teacherPivot.scale.set(1, breath, 1);

      let tLean = Math.sin(walkPhase) * 0.032 * walkSpeed + Math.sin(elapsed * 0.9) * 0.012;
      const camYaw = Math.atan2(camera.position.x - teacherPosX, camera.position.z - teacherPosZ);
      let tTurn = THREE.MathUtils.clamp(camYaw * 0.55, -0.34, 0.34);
      if (autoBoardShotActive) tTurn = Math.min(0.42, tTurn + 0.18);

      if (curGesture === "point_board" || curGesture === "writing") {
        tLean = -0.05 + Math.sin(elapsed * 2.6) * 0.01;
        tTurn = 0.32;
        teacherPivot.position.y = walkBob;
      } else if (curGesture === "wave" || curGesture === "celebrate") {
        tLean = Math.sin(elapsed * 4.4) * 0.036;
        teacherPivot.position.y = walkBob + (curGesture === "celebrate" ? Math.abs(Math.sin(elapsed * 5.2)) * 0.05 : 0);
      } else if (curGesture === "listen" || listening) {
        tLean = 0.028;
        teacherPivot.position.y = walkBob;
      } else if (curGesture === "think" || thinking) {
        tLean = 0.022;
        teacherPivot.position.y = walkBob;
      } else {
        teacherPivot.position.y = walkBob + speakBounce * 0.5;
      }

      teacherLeanZ = THREE.MathUtils.damp(teacherLeanZ, tLean, 6.5, dt);
      teacherTurnY = THREE.MathUtils.damp(teacherTurnY, tTurn, 5.5, dt);
      teacherPivot.rotation.z = teacherLeanZ;
      teacherPivot.rotation.y = teacherTurnY;

      // 6. Animate 3D wooden teaching pointer guiding eyes along active chalk lines!
      const showPointer = (autoBoardShotActive || curGesture === "point_board" || curGesture === "writing") && isVideoPlaying;
      pointerGroup.visible = showPointer;
      if (showPointer) {
        const lineSwingY = Math.sin(elapsed * 2.2) * 0.12 + (1 - Math.min(1, prog / 0.86)) * 0.25;
        pointerGroup.rotation.z = THREE.MathUtils.damp(pointerGroup.rotation.z, 0.24 + lineSwingY, 6, dt);
        pointerGroup.rotation.y = THREE.MathUtils.damp(pointerGroup.rotation.y, 0.42 + Math.sin(elapsed * 1.4) * 0.1, 6, dt);
      }

      // Subtle status aura ring on classroom rug beneath shoes (moves with her as she walks!)
      if (listening) {
        statusRingMat.color.setHex(0x14b8a6);
        statusRingMat.opacity = 0.35 + Math.sin(elapsed * 6) * 0.18;
        statusRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.06);
      } else if (thinking) {
        statusRingMat.color.setHex(0xf59e0b);
        statusRingMat.opacity = 0.3 + Math.sin(elapsed * 5) * 0.15;
        statusRing.scale.setScalar(1 + Math.sin(elapsed * 5) * 0.04);
      } else if (speaking) {
        statusRingMat.color.setHex(0x38bdf8);
        statusRingMat.opacity = 0.18 + mouthLevel * 0.42;
        statusRing.scale.setScalar(1 + mouthLevel * 0.16);
      } else {
        statusRingMat.opacity = THREE.MathUtils.damp(statusRingMat.opacity, 0, 5, dt);
      }

      renderer.render(scene, camera);

      if (_isSoftwareGl) {
        afterDraw(animate);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      floorTex.dispose();
      boardTex.dispose();
      teacherTex.dispose();
      envTex.dispose();
      [blockA, blockB, blockC, shadowDisc].forEach((mesh) => {
        const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
        mat.map?.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mouthLevelRef]);

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] lg:h-[510px] rounded-2xl overflow-hidden border border-[#CFD9E6] dark:border-slate-700 bg-[#DDE9F7] dark:bg-[#0B1018] shadow-sm transition-colors">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#DDE9F7] dark:bg-[#0B1018] text-sm font-medium text-[#1E3A8A] dark:text-sky-300">
          Refreshing 3D Classroom…
        </div>
      )}
    </div>
  );
};
