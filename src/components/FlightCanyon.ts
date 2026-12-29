import * as T from "three";

const period=320;
const phase=(s:number)=>s*Math.PI*2/period;
export const canyonX=(s:number)=>10*Math.sin(phase(s))+3.6*Math.sin(2*phase(s)+.6);
export const riverY=-10;

// 계곡은 고정된 지형을 두 구간 이어 붙인다. 한 구간이 카메라 뒤로 빠지면 앞으로 순환한다.
export function createCanyon(scene:T.Scene,seed:number){
  const group=new T.Group();
  const positions:number[]=[],colors:number[]=[];
  let n=seed|0;
  function rand(){
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return n/4294967296;
  }
  type Point=[number,number,number];
  const tint=new T.Color();
  function tri(a:Point,b:Point,c:Point,hex:number,k=1){
    positions.push(...a,...b,...c);
    tint.setHex(hex).multiplyScalar(k);
    for(let i=0;i<3;i++)colors.push(tint.r,tint.g,tint.b);
  }
  function pine(x:number,y:number,z:number,size:number){
    for(let tier=0;tier<3;tier++){
      const h=y+tier*size*.24;
      const base=(.33-.06*tier)*size;
      const point=(i:number):Point=>[x+Math.cos(i*Math.PI/3)*base,h,z+Math.sin(i*Math.PI/3)*base];
      for(let i=0;i<6;i++)tri(point(i),point(i+1),[x,h+size*.65,z],[0x125d46,0x1e8654,0x60ae47][tier],.8+rand()*.3);
    }
  }
  // 절벽의 단면마다 폭과 높이를 바꾸되 세 비행 경로와 날개 폭을 확보한다.
  for(const side of [-1,1]){
    const palette=[0x6c666e,0x94645c,0xc57348,0xf1a467,0xad563d,0x7aac40,0x558943,0x824738,0xcf7751,0xe59761,0x9dc94b,0x5c953a,0x557088,0x8796ac,0xe8f7ff];
    function section(s:number):Point[]{
      const a=phase(s);
      const base=10.4+2.1*Math.sin(a*3+side)+rand()*2.3;
      const ledge=-4+2*Math.sin(4*a+side)+rand();
      const high=7+4*Math.cos(3*a-side)+rand()*3;
      const peak=high+5+rand()*9;
      const pt=(r:number,y:number):Point=>[canyonX(s)+side*r,y,-s];
      const width=base+4+rand()*3;
      if(s<period){
        for(let j=0;j<3;j++){
          const p=pt(base+1+rand()*2,ledge-.55);
          pine(p[0],p[1],p[2]-rand()*2,1.4+rand()*3.7);
        }
        const p=pt(width+1,high-.3);
        pine(...p,2+rand()*4);
      }
      return [pt(base-4,-12),pt(base-3,-9.3),pt(base-1,ledge-3),pt(base,ledge-2),
        pt(base+.1,ledge-1.6),pt(base+.25,ledge-.43),pt(base+.43,ledge),pt(width,ledge),
        pt(width+.1,high-3),pt(width+.4,high-1.3),pt(width+.6,high-.35),pt(width+1,high),
        pt(width+7,high+.6),pt(width+10,peak-2),pt(width+12,peak-.95),pt(width+13,peak)];
    }
    const first=section(0);
    let prev=first;
    for(let s=4;s<=period;s+=4){
      const next=s===period?first.map(([x,y]):Point=>[x,y,-period]):section(s);
      for(let i=0;i<palette.length;i++){
        const tone=.82+rand()*.28;
        tri(prev[i],next[i],prev[i+1],palette[i],tone);
        tri(prev[i+1],next[i],next[i+1],palette[i],tone+.08);
      }
      prev=next;
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const rock=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  group.add(new T.Mesh(geometry,rock));
  const other=group.clone();
  scene.add(group,other);
  const water=new T.PlaneGeometry(90,240).rotateX(-Math.PI/2);
  const river=new T.ShaderMaterial({
    uniforms:{offset:{value:0},clock:{value:0}},
    vertexShader:`varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;uniform float offset,clock;
    void main(){
      float s=offset+90.-v.z;
      float a=s*6.2831853/320.;
      float x=v.x-10.*sin(a)-3.6*sin(2.*a+.6);
      float noise=sin(x*3.+s*5.+clock)+sin(x*2.-s*7.4+clock*1.3)+sin(x*.82+s*13.);
      float bank=smoothstep(2.,9.,abs(x)+noise*.45);
      vec3 c=mix(vec3(.008,.24,.39),vec3(.055,.86,.69),bank);
      c+=.44*smoothstep(1.9,2.9,noise);
      c=mix(c,vec3(.57,.88,1.),smoothstep(35.,140.,90.-v.z));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  });
  const stream=new T.Mesh(water,river);scene.add(stream);
  return {draw(d:number,time:number){
    const x=-canyonX(d);
    const z=((d-24)%period+period)%period+24;
    group.position.set(x,0,z);other.position.set(x,0,z-period);
    stream.position.set(x,riverY,-90);
    river.uniforms.offset.value=d;river.uniforms.clock.value=time;
  },dispose(){rock.dispose();river.dispose();}};
}
