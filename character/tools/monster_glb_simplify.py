"""噴火龍（glb）減面：python3 monster_glb_simplify.py 來源.glb 輸出.glb 目標面數 meshoptimizer資料夾
頭部（z＞0.16，含嘴線）與 DragonBoss.js fixModel 會依位置改骨架的頂點完全不動；貼圖座標、骨架權重沿用原頂點"""
import sys, json, struct, os, subprocess, tempfile, numpy as np
JS = """const fs=require('fs'),[,,d,mo]=process.argv,S=require(mo+(fs.existsSync(mo+'/node_modules')?'/node_modules/meshoptimizer':'')).MeshoptSimplifier||require(mo).MeshoptSimplifier,f=(n,T)=>{const b=fs.readFileSync(d+'/'+n);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
const m=JSON.parse(fs.readFileSync(d+'/m.json'));S.ready.then(()=>{const r=S.simplifyWithAttributes(f('i.bin',Uint32Array),f('p.bin',Float32Array),3,f('a.bin',Float32Array),m.na,m.w,f('l.bin',Uint8Array),m.target*3,1.0,[]);fs.writeFileSync(d+'/o.bin',Buffer.from(r[0].buffer,r[0].byteOffset,r[0].byteLength));console.log('err',r[1])})"""
D = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4'}; K = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def main(src, dst, target, mo):
    b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]; views = [B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in J['bufferViews']]
    def acc(i): a = J['accessors'][i]; k = K[a['type']]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(D[a['componentType']]); assert v.get('byteStride', t.itemsize * k) == t.itemsize * k; return np.frombuffer(views[a['bufferView']], t, a['count'] * k, a.get('byteOffset', 0)).reshape(-1, k)
    pr = J['meshes'][0]['primitives'][0]; at = {k: acc(v) for k, v in pr['attributes'].items()}; P = at['POSITION'].astype('f8'); tri = acc(pr['indices']).reshape(-1, 3).astype(int); W = at['WEIGHTS_0'].astype('f8'); W /= W.sum(1, keepdims=True); M = np.zeros((len(P), int(at['JOINTS_0'].max()) + 1))
    for k in range(4): np.add.at(M, (np.arange(len(P)), at['JOINTS_0'][:, k].astype(int)), W[:, k])
    x, y, z = P.T; lock = (z > .16) | ((x > .09) & (x < .155) & (y > .09) & (y < .132) & (z < -.145) & (z > -.19)) | (np.hypot(x + .006, np.hypot(y - .118, z + .2)) < .02); U, S, _ = np.linalg.svd(M - M.mean(0), full_matrices=False); A = np.concatenate([at['NORMAL'], at['TEXCOORD_0'], U[:, :16] * S[:16]], 1); w = [.25] * 3 + [.5] * 2 + [.25] * 16; size = np.ptp(P, axis=0).max()
    with tempfile.TemporaryDirectory() as d:
        tri.astype('<u4').tofile(d + '/i.bin'); (P / size).astype('<f4').tofile(d + '/p.bin'); A.astype('<f4').tofile(d + '/a.bin'); lock.astype('u1').tofile(d + '/l.bin'); json.dump(dict(na=A.shape[1], w=w, target=target), open(d + '/m.json', 'w')); open(d + '/s.js', 'w').write(JS)
        r = subprocess.run(['node', d + '/s.js', d, os.path.abspath(mo)], capture_output=True, text=True); print(r.stdout, r.stderr[-400:]); T = np.fromfile(d + '/o.bin', '<u4').reshape(-1, 3)
    used, ix = np.unique(T, return_inverse=True); print(len(tri), '→', len(T), '面；鎖住的面', int(lock[tri].all(1).sum())); new = {a: (at[k][used]) for k, a in pr['attributes'].items()}; new[pr['indices']] = ix.reshape(-1, 1).astype('<u2'); shared = [a['bufferView'] for i, a in enumerate(J['accessors'])]; assert all(shared.count(J['accessors'][i]['bufferView']) == 1 for i in new)
    for i, v in new.items():
        a = J['accessors'][i]; a['count'] = len(v); a['componentType'] = {v_: k for k, v_ in D.items()}[D[a['componentType']]] if i != pr['indices'] else 5123; views[a['bufferView']] = v.tobytes()
        if 'min' in a: a['min'] = v.min(0).tolist(); a['max'] = v.max(0).tolist()
    out = b''
    for v, q in zip(J['bufferViews'], views): out += b'\0' * (-len(out) % 4); v['byteOffset'] = len(out); v['byteLength'] = len(q); out += q
    out += b'\0' * (-len(out) % 4); J['buffers'] = [{'byteLength': len(out)}]; js = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode(); js += b' ' * (-len(js) % 4); open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(out)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\0') + out)
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4])
