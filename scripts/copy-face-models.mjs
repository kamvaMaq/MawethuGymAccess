import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve("node_modules/@vladmandic/face-api/model");
const destination = resolve("wwwroot/models/face");
const requiredManifests = [
  "tiny_face_detector_model-weights_manifest.json",
  "face_landmark_68_tiny_model-weights_manifest.json",
  "face_recognition_model-weights_manifest.json"
];
const prefixes = [
  "tiny_face_detector_model",
  "face_landmark_68_tiny_model",
  "face_recognition_model"
];
const modelFiles = readdirSync(source).filter((file) =>
  prefixes.some((prefix) => file.startsWith(prefix))
);

for (const manifest of requiredManifests) {
  if (!modelFiles.includes(manifest)) {
    throw new Error(`Face model package is missing ${manifest}.`);
  }
}

mkdirSync(destination, { recursive: true });
for (const file of modelFiles) {
  cpSync(resolve(source, file), resolve(destination, file));
}
