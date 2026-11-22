# Exports the Blender chess set to a glTF file the website can load.
#
# Run from the project folder:
#   /Applications/Blender.app/Contents/MacOS/Blender -b design/Polyfjord_Chess_Set.blend --python scripts/export_chess_set.py
#
# Then compress it for the web (keeps every material separate):
#   npx gltf-transform meshopt design/chess-set.raw.glb src/assets/models/chess-set.glb
#
# Output: design/chess-set.raw.glb containing 13 meshes:
#   board, white_pawn, white_knight, ..., black_king
# Each piece is moved so its base sits at (0, 0, 0): the app places it on any square.
# Modifiers (smoothing) are applied. Materials keep their names; the app recreates them.
import bpy
import os

SQUARE = 2.5  # the board is 20 x 20 units, 8 squares across
OUT = os.path.join(os.path.dirname(bpy.data.filepath), 'chess-set.raw.glb')
PIECES = ['Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King']

# The set uses Cycles-only shaders that glTF can't describe, so swap in simple PBR materials
# with the same look. Keep these colours in sync with src/components/board3d/palette.ts.
MATERIALS = {
    'Outside White': ('#f2f0ea', 0.45),
    'Inside White': ('#1c1c1c', 0.5),
    'Outside Black': ('#1c1c1c', 0.25),
    'Inside Black': ('#f2f0ea', 0.45),
    'Chess board Bright Square': ('#8f8f8b', 0.55),
    'Chess Board Dark Square': ('#6b6b67', 0.55),
}


def srgb_to_linear(hex_color):
    channels = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels] + [1]


for name, (hex_color, roughness) in MATERIALS.items():
    mat = bpy.data.materials[name]
    nodes = mat.node_tree.nodes
    nodes.clear()
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = srgb_to_linear(hex_color)
    bsdf.inputs['Roughness'].default_value = roughness
    output = nodes.new('ShaderNodeOutputMaterial')
    mat.node_tree.links.new(bsdf.outputs[0], output.inputs['Surface'])

depsgraph = bpy.context.evaluated_depsgraph_get()
export_scene = bpy.data.scenes.new('Export')


def square_center(value):
    """Snap a coordinate to the middle of the square it's on."""
    return (round((value + 8.75) / SQUARE) * SQUARE) - 8.75


def bake(source, name, recenter):
    """Copy an object with its modifiers applied, optionally moving its square to the origin."""
    evaluated = source.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=depsgraph)
    mesh.transform(source.matrix_world)
    if recenter:
        xs = [v.co.x for v in mesh.vertices]
        ys = [v.co.y for v in mesh.vertices]
        cx = square_center((min(xs) + max(xs)) / 2)
        cy = square_center((min(ys) + max(ys)) / 2)
        for v in mesh.vertices:
            v.co.x -= cx
            v.co.y -= cy
    obj = bpy.data.objects.new(name, mesh)
    export_scene.collection.objects.link(obj)


bake(bpy.data.objects['Chess Board'], 'board', recenter=False)
for color in ['White', 'Black']:
    for piece in PIECES:
        source = bpy.data.objects.get(f'3D.{color}.{piece}') or bpy.data.objects[f'3D.{color}.{piece}.001']
        bake(source, f'{color.lower()}_{piece.lower()}', recenter=True)

bpy.context.window.scene = export_scene
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_active_scene=True,
    export_apply=True,
    export_yup=True,  # glTF and Three.js use Y as "up"; Blender uses Z
    export_normals=True,
    export_texcoords=False,
    export_materials='EXPORT',
)
print('EXPORTED', OUT)
