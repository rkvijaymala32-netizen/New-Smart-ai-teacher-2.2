import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AppLanguage, BoardLine, LessonStep, RobotGesture, SubjectId } from "../types";

export type ClassroomCameraPreset = "wide" | "teacher" | "board";

interface ClassroomScene3DProps {
  gesture: RobotGesture;
  isSpeaking: boolean;
  isListening: boolean;
  isThinking: boolean;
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

  ctx.strokeStyle = "rgba(253,224,71,0.35)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(44, 134);
  ctx.lineTo(w - 44, 134);
  ctx.stroke();

  let curY = 186;
  const maxLines = opts.mathProblem ? 2 : 6;
  for (let i = 0; i < Math.min(opts.lines.length, maxLines); i++) {
    const ln = opts.lines[i];
    ctx.fillStyle = toneHex(ln.tone);
    const fontSize = ln.large ? 38 : 28;
    ctx.font = `${ln.large ? 700 : 500} ${fontSize}px ${
      ln.large ? "'IBM Plex Mono', 'Noto Sans Devanagari', sans-serif" : "'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif"
    }`;
    curY = wrapCanvasText(ctx, ln.text, 48, curY, w - 96, fontSize * 1.38, 2);
    curY += 8;
  }

  if (opts.mathProblem) {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(42, curY - 12, w - 84, h - curY - 30);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(42, curY - 12, w - 84, h - curY - 30);

    ctx.fillStyle = "#FDE047";
    ctx.font = "700 42px 'IBM Plex Mono', monospace";
    ctx.fillText(opts.mathProblem, 64, curY + 38);

    let sy = curY + 84;
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "500 25px 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif";
    (opts.mathSteps ?? []).slice(0, 4).forEach((s, idx) => {
      sy = wrapCanvasText(ctx, `${idx + 1}. ${s}`, 64, sy, w - 128, 34, 1);
      sy += 6;
    });

    if (opts.mathAnswer) {
      ctx.fillStyle = "#86EFAC";
      ctx.font = "700 32px 'IBM Plex Mono', 'Noto Sans Devanagari', sans-serif";
      ctx.fillText(`Answer = ${opts.mathAnswer}`, 64, Math.min(h - 52, sy + 20));
    }
  } else if (opts.example) {
    ctx.fillStyle = "#86EFAC";
    ctx.font = "600 26px 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif";
    wrapCanvasText(ctx, opts.example, 48, Math.min(h - 62, curY + 14), w - 96, 36, 2);
  }
}

