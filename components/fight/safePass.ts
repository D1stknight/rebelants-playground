// components/fight/safePass.ts — first step of the film look in Faction Wars and Hive Descent
import { ShaderMaterial } from "three";
import { ShaderPass } from "postprocessing";

// one bad pixel would be blown up into a flash of the whole screen by the glow: whatever is not a plain colour becomes black
export const makeSafe = () => new ShaderPass(new ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { inputBuffer: { value: null } }, vertexShader: "varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}", fragmentShader: "varying vec2 u;uniform sampler2D inputBuffer;void main(){vec4 c=texture2D(inputBuffer,u);bvec3 ok=greaterThanEqual(c.rgb,vec3(0.));gl_FragColor=vec4(ok.r?min(c.r,7.):0.,ok.g?min(c.g,7.):0.,ok.b?min(c.b,7.):0.,c.a>=0.?min(c.a,1.):1.);}" }), "inputBuffer");
