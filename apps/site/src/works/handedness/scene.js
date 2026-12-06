import * as THREE from "three";
import { OrbitControls } from "/vendor/three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "/vendor/three/examples/jsm/loaders/GLTFLoader.js";

const stage = document.querySelector(".stage");
const status = document.getElementById("figure-status");
const controlsRow = document.querySelector(".controls");
const up = new THREE.Vector3(0, 0, 1);
const vertical = new THREE.Vector3(0, 1, 0);
const target = new THREE.Vector3(0, 24, 14);
const initialOffset = new THREE.Vector3(198, 420, 238);
const frontOfLabel = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(-1, 0, 0), up, new THREE.Vector3(0, 1, 0),
);
const colors = { front: "#6de1b6", up: "#ffa992", inward: "#8cbaff" };

function label(text, color, size) {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 448;
  textureCanvas.height = 112;
  const brush = textureCanvas.getContext("2d");
  brush.font = "650 75px system-ui, sans-serif";
  brush.textAlign = "center";
  brush.textBaseline = "middle";
  brush.fillStyle = color;
  brush.fillText(text, textureCanvas.width / 2, textureCanvas.height / 2 + 3);
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const geometry = new THREE.PlaneGeometry(4 * size, size);
  const labels = new THREE.Group();
  const front = new THREE.Mesh(geometry, material);
  front.setRotationFromMatrix(frontOfLabel);
  labels.add(front);
  const back = front.clone();
  back.rotateY(Math.PI);
  labels.add(back);
  return labels;
}

function arrow(direction, length, color) {
  const tipLength = 10;
  const material = new THREE.MeshBasicMaterial({ color });
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, length - tipLength, 10), material,
  );
  shaft.position.y = (length - tipLength) / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(3.9, tipLength, 12), material);
  tip.position.y = length - tipLength / 2;
  const group = new THREE.Group();
  group.add(shaft, tip);
  group.quaternion.setFromUnitVectors(vertical, direction);
  return group;
}

function addHand(scene, outline, side, name) {
  const hand = new THREE.Group();
  hand.position.x = side * 104;
  const outlineMaterial = new THREE.LineBasicMaterial({ color: "#cfdfeb", transparent: true, opacity: 0.79 });
  outline.traverse(child => {
    if (child.isLine) child.material = outlineMaterial;
  });
  hand.add(outline);

  // The three axes share one origin within each comparison. The outline is
  // drawn around them and its finger mesh offsets do not set the axis vectors.
  const origin = new THREE.Vector3(0, 24, 0);
  const axes = [
    { direction: vertical, length: 87, color: colors.front, text: "前", gap: new THREE.Vector3(0, 1, -15) },
    { direction: up, length: 76, color: colors.up, text: "上", gap: new THREE.Vector3(-side * 13, 0, 4) },
    { direction: new THREE.Vector3(-side, 0, 0), length: 76, color: colors.inward, text: "内", gap: new THREE.Vector3(0, 0, -13) },
  ];
  const originMark = new THREE.Mesh(new THREE.SphereGeometry(2.8, 16, 12), new THREE.MeshBasicMaterial({ color: "#e7effa" }));
  originMark.position.copy(origin);
  hand.add(originMark);
  for (const { direction, length, color, text, gap } of axes) {
    const axis = arrow(direction, length, color);
    axis.position.copy(origin);
    const nameplate = label(text, color, 16);
    nameplate.position.copy(origin).addScaledVector(direction, length).add(gap);
    hand.add(axis, nameplate);
  }
  const title = label(name, "#e9f2ff", 32);
  title.position.set(0, 12, 107);
  hand.add(title);
  scene.add(hand);
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-190, 190, 120, -120, 1, 1500);
  camera.up.copy(up);
  camera.position.copy(target).add(initialOffset);
  const loader = new GLTFLoader();
  const [left, right] = await Promise.all([
    loader.loadAsync("/assets/handedness/left-hand.glb"),
    loader.loadAsync("/assets/handedness/right-hand.glb"),
  ]);
  addHand(scene, left.scene, -1, "左手系");
  addHand(scene, right.scene, 1, "右手系");

  const floor = new THREE.GridHelper(310, 10, "#294459", "#244157");
  floor.rotateX(Math.PI / 2);
  floor.position.set(0, 22, -53);
  floor.material.transparent = true;
  floor.material.opacity = 0.40;
  scene.add(floor);

  stage.dataset.ready = "";
  stage.prepend(renderer.domElement);
  renderer.domElement.setAttribute("aria-hidden", "true");
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enablePan = false;
  orbit.enableZoom = false;
  orbit.minPolarAngle = 0.25;
  orbit.maxPolarAngle = 1.66;
  orbit.rotateSpeed = 0.65;
  orbit.target.copy(target);
  orbit.update();
  orbit.saveState();

  const draw = () => renderer.render(scene, camera);
  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const halfHeight = Math.max(147, 188 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  function turn(radians) {
    const offset = camera.position.clone().sub(orbit.target).applyAxisAngle(up, radians);
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
    draw();
  }
  orbit.addEventListener("change", draw);
  document.getElementById("turn").addEventListener("click", () => turn(Math.PI / 6));
  document.getElementById("reset").addEventListener("click", () => { orbit.reset(); draw(); });
  stage.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    turn(event.key === "ArrowLeft" ? Math.PI / 18 : -Math.PI / 18);
  });
  new ResizeObserver(resize).observe(stage);
  controlsRow.hidden = false;
  status.textContent = "図を表示しました。両手で前と上をそろえると、中指の向きは互いに逆です。";
  resize();
}

start().catch(error => {
  console.error(error);
  delete stage.dataset.ready;
  status.textContent = "立体図を表示できませんでした。下の凡例で、左右の軸の向きを確認できます。";
});
