"""Shared V2 procedural weathering, compatible with existing bake contracts."""
import os
from common.materials import source_material as legacy

# family: base color, metallic, roughness, texture scale, anisotropy, relief
FAMILIES={
 'galvanized':((.38,.40,.39),.75,.58,45,(1,1,2),.0004),
 'paint':((.045,.20,.185),0,.65,22,(1,1,1),.0015),
 'steel':((.22,.24,.25),.85,.48,35,(1,1,3),.001),
 'rust':((.24,.085,.035),.05,.88,45,(1,1,1),.003),
 'concrete':((.32,.29,.23),0,.88,32,(1,1,1),.0015),
 'wood':((.28,.16,.075),0,.8,12,(25,25,2),.002),
 'rubber':((.035,.035,.03),0,.83,65,(1,1,1),.001),
 'plastic':((.18,.21,.19),0,.55,55,(1,1,1),.0005),
 'cloth':((.27,.25,.15),0,.92,90,(1,1,1),.0007),
 'stone':((.40,.29,.17),0,.91,18,(1,1,5),.004),
 'sand':((.43,.35,.23),0,.95,90,(1,1,1),.001),
 'glass':((.13,.23,.24),0,.22,35,(1,1,3),.0001),
 'copper':((.48,.22,.09),.85,.5,28,(1,1,1),.001),
 'ceramic':((.55,.48,.35),0,.45,40,(1,1,1),.0005),
}
STATES={'restored':.15,'used':.45,'abandoned':.85}

def family_for(name, metallic):
 n=name.lower()
 for family,keys in [('rubber',('rubber','seal','gasket')),('cloth',('cloth','fabric','canvas')),('wood',('wood','timber','bark')),('glass',('glass',)),('copper',('copper','brass')),('ceramic',('ceramic',)),('plastic',('plastic',)),('sand',('sand','dust')),('stone',('rock','stone','gravel')),('concrete',('concrete','edge','cement')),('rust',('rust',)),('paint',('paint','enamel','teal','red','yellow','blue','green'))]:
  if any(k in n for k in keys):return family
 return 'steel' if metallic>.3 else 'plastic'

def source_material(name,color,metallic,roughness,weathered=True,seed_value=0,*,family=None,wear=None):
 family=family or family_for(name,metallic)
 wear=STATES[os.environ.get('OASIS_WEAR','used')] if wear is None else float(wear)
 wear=max(0,min(1,wear))
 mat=legacy(name,color,metallic,roughness,weathered,seed_value)
 nodes=mat.node_tree.nodes; links=mat.node_tree.links; shader=nodes.get('Principled BSDF')
 _,m,r,scale,stretch,relief=FAMILIES[family]
 def node(kind,label):
  x=nodes.new(kind);x.label=label;return x
 def calc(op,a,b):
  x=node('ShaderNodeMath',op);x.operation=op
  for i,v in enumerate((a,b)):
   if isinstance(v,(int,float)):x.inputs[i].default_value=v
   else:links.new(v,x.inputs[i])
  return x.outputs[0]
 def mix(f,a,b):
  x=node('ShaderNodeMixRGB','Weathering layer')
  for i,v in enumerate((f,a,b)):
   if isinstance(v,(int,float,tuple)):x.inputs[i].default_value=v
   else:links.new(v,x.inputs[i])
  return x.outputs[0]
 def noise(s,vector,offset):
  x=node('ShaderNodeTexNoise','Surface variation');x.noise_dimensions='4D';x.inputs['Scale'].default_value=s;x.inputs['Detail'].default_value=3;x.inputs['W'].default_value=seed_value/1000+offset;links.new(vector,x.inputs['Vector']);return x.outputs['Fac']
 geo=node('ShaderNodeNewGeometry','World surface');pos=geo.outputs['Position'];v=node('ShaderNodeVectorMath','Directional grain');v.operation='MULTIPLY';links.new(pos,v.inputs[0]);v.inputs[1].default_value=stretch
 grain=noise(scale,v.outputs[0],1);macro=noise(3,pos,2);fine=noise(scale*5,pos,3)
 ramp=node('ShaderNodeValToRGB','Patch threshold');ramp.color_ramp.elements[0].position=.38;ramp.color_ramp.elements[1].position=.72;links.new(macro,ramp.inputs[0]);mask=calc('MULTIPLY',ramp.outputs[0],wear)
 base=mix(grain,tuple(c*.72 for c in color)+(1,),tuple(min(1,c*1.18) for c in color)+(1,))
 aged={'paint':(.23,.075,.025,1),'steel':(.23,.075,.025,1),'copper':(.08,.24,.17,1),'wood':(.22,.19,.14,1),'rubber':(.10,.09,.075,1),'glass':(.30,.25,.17,1)}.get(family,tuple(c*.65 for c in color)+(1,))
 base=mix(mask,base,aged)
 sep=node('ShaderNodeSeparateXYZ','Upward dust');links.new(geo.outputs['Normal'],sep.inputs[0]);dust=calc('MULTIPLY',calc('MAXIMUM',sep.outputs['Z'],0),wear*.42);dust=calc('MULTIPLY',dust,macro)
 links.new(mix(dust,base,(.43,.34,.22,1)),shader.inputs['Base Color'])
 rough=calc('MINIMUM',1,calc('ADD',r*.85,calc('ADD',calc('MULTIPLY',grain,.15),calc('MULTIPLY',mask,.22))))
 metal=calc('MULTIPLY',m,calc('SUBTRACT',1,mask))
 links.new(rough,shader.inputs['Roughness']);links.new(metal,shader.inputs['Metallic'])
 mat['source_roughness_node']=rough.node.name;mat['source_metallic_node']=metal.node.name
 bump=node('ShaderNodeBump','Surface relief');bump.inputs['Strength'].default_value=.15+wear*.3;bump.inputs['Distance'].default_value=relief;links.new(calc('ADD',calc('MULTIPLY',grain,.7),calc('MULTIPLY',fine,.3)),bump.inputs['Height']);links.new(bump.outputs[0],shader.inputs['Normal'])
 mat['weather_family']=family;mat['weather_wear']=wear
 return mat
