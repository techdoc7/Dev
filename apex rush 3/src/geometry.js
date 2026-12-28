import * as T from 'three';
import { V } from './course.js';

export function mesh(parent,geometry,material) {
  const m = new T.Mesh(geometry,material);
  parent.add(m);
  return m;
}
export function box(parent,mat,w,h,d,x,y,z) {
  const m = mesh(parent,new T.BoxGeometry(w,h,d),mat);
  m.position.set(x,y,z);
  return m;
}
export function canvasMap(w,h,paint) {
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  paint(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c); tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=8;
  return tex;
}
export function seeded(seed) {
  return () => {seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296;};
}

// Static structures are batched by material to keep draw calls bounded.
export class Batch {
  constructor() {
    this.pos=[];this.clr=[];this.uv=[];this.idx=[];
    this.color=new T.Color();
  }
  vertex(p,colour,u,v) {
    this.pos.push(p.x,p.y,p.z);
    const c=this.color.set(colour);
    this.clr.push(c.r,c.g,c.b); this.uv.push(u,v);
  }
  quad(a,b,c,d,col=0xffffff,u0=0,v0=0,u1=1,v1=1) {
    const i=this.pos.length/3;
    this.vertex(a,col,u0,v0); this.vertex(b,col,u1,v0);
    this.vertex(c,col,u1,v1); this.vertex(d,col,u0,v1);
    this.idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  beam(a,b,w,h,col,normal=V(0,1,0)) {
    const f=b.clone().sub(a).normalize();
    if (Math.abs(f.dot(normal))>.995) normal=V(1,0,0);
    const r=f.clone().cross(normal).normalize(), u=r.clone().cross(f);
    const side=p=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>p.clone().addScaledVector(r,i*w/2).addScaledVector(u,j*h/2));
    const p=side(a),q=side(b);
    for (let i=0;i<4;i++){const j=(i+1)%4; this.quad(p[j],p[i],q[i],q[j],col);}
    this.quad(p[0],p[1],p[2],p[3],col); this.quad(q[3],q[2],q[1],q[0],col);
  }
  build(scene,material,shadow=false,receive=true) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.clr,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.idx); g.computeVertexNormals();
    material.vertexColors=true;material.side=T.DoubleSide;
    const m=mesh(scene,g,material); m.castShadow=shadow;m.receiveShadow=receive;
    return m;
  }
}
