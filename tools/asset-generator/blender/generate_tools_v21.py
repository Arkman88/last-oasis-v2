import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,math,bmesh,bpy
from mathutils import Vector
from common.survival_export import bake_export_and_preview
from common.geometry import box,cylinder,ring
SLUGS="pliers_s004 adjustable_wrench_s005 caliper_s011 drill_s015".split()
p=argparse.ArgumentParser(); p.add_argument('--asset',choices=SLUGS,required=True); p.add_argument('--texture-size',type=int,default=1024); p.add_argument('--overwrite',action='store_true'); p.add_argument('--no-previews',action='store_true'); args=p.parse_args(sys.argv[sys.argv.index('--')+1:]); slug=args.asset
root=RUNTIME_ROOT
if not args.overwrite and any(root.glob('assets/**/'+slug+'.glb')): raise SystemExit('Exists; use --overwrite')
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,colors,metal,rough,scale):
 m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; s=n.get('Principled BSDF'); s.inputs['Metallic'].default_value=metal; s.inputs['Roughness'].default_value=rough
 t=n.new('ShaderNodeTexCoord'); v=n.new('ShaderNodeVectorMath'); v.operation='MULTIPLY'; v.inputs[1].default_value=scale; l.new(t.outputs['Generated'],v.inputs[0]); noise=n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value=5; noise.inputs['Detail'].default_value=3; l.new(v.outputs['Vector'],noise.inputs['Vector']); ramp=n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position=.22; ramp.color_ramp.elements[0].color=(*colors[0],1); ramp.color_ramp.elements[1].position=.78; ramp.color_ramp.elements[1].color=(*colors[1],1); l.new(noise.outputs['Fac'],ramp.inputs[0]); l.new(ramp.outputs[0],s.inputs['Base Color']); bump=n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.18; bump.inputs['Distance'].default_value=.00015; l.new(noise.outputs['Fac'],bump.inputs['Height']); l.new(bump.outputs[0],s.inputs['Normal']);
 for key,val in [('metallic',metal),('roughness',rough)]:
  node=n.new('ShaderNodeValue'); node.outputs[0].default_value=val; m['source_'+key+'_node']=node.name
 return m

steel=material('Forged steel',((.14,.15,.15),(.28,.29,.30)),.85,.42,(3,3,3))
chrome=material('Machined steel',((.25,.26,.27),(.38,.39,.40)),.9,.28,(2,12,2))
red=material('Worn red polymer',((.12,.018,.009),(.36,.065,.025)),0,.58,(4,4,4))
rubber=material('Grip rubber',((.018,.021,.019),(.045,.05,.045)),0,.8,(5,5,5))
wood=material('Ash grain',((.12,.055,.018),(.48,.27,.105)),0,.65,(22,2,22))
yellow=material('Ochre polymer',((.28,.13,.015),(.55,.32,.04)),0,.55,(4,4,4))
glass=material('Dark lens',((.025,.065,.07),(.08,.15,.16)),.25,.22,(1,1,1))
def B(n,c,s,m=steel,b=.5): return box(n,tuple(v/1000 for v in c),tuple(v/1000 for v in s),m,b/1000)
def C(n,c,r,h,m=steel,axis='Z',N=32): return cylinder(n,tuple(v/1000 for v in c),r/1000,h/1000,m,axis,N,min(.0005,r/5000,h/5000))
def R(n,c,r,i,h,m=steel,axis='Z',N=32): return ring(n,tuple(v/1000 for v in c),r/1000,i/1000,h/1000,m,axis,N)
def mesh(n,v,f,m):
 d=bpy.data.meshes.new(n); d.from_pydata([tuple(x/1000 for x in a) for a in v],[],f); d.update(); o=bpy.data.objects.new(n,d); bpy.context.collection.objects.link(o); d.materials.append(m); return o
def profile(n,pts,h,m=steel,z=0):
 N=len(pts); v=[(x,y,z+q*h/2) for q in (-1,1) for x,y in pts]; f=[tuple(reversed(range(N))),tuple(range(N,2*N))]+[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)]; o=mesh(n,v,f,m); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)); bm.to_mesh(o.data); bm.free(); bpy.context.view_layer.objects.active=o; mod=o.modifiers.new('Edge fillet','BEVEL'); mod.width=min(.0007,h/5000); mod.segments=2; bpy.ops.object.modifier_apply(modifier=mod.name); return o
