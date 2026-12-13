import fbxbin as fbx, os, io  # 用法：把 Mixamo 下載的 .fbx 放到 U，輸出到 O（去掉內嵌貼圖、動作檔只留骨架與動作）
from PIL import Image
U='/mnt/user-data/uploads/monster/'; O='/home/claude/mindflow/character/monsters/'
os.makedirs(O,exist_ok=True)
def strip(src,dst,anim_only):
    v,top,b=fbx.read(src)
    obj=[n for n in top if n.name=='Objects'][0]; con=[n for n in top if n.name=='Connections'][0]
    drop={'Video','Texture'}
    if anim_only: drop|={'Geometry','Deformer','Pose','Material'}
    keep=[]; ids=set([0])
    for n in obj.children:
        sub=fbx.s(n.props[2]) if len(n.props)>2 else ''
        if n.name in drop or (anim_only and n.name=='Model' and sub=='Mesh'): continue
        keep.append(n); ids.add(n.props[0][1])
    obj.children=keep
    con.children=[c for c in con.children if c.props[1][1] in ids and c.props[2][1] in ids]
    fbx.write(dst,v,top)
    v2,t2,_=fbx.read(dst)  # round-trip check
    print(dst, os.path.getsize(dst)//1024,'KB')
T=U+'001.tree_monster/'; V=U+'002.Vampire/'
strip(T+'Standing Taunt Battlecry.fbx',O+'tree_model.fbx',False)
strip(T+'Walking.fbx',O+'tree_walk.fbx',True)
strip(T+'attack_Martelo 2.fbx',O+'tree_attack.fbx',True)
strip(T+'Falling Back Death.fbx',O+'tree_death.fbx',True)
strip(V+'Vampire_Standing Taunt Battlecry.fbx',O+'vampire_model.fbx',False)
strip(V+'Zombie Run.fbx',O+'vampire_run.fbx',True)
strip(V+'Jump Attack.fbx',O+'vampire_attack.fbx',True)
strip(V+'Falling Back Death.fbx',O+'vampire_death.fbx',True)
X='/home/claude/out/'
Image.open(X+'tree_tree_stump_monster_3d_model_Clone1_basecolor.png').convert('RGB').resize((1024,1024),Image.LANCZOS).save(O+'tree_color.jpg',quality=85)
t=Image.open(X+'vamp_Vampire_diffuse_transparent.png')
t.convert('RGB').resize((1024,1024),Image.LANCZOS).save(O+'vampire_color.jpg',quality=85)
t.split()[3].resize((512,512),Image.LANCZOS).save(O+'vampire_alpha.jpg',quality=85)
Image.open(X+'vamp_Vampire_emission.png').convert('RGB').resize((256,256),Image.LANCZOS).save(O+'vampire_emit.jpg',quality=85)
