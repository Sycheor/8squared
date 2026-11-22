# Renders the 3D logo (design/8-squared-logo-3d.glb) as flat images for the website:
#   src/assets/logo.webp - 256 px, the logo in the 2D board's header (imported by the code, so the
#                          built file gets a new name whenever the image changes)
#   public/favicon.png - 64 px, the browser tab icon
# Run from the project folder:
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/render_logo_images.py
import bpy
import math
import os
from mathutils import Vector

ROOT = os.getcwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'design', '8-squared-logo-3d.glb'))
scene = bpy.context.scene
logo = [o for o in scene.objects if o.type == 'MESH'][0]

# A soft, light metal so it reads on the app's dark background.
mat = bpy.data.materials.new('Logo')
mat.use_nodes = True
bsdf = mat.node_tree.nodes['Principled BSDF']
bsdf.inputs['Base Color'].default_value = (0.86, 0.85, 0.82, 1)
bsdf.inputs['Metallic'].default_value = 0.35
bsdf.inputs['Roughness'].default_value = 0.35
logo.data.materials.append(mat)

# Frame the logo, seen straight on with a slight turn so its depth shows.
corners = [logo.matrix_world @ Vector(c) for c in logo.bound_box]
centre = Vector([(min(c[i] for c in corners) + max(c[i] for c in corners)) / 2 for i in range(3)])
camera_data = bpy.data.cameras.new('Camera')
camera_data.type = 'ORTHO'
camera_data.ortho_scale = 1.12
camera = bpy.data.objects.new('Camera', camera_data)
scene.collection.objects.link(camera)
angle = math.radians(14)
camera.location = centre + Vector((math.sin(angle) * 4, -math.cos(angle) * 4, 0))
camera.rotation_euler = (math.radians(90), 0, angle)
scene.camera = camera

for name, energy, rotation in [('Key', 3.5, (50, -20, 35)), ('Fill', 1.2, (70, 10, -60))]:
    light = bpy.data.lights.new(name, 'SUN')
    light.energy = energy
    obj = bpy.data.objects.new(name, light)
    obj.rotation_euler = [math.radians(a) for a in rotation]
    scene.collection.objects.link(obj)
scene.world = bpy.data.worlds.new('World')
scene.world.color = (0.25, 0.25, 0.25)

scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
for path, size, fmt in [('src/assets/logo.webp', 256, 'WEBP'), ('public/favicon.png', 64, 'PNG')]:
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = fmt
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.filepath = os.path.join(ROOT, path)
    bpy.ops.render.render(write_still=True)
    print('RENDERED', path)
