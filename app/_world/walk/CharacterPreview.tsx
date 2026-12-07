"use client";

// The avatar builder's preview: your character as the island draws it, turned three-quarters to the camera.
// It draws only when the look changes.
import { Canvas } from "@react-three/fiber";
import type { Look } from "../../../engine/avatar";
import { Character } from "./Player";

export default function CharacterPreview({ look, className }: { look: Look; className?: string }) {
  return (
    <div className={className} role="img" aria-label="Your character">
      <Canvas frameloop="demand" flat dpr={[1, 1.5]} camera={{ fov: 30, position: [2.2, 1.6, 4.2] }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)}>
        <color attach="background" args={["#cfe6ef"]} />
        <group rotation-y={-0.35}>
          <Character look={look} />
        </group>
      </Canvas>
    </div>
  );
}
