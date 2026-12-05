import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse, math
import bpy, bmesh
from mathutils import Vector
from common.ruins_export import bake_export_and_preview
p=argparse.ArgumentParser(); p.add_argument('--texture-size',type=int,choices=[512,1024,2048],default=1024); p.add_argument('--overwrite',action='store_true'); p.add_argument('--no-previews',action='store_true'); args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
root=RUNTIME_ROOT; slug='hammer_s003'
if not args.overwrite and any(root.glob('assets/**/hammer_s003.glb')): raise SystemExit('Already exists; use --overwrite')
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,colors,metal,rough,scale):
 m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; s=n.get('Principled BSDF'); s.inputs['Metallic'].default_value=metal; s.inputs['Roughness'].default_value=rough
 t=n.new('ShaderNodeTexCoord'); v=n.new('ShaderNodeVectorMath'); v.operation='MULTIPLY'; v.inputs[1].default_value=scale; l.new(t.outputs['Generated'],v.inputs[0]); noise=n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value=5; noise.inputs['Detail'].default_value=3; l.new(v.outputs['Vector'],noise.inputs['Vector']); ramp=n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position=.22; ramp.color_ramp.elements[0].color=(*colors[0],1); ramp.color_ramp.elements[1].position=.78; ramp.color_ramp.elements[1].color=(*colors[1],1); l.new(noise.outputs['Fac'],ramp.inputs[0]); l.new(ramp.outputs[0],s.inputs['Base Color']); bump=n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.18; bump.inputs['Distance'].default_value=.00015; l.new(noise.outputs['Fac'],bump.inputs['Height']); l.new(bump.outputs[0],s.inputs['Normal']);
 for key,val in [('metallic',metal),('roughness',rough)]:
  node=n.new('ShaderNodeValue'); node.outputs[0].default_value=val; m['source_'+key+'_node']=node.name
 return m
steel=material('Forged steel',((.09,.075,.06),(.36,.38,.39)),.82,.46,(5,8,8)); wood=material('Longitudinal ash grain',((.12,.055,.018),(.48,.27,.105)),0,.65,(22,2,22))
def mesh(name,verts,faces,mat):
 d=bpy.data.meshes.new(name); d.from_pydata(verts,[],faces); d.update(); bm=bmesh.new(); bm.from_mesh(d); bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)); bm.to_mesh(d); bm.free(); o=bpy.data.objects.new(name,d); bpy.context.collection.objects.link(o); d.materials.append(mat); return o
# X = head length, Y = handle length (negative toward grip), Z = thickness.
# Claw curves toward the grip in the XY plane, not out of that plane.
# Cross sections of the forging, in millimetres: x, center y, half-height y, half-width z, squareness.
sections=[(-55,0,13,13,1),(-54,0,14,14,1),(-46,0,14,14,1),(-43,0,12,12,1),(-39,0,9,9,1),(-28,0,9,9,1),(-20,0,12,11,.75),(-13,0,15,13,.65),(0,0,16,14,.65),(13,0,15,13,.65),(22,-1,12,13,.75),(30,-4,9,13,.8),(38,-8,6,13,.8),(46,-14,4.8,12,.8),(54,-22,3.5,11,.8),(61,-31,2,10,.8),(65,-37,1.1,9,.8)]
N=32; vs=[]
for x,y,h,w,e in sections:
 for i in range(N):
  t=math.tau*i/N; c=math.cos(t); s=math.sin(t); vs.append((x/1000,(y+h*math.copysign(abs(c)**e,c))/1000,w*math.copysign(abs(s)**e,s)/1000))
fs=[tuple(reversed(range(N))),tuple(range((len(sections)-1)*N,len(sections)*N))]; fs += [(j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i) for j in range(len(sections)-1) for i in range(N)]
head=mesh('Single forged head',vs,fs,steel)
# Cut a tapering V slot through the claw thickness along Y.
poly=[(32,0),(72,-5.5),(72,5.5)]; cutverts=[(x/1000,y,z/1000) for y in (-.07,.025) for x,z in poly]; cutter=mesh('V slot cutter',cutverts,[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)],steel)
bpy.context.view_layer.objects.active=head; head.select_set(True); mod=head.modifiers.new('Forged V notch','BOOLEAN'); mod.operation='DIFFERENCE'; mod.solver='EXACT'; mod.object=cutter; bpy.ops.object.modifier_apply(modifier=mod.name); bpy.data.objects.remove(cutter,do_unlink=True)
for f in head.data.polygons: f.use_smooth=True
# Rounded oval handle with slight longitudinal sweep. Top ends inside the eye.
rows=[(-314,1,10,8),(-312,1,13,9),(-304,1,14,10),(-280,0,14,10),(-245,-1,13,9.5),(-205,-2,12,9),(-160,-2,11,8.5),(-115,-1,10,8),(-75,0,9.5,7.5),(-40,0,10,8),(-20,0,11,9),(-8,0,11,9)]
vs=[((x+w*math.cos(i*math.tau/24))/1000,y/1000,h*math.sin(i*math.tau/24)/1000) for y,x,w,h in rows for i in range(24)]; N=24; fs=[tuple(reversed(range(N))),tuple(range((len(rows)-1)*N,len(rows)*N))]+[(j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i) for j in range(len(rows)-1) for i in range(N)]; handle=mesh('Shaped ash handle',vs,fs,wood)
for f in handle.data.polygons: f.use_smooth=len(f.vertices)==4
# Lay on its side; all vertices share the same ground reference.
bpy.context.view_layer.update(); low=min(v.co.z for o in (head,handle) for v in o.data.vertices)
for o in (head,handle): o.location.z=-low

# HAMMER_V3_MESH_CLEANUP
import bmesh

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH':
        continue

    bm = bmesh.new()
    bm.from_mesh(obj.data)

    bmesh.ops.remove_doubles(
        bm, verts=list(bm.verts), dist=0.000001
    )

    bmesh.ops.dissolve_degenerate(
        bm, edges=list(bm.edges), dist=0.000001
    )

    bmesh.ops.triangulate(
        bm, faces=list(bm.faces)
    )

    bad_faces = [
        f for f in bm.faces
        if f.calc_area() <= 1e-12
    ]

    if bad_faces:
        bmesh.ops.delete(
            bm, geom=bad_faces, context='FACES'
        )

    bmesh.ops.recalc_face_normals(
        bm, faces=list(bm.faces)
    )

    bm.to_mesh(obj.data)
    bm.free()

    obj.data.validate(verbose=True)
    obj.data.update()

    print(f"MESH CLEANED: {obj.name}")

bpy.context.view_layer.update(); bake_export_and_preview(root,3303,bpy.app.version_string,{},revision=3,slug=slug,asset_id='S003',texture_size=args.texture_size,previews=not args.no_previews)