def lathe(n,rows,m=steel,N=32,x=0,z=0):
 v=[(x+r*math.cos(i*math.tau/N),y,z+r*math.sin(i*math.tau/N)) for y,r in rows for i in range(N)]; f=[tuple(reversed(range(N))),tuple(range((len(rows)-1)*N,len(rows)*N))]+[(j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i) for j in range(len(rows)-1) for i in range(N)]; o=mesh(n,v,f,m); [setattr(a,'use_smooth',len(a.vertices)==4) for a in o.data.polygons]; return o
def rod(n,a,b,r,m=steel,N=16):
 a,b=Vector(a),Vector(b); d=b-a; o=C(n,(a+b)/2,r,d.length,m,N=N); o.rotation_euler=Vector((0,0,1)).rotation_difference(d.normalized()).to_euler(); return o
def grip(y0,y1,r,m=red): return lathe('Contoured grip',[(y0,r*.65),(y0+3,r*.9),(y0+10,r),(y1-20,r*.88),(y1-8,r*.68),(y1,r*.7)],m)
name=slug.rsplit('_s',1)[0]
if name=='wrench':
 profile('Continuous open jaw forging',[(-9,-105),(9,-105),(8,35),(18,49),(20,66),(13,80),(7,80),(7,63),(-7,63),(-7,80),(-13,80),(-20,66),(-18,49),(-8,35)],7)
 R('Ring end',(0,-112,0),14,8,8,chrome,N=12)
elif name=='screwdriver':
 grip(-105,-8,16); lathe('Collar',[(-8,10),(0,10),(3,4)],rubber); lathe('Shank',[(0,4),(92,4),(100,3)],chrome); profile('Slotted tip',[(-3,98),(3,98),(4,108),(-4,108)],2,chrome)
elif name=='pliers':
 for sign in (-1,1):
  # Opposite jaw and handle on each lever; common pivot.
  pts=[(0,42),(9,42),(14,22),(12,5),(7,-8),(-8,-45),(-18,-85),(-23,-140),(-34,-140),(-30,-82),(-19,-42),(-9,-8),(-8,5),(0,20)]
  profile('Crossed forged lever',[(sign*x,y) for x,y in pts],7,steel,z=sign*3.5)
  profile('Grip',[(sign*x,y) for x,y in [(-15,-65),(-27,-62),(-36,-108),(-37,-141),(-33,-149),(-23,-149),(-19,-142),(-19,-110)]],14,red,z=sign*3.5)
  for i in range(5): B('Jaw tooth',(sign*1.8,22+i*3.5,sign*3.5),(3,1.5,6),chrome,.15)
 C('Pivot rivet',(0,0,0),8,16,chrome)
elif name=='adjustable_wrench':
 # Open adjustment window formed by side rails and bridge.
 profile('Fixed forging',[(-9,-130),(9,-130),(10,8),(22,18),(22,29),(14,29),(14,19),(-14,19),(-14,36),(-7,36),(-7,68),(-20,68),(-26,48),(-25,20),(-10,8)],12)
 B('Window right rail',(19,27,0),(7,24,12),steel,1)
 B('Window top bridge',(0,38,0),(32,6,12),steel,1)
 profile('Sliding jaw',[(8,42),(21,42),(21,65),(16,70),(8,70)],12,chrome)
 B('Jaw guide',(12,34,0),(12,14,6),chrome,.5)
 C('Worm axle',(0,28,0),2.5,34,chrome,'X')
 C('Worm adjuster',(0,28,0),6,24,chrome,'X')
 for i in range(7): R('Worm ridge',(-9+i*3,28,0),6.7,5.8,1,steel,'X')
