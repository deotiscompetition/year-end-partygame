import type {RaceWeather} from "@/game/drive";
// 배경만 별도 패스에서 그린다. 도로·차량·판정 좌표는 흔들리지 않는다.
const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 p=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  uv=vec2(p.x,1.-p.y);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D coast;
uniform float t;
uniform float travel;
uniform vec2 framing;
out vec4 color;

float hash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// 서로 다른 방향의 파형에서 수평 변위, 높이와 경사를 함께 구한다.
void swell(vec2 p,vec2 dir,float k,float speed,float amp,inout vec3 offset,inout vec2 slope){
  float phase=dot(p,dir)*k-speed*t;
  offset+=amp*vec3(dir*.56*cos(phase),sin(phase));
  slope+=dir*(amp*k*cos(phase));
}
void main(){
  vec2 sun=vec2(.808,.058);
  vec2 ray=uv-sun;
  vec2 st=vec2((uv.x-.5)*framing.x+.5+framing.y,uv.y);
  vec3 base=texture(coast,st).rgb;
  float water=smoothstep(.249,.31,uv.y)*smoothstep(.015,.18,base.b-base.r);
  if(water>.001){
    float z=max(.055,uv.y-.22);
    vec2 p=vec2((uv.x-.5)/z,.55/z+travel*.018);
    vec3 offset=vec3(0);
    vec2 slope=vec2(0);
    swell(p,vec2(.28,.96),8.,1.4,.026,offset,slope);
    swell(p,vec2(-.6,.8),14.,1.9,.013,offset,slope);
    swell(p,vec2(.8,.6),24.,2.5,.004,offset,slope);
    float grain=noise(p*vec2(16,25)+t*.55);
    vec3 normal=normalize(vec3(-slope.x,1.,-slope.y+.18*(grain-.5)));
    vec2 distort=(offset.xy+vec2(.0,offset.z)+normal.xz*.025)*z*.78;
    vec3 sea=texture(coast,st+distort*.56).rgb;
    // 수면의 반사와 얕은 파도 마루의 투과광
    vec3 sky=texture(coast,vec2(st.x,.24-z*.55)+distort*1.8).rgb;
    sea=mix(sea,sky,.16*(1.-z));
    sea+=vec3(.02,.13,.12)*smoothstep(.004,.041,offset.z);
    sea*=.97+.23*normal.z;
    float shine=pow(max(0.,dot(normal,normalize(vec3(.11,1.,.19)))),140.);
    float path=exp(-14.*pow(abs(uv.x-sun.x),2.));
    sea+=vec3(1.,.94,.7)*shine*(.12+.85*path)*smoothstep(.24,.82,grain);
    float foam=smoothstep(.032,.049,offset.z+.022*(grain-.5));
    sea=mix(sea,vec3(.86,1.,1.),foam*.46);
    base=mix(base,sea,water);
  }
  float angle=atan(ray.y,ray.x);
  float shafts=noise(vec2(angle*15.,t*.07));
  float glow=max(0.,1.-length(ray)*1.65);
  base+=vec3(1.,.78,.44)*glow*glow*(.11+.21*shafts);
  base=(base-.5)*1.045+.5;
  color=vec4(base,1.);
}`;

export function mountSea(canvas:HTMLCanvasElement,weather:RaceWeather){
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:false,depth:false,powerPreference:"low-power"});
  if(!gl)return;
  const program=gl.createProgram();
  if(!program)return;
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(kind);
    if(!shader){gl.deleteProgram(program);return;}
    gl.shaderSource(shader,weather==="sun"?source:source.replace("(.11+.21*shafts)","0."));
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return;}
  gl.useProgram(program);
  const time=gl.getUniformLocation(program,"t"), travel=gl.getUniformLocation(program,"travel");
  const texture=gl.createTexture();
  if(!texture){gl.deleteProgram(program);return;}
  const image=new Image();
  let ready=false,last=-Infinity;
  image.onload=()=>{
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    ready=true;
  };
  const framing=gl.getUniformLocation(program,"framing");
  let wide:boolean|undefined;
  return {
    draw(now:number,d:number,w:number,h:number){
      if(wide!==(w>h)){
        wide=w>h;
        image.src=weather!=="sun"?"/drive-"+weather+".webp":wide?"/drive-coast.webp":"/drive-lagoon.webp";
      }
      if(!ready||now-last<16||gl.isContextLost())return;
      last=now;
      const scale=Math.min(devicePixelRatio,2.5,Math.sqrt(1600000/(w*h)));
      const width=Math.round(w*scale),height=Math.round(h*scale);
      if(canvas.width!==width||canvas.height!==height){
        canvas.width=width;canvas.height=height;
        gl.viewport(0,0,width,height);
      }
      const crop=wide||weather!=="sun"?Math.min(.94,w/h/2.345):1;
      const heading=.322*Math.cos(d*.023)+.184*Math.cos(d*.046);
      gl.uniform2f(framing,crop,Math.min(.12,(1-crop)*.88)*heading);
      gl.uniform1f(time,now*.001);
      gl.uniform1f(travel,d);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){image.onload=null;gl.deleteTexture(texture);gl.deleteProgram(program);}
  };
}
