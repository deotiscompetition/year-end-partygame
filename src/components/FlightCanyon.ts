import type {RaceWeather} from "@/game/drive";
import * as T from "three";

const period=320;
const phase=(s:number)=>s*Math.PI*2/period;
export const canyonX=(s:number)=>10*Math.sin(phase(s))+3.6*Math.sin(2*phase(s)+.6);
export const riverY=-10;

// 계곡은 고정된 지형을 두 구간 이어 붙인다. 한 구간이 카메라 뒤로 빠지면 앞으로 순환한다.
export function createCanyon(scene:T.Scene,seed:number,weather:RaceWeather){
  const noise=`
    float hash21(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float field(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
        mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
    }`;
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
  const leaves:number[]=[],coords:number[]=[];
  function pine(x:number,y:number,z:number,size:number){
    const tile=Math.floor(rand()*3),angle=rand()*.7-.35;
    for(const yaw of [angle,angle+Math.PI/2]){
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        const offset=(u-.5)*size*.61;
        leaves.push(x+Math.cos(yaw)*offset,y+size*v,z+Math.sin(yaw)*offset);
        coords.push((tile+.01+u*.98)/3,v);
      }
    }
  }
  // 절벽의 단면마다 폭과 높이를 바꾸되 세 비행 경로와 날개 폭을 확보한다.
  for(const side of [-1,1]){
    const palette=[0x627580,0x8e9b9c,0xc3c3b5,0xacada0,0xbabaad,0x80964f,0x597438,0xbebaa9,0xdbd7c6,0xd2cebc,0x899b5e,0x77864b,0x8c9caf,0xb1becc,0xe8f7ff];
    function section(s:number):Point[]{
      const a=phase(s);
      const base=10.4+2.1*Math.sin(a*3+side)+rand()*2.3;
      const ledge=-4+2*Math.sin(4*a+side)+rand();
      const high=4+4*Math.cos(3*a-side)+rand()*3;
      const peak=high+2+rand()*4;
      const pt=(r:number,y:number):Point=>[canyonX(s)+side*r,y,-s];
      const width=base+4+rand()*3;
      if(s<period){
        for(let j=0;j<4;j++){
          const p=pt(base+1+rand()*2,ledge-.55);
          pine(p[0],p[1],p[2]-rand()*2,2.5+rand()*5.2);
        }
        const p=pt(width+1,high-.3);
        pine(...p,3+rand()*5);
        pine(...pt(width+4,high-.6),3+rand()*6);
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
  const loader=new T.TextureLoader();
  const fir=loader.load("/flight-fir.webp"),granite=loader.load("/flight-granite.webp");
  fir.colorSpace=granite.colorSpace=T.SRGBColorSpace;
  granite.wrapS=granite.wrapT=T.RepeatWrapping;
  granite.anisotropy=4;
  const forest=new T.BufferGeometry();
  forest.setAttribute("position",new T.Float32BufferAttribute(leaves,3));
  forest.setAttribute("uv",new T.Float32BufferAttribute(coords,2));
  const foliage=new T.MeshBasicMaterial({map:fir,side:T.DoubleSide,alphaTest:.48});
  if(weather==="snow"){
    foliage.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`
        #include <map_fragment>
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.87,.94,1.),smoothstep(.045,.26,diffuseColor.g));
      `);
    };
  }
  group.add(new T.Mesh(forest,foliage));
  const rock=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:granite});
  rock.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 localPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n localPoint=position;");
    shader.fragmentShader="varying vec3 localPoint;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
      // Blend three projections so steep faces and flat ledges retain equal detail.
      vec3 axis=normalize(cross(dFdx(localPoint),dFdy(localPoint)));
      vec3 weight=axis*axis;
      weight*=weight;
      weight/=max(dot(weight,vec3(1.)),.0001);
      vec3 p=localPoint/14.;
      vec3 base=texture2D(map,p.zy).rgb*weight.x
        +texture2D(map,p.xz).rgb*weight.y
        +texture2D(map,p.xy).rgb*weight.z;
      diffuseColor.rgb*=base*2.1;
      ${weather==="snow"?"diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.93,1.),smoothstep(.08,.68,abs(axis.y)+base.r*.46));":""}
      diffuseColor.rgb*=.48+.52*smoothstep(-10.,3.,localPoint.y);
    `);
  };
  group.add(new T.Mesh(geometry,rock));
  // Shoreline outcrops share a mesh and travel with the repeating terrain.
  const boulder=new T.DodecahedronGeometry(1,0);
  const stoneMat=new T.MeshLambertMaterial({map:granite});
  const stones=new T.InstancedMesh(boulder,stoneMat,320);
  const pose=new T.Object3D();
  for(let i=0;i<stones.count;i++){
    const s=rand()*period,side=i%2?1:-1;
    const edge=7.8+2.1*Math.sin(phase(s)*3+side);
    const size=.25+rand()**2*1.36;
    pose.position.set(canyonX(s)+side*(edge+rand()*1.8-.9),riverY-.14,-s);
    pose.scale.set(size*1.25,size*.87,size);
    pose.rotation.set(rand(),rand()*6,rand());pose.updateMatrix();
    stones.setMatrixAt(i,pose.matrix);
    stones.setColorAt(i,tint.setHex(0x879395));
  }
  group.add(stones);
  const other=group.clone();
  const otherStones=other.getObjectByProperty("isInstancedMesh",true) as T.InstancedMesh;
  scene.add(group,other);
  const water=new T.PlaneGeometry(90,240).rotateX(-Math.PI/2);
  const river=new T.ShaderMaterial({
    uniforms:{offset:{value:0},clock:{value:0}},
    vertexShader:`varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;uniform float offset,clock;
    ${noise}
    void main(){
      float s=offset+90.-v.z;
      float a=s*6.2831853/320.;
      float x=v.x-10.*sin(a)-3.6*sin(2.*a+.6);
      vec2 flow=vec2(v.x*.82,s*3.8+clock*1.6);
      float wave=field(flow)+.42*field(flow*2.7-clock);
      float bank=smoothstep(3.,9.,abs(x)+wave*.72);
      float fresnel=smoothstep(5.,60.,90.-v.z+wave*7.);
      vec3 c=mix(vec3(.004,.115,.16),vec3(.025,.36,.29),bank);
      c=mix(c,mix(vec3(.32,.78,1.),vec3(.07,.16,.2),bank),fresnel*.88);
      float sunPath=exp(-.19*abs(x-3.+wave*3.));
      float reflection=smoothstep(2.,8.,abs(x)+(wave-.7)*2.1);
      float shade=field(vec2(s*.21+wave*.31,x*.6+clock*.08));
      c=mix(c,vec3(.01,.061,.078)+shade*.048,reflection*.72);
      c+=vec3(1.,.95,.79)*smoothstep(1.06,1.38,wave)*(.14+1.1*sunPath);
      c+=smoothstep(6.8,9.,abs(x))*smoothstep(.69,1.17,wave)*.52;
      c=mix(c,vec3(.66,.87,1.),smoothstep(42.,140.,90.-v.z));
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
  },dispose(){stones.dispose();otherStones.dispose();stoneMat.dispose();fir.dispose();granite.dispose();foliage.dispose();rock.dispose();river.dispose();}};
}