elif name=='socket':
 # Circular outside, hexagonal bore, connected annular end faces.
 N=48; v=[]
 for y,r,hexagon in [(-22,12,False),(22,12,False),(-22,5,True),(22,8,True)]:
  for i in range(N):
   t=i*math.tau/N; rr=r/math.cos((t+math.pi/6)%(math.pi/3)-math.pi/6) if hexagon else r; v.append((rr*math.cos(t),y,rr*math.sin(t)))
 mesh('Socket with hex bore',v,[(a*N+i,a*N+(i+1)%N,b*N+(i+1)%N,b*N+i) for i in range(N) for a,b in [(0,1),(1,3),(3,2),(2,0)]],chrome)
 for i in range(20): B('Grip flute',(11.7*math.cos(i*math.tau/20),-13,11.7*math.sin(i*math.tau/20)),(1.2,8,1.2),steel,.2)
elif name=='ratchet':
 grip(-185,-65,13,rubber); lathe('Forged shaft',[(-65,9),(-20,8),(0,11)],chrome); C('Ratchet head',(0,10,0),19,14,steel); C('Cover',(0,10,8),16,2,chrome); B('Square drive',(0,10,-12),(10,10,12),chrome); B('Reverse selector',(0,15,11),(8,13,4),rubber)
elif name=='hex_key':
 # Continuous swept hexagonal section around a rounded elbow.
 pts=[(0,-115),(0,-12)]+[(12-12*math.cos(t),-12+12*math.sin(t)) for t in [i*math.pi/16 for i in range(1,9)]]+[(48,0)]
 v=[]
 for i,(x,y) in enumerate(pts):
  a=Vector(pts[max(0,i-1)]); b=Vector(pts[min(len(pts)-1,i+1)]); d=(b-a).normalized(); v.extend((x-d.y*4*math.cos(j*math.tau/6),y+d.x*4*math.cos(j*math.tau/6),4*math.sin(j*math.tau/6)) for j in range(6))
 mesh('Bent hexagonal bar',v,[tuple(reversed(range(6))),tuple(range(len(v)-6,len(v)))]+[(i*6+j,i*6+(j+1)%6,(i+1)*6+(j+1)%6,(i+1)*6+j) for i in range(len(pts)-1) for j in range(6)],steel)
elif name=='hacksaw':
 profile('Bow frame',[(-150,0),(-150,95),(-130,115),(130,115),(150,95),(150,0),(138,0),(138,90),(126,102),(-126,102),(-138,90),(-138,0)],12,steel)
 B('Blade',(0,0,0),(300,12,1.2),chrome,.15)
 for i in range(60): profile('Saw tooth',[(-150+i*5,-6),(-145+i*5,-6),(-146+i*5,-9)],1.2,steel)
 profile('Handle',[(-155,-15),(-180,-15),(-195,15),(-195,75),(-180,95),(-155,95),(-155,75),(-174,70),(-174,18),(-155,8)],24,red)
elif name=='file':
 grip(-110,-5,14,wood); lathe('Ferrule',[(-12,12),(0,12)],chrome); profile('Tapered file',[(-5,0),(5,0),(12,20),(12,165),(6,195),(-6,195),(-12,165),(-12,20)],5,steel)
 for i in range(45):
  y=20+i*3.2; rod('Cut ridge',(-10,y,2.5),(10,y+5,2.5),.35,chrome,6)
elif name=='caliper':
 B('Graduated beam',(0,-45,0),(16,200,4),chrome)
 # External jaws on +X, internal jaws on -X; opposed measuring faces.
 profile('Fixed external jaw',[(5,55),(15,55),(48,42),(48,35),(5,35)],4,steel)
 profile('Fixed internal jaw',[(-7,55),(-20,72),(-27,72),(-27,65),(-7,45)],4,steel)
 B('Vernier slider',(0,-12,0),(25,38,8),steel)
 profile('Moving external jaw',[(8,-24),(48,-24),(48,-17),(15,-5),(8,-5)],4,chrome)
 profile('Moving internal jaw',[(-8,-23),(-27,-40),(-27,-33),(-8,-13)],4,chrome)
 for i in range(39): B('Scale mark',(-4,-140+i*5,2.1),(8 if i%2==0 else 4,.45,.25),rubber,.03)
 for i in range(10): B('Vernier mark',(7,-27+i*3,4.1),(5,.4,.25),rubber,.03)
 C('Lock screw',(0,0,6),4,5,chrome)
