// Phase 0 check page. Loads the Blender-built house.glb and lets a script jump to the tour spots.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/addons/libs/meshopt_decoder.module.js';

const EYE = 5.4, FL2 = 10;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#bfe0f2');
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 1500); camera.rotation.order = 'YXZ';
scene.add(new THREE.AmbientLight('#ffffff', 1.1), new THREE.HemisphereLight('#f4f8ff', '#c9b79c', .8));
const sun = new THREE.DirectionalLight('#fff7ea', 1.2); sun.position.set(70, 85, 120); scene.add(sun);

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const file = new URL(location.href).searchParams.get('file') || 'house.glb';
const [gltf, col] = await Promise.all([loader.loadAsync(file), fetch('collision.json').then(r => r.json())]);
scene.add(gltf.scene);
let meshes = 0; gltf.scene.traverse(o => { if (o.isMesh) meshes++; });
document.getElementById('s').textContent = `${file}: ${meshes} meshes, ${col.rects.length} collision rects`;

function teleport([x, z, yaw, l]) { const y = l === 2 ? FL2 : 0; camera.position.set(x, y + EYE, z); camera.rotation.set(0, yaw, 0); }
function snap() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); }
window.__p0 = { teleport, snap, meshes, rects: col.rects.length, scene, camera, THREE };
