# Renders each piece straight from above, flat-coloured, as the 2D board's piece images.
# Seen from above, this chess set's pieces read as 2D icons, so the 3D -> 2D switch is seamless.
#
# Run from the project folder:
#   /Applications/Blender.app/Contents/MacOS/Blender -b design/Polyfjord_Chess_Set.blend --python scripts/render_piece_sprites.py
#
# Output: src/assets/pieces/<theme>/wP.webp ... bK.webp for every theme (256 x 256, transparent).
# Colours come from src/themes/themes.json, the same file the app uses.
import bpy
import json
import os

PROJECT = os.path.join(os.path.dirname(bpy.data.filepath), '..')
with open(os.path.join(PROJECT, 'src', 'themes', 'themes.json')) as f:
    THEMES = json.load(f)
MATERIAL_KEYS = {
    'Outside White': 'whiteOutside',
    'Inside White': 'whiteInside',
    'Outside Black': 'blackOutside',
    'Inside Black': 'blackInside',
}
SQUARE = 2.5
SIZE = 256  # squares show at up to ~110 px; 256 stays sharp on high-resolution screens
OUT_DIR = os.path.join(PROJECT, 'src', 'assets', 'pieces')
LETTERS = {'Pawn': 'P', 'Knight': 'N', 'Bishop': 'B', 'Rook': 'R', 'Queen': 'Q', 'King': 'K'}


def srgb_to_linear(hex_color):
    channels = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels] + [1]


# Flat colours: every piece material becomes a pure emission shader (no lighting at all).
emissions = {}
for name in MATERIAL_KEYS:
    mat = bpy.data.materials[name]
    nodes = mat.node_tree.nodes
    nodes.clear()
    emissions[name] = nodes.new('ShaderNodeEmission')
    output = nodes.new('ShaderNodeOutputMaterial')
    mat.node_tree.links.new(emissions[name].outputs[0], output.inputs['Surface'])

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'  # keep colours exactly as written above
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.quality = 92
scene.render.image_settings.color_mode = 'RGBA'

camera_data = bpy.data.cameras.new('SpriteCamera')
camera_data.type = 'ORTHO'
camera_data.ortho_scale = SQUARE  # the image covers exactly one square
camera = bpy.data.objects.new('SpriteCamera', camera_data)
scene.collection.objects.link(camera)
scene.camera = camera

pieces = [o for o in scene.objects if o.name.startswith('3D.')]
for obj in scene.objects:
    if obj.type in ('MESH', 'LIGHT'):
        obj.hide_render = True

for theme_id, theme in THEMES.items():
    for name, key in MATERIAL_KEYS.items():
        emissions[name].inputs['Color'].default_value = srgb_to_linear(theme['pieces'][key]['color'])
    for color in ['White', 'Black']:
        for piece, letter in LETTERS.items():
            obj = bpy.data.objects.get(f'3D.{color}.{piece}') or bpy.data.objects[f'3D.{color}.{piece}.001']
            obj.hide_render = False
            # Centre the camera on the middle of the piece's square, looking straight down.
            xs = [(obj.matrix_world @ v.co).x for v in obj.data.vertices]
            ys = [(obj.matrix_world @ v.co).y for v in obj.data.vertices]
            snap = lambda value: round((value + 8.75) / SQUARE) * SQUARE - 8.75
            camera.location = (snap((min(xs) + max(xs)) / 2), snap((min(ys) + max(ys)) / 2), 30)
            camera.rotation_euler = (0, 0, 0)
            scene.render.filepath = os.path.join(OUT_DIR, theme_id, f'{color[0].lower()}{letter}.webp')
            bpy.ops.render.render(write_still=True)
            obj.hide_render = True
            print('RENDERED', scene.render.filepath)