elif name=='multimeter':
 B('Protective shell',(0,0,0),(82,158,31),yellow,5); B('Face panel',(0,0,16),(69,143,3),rubber,2); B('LCD',(0,43,18),(53,32,2),glass,1); C('Selector',(0,-5,20),23,8,steel); B('Pointer',(0,3,25),(6,23,2),yellow,1)
 for x in (-23,0,23): R('Input jack',(x,-57,19),6,3,4,red if x==23 else steel)
 for i in range(12):
  t=i*math.tau/12; B('Dial mark',(28*math.cos(t),-5+28*math.sin(t),18),(2,2,1),yellow,.2)
elif name=='flashlight':
 lathe('Turned body',[(-100,15),(-96,17),(-80,17),(-76,15),(40,15),(55,24),(75,24),(79,22)],steel); R('Bezel',(0,80,0),24,20,5,chrome,'Y'); C('Lens',(0,80,0),19,2,glass,'Y'); C('Tail switch',(0,-102,0),10,5,rubber,'Y')
 for y in range(-65,30,5): R('Grip ring',(0,y,0),16,14.8,2,rubber,'Y')
elif name=='soldering_iron':
 grip(-120,-12,12,rubber); lathe('Heat shield',[(-12,10),(0,10),(4,7),(60,7)],chrome); lathe('Copper tip',[(60,4),(82,4),(100,1.4)],steel); lathe('Cable relief',[(-142,4),(-120,7)],rubber)
 for i in range(6): R('Heat fin',(0,8+i*6,0),8,6.8,1,steel,'Y')
elif name=='drill':
 lathe('Motor housing',[(-75,23),(-70,27),(-30,29),(25,26),(40,20),(45,17)],yellow)
 lathe('Chuck',[(45,17),(49,19),(72,17),(78,10)],steel); lathe('Bit',[(78,3),(120,3),(125,1)],chrome)
 # Explicit mapping of profile coordinates to Y/Z; no ambiguous Euler order.
 o=profile('Pistol grip',[(-49,-12),(-15,-12),(-12,-32),(-26,-89),(-31,-96),(-55,-96),(-61,-87),(-47,-40)],29,rubber)
 for v in o.data.vertices:
  x,y,z=v.co.copy(); v.co=(z,x,y)
 B('Battery',(0,-42,-105),(65,70,25),yellow,4)
 B('Battery collar',(0,-42,-92),(45,48,8),rubber,2)
 B('Trigger',(0,-9,-37),(12,14,19),red,2)
 for side in (-1,1):
  for i in range(5): B('Vent',(side*26,-60+i*6,3),(3,3,15),rubber,.5)
elif name=='grease_gun':
 lathe('Grease barrel',[(-145,25),(-140,27),(90,27),(95,25)],steel); R('Cap seam',(0,90,0),28,25,6,chrome,'Y'); rod('Plunger',(0,-145,0),(0,-190,0),5,chrome); rod('T handle',(-25,-190,0),(25,-190,0),5,rubber); rod('Delivery tube',(0,95,0),(0,170,0),5,chrome); rod('Angled nozzle',(0,170,0),(22,195,0),4,chrome); rod('Lever',(24,80,0),(48,-100,0),7,steel); rod('Lever grip',(42,-55,0),(48,-100,0),10,rubber); C('Lever pivot',(24,80,0),8,16,chrome)
# Apply transforms, remove degeneracies before baking and retain strict roundtrip validation.
for o in list(bpy.context.scene.objects):
 if o.type!='MESH': continue
 bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
 bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6); bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-6); bmesh.ops.triangulate(bm,faces=list(bm.faces)); bad=[f for f in bm.faces if f.calc_area()<=1e-12];
 if bad: bmesh.ops.delete(bm,geom=bad,context='FACES')
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)); bm.to_mesh(o.data); bm.free(); o.data.validate(); o.data.update()
bpy.context.view_layer.update(); objs=[o for o in bpy.context.scene.objects if o.type=='MESH']; low=min((o.matrix_world@v.co).z for o in objs for v in o.data.vertices)
for o in objs: o.location.z-=low
bpy.context.view_layer.update(); bake_export_and_preview(root,83000+int(slug[-3:]),bpy.app.version_string,{},revision=3,slug=slug,asset_id=slug[-4:].upper(),texture_size=args.texture_size,previews=not args.no_previews)
