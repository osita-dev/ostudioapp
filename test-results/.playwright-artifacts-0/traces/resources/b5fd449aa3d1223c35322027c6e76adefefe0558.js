const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/WebGPURenderer-BlPQMu03.js","assets/index-DM3pMqtl.js","assets/index-CUO9PFcY.js","assets/index-CHKM9c4v.css","assets/RenderTargetSystem-Cft29xsn.js","assets/defaultFilter.vert-r_wpwmFx.js","assets/CanvasPool-rsHfmBfy.js","assets/getTexelRangeRects-BORIx3R3.js","assets/getTextureBatchBindGroup-B_5ldonu.js","assets/WebGLRenderer-BoGOhkWh.js","assets/CanvasRenderer-DwEYfyO9.js","assets/canvasUtils-C8PLstin.js"])))=>i.map(i=>d[i]);
import{e as W,c as E,E as Ae,u as Ge,f as D,d as O,h as $,a as K,G as Ue,D as te,U as Ye,b as ie,j as Y,k as U,T as k}from"./index-DM3pMqtl.js";import{_ as Q,c as _,g as Me,p as Xe,a as ae,e as Le,b as We,d as qe,f as He,h as Ne,t as Ve,i as De,j as $e,s as je,k as Ze,l as Je,m as Ke,v as Qe,n as et}from"./index-CUO9PFcY.js";import{G as ue,a as ce,F as M,R as re,v as V,U as tt}from"./defaultFilter.vert-r_wpwmFx.js";const ne=[];W.handleByNamedList(E.Environment,ne);async function rt(n){if(!n)for(let e=0;e<ne.length;e++){const t=ne[e];if(t.value.test()){await t.value.load();return}}}let L;function nt(){if(typeof L=="boolean")return L;try{L=new Function("param1","param2","param3","return param1[param2] === param3;")({a:"b"},"a","b")===!0}catch{L=!1}return L}var fe=(n=>(n[n.NONE=0]="NONE",n[n.COLOR=16384]="COLOR",n[n.STENCIL=1024]="STENCIL",n[n.DEPTH=256]="DEPTH",n[n.COLOR_DEPTH=16640]="COLOR_DEPTH",n[n.COLOR_STENCIL=17408]="COLOR_STENCIL",n[n.DEPTH_STENCIL=1280]="DEPTH_STENCIL",n[n.ALL=17664]="ALL",n))(fe||{});class st{constructor(e){this.items=[],this._name=e}emit(e,t,r,s,i,o,a,f){const{name:g,items:c}=this;for(let h=0,m=c.length;h<m;h++)c[h][g](e,t,r,s,i,o,a,f);return this}add(e){return e[this._name]&&(this.remove(e),this.items.push(e)),this}remove(e){const t=this.items.indexOf(e);return t!==-1&&this.items.splice(t,1),this}contains(e){return this.items.indexOf(e)!==-1}removeAll(){return this.items.length=0,this}destroy(){this.removeAll(),this.items=null,this._name=null}get empty(){return this.items.length===0}get name(){return this._name}}const it=["init","destroy","contextChange","resolutionChange","resetState","renderEnd","renderStart","render","update","postrender","prerender"],he=class de extends Ae{constructor(e){super(),this.tick=0,this.uid=Ge("renderer"),this.runners=Object.create(null),this.renderPipes=Object.create(null),this._initOptions={},this._systemsHash=Object.create(null),this.type=e.type,this.name=e.name,this.config=e;const t=[...it,...this.config.runners??[]];this._addRunners(...t),this._unsafeEvalCheck()}async init(e={}){const t=e.skipExtensionImports===!0?!0:e.manageImports===!1;await rt(t),!t&&this.config.loaders&&await Promise.all(this.config.loaders.map(r=>r.value.load())),this._addSystems(this.config.systems),this._addPipes(this.config.renderPipes,this.config.renderPipeAdaptors);for(const r in this._systemsHash)e={...this._systemsHash[r].constructor.defaultOptions,...e};e={...de.defaultOptions,...e},this._roundPixels=e.roundPixels?1:0;for(let r=0;r<this.runners.init.items.length;r++)await this.runners.init.items[r].init(e);this._initOptions=e}render(e,t){this.tick++;let r=e;if(r instanceof D&&(r={container:r},t&&(O($,"passing a second argument is deprecated, please use render options instead"),r.target=t.renderTexture)),r.target||(r.target=this.view.renderTarget),r.target===this.view.renderTarget&&(this._lastObjectRendered=r.container,r.clearColor??(r.clearColor=this.background.colorRgba),r.clear??(r.clear=this.background.clearBeforeRender)),r.clearColor){const s=Array.isArray(r.clearColor)&&r.clearColor.length===4;r.clearColor=s?r.clearColor:K.shared.setValue(r.clearColor).toArray()}r.transform||(r.container.updateLocalTransform(),r.transform=r.container.localTransform),r.container.visible&&(r.container.enableRenderGroup(),this.runners.prerender.emit(r),this.runners.renderStart.emit(r),this.runners.render.emit(r),this.runners.renderEnd.emit(r),this.runners.postrender.emit(r))}resize(e,t,r){const s=this.view.resolution;this.view.resize(e,t,r),this.emit("resize",this.view.screen.width,this.view.screen.height,this.view.resolution),r!==void 0&&r!==s&&this.runners.resolutionChange.emit(r)}clear(e={}){const t=this;e.target||(e.target=t.renderTarget.renderTarget),e.clearColor||(e.clearColor=this.background.colorRgba),e.clear??(e.clear=fe.ALL);const{clear:r,clearColor:s,target:i,mipLevel:o,layer:a}=e;K.shared.setValue(s??this.background.colorRgba),t.renderTarget.clear(i,r,K.shared.toArray(),o??0,a??0)}get resolution(){return this.view.resolution}set resolution(e){this.view.resolution=e,this.runners.resolutionChange.emit(e)}get width(){return this.view.texture.frame.width}get height(){return this.view.texture.frame.height}get canvas(){return this.view.canvas}get lastObjectRendered(){return this._lastObjectRendered}get renderingToScreen(){return this.renderTarget.renderingToScreen}get screen(){return this.view.screen}_addRunners(...e){e.forEach(t=>{this.runners[t]=new st(t)})}_addSystems(e){let t;for(t in e){const r=e[t];this._addSystem(r.value,r.name)}}_addSystem(e,t){const r=new e(this);if(this[t])throw new Error(`Whoops! The name "${t}" is already in use`);this[t]=r,this._systemsHash[t]=r;for(const s in this.runners)this.runners[s].add(r);return this}_addPipes(e,t){const r=t.reduce((s,i)=>(s[i.name]=i.value,s),{});e.forEach(s=>{const i=s.value,o=s.name,a=r[o];this.renderPipes[o]=new i(this,a?new a:null),this.runners.destroy.add(this.renderPipes[o])})}destroy(e=!1){this.runners.destroy.items.reverse(),this.runners.destroy.emit(e),(e===!0||typeof e=="object"&&e.releaseGlobalResources)&&Ue.release(),Object.values(this.runners).forEach(t=>{t.destroy()}),this._systemsHash=null,this.renderPipes=null,this.removeAllListeners()}generateTexture(e){return this.textureGenerator.generateTexture(e)}get roundPixels(){return!!this._roundPixels}_unsafeEvalCheck(){if(!nt())throw new Error("Current environment does not allow unsafe-eval, please use pixi.js/unsafe-eval module to enable support.")}resetState(){this.runners.resetState.emit()}};he.defaultOptions={resolution:1,failIfMajorPerformanceCaveat:!1,roundPixels:!1};let pe=he,H;function at(n){return H!==void 0||(H=(()=>{const e={stencil:!0,failIfMajorPerformanceCaveat:n??pe.defaultOptions.failIfMajorPerformanceCaveat};try{if(!te.get().getWebGLRenderingContext())return!1;let r=te.get().createCanvas().getContext("webgl",e);const s=!!r?.getContextAttributes()?.stencil;if(r){const i=r.getExtension("WEBGL_lose_context");i&&i.loseContext()}return r=null,s}catch{return!1}})()),H}let N;async function ot(n={}){return N!==void 0||(N=await(async()=>{const e=te.get().getNavigator().gpu;if(!e)return!1;try{return await(await e.requestAdapter(n)).requestDevice(),!0}catch{return!1}})()),N}const oe=["webgl","webgpu","canvas"];async function lt(n){let e=[];n.preference?Array.isArray(n.preference)?e=n.preference.slice():(e.push(n.preference),oe.forEach(i=>{i!==n.preference&&e.push(i)})):e=oe.slice();let t,r={};for(let i=0;i<e.length;i++){const o=e[i];if(o==="webgpu"&&await ot()){const{WebGPURenderer:a}=await Q(async()=>{const{WebGPURenderer:f}=await import("./WebGPURenderer-BlPQMu03.js");return{WebGPURenderer:f}},__vite__mapDeps([0,1,2,3,4,5,6,7,8]));t=a,r={...n,...n.webgpu};break}else if(o==="webgl"&&at(n.failIfMajorPerformanceCaveat??pe.defaultOptions.failIfMajorPerformanceCaveat)){const{WebGLRenderer:a}=await Q(async()=>{const{WebGLRenderer:f}=await import("./WebGLRenderer-BoGOhkWh.js");return{WebGLRenderer:f}},__vite__mapDeps([9,1,2,3,4,5,6,7]));t=a,r={...n,...n.webgl};break}else if(o==="canvas"){const{CanvasRenderer:a}=await Q(async()=>{const{CanvasRenderer:f}=await import("./CanvasRenderer-DwEYfyO9.js");return{CanvasRenderer:f}},__vite__mapDeps([10,1,2,3,4,5,6,11,8]));t=a,r={...n,...n.canvasOptions};break}}if(delete r.webgpu,delete r.webgl,delete r.canvasOptions,!t)throw new Error("No available renderer for the current environment");const s=new t;return await s.init(r),s}const ge="8.23.0";class me{static init(){globalThis.__PIXI_APP_INIT__?.(this,ge)}static destroy(){}}me.extension=E.Application;class ut{constructor(e){this._renderer=e}init(){globalThis.__PIXI_RENDERER_INIT__?.(this._renderer,ge)}destroy(){this._renderer=null}}ut.extension={type:[E.WebGLSystem,E.WebGPUSystem],name:"initHook",priority:-10};class ve{static init(e){Object.defineProperty(this,"resizeTo",{configurable:!0,set(t){globalThis.removeEventListener("resize",this.queueResize),this._resizeTo=t,t&&(globalThis.addEventListener("resize",this.queueResize),this.resize())},get(){return this._resizeTo}}),this.queueResize=()=>{this._resizeTo&&(this._cancelResize(),this._resizeId=requestAnimationFrame(()=>this.resize()))},this._cancelResize=()=>{this._resizeId&&(cancelAnimationFrame(this._resizeId),this._resizeId=null)},this.resize=()=>{if(!this._resizeTo)return;this._cancelResize();let t,r;if(this._resizeTo===globalThis.window)t=globalThis.innerWidth,r=globalThis.innerHeight;else{const{clientWidth:s,clientHeight:i}=this._resizeTo;t=s,r=i}this.renderer.resize(t,r),this.render()},this._resizeId=null,this._resizeTo=null,this.resizeTo=e.resizeTo||null}static destroy(){globalThis.removeEventListener("resize",this.queueResize),this._cancelResize(),this._cancelResize=null,this.queueResize=null,this.resizeTo=null,this.resize=null}}ve.extension=E.Application;class be{static init(e){e=Object.assign({autoStart:!0,sharedTicker:!1},e),Object.defineProperty(this,"ticker",{configurable:!0,set(t){this._ticker&&this._ticker.remove(this.render,this),this._ticker=t,t&&t.add(this.render,this,Ye.LOW)},get(){return this._ticker}}),this.stop=()=>{this._ticker.stop()},this.start=()=>{this._ticker.start()},this._ticker=null,this.ticker=e.sharedTicker?ie.shared:new ie,e.autoStart&&this.start()}static destroy(){if(this._ticker){const e=this._ticker;this.ticker=null,e.destroy()}}}be.extension=E.Application;W.add(ve);W.add(be);const xe=class se{constructor(...e){this.stage=new D,e[0]!==void 0&&O($,"Application constructor options are deprecated, please use Application.init() instead.")}async init(e){e={...e},this.stage||(this.stage=new D),this.renderer=await lt(e),se._plugins.forEach(t=>{t.init.call(this,e)})}render(){this.renderer.render({container:this.stage})}get canvas(){return this.renderer.canvas}get view(){return O($,"Application.view is deprecated, please use Application.canvas instead."),this.renderer.canvas}get screen(){return this.renderer.screen}get domContainerRoot(){return this.renderer.renderPipes.dom?._domElement}destroy(e=!1,t=!1){const r=se._plugins.slice(0);r.reverse(),r.forEach(s=>{s.destroy.call(this)}),this.stage.destroy(t),this.stage=null,this.renderer.destroy(e),this.renderer=null}};xe._plugins=[];let ye=xe;W.handleByList(E.Application,ye._plugins);W.add(me);const Se={5:[.153388,.221461,.250301],7:[.071303,.131514,.189879,.214607],9:[.028532,.067234,.124009,.179044,.20236],11:[.0093,.028002,.065984,.121703,.175713,.198596],13:[.002406,.009255,.027867,.065666,.121117,.174868,.197641],15:[489e-6,.002403,.009246,.02784,.065602,.120999,.174697,.197448]},ct=["in vec2 vBlurTexCoords[%size%];","uniform sampler2D uTexture;","uniform vec4 uInputClamp;","out vec4 finalColor;","void main(void)","{","    %blur%","}"].join(`
`);function ft(n){const e=Se[n],t=e.length;let r="";const s="finalColor = ",i="    + ",o="texture(uTexture, clamp(vBlurTexCoords[%index%], uInputClamp.xy, uInputClamp.zw)) * %value%";for(let a=0;a<n;a++){const f=a===0?s:i,g=a<t?a:n-a-1,c=o.replace("%index%",a.toString()).replace("%value%",e[g].toString());r+=`${f}${c}
`}return ct.replace("%blur%",`${r};`).replace("%size%",n.toString())}const ht=`
    in vec2 aPosition;

    uniform float uStrength;

    out vec2 vBlurTexCoords[%size%];

    uniform vec4 uInputSize;
    uniform vec4 uOutputFrame;
    uniform vec4 uOutputTexture;

    vec4 filterVertexPosition( void )
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;

    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

    vec2 filterTextureCoord( void )
    {
        return aPosition * (uOutputFrame.zw * uInputSize.zw);
    }

    void main(void)
    {
        gl_Position = filterVertexPosition();

        float pixelStrength = uInputSize.%dimension% * uStrength;

        vec2 textureCoord = filterTextureCoord();
        %blur%
    }`;function dt(n,e){const t=Math.ceil(n/2);let r=ht,s="",i;e?i="vBlurTexCoords[%index%] =  textureCoord + vec2(%sampleIndex% * pixelStrength, 0.0);":i="vBlurTexCoords[%index%] =  textureCoord + vec2(0.0, %sampleIndex% * pixelStrength);";for(let o=0;o<n;o++){let a=i.replace("%index%",o.toString());a=a.replace("%sampleIndex%",`${o-(t-1)}.0`),s+=a,s+=`
`}return r=r.replace("%blur%",s),r=r.replace("%size%",n.toString()),r=r.replace("%dimension%",e?"z":"w"),r}function pt(n,e){const t=dt(e,n),r=ft(e);return ue.from({vertex:t,fragment:r,name:`blur-${n?"horizontal":"vertical"}-pass-filter`})}var gt=`

struct GlobalFilterUniforms {
  uInputSize:vec4<f32>,
  uInputPixel:vec4<f32>,
  uInputClamp:vec4<f32>,
  uOutputFrame:vec4<f32>,
  uGlobalFrame:vec4<f32>,
  uOutputTexture:vec4<f32>,
};

struct BlurUniforms {
  uStrength:f32,
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler : sampler;

@group(1) @binding(0) var<uniform> blurUniforms : BlurUniforms;


struct VSOutput {
    @builtin(position) position: vec4<f32>,
    %blur-struct%
  };

fn filterVertexPosition(aPosition:vec2<f32>) -> vec4<f32>
{
    var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;

    position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

fn filterTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
    return aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
}

fn globalTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
  return  (aPosition.xy / gfu.uGlobalFrame.zw) + (gfu.uGlobalFrame.xy / gfu.uGlobalFrame.zw);
}

fn getSize() -> vec2<f32>
{
  return gfu.uGlobalFrame.zw;
}


@vertex
fn mainVertex(
  @location(0) aPosition : vec2<f32>,
) -> VSOutput {

  let filteredCord = filterTextureCoord(aPosition);

  let pixelStrength = gfu.uInputSize.%dimension% * blurUniforms.uStrength;

  return VSOutput(
   filterVertexPosition(aPosition),
    %blur-vertex-out%
  );
}

@fragment
fn mainFragment(
  @builtin(position) position: vec4<f32>,
  %blur-fragment-in%
) -> @location(0) vec4<f32> {

    var   finalColor = vec4(0.0);

    %blur-sampling%

    return finalColor;
}
`;function mt(n,e){const t=Se[e],r=t.length,s=[],i=[],o=[];for(let h=0;h<e;h++){s[h]=`@location(${h}) offset${h}: vec2<f32>,`,n?i[h]=`filteredCord + vec2(${h-r+1} * pixelStrength, 0.0),`:i[h]=`filteredCord + vec2(0.0, ${h-r+1} * pixelStrength),`;const m=h<r?h:e-h-1,P=t[m].toString();o[h]=`finalColor += textureSample(uTexture, uSampler,
            clamp(offset${h}, gfu.uInputClamp.xy, gfu.uInputClamp.zw)) * ${P};`}const a=s.join(`
`),f=i.join(`
`),g=o.join(`
`),c=gt.replace("%blur-struct%",a).replace("%blur-vertex-out%",f).replace("%blur-fragment-in%",a).replace("%blur-sampling%",g).replace("%dimension%",n?"z":"w");return ce.from({vertex:{source:c,entryPoint:"mainVertex"},fragment:{source:c,entryPoint:"mainFragment"}})}const Te=class _e extends M{constructor(e){e={..._e.defaultOptions,...e};const t=pt(e.horizontal,e.kernelSize),r=mt(e.horizontal,e.kernelSize);super({glProgram:t,gpuProgram:r,resources:{blurUniforms:{uStrength:{value:0,type:"f32"}}},...e}),this.horizontal=e.horizontal,this.legacy=e.legacy??!1,this._quality=0,this.quality=e.quality,this.blur=e.strength,this._blurUniforms=this.resources.blurUniforms,this._uniforms=this._blurUniforms.uniforms}apply(e,t,r,s){this.legacy?this._applyLegacy(e,t,r,s):this._applyOptimized(e,t,r,s)}_applyLegacy(e,t,r,s){if(this._uniforms.uStrength=this.strength/this.passes,this.passes===1)e.applyFilter(this,t,r,s);else{const i=Y.getSameSizeTexture(t);let o=t,a=i;this._state.blend=!1;const f=e.renderer.type===re.WEBGPU;for(let g=0;g<this.passes-1;g++){e.applyFilter(this,o,a,g===0?!0:f);const c=a;a=o,o=c}this._state.blend=!0,e.applyFilter(this,o,r,s),Y.returnTexture(i)}}_applyOptimized(e,t,r,s){if(this._uniforms.uStrength=this._calculateInitialStrength(),this.passes===1)e.applyFilter(this,t,r,s);else{const i=Y.getSameSizeTexture(t);let o=t,a=i;this._state.blend=!1;const f=e.renderer,g=f.type===re.WEBGPU,c=g?f.renderPipes.uniformBatch:null;for(let h=0;h<this.passes-1;h++){c&&this.groups[1].setResource(c.getUboResource(this._blurUniforms),0),e.applyFilter(this,o,a,g);const m=a;a=o,o=m,this._uniforms.uStrength*=.5}c&&this.groups[1].setResource(c.getUboResource(this._blurUniforms),0),this._state.blend=!0,e.applyFilter(this,o,r,s),Y.returnTexture(i)}}_calculateInitialStrength(){let e=1,t=.5;for(let r=1;r<this.passes;r++)e+=t*t,t*=.5;return this.strength/Math.sqrt(e)}get blur(){return this.strength}set blur(e){this.padding=1+Math.abs(e)*2,this.strength=e}get quality(){return this._quality}set quality(e){this._quality=e,this.passes=e}};Te.defaultOptions={strength:8,quality:4,kernelSize:5,legacy:!1};let ee=Te;class we extends M{constructor(...e){let t=e[0]??{};typeof t=="number"&&(O($,"BlurFilter constructor params are now options object. See params: { strength, quality, resolution, kernelSize }"),t={strength:t},e[1]!==void 0&&(t.quality=e[1]),e[2]!==void 0&&(t.resolution=e[2]||"inherit"),e[3]!==void 0&&(t.kernelSize=e[3])),t={...ee.defaultOptions,...t};const{strength:r,strengthX:s,strengthY:i,quality:o,...a}=t;super({...a,compatibleRenderers:re.BOTH,resources:{}}),this._repeatEdgePixels=!1,this.blurXFilter=new ee({horizontal:!0,...t}),this.blurYFilter=new ee({horizontal:!1,...t}),this.quality=o,this.strengthX=s??r,this.strengthY=i??r,this.repeatEdgePixels=!1}apply(e,t,r,s){const i=Math.abs(this.blurXFilter.strength),o=Math.abs(this.blurYFilter.strength);if(i&&o){const a=Y.getSameSizeTexture(t);this.blurXFilter.blendMode="normal",this.blurXFilter.apply(e,t,a,!0),this.blurYFilter.blendMode=this.blendMode,this.blurYFilter.apply(e,a,r,s),Y.returnTexture(a)}else o?(this.blurYFilter.blendMode=this.blendMode,this.blurYFilter.apply(e,t,r,s)):(this.blurXFilter.blendMode=this.blendMode,this.blurXFilter.apply(e,t,r,s))}updatePadding(){this._repeatEdgePixels?this.padding=0:this.padding=Math.max(Math.abs(this.blurXFilter.blur),Math.abs(this.blurYFilter.blur))*2}get strength(){if(this.strengthX!==this.strengthY)throw new Error("BlurFilter's strengthX and strengthY are different");return this.strengthX}set strength(e){this.blurXFilter.blur=this.blurYFilter.blur=e,this.updatePadding()}get quality(){return this.blurXFilter.quality}set quality(e){this.blurXFilter.quality=this.blurYFilter.quality=e}get strengthX(){return this.blurXFilter.blur}set strengthX(e){this.blurXFilter.blur=e,this.updatePadding()}get strengthY(){return this.blurYFilter.blur}set strengthY(e){this.blurYFilter.blur=e,this.updatePadding()}get blur(){return O("8.3.0","BlurFilter.blur is deprecated, please use BlurFilter.strength instead."),this.strength}set blur(e){O("8.3.0","BlurFilter.blur is deprecated, please use BlurFilter.strength instead."),this.strength=e}get blurX(){return O("8.3.0","BlurFilter.blurX is deprecated, please use BlurFilter.strengthX instead."),this.strengthX}set blurX(e){O("8.3.0","BlurFilter.blurX is deprecated, please use BlurFilter.strengthX instead."),this.strengthX=e}get blurY(){return O("8.3.0","BlurFilter.blurY is deprecated, please use BlurFilter.strengthY instead."),this.strengthY}set blurY(e){O("8.3.0","BlurFilter.blurY is deprecated, please use BlurFilter.strengthY instead."),this.strengthY=e}get repeatEdgePixels(){return this._repeatEdgePixels}set repeatEdgePixels(e){this._repeatEdgePixels=e,this.updatePadding()}}we.defaultOptions={strength:8,quality:4,kernelSize:5,legacy:!1};var vt=`
in vec2 vTextureCoord;
in vec4 vColor;

out vec4 finalColor;

uniform float uNoise;
uniform float uSeed;
uniform sampler2D uTexture;

float rand(vec2 co)
{
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

void main()
{
    vec4 color = texture(uTexture, vTextureCoord);
    float randomValue = rand(gl_FragCoord.xy * uSeed);
    float diff = (randomValue - 0.5) *  uNoise;

    // Un-premultiply alpha before applying the color matrix. See issue #3539.
    if (color.a > 0.0) {
        color.rgb /= color.a;
    }

    color.r += diff;
    color.g += diff;
    color.b += diff;

    // Premultiply alpha again.
    color.rgb *= color.a;

    finalColor = color;
}
`,le=`

struct GlobalFilterUniforms {
  uInputSize:vec4<f32>,
  uInputPixel:vec4<f32>,
  uInputClamp:vec4<f32>,
  uOutputFrame:vec4<f32>,
  uGlobalFrame:vec4<f32>,
  uOutputTexture:vec4<f32>,
};

struct NoiseUniforms {
  uNoise:f32,
  uSeed:f32,
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler : sampler;

@group(1) @binding(0) var<uniform> noiseUniforms : NoiseUniforms;

struct VSOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv : vec2<f32>
  };

fn filterVertexPosition(aPosition:vec2<f32>) -> vec4<f32>
{
    var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;

    position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

fn filterTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
    return aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
}

fn globalTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
  return  (aPosition.xy / gfu.uGlobalFrame.zw) + (gfu.uGlobalFrame.xy / gfu.uGlobalFrame.zw);  
}

fn getSize() -> vec2<f32>
{
  return gfu.uGlobalFrame.zw;
}
  
@vertex
fn mainVertex(
  @location(0) aPosition : vec2<f32>, 
) -> VSOutput {
  return VSOutput(
   filterVertexPosition(aPosition),
   filterTextureCoord(aPosition)
  );
}

fn rand(co:vec2<f32>) -> f32
{
  return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}



@fragment
fn mainFragment(
  @location(0) uv: vec2<f32>,
  @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {

    var pixelPosition =  globalTextureCoord(position.xy);// / (getSize());//-  gfu.uOutputFrame.xy);
  
    
    var sample = textureSample(uTexture, uSampler, uv);
    var randomValue =  rand(pixelPosition.xy * noiseUniforms.uSeed);
    var diff = (randomValue - 0.5) * noiseUniforms.uNoise;
  
    // Un-premultiply alpha before applying the color matrix. See issue #3539.
    if (sample.a > 0.0) {
      sample.r /= sample.a;
      sample.g /= sample.a;
      sample.b /= sample.a;
    }

    sample.r += diff;
    sample.g += diff;
    sample.b += diff;

    // Premultiply alpha again.
    sample.r *= sample.a;
    sample.g *= sample.a;
    sample.b *= sample.a;
    
    return sample;
}`;const Pe=class Ce extends M{constructor(e={}){e={...Ce.defaultOptions,...e};const t=ce.from({vertex:{source:le,entryPoint:"mainVertex"},fragment:{source:le,entryPoint:"mainFragment"}}),r=ue.from({vertex:V,fragment:vt,name:"noise-filter"}),{noise:s,seed:i,...o}=e;super({...o,gpuProgram:t,glProgram:r,resources:{noiseUniforms:new tt({uNoise:{value:1,type:"f32"},uSeed:{value:1,type:"f32"}})}}),this.noise=s,this.seed=i??Math.random()}get noise(){return this.resources.noiseUniforms.uniforms.uNoise}set noise(e){this.resources.noiseUniforms.uniforms.uNoise=e}get seed(){return this.resources.noiseUniforms.uniforms.uSeed}set seed(e){this.resources.noiseUniforms.uniforms.uSeed=e}};Pe.defaultOptions={noise:.5};let bt=Pe;const I=Object.freeze({flash:0,scale:1,offsetX:0,offsetY:0,glitch:0,seed:0,frozen:0});function q(n,e,t,r){if(!(e>0)||n<=0||n>=e)return 0;const s=Math.min(Math.max(t,0),e/2);if(n<s)return n/s;const i=(n-s)/(e-s);return Math.pow(1-i,r)}function xt(n){let e=0;for(let t=0;t<n.length;t+=1)e=e*31+n.charCodeAt(t)|0;return Math.abs(e)%1e4}const yt=(n,e)=>{const t=_.hits.flash,r=q(n,e.duration,t.attackSec,t.decay)*e.intensity;return{...I,flash:Math.min(1,Math.max(0,r))}},St=(n,e)=>{const t=_.hits.snapZoom,r=q(n,e.duration,t.attackSec,t.decay);return{...I,scale:1+t.peak*r*e.intensity}},Tt=(n,e)=>{const t=_.hits.zoomPunch,r=q(n,e.duration,t.attackSec,t.decay);return{...I,scale:1+t.peak*r*e.intensity}},_t=(n,e)=>{const t=_.hits.shake,r=q(n,e.duration,t.attackSec,t.decay),s=t.amplitudeRatio*r*e.intensity,i=2*Math.PI*t.frequency*n;return{...I,offsetX:s*Math.sin(i),offsetY:s*Math.sin(i*.85+1.3)}},wt=(n,e)=>{const t=_.hits.glitch,r=q(n,e.duration,t.attackSec,t.decay),s=Math.min(1,t.peak*r*e.intensity);return{...I,glitch:s,seed:(xt(e.id)+Math.floor(n*100))%1e4}},Pt=(n,e)=>({...I,frozen:n>=0&&n<e.duration?1:0}),Ct={flash:yt,"snap-zoom":St,"zoom-punch":Tt,shake:_t,glitch:wt,freeze:Pt};function Ot(n){return Ct[n]??null}function Oe(n,e){return e>=n.time&&e<n.time+n.duration}function Ft(n,e){return n.filter(t=>Oe(t,e))}function zt(n,e){if(!Oe(n,e))return{...I};const t=Ot(n.type);return t?t(e-n.time,n):{...I}}const It=`
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uAmount;
uniform float uSeed;
uniform float uRgb;
uniform float uSlice;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = vTextureCoord;
  float band = floor(uv.y * 14.0);
  float n = rand(vec2(band + 1.0, uSeed));
  float shift = (n > 0.6) ? (n - 0.5) * 2.0 * uSlice * uAmount : 0.0;
  vec2 suv = vec2(clamp(uv.x + shift, 0.0, 1.0), uv.y);

  vec4 base = texture(uTexture, suv);
  vec4 left = texture(uTexture, vec2(clamp(suv.x + uRgb * uAmount, 0.0, 1.0), suv.y));
  vec4 right = texture(uTexture, vec2(clamp(suv.x - uRgb * uAmount, 0.0, 1.0), suv.y));

  vec3 rgb = vec3(left.r, base.g, right.b);
  float a = base.a;
  if (a > 0.0) rgb /= a; // un-premultiply, mix channels, re-premultiply
  rgb *= a;
  finalColor = vec4(rgb, a);
}
`,Rt=`
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uStrength;
uniform float uInner;

void main() {
  vec4 color = texture(uTexture, vTextureCoord);
  if (color.a > 0.0) color.rgb /= color.a;
  float d = length(vTextureCoord - vec2(0.5)) / 0.70710678; // 0 centre, 1 corner
  float f = smoothstep(uInner, 1.0, d);
  color.rgb *= 1.0 - uStrength * f;
  color.rgb *= color.a;
  finalColor = color;
}
`,kt=`
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uSat;
uniform float uContrast;
uniform float uWarmth;
uniform float uDesat;

void main() {
  vec4 color = texture(uTexture, vTextureCoord);
  if (color.a > 0.0) color.rgb /= color.a;

  vec3 c = color.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); // Rec. 709 luma
  c = mix(vec3(l), c, uSat);                      // saturate
  c = (c - 0.5) * uContrast + 0.5;                // contrast at mid grey
  c += vec3(uWarmth, uWarmth * 0.35, -uWarmth);   // warmth (warm shift)
  float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, vec3(l2), uDesat);                   // desaturate toward grey

  color.rgb = clamp(c, 0.0, 1.0) * color.a;
  finalColor = color;
}
`;function Fe(n,e){return n.filter(t=>e>=t.start&&e<t.start+t.duration)}function ze(n){return Le(n.sections,We(n))}function Ie(n,e){if(!n.details.logoMediaId||!(n.resolved?Me(n.resolved.recipeId):null)?.text.endCard)return!1;const r=ze(n);return r!==null&&e>=r.start&&e<r.end}function Et(n,e){const t=_.text.fonts.find(r=>r.id===n)??_.text.fonts[0];return`${t.weight} ${Math.round(e)}px ${t.family}`}function Bt(n,e,t,r,s){n.clearRect(0,0,r,s);const i=Fe(e.text,t),o=Ie(e,t)?ze(e):null,a=o?Xe(e.details.logoMediaId):null;if(i.length===0&&!a)return;const f=_.text.sizeRatio*s,g=_.text.strokeRatio*f;if(n.save(),o&&a&&a.width>0&&a.height>0){const c=ae("fade-up")?.(t-o.start,{durationSec:o.end-o.start}),h=Math.min(1,Math.max(0,c?.alpha??1));if(h>.001){const m=_.text.endCard.logo,P=Math.min(m.heightRatio*s/a.height,m.maxWidthRatio*r/a.width),B=a.width*P,A=a.height*P;n.globalAlpha=h,n.drawImage(a.source,(r-B)/2,m.y*s-A/2,B,A),n.globalAlpha=1}}n.textAlign="center",n.textBaseline="middle";for(const c of i){if(c.text.length===0)continue;const m=ae(c.animation.id)?.(t-c.start,{durationSec:c.duration,...c.animation.params??{}});if(!m||m.alpha<=.001)continue;let P=c.text;if(c.animation.id==="typewriter"){const B=Math.floor(m.typeProgress*c.text.length+1e-9);if(P=c.text.slice(0,B),P.length===0)continue}n.save(),n.globalAlpha=Math.min(1,Math.max(0,m.alpha)),n.font=Et(c.fontId,f),n.translate(c.position.x*r+m.dx*r,c.position.y*s+m.dy*s),n.scale(m.scale,m.scale),n.lineJoin="round",g>0&&(n.lineWidth=g,n.strokeStyle="rgba(0, 0, 0, 0.45)",n.strokeText(P,0,0)),n.fillStyle=c.color,n.fillText(P,0,0),n.restore()}n.restore()}function At(){const n=getComputedStyle(document.documentElement).getPropertyValue("--preview-bg").trim();return n?`hsl(${n})`:"hsl(0 0% 100%)"}async function Gt(n,e){const t=new ye;await t.init({width:e.width,height:e.height,background:At(),antialias:!0,preserveDrawingBuffer:e.preserveDrawingBuffer??!1,resolution:1,preference:"webgl"}),t.ticker.stop();const r=t.canvas;e.container&&(r.style.display="block",r.style.maxWidth="100%",r.style.maxHeight="100%",e.container.appendChild(r));const s=t.screen.width,i=t.screen.height,o=new U(k.EMPTY),a=new U(k.EMPTY),f=new U(k.EMPTY),g=new U(k.EMPTY),c=new U(k.EMPTY);for(const l of[o,a,f,g,c])l.anchor.set(.5),l.visible=!1;c.position.set(s/2,i/2);const h=Math.max(1,_.canvas.backgroundBlur.radiusRatio*i),m=[],P=()=>{const l=new we({strength:h,quality:_.canvas.backgroundBlur.quality});return m.push(l),l};f.filters=[P()],g.filters=[P()];const B=1+2*_.canvas.backgroundBlur.radiusRatio,A=new D;A.addChild(f,o,g,a,c),t.stage.addChild(A);const F=new U(k.WHITE);F.anchor.set(.5),F.position.set(s/2,i/2),F.width=s,F.height=i,F.visible=!1,t.stage.addChild(F);const b={scale:1,offsetX:0,offsetY:0,flash:0,glitch:0,seed:0},Re=(l,u)=>{b.scale=1,b.offsetX=0,b.offsetY=0,b.flash=0,b.glitch=0,b.seed=0;for(const d of Ft(l.hits,u)){const v=zt(d,u);b.scale*=v.scale,b.offsetX+=v.offsetX,b.offsetY+=v.offsetY,v.flash>b.flash&&(b.flash=v.flash),v.glitch>=b.glitch&&(b.glitch=v.glitch,b.seed=v.seed)}},X=new Map;function j(l){if(l==="grain")return null;let u=X.get(l);return!u&&l==="glitch"&&(u=M.from({gl:{vertex:V,fragment:It},resources:{glitch:{uAmount:{value:0,type:"f32"},uSeed:{value:0,type:"f32"},uRgb:{value:_.effects.glitch.rgbShift,type:"f32"},uSlice:{value:_.effects.glitch.sliceShift,type:"f32"}}}}),X.set(l,u),m.push(u)),!u&&l==="vignette"&&(u=M.from({gl:{vertex:V,fragment:Rt},resources:{vignette:{uStrength:{value:_.effects.vignette.strength,type:"f32"},uInner:{value:_.effects.vignette.innerRadius,type:"f32"}}}}),X.set(l,u),m.push(u)),!u&&l==="grade"&&(u=M.from({gl:{vertex:V,fragment:kt},resources:{grade:{uSat:{value:1,type:"f32"},uContrast:{value:1,type:"f32"},uWarmth:{value:0,type:"f32"},uDesat:{value:0,type:"f32"}}}}),X.set(l,u),m.push(u)),u??null}let R=null,G=null,z=null;function ke(){return z||(typeof document>"u"?null:(G=document.createElement("canvas"),G.width=s,G.height=i,z=k.from(G),c.texture=z,z))}const Z=(l,u,d,v)=>{const T=n.getTexture(d.mediaId);if(!T||T.orig.width<=0||T.orig.height<=0){u.visible=!1,l.visible=!1;return}n.touch?.(d.mediaId);const C=Math.min(s/T.orig.width,i/T.orig.height),w=$e(d.camera.id),x=w?w(v-d.start,{...d.camera.params??{},durationSec:d.duration}):{zoom:1,offsetX:0,offsetY:0};let y=x.offsetX,p=x.offsetY;if(d.effect?.id==="shake"){const S=je(v-d.start,{...d.effect.params??{}});y+=S.offsetX*s,p+=S.offsetY*i}if(u.texture=T,u.scale.set(C*x.zoom*b.scale),u.position.set(s/2+y+b.offsetX*s,i/2+p+b.offsetY*i),u.visible=!0,d.fill==="blur"){const S=Math.max(s/T.orig.width,i/T.orig.height);l.texture=T,l.scale.set(S*B),l.position.set(s/2,i/2),l.visible=!0,l.alpha=u.alpha}else l.visible=!1},Ee=(l,u,d)=>{const v=[];if(d){const p=j("grade");if(p){const S=p.resources.grade.uniforms;S.uSat=d.saturate,S.uContrast=d.contrast,S.uWarmth=d.warmth,S.uDesat=d.desaturate,v.push(p)}}const T=l?.effect?.id??null,C=l?.effect?.params??{};let w=0,x=0;if(T&&l&&Ze(T)){if(T==="grain"){const p=Je(u-l.start,C);R??=new bt({noise:p.amount,seed:p.seed}),R.noise=p.amount,R.seed=p.seed,v.push(R)}else if(T==="glitch"){const p=Ke(u-l.start,C);w=p.amount,x=p.seed}else if(T==="vignette"){const p=j("vignette");if(p){const S=Qe(u-l.start,C),J=p.resources.vignette.uniforms;J.uStrength=S.strength,v.push(p)}}}const y=Math.max(w,b.glitch);if(y>0){const p=j("glitch");if(p){const S=p.resources.glitch.uniforms;S.uAmount=y,S.uSeed=b.glitch>=w?b.seed:x,v.push(p)}}A.filters=v.length>0?v:null},Be=(l,u)=>{if(!Ie(l,u)&&Fe(l.text,u).length===0){c.visible=!1;return}const d=ke(),v=G?.getContext("2d");if(!d||!v){c.visible=!1;return}l.details.logoMediaId&&et(l.details.logoMediaId),Bt(v,l,u,s,i),d.source.update(),c.visible=!0};return{renderFrame:(l,u)=>{Re(l,u);const d=qe(l),v=d?He(d.id):null,T=d&&v?v(u,d.params??{}):null,C=l.slots;let w=Ne(C,u);w<0&&C.length>0&&(w=C.length-1);const x=w>=0?C[w]:null,y=x&&w>0?C[w-1]:null,p=x&&y?Ve(y,x):0,S=y?.transitionOut?De(y.transitionOut.id):null,J=x!==null&&y!==null&&S!==null&&y.transitionOut!==null&&p>0&&u>=x.start&&u-x.start<p;x&&J&&y&&S&&y.transitionOut?(Z(f,o,y,Math.min(u,y.start+y.duration)),Z(g,a,x,u),a.alpha=S.alpha(u-x.start,{...y.transitionOut.params??{},durationSec:p}),f.alpha=o.alpha,g.alpha=a.alpha):x?(o.visible=!1,f.visible=!1,Z(g,a,x,u),a.alpha=1,g.alpha=1):(o.visible=!1,a.visible=!1,f.visible=!1,g.visible=!1),Ee(x,u,T),Be(l,u),F.alpha=b.flash,F.visible=b.flash>0,t.render()},canvas:r,destroy:()=>{r.remove(),z&&(z.destroy(!0),z=null,G=null),t.destroy(!1,{children:!0});for(const l of m)l.destroy();R&&(R.destroy(),R=null),X.clear()}}}const Lt=Object.freeze(Object.defineProperty({__proto__:null,createStage:Gt},Symbol.toStringTag,{value:"Module"}));export{pe as A,fe as C,ut as R,st as S,ge as V,Lt as s,nt as u};
