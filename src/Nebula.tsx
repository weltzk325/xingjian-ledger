import type { RefObject } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { animate, calm } from './spring'

/** 天空的状态，由轴轮和手指随时改写，画面每帧自己来读，不触发重绘组件。 */
export interface Sky {
  /** 月份位置，带小数，星云随它平移。 */
  pos: number
  /** 失焦程度，0 清晰，1 全虚。 */
  blur: number
  /** 手指在视口里的位置，on 为 1 时星尘绕开。 */
  x: number
  y: number
  on: number
}
const vertex = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'
/**
 * 隔着圆镜看星云：域扭曲的噪声做云，脊状噪声做丝，中间一处亮核，暗尘横过去。
 * 每个月偏蓝还是偏金不一样，翻到哪个月都是另一片天。越靠边折得越弯，两侧带一点色散。
 */
const fragment = `precision highp float;
uniform vec2 r;uniform float t,m,f;uniform vec3 p;
const mat2 R=mat2(1.6,1.2,-1.2,1.6);
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=R*p;a*=.5;}return s;}
float silk(vec2 p){float a=.55,s=0.;for(int i=0;i<4;i++){float v=1.-abs(2.*n(p)-1.);s+=a*v*v;p=R*p+3.1;a*=.5;}return s;}
float star(vec2 p,float k,float big){vec2 i=floor(p),u=fract(p)-.5;float q=h(i);
if(q<k)return 0.;vec2 o=(vec2(h(i+3.1),h(i+7.7))-.5)*.5;u-=o;float d=length(u);
float s=mix(.05,.20,f),b=smoothstep(s,0.,d);
b+=big*(1.-f)*(exp(-abs(u.x)*60.)*exp(-abs(u.y)*9.)+exp(-abs(u.y)*60.)*exp(-abs(u.x)*9.))*.55;
return b*mix(1.,.25,f)*(.6+.4*sin(t*(.7+q)+q*40.));}
void main(){
vec2 o=gl_FragCoord.xy/r*2.-1.;float k=min(1.,dot(o,o));
vec2 uv=.5+o*.5*(.82+.62*k*k*k);
vec2 d=uv-p.xy;float e=exp(-dot(d,d)*26.)*p.z;float s=sin(e*3.4),c=cos(e*3.4);
vec2 w=p.xy+mat2(c,-s,s,c)*d*(1.-e*.55);
vec2 q=w*1.75+vec2(m*.62,m*.09);
float a=fbm(q+vec2(t*.030,-t*.018));
float b=fbm(q*1.1+2.5*a+vec2(-t*.022,t*.014)+7.);
float g=silk(q*1.25+1.7*b+vec2(4.,t*.012));
float warm=.5+.5*sin(m*2.1+.6);
vec2 z=w-vec2(.60+.10*sin(m*1.3),.60+.08*cos(m*1.9));
float core=exp(-dot(z,z)*(7.+5.*a));
float cloud=smoothstep(.26,.66,b);
float dust=smoothstep(.52,.74,fbm(q*2.1-1.8*b+3.))*(1.-.7*core);
vec3 cold=mix(vec3(.05,.22,.52),vec3(.04,.30,.46),warm);
vec3 col=vec3(.022,.036,.072)+cold*cloud*(.78+1.05*core);
col+=vec3(.24,.58,.86)*pow(g,2.2)*cloud*(.95+.5*core);
float ember=smoothstep(.52,.75,fbm(q*.8+1.3*a+vec2(11.,2.)));
col=mix(col,vec3(.86,.47,.20)*(.10+1.25*pow(g,1.7)+.35*core)*(.35+cloud),ember*mix(.45,.80,warm));
col+=vec3(.66,.74,.90)*core*core*(.22+.60*g);
col*=1.-.66*dust;
float edge=smoothstep(.70,.98,k);
col+=vec3(.78,.86,1.)*(star(w*24.+m*3.,.90,0.)*.6+star(w*9.+m*2.+9.,.93,1.));
col+=vec3(.06,.10,.16)*e;
vec2 dir=o/max(.001,length(o));
col+=edge*(vec3(.10,.19,.34)*max(0.,dot(dir,vec2(-.55,.83)))+vec3(.22,.13,.07)*max(0.,dot(dir,vec2(.6,-.8))));
col*=.95/(1.+1.05*dot(col,vec3(.3,.5,.2)));
gl_FragColor=vec4(col*(1.-.34*smoothstep(.55,1.,k)),1.);}`

/** 流动的星云。每秒 30 帧、半分辨率；画不了就留着背后静止的星空。 */
export function Nebula({ sky }: { sky: RefObject<Sky> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [broken, fail] = useState(false)
  useEffect(() => {
    const el = ref.current!
    const gl = el.getContext('webgl', { antialias: false, powerPreference: 'low-power' })
    if (!gl) {
      fail(true)
      return
    }
    const program = gl.createProgram()!
    for (const [type, code] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, code)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      fail(true)
      return
    }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.bindAttribLocation(program, 0, 'a')
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'a'), 2, gl.FLOAT, false, 0, 0)
    const at = Object.fromEntries(
      'rtmfp'.split('').map((k) => [k, gl.getUniformLocation(program, k)]),
    )
    const touch = { x: 0.5, y: 0.5, on: 0 }
    let time = 40
    function draw(dt: number) {
      const { pos, blur, x, y, on } = sky.current!
      const w = Math.round(el.clientWidth / 2)
      const h = Math.round(el.clientHeight / 2)
      if (!w) return
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
        gl!.viewport(0, 0, w, h)
      }
      time += dt
      const ease = 1 - Math.exp(-dt * 7)
      const box = el.getBoundingClientRect()
      if (on) {
        // 刚碰到时直接从手指处起，不从上次的位置飞过来
        const k = touch.on < 0.05 ? 1 : ease
        touch.x += ((x - box.left) / box.width - touch.x) * k
        touch.y += ((box.bottom - y) / box.width - touch.y) * k
      }
      touch.on += (on - touch.on) * (on ? ease : ease * 0.35)
      gl!.uniform2f(at.r, w, h)
      gl!.uniform1f(at.t, time)
      gl!.uniform1f(at.m, pos % 1200)
      gl!.uniform1f(at.f, blur)
      gl!.uniform3f(at.p, touch.x, touch.y, touch.on)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    }
    let stop = () => {}
    if (calm()) {
      // 不要动态时只画一张，换月时再画
      draw(0)
      let last = sky.current!.pos
      const id = setInterval(() => {
        if (last !== sky.current!.pos) {
          last = sky.current!.pos
          draw(0)
        }
      }, 200)
      stop = () => clearInterval(id)
    } else
      stop = animate((dt) => {
        const { blur, on } = sky.current!
        // 滚出屏幕就不画
        if (el.getBoundingClientRect().bottom <= 0) return 250
        draw(Math.min(dt, 0.1))
        // 平时每秒 30 帧，转动和触摸时跟满帧
        return blur || on || touch.on > 0.02 ? undefined : 30
      })
    const lost = (e: Event) => {
      e.preventDefault()
      stop()
      fail(true)
    }
    el.addEventListener('webglcontextlost', lost)
    return () => {
      stop()
      el.removeEventListener('webglcontextlost', lost)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])
  return broken ? null : <canvas ref={ref} class="nebula" aria-hidden="true" />
}
