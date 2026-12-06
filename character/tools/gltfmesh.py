import json,base64,struct,sys
import numpy as np
def load(path):
    d=json.load(open(path))
    buf=base64.b64decode(d['buffers'][0]['uri'].split(',',1)[1])
    def acc(i):
        a=d['accessors'][i]; bv=d['bufferViews'][a['bufferView']]
        ct={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}[a['componentType']]
        n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        off=bv.get('byteOffset',0)+a.get('byteOffset',0); stride=bv.get('byteStride')
        isz=np.dtype(ct).itemsize*n
        if stride and stride!=isz:
            arr=np.array([np.frombuffer(buf,ct,n,off+k*stride) for k in range(a['count'])])
        else:
            arr=np.frombuffer(buf,ct,a['count']*n,off).reshape(a['count'],n)
        if a.get('normalized'):
            arr=arr.astype(np.float32)/np.iinfo(ct).max
        return arr.copy()
    return d,buf,acc
