import struct, zlib, sys
class Node:
    __slots__=("name","props","children")
    def __init__(s,n,p,c): s.name=n; s.props=p; s.children=c
def read(path):
    b=open(path,'rb').read()
    assert b[:21]==b'Kaydara FBX Binary  \x00'
    ver=struct.unpack('<I',b[23:27])[0]; big=ver>=7500
    pos=[27]
    def rd(fmt):
        v=struct.unpack_from(fmt,b,pos[0]); pos[0]+=struct.calcsize(fmt); return v
    def prop():
        t=chr(b[pos[0]]); pos[0]+=1
        if t in 'YCILFD':
            f={'Y':'<h','C':'<?','I':'<i','L':'<q','F':'<f','D':'<d'}[t]; return (t,rd(f)[0])
        if t in 'fdlib':
            n,enc,cl=rd('<III'); raw=b[pos[0]:pos[0]+cl]; pos[0]+=cl
            if enc==1: raw=zlib.decompress(raw)
            return (t,raw,n)
        if t in 'SR':
            n=rd('<I')[0]; raw=b[pos[0]:pos[0]+n]; pos[0]+=n; return (t,raw)
        raise Exception('bad prop '+t)
    def node():
        if big: end,np_,pl=rd('<QQQ')
        else: end,np_,pl=rd('<III')
        nl=b[pos[0]]; pos[0]+=1
        if end==0: return None
        name=b[pos[0]:pos[0]+nl].decode('latin1'); pos[0]+=nl
        props=[prop() for _ in range(np_)]
        ch=[]
        while pos[0]<end:
            c=node()
            if c is None: break
            ch.append(c)
        pos[0]=end
        return Node(name,props,ch)
    top=[]
    while True:
        n=node()
        if n is None: break
        top.append(n)
    return ver,top,b
def write(path,ver,top):
    big=ver>=7500
    out=bytearray(b'Kaydara FBX Binary  \x00\x1a\x00'+struct.pack('<I',ver))
    def wprop(p):
        t=p[0]; out.append(ord(t))
        if t in 'YCILFD':
            f={'Y':'<h','C':'<?','I':'<i','L':'<q','F':'<f','D':'<d'}[t]; out.extend(struct.pack(f,p[1]))
        elif t in 'fdlib':
            raw=p[1]; c=zlib.compress(raw,9); out.extend(struct.pack('<III',p[2],1,len(c))); out.extend(c)
        else:
            out.extend(struct.pack('<I',len(p[1]))); out.extend(p[1])
    hs=25 if big else 13
    def wnode(n):
        st=len(out); out.extend(b'\0'*hs); nm=n.name.encode('latin1'); out.append(len(nm)) if False else None
        # header: end,numprops,proplen,namelen
        out[st+hs-1:st+hs]=b''  # placeholder fix below
        out.append(len(nm)); out.extend(nm)
        p0=len(out)
        for p in n.props: wprop(p)
        pl=len(out)-p0
        if n.children or not n.props:
            for c in n.children: wnode(c)
            out.extend(b'\0'*hs)
        end=len(out)
        fmt='<QQQ' if big else '<III'
        out[st:st+hs-1]=struct.pack(fmt,end,len(n.props),pl)
    for n in top: wnode(n)
    out.extend(b'\0'*hs)
    # footer
    out.extend(bytes([0xfa,0xbc,0xab,0x09,0xd0,0xc8,0xd4,0x66,0xb1,0x76,0xfb,0x83,0x1c,0xf7,0x26,0x7e]))
    out.extend(b'\0'*4); pad=(16-(len(out)%16))%16; out.extend(b'\0'*pad)
    out.extend(struct.pack('<I',ver)); out.extend(b'\0'*120)
    out.extend(bytes([0xf8,0x5a,0x8c,0x6a,0xde,0xf5,0xd9,0x7e,0xec,0xe9,0x0c,0xe3,0x75,0x8f,0x29,0x0b]))
    open(path,'wb').write(out)
def s(p): return p[1].decode('latin1') if p[0] in 'SR' else p[1]
