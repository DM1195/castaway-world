// Builds public/models/*.glb from the Kenney packs (CC0). Dev only, run by hand when the art changes:
//   node scripts/models.mts <folder with the unzipped pirate-kit, nature-kit, cube-pets, fantasy-town-kit and furniture-kit packs>
// Each bundle merges the models one load stage needs into one file, one root node per model, named after its file.
// Geometry is Meshopt-compressed and textures become WebP.
import { NodeIO, type Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, mergeDocuments, prune, textureCompress, unpartition } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { join } from "node:path";
import sharp from "sharp";

const src = process.argv[2];
if (!src) throw new Error("Usage: node scripts/models.mts <folder with the unzipped packs>");
const PIRATE = join(src, "pirate-kit/Models/GLB format");
const NATURE = join(src, "nature-kit/Models/GLTF format");
const PETS = join(src, "cube-pets/Models/GLB format");
const TOWN = join(src, "fantasy-town-kit/Models/GLB format");
const FURNITURE = join(src, "furniture-kit/Models/GLTF format");

const BUNDLES: Record<string, string[]> = {
  beach: [
    `${PIRATE}/palm-bend.glb`,
    `${PIRATE}/palm-straight.glb`,
    `${PIRATE}/palm-detailed-bend.glb`,
    `${PIRATE}/rocks-sand-a.glb`,
    `${PIRATE}/rocks-sand-b.glb`,
    `${PIRATE}/rocks-a.glb`,
    `${PIRATE}/ship-wreck.glb`,
    `${PIRATE}/barrel.glb`,
    `${PIRATE}/crate.glb`,
    `${NATURE}/campfire_stones.glb`,
    `${NATURE}/log.glb`,
    `${NATURE}/log_large.glb`,
    `${NATURE}/stone_smallFlatA.glb`,
  ],
  forest: [
    `${NATURE}/tree_default.glb`,
    `${NATURE}/tree_oak.glb`,
    `${NATURE}/tree_fat.glb`,
    `${NATURE}/tree_detailed.glb`,
    `${NATURE}/plant_bush.glb`,
    `${NATURE}/plant_bushLarge.glb`,
  ],
  home: [
    `${PIRATE}/structure-platform-dock.glb`,
    `${PIRATE}/tower-complete-large.glb`,
    `${PIRATE}/tower-watch.glb`,
    `${PIRATE}/flag.glb`,
    `${PIRATE}/boat-row-small.glb`,
    `${PIRATE}/ship-small.glb`,
    `${PIRATE}/platform-planks.glb`,
    `${PIRATE}/crate-bottles.glb`,
    `${NATURE}/statue_column.glb`,
    `${NATURE}/statue_columnDamaged.glb`,
    `${NATURE}/statue_obelisk.glb`,
    `${NATURE}/cliff_blockCave_stone.glb`,
    `${NATURE}/tent_detailedOpen.glb`,
    `${NATURE}/crops_wheatStageB.glb`,
    `${NATURE}/fence_simple.glb`,
    `${NATURE}/log_stack.glb`,
  ],
  town: [
    `${TOWN}/wall-wood.glb`,
    `${TOWN}/wall-wood-door.glb`,
    `${TOWN}/wall-wood-window-shutters.glb`,
    `${TOWN}/wall-wood-slope.glb`,
    `${TOWN}/roof-gable.glb`,
    `${TOWN}/roof-gable-end.glb`,
    `${TOWN}/chimney.glb`,
    `${TOWN}/planks.glb`,
    `${TOWN}/lantern.glb`,
    `${TOWN}/stall.glb`,
    `${TOWN}/stall-bench.glb`,
    `${TOWN}/cart.glb`,
  ],
  // The furniture inside the rooms.
  rooms: [
    `${FURNITURE}/bedSingle.glb`,
    `${FURNITURE}/bedBunk.glb`,
    `${FURNITURE}/bench.glb`,
    `${FURNITURE}/chair.glb`,
    `${FURNITURE}/table.glb`,
    `${FURNITURE}/tableCloth.glb`,
    `${FURNITURE}/tableCross.glb`,
    `${FURNITURE}/bookcaseOpen.glb`,
    `${FURNITURE}/books.glb`,
    `${FURNITURE}/rugRectangle.glb`,
    `${FURNITURE}/rugRound.glb`,
    `${FURNITURE}/pottedPlant.glb`,
    `${FURNITURE}/plantSmall1.glb`,
    `${FURNITURE}/plantSmall2.glb`,
    `${FURNITURE}/sideTable.glb`,
    `${PIRATE}/chest.glb`,
    `${PIRATE}/barrel.glb`,
    `${PIRATE}/crate.glb`,
    `${PIRATE}/bottle.glb`,
    `${NATURE}/campfire_stones.glb`,
    `${NATURE}/log_stack.glb`,
    `${TOWN}/lantern.glb`,
  ],
  pets: [
    `${PETS}/animal-dog.glb`,
    `${PETS}/animal-cat.glb`,
    `${PETS}/animal-parrot.glb`,
  ],
};

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

const name = (file: string) => file.split("/").pop()!.replace(/\.glb$/, "");

// One model as its own document, with a single root node named after the file.
async function load(file: string): Promise<Document> {
  const doc = await io.read(file);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const root = doc.createNode(name(file));
  for (const child of scene.listChildren()) root.addChild(child);
  scene.addChild(root);
  return doc;
}

for (const [bundle, files] of Object.entries(BUNDLES)) {
  const out = await load(files[0]);
  const scene = out.getRoot().listScenes()[0].setName(bundle);
  for (const file of files.slice(1)) {
    const doc = await load(file);
    const map = mergeDocuments(out, doc);
    for (const s of doc.getRoot().listScenes()) {
      const merged = map.get(s) as typeof scene;
      for (const child of merged.listChildren()) scene.addChild(child);
      merged.dispose();
    }
  }
  await out.transform(unpartition(), dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: "webp" }), meshopt({ encoder: MeshoptEncoder }));
  await io.write(join("public/models", `${bundle}.glb`), out);
  console.log(bundle, scene.listChildren().map((n) => n.getName()).join(", "));
}