function drawRobotFace(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    mouthOpen: number;
    blink: number;
    eyeLookX: number;
    eyeLookY: number;
    gesture: RobotGesture;
    isListening: boolean;
    isThinking: boolean;
    time: number;
  }
) {
  const { mouthOpen, blink, eyeLookX, eyeLookY, gesture, isListening, isThinking, time } = opts;

  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.5, w * 0.62);
  grad.addColorStop(0, "#102848");
  grad.addColorStop(1, "#071122");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (isListening || isThinking) {
    const pulse = 0.28 + 0.1 * Math.sin(time * 6);
    ctx.strokeStyle = isListening ? `rgba(45, 212, 191, ${pulse + 0.25})` : `rgba(250, 204, 21, ${pulse + 0.25})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
  }

  const eyeColor = isListening ? "#2DD4BF" : isThinking ? "#FDE047" : "#67E8F9";
  const leftEyeX = w * 0.31 + eyeLookX * 18;
  const rightEyeX = w * 0.69 + eyeLookX * 18;
  const eyeY = h * 0.40 + eyeLookY * 10;

  // Warm rosy cheeks
  ctx.fillStyle = "rgba(251, 146, 173, 0.36)";
  ctx.beginPath();
  ctx.ellipse(w * 0.18 + eyeLookX * 6, h * 0.58, 30, 16, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.82 + eyeLookX * 6, h * 0.58, 30, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = eyeColor;
  ctx.fillStyle = eyeColor;
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 16;
  ctx.lineCap = "round";

  const drawEye = (cx: number, cy: number, side: number) => {
    if (gesture === "celebrate") {
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy + 12, 34, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      return;
    }

    const scaleY = Math.max(0.08, 1 - blink);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 35, 42 * scaleY, 0, 0, Math.PI * 2);
    ctx.fill();

    if (scaleY > 0.38) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx - 10 + eyeLookX * 4, cy - 13 * scaleY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 12, cy + 10 * scaleY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = eyeColor;
      ctx.shadowBlur = 16;
    }

    ctx.lineWidth = 8;
    const browLift = gesture === "explain" || gesture === "wave" ? -9 : isThinking && side > 0 ? -13 : 0;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy - 58 + browLift);
    ctx.quadraticCurveTo(cx, cy - 68 + browLift, cx + 26, cy - 58 + browLift);
    ctx.stroke();
  };

  drawEye(leftEyeX, eyeY, -1);
  drawEye(rightEyeX, eyeY, 1);
  ctx.restore();

  // Lip-sync mouth synced to Web Audio waveform amplitude
  const mouthCX = w * 0.5 + eyeLookX * 10;
  const mouthCY = h * 0.72;
  const clamped = Math.min(1, Math.max(0, mouthOpen));

  ctx.save();
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = eyeColor;
  ctx.fillStyle = eyeColor;
  ctx.lineCap = "round";

  if (clamped < 0.08) {
    ctx.lineWidth = 10;
    ctx.beginPath();
    if (isThinking) {
      ctx.moveTo(mouthCX - 28, mouthCY + 4);
      ctx.quadraticCurveTo(mouthCX, mouthCY - 4, mouthCX + 28, mouthCY + 6);
    } else {
      ctx.arc(mouthCX, mouthCY - 22, 46, Math.PI * 0.24, Math.PI * 0.76);
    }
    ctx.stroke();
  } else {
    const mw = 34 + Math.sin(time * 24) * 8 + clamped * 30;
    const mh = 12 + clamped * 38;
    ctx.beginPath();
    ctx.roundRect(mouthCX - mw / 2, mouthCY - mh / 2, mw, mh, Math.min(mh / 2, 22));
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#081427";
    const iw = mw * 0.76;
    const ih = mh * 0.68;
    if (ih > 6) {
      ctx.beginPath();
      ctx.roundRect(mouthCX - iw / 2, mouthCY - ih / 2, iw, ih, Math.min(ih / 2, 16));
      ctx.fill();
      ctx.fillStyle = "#FDA4AF";
      ctx.beginPath();
      ctx.ellipse(mouthCX, mouthCY + ih * 0.22, iw * 0.34, ih * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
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

  const stateRef = useRef({
    gesture,
    isSpeaking,
    isListening,
    isThinking,
    subjectId,
    diagramId: step?.diagramId,
    cameraPreset,
    theme,
  });
  stateRef.current = {
    gesture,
    isSpeaking,
    isListening,
    isThinking,
    subjectId,
    diagramId: step?.diagramId,
    cameraPreset,
    theme,
  };

  const onTapRobotRef = useRef(onTapRobot);
  onTapRobotRef.current = onTapRobot;

  // Board canvas ref so updating lesson text redraws the 3D blackboard immediately!
  const boardDrawRef = useRef<(() => void) | null>(null);
  const boardDataRef = useRef({
    language,
    lessonTitle,
    step,
    customBoard,
  });
  boardDataRef.current = { language, lessonTitle, step, customBoard };

  useEffect(() => {
    boardDrawRef.current?.();
  }, [language, lessonTitle, step, customBoard]);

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

    const redrawBoard = () => {
      const { language: l, lessonTitle: lt, step: s, customBoard: cb } = boardDataRef.current;
      if (cb) {
        drawBlackboardTexture(boardCtx, boardCanvas.width, boardCanvas.height, {
          title: cb.title,
          subtitle: l === "hi" ? "रोबोगुरु का उत्तर बोर्ड" : "RoboGuru Answer Board",
          lines: cb.lines,
          example: cb.example,
        });
      } else if (s) {
        drawBlackboardTexture(boardCtx, boardCanvas.width, boardCanvas.height, {
          title: l === "hi" ? s.titleHi : s.titleEn,
          subtitle: lt,
          lines: s.boardLines,
          mathProblem: s.mathBreakdown?.problem,
          mathSteps: s.mathBreakdown?.steps,
          mathAnswer: s.mathBreakdown?.answer,
        });
      } else {
        drawBlackboardTexture(boardCtx, boardCanvas.width, boardCanvas.height, {
          title: lt,
          subtitle: "Smart Kids AI School",
          lines: [{ text: l === "hi" ? "नमस्ते! आज क्या सीखें?" : "Hello! Ready to learn?", tone: "yellow", large: true }],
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

    // === 5. FULL-BODY HUMANOID 3D AI ROBOT TEACHER (ROBOGURU) ===
    const whiteCeramic = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb,
      roughness: 0.2,
      metalness: 0.12,
      clearcoat: 0.95,
      clearcoatRoughness: 0.14,
    });
    const silverShell = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.3,
      metalness: 0.78,
    });
    const navyTrim = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.34, metalness: 0.45 });
    const tealAccent = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.26, metalness: 0.55 });
    const brushedMetal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.86 });
    const darkJoint = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.52, metalness: 0.55 });
    const antennaBulbMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    });

    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = 512;
    faceCanvas.height = 320;
    const faceCtx = faceCanvas.getContext("2d")!;
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    faceTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const visorMat = new THREE.MeshPhysicalMaterial({
      map: faceTex,
      emissive: 0xffffff,
      emissiveMap: faceTex,
      emissiveIntensity: 0.82,
      roughness: 0.08,
      clearcoat: 1.0,
    });

    const robotRoot = new THREE.Group();
    robotRoot.position.set(-1.32, 0, 0.38);
    robotRoot.rotation.y = 0.2; // Faces student warmly alongside the blackboard
    scene.add(robotRoot);

    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.3),
      new THREE.MeshBasicMaterial({ map: createShadowDiscTexture(), transparent: true, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.032;
    robotRoot.add(shadowDisc);

    // Humanoid Articulated Legs & Grounded Robotic Shoes
    function buildLeg(side: -1 | 1) {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.185, 0.96, 0);
      robotRoot.add(hipPivot);

      const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 14), darkJoint);
      hipPivot.add(hipBall);

      // Sculpted Thigh
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.29, 10, 18), whiteCeramic);
      thigh.position.set(0, -0.22, 0);
      thigh.scale.set(1.0, 1.0, 1.06);
      thigh.castShadow = true;
      hipPivot.add(thigh);

      const thighStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.097, 0.092, 0.04, 18), tealAccent);
      thighStripe.position.set(0, -0.28, 0);
      hipPivot.add(thighStripe);

      // Knee Joint
      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.45, 0);
      hipPivot.add(kneePivot);

      const kneeBall = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.15, 18), darkJoint);
      kneeBall.rotation.z = Math.PI / 2;
      kneePivot.add(kneeBall);

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), silverShell);
      kneeCap.position.set(0, 0, 0.055);
      kneeCap.scale.set(1, 1.15, 0.65);
      kneePivot.add(kneeCap);

      // Shin / Calf
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.28, 10, 18), whiteCeramic);
      shin.position.set(0, -0.21, -0.005);
      shin.castShadow = true;
      kneePivot.add(shin);

      // Ankle Joint
      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.08, 16), darkJoint);
      ankle.position.set(0, -0.41, 0);
      kneePivot.add(ankle);

      // Grounded Futuristic Robotic Sneaker/Foot (flat on y=0!)
      const footSole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.31), navyTrim);
      footSole.position.set(0, -0.485, 0.065);
      footSole.castShadow = true;
      footSole.receiveShadow = true;
      kneePivot.add(footSole);

      const footUpper = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.075, 0.24), whiteCeramic);
      footUpper.position.set(0, -0.435, 0.05);
      footUpper.castShadow = true;
      kneePivot.add(footUpper);

      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), tealAccent);
      toeCap.position.set(0, -0.445, 0.165);
      toeCap.scale.set(0.96, 0.62, 0.9);
      kneePivot.add(toeCap);

      return { hipPivot, kneePivot };
    }

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    // Pelvis / Hip block connecting legs cleanly to torso
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.28), darkJoint);
    pelvis.position.set(0, 0.97, 0);
    pelvis.castShadow = true;
    robotRoot.add(pelvis);

    const beltPlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.065, 0.31), silverShell);
    beltPlate.position.set(0, 1.03, 0);
    robotRoot.add(beltPlate);

    // Upper Humanoid Body Group (gentle natural breathing above waist!)
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 1.06;
    robotRoot.add(bodyGroup);

    // Tapered Humanoid Abdomen / Waist
    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.22, 24), darkJoint);
    abdomen.position.y = 0.11;
    abdomen.scale.set(1.12, 1, 0.8);
    abdomen.castShadow = true;
    bodyGroup.add(abdomen);

    const absRib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.27), silverShell);
    absRib.position.set(0, 0.12, 0.01);
    bodyGroup.add(absRib);

    // Sculpted Athletic Humanoid Chest / Ribcage
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.25, 0.48, 28), whiteCeramic);
    chest.position.y = 0.44;
    chest.scale.set(1.18, 1, 0.78);
    chest.castShadow = true;
    bodyGroup.add(chest);

    const chestPlateFront = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.1), whiteCeramic);
    chestPlateFront.position.set(0, 0.49, 0.22);
    chestPlateFront.castShadow = true;
    bodyGroup.add(chestPlateFront);

    // Subtle Humanoid Collarbone / Shoulder Yoke
    const shoulderYoke = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.13, 0.28), silverShell);
    shoulderYoke.position.set(0, 0.65, 0);
    shoulderYoke.castShadow = true;
    bodyGroup.add(shoulderYoke);

    // Friendly Chest AI Core Display (glows subtly in sync with speaking!)
    const coreFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 24), navyTrim);
    coreFrame.rotation.x = Math.PI / 2;
    coreFrame.position.set(0, 0.49, 0.275);
    bodyGroup.add(coreFrame);

    const chestCoreGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, 0.036, 24),
      antennaBulbMat
    );
    chestCoreGlow.rotation.x = Math.PI / 2;
    chestCoreGlow.position.set(0, 0.49, 0.278);
    bodyGroup.add(chestCoreGlow);

    // Humanoid Jacket Collar Trim
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.036, 12, 28), tealAccent);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.72;
    bodyGroup.add(collar);

    // Articulated Humanoid Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.1, 0.18, 20), darkJoint);
    neck.position.y = 0.8;
    bodyGroup.add(neck);

    const neckPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10), brushedMetal);
    neckPiston.position.set(-0.065, 0.8, 0.02);
    neckPiston.rotation.z = 0.12;
    bodyGroup.add(neckPiston);
    const neckPistonR = neckPiston.clone();
    neckPistonR.position.x = 0.065;
    neckPistonR.rotation.z = -0.12;
    bodyGroup.add(neckPistonR);

    // === SLEEK HUMANOID ROBOT HEAD ===
    const headGroup = new THREE.Group();
    headGroup.position.y = 1.14;
    bodyGroup.add(headGroup);

    // Sculpted humanoid cranium + jawline silhouette
    const headCranium = new THREE.Mesh(new THREE.SphereGeometry(0.29, 32, 26), whiteCeramic);
    headCranium.scale.set(0.95, 1.12, 1.0);
    headCranium.castShadow = true;
    headGroup.add(headCranium);

    const jawPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.16, 22), silverShell);
    jawPlate.position.set(0, -0.17, 0.06);
    jawPlate.scale.set(1.06, 1, 1.0);
    headGroup.add(jawPlate);

    // Smooth curved dark face visor showing eyes + eyebrows + lip-sync mouth
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.31, 0.14), navyTrim);
    visorFrame.position.set(0, -0.01, 0.21);
    headGroup.add(visorFrame);

    const visorScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.27), visorMat);
    visorScreen.position.set(0, -0.01, 0.285);
    headGroup.add(visorScreen);

    // Sleek robotic brow band (human-like futuristic helmet styling!)
    const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 10, 28, Math.PI), tealAccent);
    browBand.position.set(0, 0.13, 0.05);
    browBand.rotation.x = 0.3;
    headGroup.add(browBand);

    // Side Humanoid Ear Receivers (subtle sleek tech headphones look)
    const earGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.06, 20);
    const leftEar = new THREE.Mesh(earGeo, tealAccent);
    leftEar.rotation.z = Math.PI / 2;
    leftEar.position.set(-0.285, 0.01, 0);
    headGroup.add(leftEar);

    const rightEar = new THREE.Mesh(earGeo, tealAccent);
    rightEar.rotation.z = Math.PI / 2;
    rightEar.position.set(0.285, 0.01, 0);
    headGroup.add(rightEar);

    const earGlowRingL = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 8, 20), antennaBulbMat);
    earGlowRingL.rotation.y = Math.PI / 2;
    earGlowRingL.position.set(-0.318, 0.01, 0);
    headGroup.add(earGlowRingL);

    const earGlowRingR = earGlowRingL.clone();
    earGlowRingR.position.x = 0.318;
    headGroup.add(earGlowRingR);

    // === ARTICULATED HUMANOID ARMS WITH 5-FINGERED ROBOTIC HANDS ===
    function buildArm(side: -1 | 1) {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(side * 0.45, 0.62, 0);
      bodyGroup.add(shoulderPivot);

      const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 16), darkJoint);
      shoulderPivot.add(shoulderJoint);

      const shoulderArmor = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), tealAccent);
      shoulderArmor.scale.set(0.95, 0.8, 1.05);
      shoulderArmor.position.set(side * 0.025, 0.03, 0);
      shoulderPivot.add(shoulderArmor);

      // Upper Arm
      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.25, 10, 16), whiteCeramic);
      upperArm.position.set(0, -0.2, 0);
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      // Elbow Pivot
      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -0.39, 0);
      shoulderPivot.add(elbowPivot);

      elbowPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), darkJoint));

      // Forearm
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 10, 16), whiteCeramic);
      forearm.position.set(0, -0.18, 0);
      forearm.castShadow = true;
      elbowPivot.add(forearm);

      const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.04, 14), silverShell);
      wristCuff.position.set(0, -0.31, 0);
      elbowPivot.add(wristCuff);

      // Human-like 5-Fingered Robotic Hand!
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.1, 0.038), navyTrim);
      palm.position.set(0, -0.37, 0.01);
      palm.castShadow = true;
      elbowPivot.add(palm);

      // 4 articulated fingers + opposable thumb
      for (let f = 0; f < 4; f++) {
        const fx = -0.033 + f * 0.022;
        const fingerLen = f === 1 || f === 2 ? 0.085 : f === 0 ? 0.072 : 0.064;
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, fingerLen, 5, 8), silverShell);
        finger.position.set(fx, -0.445, 0.012);
        elbowPivot.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.058, 5, 8), tealAccent);
      thumb.position.set(side * -0.054, -0.39, 0.025);
      thumb.rotation.z = side * 0.55;
      elbowPivot.add(thumb);

      return { shoulderPivot, elbowPivot };
    }

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // Clicking RoboGuru greets!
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

    // Reset manual orbit flag whenever cameraPreset prop changes
    let lastPreset = stateRef.current.cameraPreset;

    if (!_isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let nextBlinkAt = 2.4;
    let blinkAmount = 0;

    let headYaw = 0, headPitch = 0, headRoll = 0, eyeLookX = 0, eyeLookY = 0;
    let lShX = 0, lShZ = 0.24, lElX = -0.35;
    let rShX = 0, rShZ = -0.24, rElX = -0.35;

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
        diagramId,
        subjectId: curSubject,
        cameraPreset: preset,
        theme: curTheme,
      } = stateRef.current;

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

      if (preset !== lastPreset) {
        manualOrbitActive = false;
        lastPreset = preset;
      }

      // Smooth video-style camera transitions (calibrated for tall humanoid teacher!)
      if (!manualOrbitActive) {
        if (preset === "teacher") {
          _camGoalPos.set(-0.92, 1.98, 3.05);
          _camGoalTarget.set(-1.32, 1.72, 0.38);
        } else if (preset === "board") {
          _camGoalPos.set(1.25, 2.38, 3.55);
          _camGoalTarget.set(1.32, 2.35, -2.02);
        } else {
          _camGoalPos.set(0.32, 2.15, 7.65);
          _camGoalTarget.set(0.24, 1.62, -0.5);
        }
        camera.position.lerp(_camGoalPos, 1 - Math.exp(-3.8 * dt));
        controls.target.lerp(_camGoalTarget, 1 - Math.exp(-4.2 * dt));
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

      // Humanoid subtle breathing & torso sway above solidly planted feet
      const mouthLevel = mouthLevelRef.current;
      bodyGroup.position.y = 1.06 + Math.sin(elapsed * 2.1) * 0.012;
      bodyGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.014;
      leftLeg.hipPivot.rotation.x = 0;
      rightLeg.hipPivot.rotation.x = 0;

      if (elapsed > nextBlinkAt) {
        const bp = (elapsed - nextBlinkAt) / 0.16;
        if (bp >= 1) {
          blinkAmount = 0;
          nextBlinkAt = elapsed + 2.3 + Math.random() * 3.0;
        } else {
          blinkAmount = Math.sin(bp * Math.PI);
        }
      } else {
        blinkAmount = 0;
      }

      let tHeadYaw = 0, tHeadPitch = speaking ? Math.sin(elapsed * 5.2) * 0.045 : 0;
      let tHeadRoll = Math.sin(elapsed * 1.1) * 0.02;
      let tEyeX = 0, tEyeY = 0;
      let tlShX = 0.06, tlShZ = 0.25, tlElX = -0.35;
      let trShX = 0.06, trShZ = -0.25, trElX = -0.35;

      if (curGesture === "wave") {
        trShX = -2.25;
        trShZ = -0.45 + Math.sin(elapsed * 8.5) * 0.28;
        trElX = -0.35;
        tHeadRoll = -0.1;
      } else if (curGesture === "point_board") {
        // Points cleanly toward the 3D wall Blackboard!
        trShX = -1.25;
        trShZ = -1.12 + Math.sin(elapsed * 3.0) * 0.05;
        trElX = -0.14;
        tHeadYaw = 0.34;
        tEyeX = 0.55;
      } else if (curGesture === "writing") {
        trShX = -1.22 + Math.sin(elapsed * 7.2) * 0.14;
        trShZ = -0.95 + Math.cos(elapsed * 4.5) * 0.16;
        trElX = -0.42 + Math.sin(elapsed * 7.2) * 0.14;
        tHeadYaw = 0.32;
        tEyeX = 0.52;
        tEyeY = 0.08;
      } else if (curGesture === "explain") {
        const beat = speaking ? 0.4 + mouthLevel * 0.65 : 0.35;
        trShX = -0.78 - Math.sin(elapsed * 4.8) * 0.22 * beat;
        trShZ = -0.44;
        trElX = -0.92 + Math.sin(elapsed * 4.8) * 0.24 * beat;
        tlShX = -0.68 - Math.cos(elapsed * 4.1) * 0.2 * beat;
        tlShZ = 0.42;
        tlElX = -0.85 + Math.cos(elapsed * 4.1) * 0.22 * beat;
        tHeadYaw = Math.sin(elapsed * 1.8) * 0.08;
      } else if (curGesture === "think" || thinking) {
        trShX = -1.52;
        trShZ = -0.2;
        trElX = -1.35;
        tHeadRoll = 0.15;
        tEyeX = -0.22;
        tEyeY = -0.32;
      } else if (curGesture === "celebrate") {
        trShX = -2.42 + Math.sin(elapsed * 7) * 0.16;
        trShZ = -0.32;
        trElX = -0.25;
        tlShX = -2.42 + Math.cos(elapsed * 7) * 0.16;
        tlShZ = 0.32;
        tlElX = -0.25;
        bodyGroup.position.y += Math.abs(Math.sin(elapsed * 6.5)) * 0.055;
      } else if (curGesture === "listen" || listening) {
        tHeadPitch = 0.09;
        tHeadRoll = -0.14;
        tlShX = -0.32;
        trShX = -0.32;
      }

      const k = 8.5;
      headYaw = THREE.MathUtils.damp(headYaw, tHeadYaw, k, dt);
      headPitch = THREE.MathUtils.damp(headPitch, tHeadPitch, k, dt);
      headRoll = THREE.MathUtils.damp(headRoll, tHeadRoll, k, dt);
      eyeLookX = THREE.MathUtils.damp(eyeLookX, tEyeX, k, dt);
      eyeLookY = THREE.MathUtils.damp(eyeLookY, tEyeY, k, dt);

      lShX = THREE.MathUtils.damp(lShX, tlShX, k, dt);
      lShZ = THREE.MathUtils.damp(lShZ, tlShZ, k, dt);
      lElX = THREE.MathUtils.damp(lElX, tlElX, k, dt);
      rShX = THREE.MathUtils.damp(rShX, trShX, k, dt);
      rShZ = THREE.MathUtils.damp(rShZ, trShZ, k, dt);
      rElX = THREE.MathUtils.damp(rElX, trElX, k, dt);

      headGroup.rotation.set(headPitch, headYaw, headRoll);
      leftArm.shoulderPivot.rotation.set(lShX, 0, lShZ);
      leftArm.elbowPivot.rotation.set(lElX, 0, 0);
      rightArm.shoulderPivot.rotation.set(rShX, 0, rShZ);
      rightArm.elbowPivot.rotation.set(rElX, 0, 0);

      if (listening) {
        antennaBulbMat.color.setHex(0x2dd4bf);
        antennaBulbMat.emissive.setHex(0x14b8a6);
        antennaBulbMat.emissiveIntensity = 1.45;
      } else if (thinking) {
        antennaBulbMat.color.setHex(0xfde047);
        antennaBulbMat.emissive.setHex(0xeab308);
        antennaBulbMat.emissiveIntensity = 1.35;
      } else if (speaking) {
        antennaBulbMat.color.setHex(0x38bdf8);
        antennaBulbMat.emissive.setHex(0x0ea5e9);
        antennaBulbMat.emissiveIntensity = 1.0 + mouthLevel * 1.1;
      } else {
        antennaBulbMat.color.setHex(0x38bdf8);
        antennaBulbMat.emissive.setHex(0x0284c7);
        antennaBulbMat.emissiveIntensity = 0.6;
      }

      drawRobotFace(faceCtx, faceCanvas.width, faceCanvas.height, {
        mouthOpen: speaking ? mouthLevel : 0,
        blink: blinkAmount,
        eyeLookX,
        eyeLookY,
        gesture: curGesture,
        isListening: listening,
        isThinking: thinking,
        time: elapsed,
      });
      faceTex.needsUpdate = true;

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
      faceTex.dispose();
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
