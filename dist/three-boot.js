// Loads three.js and the add-ons the world renderer uses, then hands them to the classic scripts.
// Module scripts run in document order with the deferred scripts, so this finishes before world.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

window.LastCut3D = { THREE, GLTFLoader, HDRLoader, EffectComposer, RenderPass, UnrealBloomPass, OutputPass };
