/* Making Tideway · Two native 3D studies. No downloads beyond this folder. */
(() => {
  'use strict'
  const id=name=>document.getElementById(name)
  const T=(en,cn)=>document.documentElement.lang.startsWith('zh')?cn:en
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
  const lightMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
  const mark=(input)=>input.style.setProperty('--handle',input.value+'%')
  function watch(node,on,margin='0px'){
    if(!('IntersectionObserver' in window)){on(true);return}
    const ob=new IntersectionObserver(items=>on(items[0].isIntersecting,ob),{rootMargin:margin})
    ob.observe(node)
  }
  function awake(node,run){
    watch(node,(yes,observer)=>{if(yes){observer?.disconnect();run()}},'720px 0px')
  }
  function fit(canvas,max,density){
    const ratio=Math.min(devicePixelRatio||1,density,max/Math.max(canvas.clientWidth,1))
    const w=Math.max(1,Math.round(canvas.clientWidth*ratio))
    const h=Math.max(1,Math.round(canvas.clientHeight*ratio))
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h}
    return w/h
  }
  function unveil(c){
    if(c.classList.contains('ready'))return
    c.classList.add('ready')
    c.parentNode.classList.add('live')
  }
  function viewCanvas(c){
    const gl=c.getContext('webgl2',{alpha:false,antialias:true,depth:true,powerPreference:'low-power',premultipliedAlpha:false})
    if(gl){
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.depthFunc(gl.LEQUAL)
      gl.clearColor(.987,.994,1.,1.)
    }
    return gl
  }
  function program(gl,vs,fs){
    const p=gl.createProgram()
    function compile(type,code){
      const s=gl.createShader(type)
      gl.shaderSource(s,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+code)
      gl.compileShader(s)
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s))
      gl.attachShader(p,s);gl.deleteShader(s)
    }
    compile(gl.VERTEX_SHADER,vs)
    compile(gl.FRAGMENT_SHADER,fs)
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p))
    gl.useProgram(p)
    const locations={}
    return (name,...arg)=>{
      const loc=locations[name]??(locations[name]=gl.getUniformLocation(p,name))
      gl['uniform'+arg.length+'f'](loc,...arg)
    }
  }
  function upload(gl,points,indices,fields){
    const vb=gl.createBuffer(), eb=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,vb)
    gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,eb)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
    const stride=fields.reduce((a,b)=>a+b,0)
    let offset=0
    fields.forEach((size,i)=>{
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset*4)
      offset+=size
    })
  }
  function decode(pack){
    const {n,k,mesh}=pack
    const data=atob(mesh),bytes=new Uint8Array(data.length)
    for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i)
    const ints=new Int16Array(bytes.buffer,0,n*6), colors=bytes.subarray(n*12,n*15)
    const pts=new Float32Array((n+4)*9)
    for(let i=0;i<n;i++){
      const j=i*9,s=i*6,t=i*3
      for(let a=0;a<3;a++){
        pts[j+a]=ints[s+a]*.01
        pts[j+a+3]=ints[s+a+3]*.1
      }
      pts[j+6]=colors[t]/255
      pts[j+7]=colors[t+1]
      pts[j+8]=colors[t+2]/255
    }
    for(let i=0;i<4;i++){
      pts.set([(i&1?1:-1)*1700,-8,(i&2?1:-1)*1700],(n+i)*9)
    }
    const faces=new Uint32Array(k+6)
    if(n<65536){
      const dv=new DataView(bytes.buffer)
      for(let i=0;i<k;i++)faces[i]=dv.getUint16(n*15+i*2,true)
    }else{
      for(let i=0,j=n*15;i<k;i++,j+=3)
        faces[i]=bytes[j]+(bytes[j+1]<<8)+(bytes[j+2]<<16)
    }
    faces.set([n,n+1,n+2,n+1,n+3,n+2],k)
    return {pts,faces,n,k}
  }
  function geometry(){
    if(window.tidewayGeometry)return Promise.resolve(decode(window.tidewayGeometry))
    const s=document.createElement('script')
    return new Promise((yes,no)=>{
      s.src='media/sails.js'
      s.onload=()=>{try{yes(decode(window.tidewayGeometry));delete window.tidewayGeometry}catch(e){no(e)}}
      s.onerror=no
      document.head.append(s)
    })
  }
  const projection=[
    'vec4 project(vec3 w,vec3 eye,vec3 aim,float ratio,float f,float nearZ){',
    'vec3 forward=normalize(aim-eye);vec3 side=normalize(cross(forward,vec3(0.,1.,0.)));vec3 up=cross(side,forward);',
    'vec3 d=w-eye;float z=dot(d,forward);',
    'return vec4(f*dot(d,side)/ratio,f*dot(d,up),1.00045*z-2.00045*nearZ,z);}'
  ].join('\n')
  const rules=[
    'float ink(float x,float w){float a=max(fwidth(x),.00001);',
    'float d=abs(fract(x+.5)-.5)/a;',
    'return (1.-smoothstep(w-.48,w+.48,d))*(1.-smoothstep(.21,.54,a))*smoothstep(.00001,.00022,a);}',
    'float grid(vec2 uv,float w){return max(ink(uv.x,w),ink(uv.y,w));}'
  ].join('\n')
  // Fit the moving roof and platform into the frame, including when viewed end-on.
  function cameraFit(data,yaw,lift,tilt,ratio){
    const {pts:p,n}=data
    const target=32+lift*31
    const sy=Math.sin(yaw),cy=Math.cos(yaw),st=Math.sin(tilt),ct=Math.cos(tilt)
    let left=1,right=-1,bottom=1,top=-1
    for(let i=0;i<9*n;i+=9){
      let t=clamp((lift+(.5-p[i+8])*.18-.09)/.8,0,1)
      t=t*t*(3-2*t)
      const x=p[i]+p[i+3]*t,y=p[i+1]+p[i+4]*t-target,z=p[i+2]+p[i+5]*t
      const forward=sy*x+cy*z,d=421-ct*forward-st*y
      const u=(cy*x-sy*z)/d,v=(ct*y-st*forward)/d
      left=Math.min(left,u);right=Math.max(right,u)
      bottom=Math.min(bottom,v);top=Math.max(top,v)
    }
    const mobile=ratio<1.65
    const focal=Math.min(4.69-.82*lift,ratio*1.51/(right-left),(mobile?1.32:1.52)/(top-bottom))
    return {target,focal,dx:-(left+right)*.5*focal/ratio,dy:-(bottom+top)*.5*focal-(mobile?.092:.025)}
  }
  function operaGPU(c,gl,data){
    const vertex='layout(location=0) in vec3 point;layout(location=1) in vec3 travel;layout(location=2) in vec3 attr;\n'+
      'out vec3 orig;out vec3 position;out vec3 tags;\n'+
      'uniform vec3 eye,aim;uniform float focal,ratio,lift;uniform vec2 shift;\n'+projection+
      'void main(){tags=attr;orig=point;position=point+travel*smoothstep(.09,.89,lift+(.5-attr.z)*.18);if(attr.y<.5)position.y=-2.-12.*lift;'+
      ' gl_Position=project(position,eye,aim,ratio,focal,8.);gl_Position.xy+=shift*gl_Position.w;}'
    const fragment='in vec3 position;in vec3 orig;in vec3 tags;out vec4 frag;uniform vec3 eye;uniform float lineWidth;\n'+rules+
    [
    'vec3 paper=vec3(.985,.992,1.);vec3 pen=vec3(.026,.247,.887);vec3 deep=vec3(.012,.12,.535);',
    'vec3 table(vec2 p){',
    ' float r=length(p);float a=atan(p.y,p.x);float s=lineWidth;',
    ' float fade=1.-smoothstep(173.,405.,r);',
    ' float rule=grid(p/20.,.37*s),small=grid(p/5.,.25*s);',
    ' float rings=ink(r/40.,.42*s);',
    ' float rail=1.-smoothstep(.24,.96,min(abs(r-146.),abs(r-151.))/max(.001,fwidth(r))/s);',
    ' float ticks=ink(a*32./3.141593,.45*s)*step(152.,r)*step(r,157.);',
    ' float radius=ink(a*4./3.141593,.37*s);',
    ' float pins=ink(p.x/20.,1.6*s)*ink(p.y/20.,1.6*s);',
    ' vec3 b=mix(paper,pen,clamp((.205*rule+.065*small+.51*rings+.45*radius+.26*pins)*fade+ticks*.62+.76*rail,0.,1.));',
    ' vec2 q=(p-vec2(4.,3.))/vec2(80.,108.);float shadow=exp(-dot(q,q));',
    ' b=mix(b,vec3(.29,.75,1.),.1*(1.-smoothstep(134.,146.,r)));',
    ' return mix(b,deep,.32*shadow+.2*shadow*shadow);}',
    'void main(){',
    ' if(tags.y<.5){frag=vec4(table(position.xz),1.);return;}',
    ' vec3 v=normalize(eye-position);vec3 normal=normalize(cross(dFdx(position),dFdy(position)));',
    ' if(dot(v,normal)<0.)normal=-normal;',
    ' vec3 sun=normalize(vec3(.58,.92,-.37));',
    ' float diffuse=.5+.5*dot(normal,sun);float pearl=smoothstep(.73,.95,tags.x);',
    ' float glancing=pow(clamp(1.-abs(dot(normal,v)),0.,1.),3.);',
    ' vec3 p=orig/5.;float w=.378*lineWidth;',
    ' float mainline=max(grid(p.xz,w),ink(p.y,w));',
    ' float sub=max(grid(p.xz*4.,w*.69),ink(p.y*4.,w*.69));',
    ' vec3 col=mix(vec3(.035,.183,.679),vec3(.715,.93,1.),clamp(.77*tags.x+.51*diffuse-.18,0.,1.));',
    ' col=mix(col,mix(vec3(.23,.54,1.),vec3(1.),diffuse),pearl);',
    ' col=mix(col,pen,min(.72,.56*mainline+.093*sub));',
    ' col=mix(col,deep,glancing*.54);',
    ' vec3 ray=reflect(-v,normal);',
    ' float glint=smoothstep(.41,.70,ray.y)*.61+smoothstep(.91,1.,ray.y)*.39;',
    ' col+=vec3(.08,.147,.139)*glint+vec3(.12,.19,.172)*pow(max(0.,1.-abs(ray.y+.18)),28.);',
    ' col=mix(col,deep,.54*smoothstep(.04,.88,-normal.y));',
    ' col=mix(col,vec3(.06,.707,.984),.38*step(4.5,tags.y)*clamp((.83-tags.x)*1.32,0.,.95));',
    ' col*=.85+.15*smoothstep(-4.,18.,position.y);',
    ' frag=vec4(col,1.);}'
    ].join('\n')
    const uni=program(gl,vertex,fragment)
    upload(gl,data.pts,data.faces,[3,3,3])
    return (yaw,lift,tilt)=>{
      const ratio=fit(c,2320,2)
      const {target,focal,dx,dy}=cameraFit(data,yaw,lift,tilt,ratio)
      const span=421*Math.cos(tilt)
      gl.viewport(0,0,c.width,c.height)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      uni('eye',span*Math.sin(yaw),target+421*Math.sin(tilt),span*Math.cos(yaw))
      uni('aim',0,target,0)
      uni('ratio',ratio);uni('lift',lift)
      uni('focal',focal);uni('shift',dx,dy)
      uni('lineWidth',clamp(c.width/1270,.83,1.98))
      gl.drawElements(gl.TRIANGLES,data.faces.length,gl.UNSIGNED_INT,0)
      unveil(c)
    }
  }



  // Two steerable swells plus two short-wave bands from the game.
  function waterGPU(c,gl){
    const sea=`
    uniform highp sampler2DArray windBand,shortBand;
    uniform highp sampler2D atmosphere;
    uniform float material,seconds,ratio,focal,detail,turn;
    uniform vec3 eye,aim;
    const float PI=3.14159265;
    mat2 rotation(float a){float x=cos(a),y=sin(a);return mat2(x,y,-y,x);}
    vec3 spectrum(highp sampler2DArray atlas,vec2 p,float time,float layers,float level){
      float frame=fract(time)*layers;
      float i=floor(frame);
      vec3 u=textureLod(atlas,vec3(p,i),level).rgb;
      vec3 v=textureLod(atlas,vec3(p,mod(i+1.,layers)),level).rgb;
      return mix(u,v,fract(frame))*2.-1.;
    }
    vec3 shortWaves(vec2 q,float t,float lod){
      return spectrum(windBand,(q*1.412+vec2(.17,-.136)*t)/33.35144,t/10.79,120.,lod)*vec3(.087,.47,.47);
    }
    vec2 capillary(vec2 p,float t,float level){
      p+=vec2(.083*sin(p.y*1.59+t*1.13),.096*cos(p.x*1.75+t*1.04));
      return spectrum(shortBand,p/4.47,t/4.13,88.,level).rg*.383;
    }
    void wave(inout vec3 acc,vec2 d,vec2 p,float k,float a,float phase){
      float u=k*dot(d,p)-sqrt(9.81*k)*seconds*.755+phase;
      acc+=a*vec3(sin(u)+.106*sin(2.*u),k*d*(cos(u)+.212*cos(2.*u)));
    }
    vec3 surface(vec2 p,float crossing){
      vec3 waveField=vec3(0.);
      float d=radians(turn);
      vec2 wind=vec2(.268,.96342),alternate=rotation(-d)*wind;
      wave(waveField,wind,p,1.712,.107,1.56);
      wave(waveField,alternate,p,2.135,.079,2.24);
      wave(waveField,rotation(d*.44)*wind,p,3.21,.026,.321);
      wave(waveField,rotation(-d*.642)*wind,p,4.25,.016,2.05);
      wave(waveField,rotation(d*-1.22)*wind,p,6.4,.007*crossing,5.12);
      wave(waveField,rotation(d*1.51)*wind,p,8.81,.004*crossing,.25);
      wave(waveField,rotation(d*.705)*wind,p,3.57,.024*crossing,1.67);
      wave(waveField,rotation(-d*.32)*wind,p,.85,.109*crossing,.87);
      wave(waveField,rotation(d*.32)*wind,p,.47,.063*crossing,6.33);
      return waveField;
    }
    `
    const vary=`
    VARYING vec3 position;
    VARYING vec3 field;
    VARYING vec3 ray;
    VARYING vec2 clipXY;
    VARYING float sky;
    `
    const vertex=projection+sea+vary.replaceAll('VARYING','out')+`
    layout(location=0) in vec2 uv;
    void main(){
      vec3 forward=normalize(aim-eye);
      vec3 aside=normalize(cross(forward,vec3(0.,1.,0.)));
      vec3 up=cross(aside,forward);
      field=vec3(0.);position=vec3(0.);clipXY=vec2(.0);ray=vec3(0.);sky=0.;
      if(uv.x<-3.){
        vec2 coord=uv+vec2(8.,0.);
        gl_Position=vec4(coord,1.,1.);
        ray=forward+aside*coord.x*ratio/focal+up*coord.y/focal;
        clipXY=coord;
        sky=1.;
        return;
      }
      float y=uv.y;
      float forwardDistance=y*(12.+y*(11.+39.*pow(y,4.)+293.*pow(y,13.)));
      vec2 p=vec2(uv.x*(7.5+forwardDistance*1.071),5.-forwardDistance);
      float crossing=smoothstep(0.,61.,turn);
      vec2 local=p+vec2(21.6,-20.3);
      vec3 height=surface(p,crossing);
      vec3 chop=shortWaves(local,seconds,.19);
      float amplify=mix(1.96,1.,smoothstep(.07,.90,material));
      float base=height.x+.81*chop.x*detail*crossing;
      field=vec3(base,height.yz);
      position=vec3(p.x,base*amplify,p.y);
      gl_Position=project(position,eye,aim,ratio,focal,.13);
      clipXY=gl_Position.xy/gl_Position.w;
    }`
    const fragment=rules+sea+vary.replaceAll('VARYING','in')+`
    out vec4 frag;
    uniform float lineWidth;
    vec3 film(vec3 color){
      vec3 x=max(vec3(0.),color);
      vec3 v=clamp((x*(1.91*x+.025))/(x*(1.87*x+.67)+.18),0.,1.);
      return pow(v,vec3(.454545));
    }
    vec3 dome(vec3 d, float lod){
      vec2 coord=vec2(atan(d.x,-d.z)/(2.*PI)+.53932,acos(clamp(d.y,0.,1.))*2./PI);
      coord.y=min(coord.y,.964);
      vec3 l=textureLod(atmosphere,coord,lod).rgb;
      vec3 color=(exp2(l*6.)-1.)*.5;
      color*=mix(vec3(.596,.834,1.18),vec3(1.),clamp(.43-d.y,0.,1.));
      return mix(mix(vec3(2.43,2.82,3.73),vec3(.59,1.92,3.44),d.y),color,detail);
    }
    vec2 alternative(vec2 p,float t){
      vec2 a=vec2(.049,.036)*cos(dot(vec2(13.,7.),p)-t*6.+.46);
      a+=vec2(-.031,.061)*cos(dot(vec2(-8.,23.),p)-t*7.8+2.42);
      a+=vec2(.072,.079)*cos(dot(vec2(24.,28.),p)-t*9.12+4.07);
      a+=vec2(-.047,.054)*cos(dot(vec2(-37.,45.),p)-t*9.6+.73);
      a+=vec2(.039,-.041)*cos(dot(vec2(82.,-71.),p)-t*16.+1.2);
      return a;
    }
    void main(){
      float cut=smoothstep(-.14,.15,material*1.68-.84-clipXY.x*.448+clipXY.y*.247);
      if(sky>.5){
        vec3 d=normalize(ray);
        vec3 h=dome(normalize(vec3(d.x,max(.069,d.y),d.z)),.14);
        float horizon=1.-smoothstep(.074,.21,d.y);
        vec3 haze=mix(vec3(2.57,2.84,3.17),vec3(.85,1.468,2.169),smoothstep(-.016,.145,d.y));
        vec3 light=film(mix(h,haze,horizon)*.259);
        frag=vec4(mix(vec3(.978,.991,1.),light,cut),1.);
        return;
      }
      vec2 p=position.xz,local=p+vec2(21.6,-20.3);
      float len=length(eye-position);
      vec3 v=normalize(eye-position);
      float crossAmount=smoothstep(0.,61.,turn), pixel=max(.00001,length(fwidth(local)));
      vec2 medium=shortWaves(local,seconds,max(0.,log2(pixel*3.63))).yz;
      float g=grid(p/.768,lineWidth*.462),fine=grid(p/.192,lineWidth*.318);
      float marks=ink(p.x/1.536,lineWidth*1.79)*ink(p.y/1.536,lineWidth*1.79);
      float iso=ink(position.y/.189,.39*lineWidth);
      vec3 n=normalize(vec3(-field.yz*1.89-medium*.57*detail*crossAmount,1.).xzy);
      vec3 ivory=vec3(.991,.997,1.);
      vec3 chart=mix(vec3(.143,.466,1.),ivory,smoothstep(-.51,.45,position.y+.24*n.z));
      chart=mix(chart,vec3(.073,.548,1.),.119+.107*sin(position.y*13.+seconds));
      chart=mix(chart,vec3(.005,.211,.904),.24*fine+.53*g);
      chart=mix(chart,vec3(.008,.08,.531),.86*marks);
      chart=mix(chart,ivory,iso*.48);
      chart=mix(chart,vec3(.04,.706,1.),pow(.5+.5*sin(p.y*1.16+p.x*.46+seconds*2.2),20.)*.28);
      chart=mix(chart,ivory,smoothstep(11.,24.,len)*.91);
      vec3 col=chart;
      if(cut>.00001){
        vec2 small=capillary(local,seconds,max(0.,log2(pixel*13.9)));
        mat2 spin=rotation(-.84);
        vec2 fineSlope=transpose(spin)*capillary((spin*local)*3.73,seconds*1.237+2.36,max(0.,log2(pixel*57.1)));
        small=small*.93+fineSlope*.55*(1.-smoothstep(10.,26.,len));
        vec2 bump=mix(alternative(local,seconds),medium*1.09+small*1.17,detail);
        vec2 slope=field.yz+bump*(.48+.52*crossAmount);
        vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
        vec3 r=reflect(-v,N);
        float fres=.024+.795*pow(1.-clamp(dot(v,N),0.,1.),4.38);
        vec3 sun=normalize(vec3(.146,.573,-.806));
        float spec=clamp(dot(sun,r),0.,1.);
        vec3 h=dome(normalize(vec3(r.x,abs(r.y),r.z)),.36+clamp(pixel*1.6,0.,2.));
        h=h/(1.+h*.34);
        float fog=smoothstep(22.,206.,len);
        float volume=clamp(.42+position.y*.93+.26*dot(N,sun),0.,1.);
        vec3 body=mix(vec3(.0025,.031,.073),vec3(.019,.203,.223),volume*.83);
        body*=.64+.39*smoothstep(-.064,.24,position.y-.23*N.z);
        vec3 radiance=body*(1.-fres)+h*fres*.63+vec3(1.,.947,.85)*(1.86*pow(spec,368.)+42.*pow(spec,3184.));
        vec3 illuminated=film(mix(radiance,vec3(.372,.584,.817),fog*.87)*.679);
        col=mix(chart,illuminated,cut)+vec3(.14,.26,.35)*pow(1.-abs(cut*2.-1.),3.);
      }
      frag=vec4(col,1.);
    }`

    const u=program(gl,vertex,fragment)
    const p=gl.getParameter(gl.CURRENT_PROGRAM)
    const nx=334,ny=209,start=(nx+1)*(ny+1)
    const pts=new Float32Array((start+3)*2),faces=new Uint32Array(nx*ny*6+3)
    for(let j=0,k=3;j<=ny;j++)for(let i=0;i<=nx;i++){
      const v=j*(nx+1)+i
      pts[v*2]=i*2/nx-1
      pts[v*2+1]=j/ny
      if(i===nx || j===ny)continue
      faces[k++]=v;faces[k++]=v+1;faces[k++]=v+nx+1
      faces[k++]=v+nx+1;faces[k++]=v+1;faces[k++]=v+nx+2
    }
    // Far-plane triangle renders the sky before the near-field water.
    pts.set([-9,-1,-5,-1,-9,3],start*2)
    faces.set([start,start+1,start+2],0)
    upload(gl,pts,faces,[2])
    const maps=['windBand','shortBand','atmosphere'].map((name,i)=>{
      const t=gl.createTexture()
      gl.uniform1i(gl.getUniformLocation(p,name),i)
      return t
    })
    const bytes=text=>{
      let raw=atob(text)
      const out=new Uint8Array(raw.length)
      for(let i=0;i<out.length;i++)out[i]=raw.charCodeAt(i)
      return out
    }
    function load(i,obj){
      const {w,h,n,v}=obj
      const target=i===2?gl.TEXTURE_2D:gl.TEXTURE_2D_ARRAY
      gl.activeTexture(gl.TEXTURE0+i)
      gl.bindTexture(target,maps[i])
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
      const src=v?bytes(v):new Uint8Array(3).fill(128)
      if(i===2){
        gl.texImage2D(target,0,gl.RGB8,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,src)
      }else{
        gl.texImage3D(target,0,i===0?gl.RGB8:gl.RG8,w,h,n,0,i===0?gl.RGB:gl.RG,gl.UNSIGNED_BYTE,src)
      }
      gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
      gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.REPEAT)
      gl.texParameteri(target,gl.TEXTURE_WRAP_T,i===2?gl.CLAMP_TO_EDGE:gl.REPEAT)
      gl.generateMipmap(target)
    }
    maps.forEach((_,i)=>load(i,{w:1,h:1,n:1}))
    let ready=false,arrival=0
    const script=document.createElement('script')
    script.src='media/sea.js'
    script.onload=()=>{
      const data=window.tidewaySea
      if(gl.isContextLost() || !data)return
      load(0,data.chop);load(1,data.cap);load(2,data.dome)
      delete window.tidewaySea
      ready=true
      arrival=performance.now()
      c.dispatchEvent(new Event('sea-ready'))
    }
    document.head.appendChild(script)
    return (seconds,angle,mat,moving)=>{
      const aspect=fit(c,1792,1.75)
      gl.viewport(0,0,c.width,c.height)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      u('ratio',aspect)
      const tilt=mat*mat*(3-2*mat)
      const mix=(a,b)=>a+(b-a)*tilt
      u('eye',0,mix(5.01,1.36),mix(5.55,4.22))
      u('aim',0,mix(.0,-.76),mix(-.83,-4.56))
      u('focal',mix(1.995,2.185))
      u('lineWidth',clamp(c.width/1090,.88,1.68))
      u('turn',angle)
      u('seconds',seconds)
      u('material',mat)
      u('detail',ready?(moving?clamp((performance.now()-arrival)/420,0,1):1):0.)
      gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0)
      unveil(c)
    }
  }

  // GPU-free path. Project the same indexed mesh and depth-test it at a lower resolution.
  function operaCPU(c,data){
    const ctx=c.getContext('2d',{alpha:false})
    const {n,k,pts:p,faces:f}=data
    const world=new Float32Array(n*3), screen=new Float32Array(n*3)
    return (yaw,lift,tilt)=>{
      const ratio=fit(c,1190,1.45),w=c.width,h=c.height
      const {target,focal,dx:sx,dy:oy}=cameraFit(data,yaw,lift,tilt,ratio)
      const midX=w*.5*(1+sx),midY=h*.5*(1-oy),fov=focal*h*.5
      const sy=Math.sin(yaw),cy=Math.cos(yaw),st=Math.sin(tilt),ct=Math.cos(tilt)
      const project=(x,y,z)=>{
        const d=421-ct*(sy*x+cy*z)-st*(y-target)
        return [midX+(cy*x-sy*z)*fov/d,midY-((y-target)*ct-st*(sy*x+cy*z))*fov/d]
      }
      ctx.fillStyle='#fbfdff';ctx.fillRect(0,0,w,h)
      const line=(x,z,x2,z2)=>{ctx.moveTo(...project(x,-2-12*lift,z));ctx.lineTo(...project(x2,-2-12*lift,z2))}
      ctx.lineWidth=.75
      ctx.beginPath()
      for(let a=-280;a<=280;a+=20){
        line(a,-280,a,280);line(-280,a,280,a)
      }
      ctx.strokeStyle='rgba(31,101,247,.23)';ctx.stroke()
      for(let r=20;r<=180;r+=20){
        ctx.beginPath()
        for(let j=0;j<201;j++){
          const pt=project(Math.sin(Math.PI*j*.01)*r,-2-12*lift,Math.cos(Math.PI*j*.01)*r)
          j?ctx.lineTo(...pt):ctx.moveTo(...pt)
        }
        ctx.fillStyle='rgba(45,149,255,.041)';ctx.fill()
        ctx.strokeStyle=r===160?'#3079ff':'#abc3fe';ctx.stroke()
      }
      const image=ctx.getImageData(0,0,w,h), pixels=image.data
      const depth=new Float32Array(w*h);depth.fill(Infinity)
      for(let i=0;i<n;i++){
        const a=i*9,o=i*3
        let t=clamp((lift+(.5-p[a+8])*.18-.09)/.8,0,1)
        t=t*t*(3-2*t)
        const x=world[o]=p[a]+p[a+3]*t, y=world[o+1]=p[a+1]+p[a+4]*t, z=world[o+2]=p[a+2]+p[a+5]*t
        const d=screen[o+2]=421-ct*(sy*x+cy*z)-st*(y-target)
        screen[o]=midX+(cy*x-sy*z)*fov/d
        screen[o+1]=midY-((y-target)*ct-st*(sy*x+cy*z))*fov/d
      }
      for(let i=0;i<k;i+=3){
        const a=f[i]*3,b=f[i+1]*3,e=f[i+2]*3
        const x0=screen[a],y0=screen[a+1],x1=screen[b],y1=screen[b+1],x2=screen[e],y2=screen[e+1]
        const dx=x1-x0,dy=y1-y0,ac=x2-x0,bc=y2-y0
        const area=dx*bc-dy*ac
        if(Math.abs(area)<.029)continue
        const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),right=Math.min(w-1,Math.floor(Math.max(x0,x1,x2)))
        const top=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),bottom=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)))
        if(left>right || top>bottom)continue
        const ax=world[b]-world[a],ay=world[b+1]-world[a+1],az=world[b+2]-world[a+2]
        const ex=world[e]-world[a],ey=world[e+1]-world[a+1],ez=world[e+2]-world[a+2]
        const nx=ay*ez-az*ey,ny=az*ex-ax*ez,nz=ax*ey-ay*ex
        const factor=-Math.sign(area)/Math.sqrt(nx*nx+ny*ny+nz*nz+.0000001)
        const light=.5+.5*(.5*nx+.798*ny-.336*nz)*factor,lum=p[a*3+6]
        const weight=clamp(.69*lum+.51*light-.20,0,1)
        const r=9+weight*231, g=54+weight*199, bl=169+weight*86
        const z0=screen[a+2],dz1=screen[b+2]-z0,dz2=screen[e+2]-z0
        const border=Math.min(.22,.46/Math.sqrt(Math.abs(area)))
        for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
          const u=((x-x0)*bc-(y-y0)*ac)/area,v=(dx*(y-y0)-dy*(x-x0))/area
          if(u<0 || v<0 || u+v>1)continue
          const index=y*w+x,z=z0+u*dz1+v*dz2
          if(z>=depth[index])continue
          const attenuation=Math.min(u,v,1-u-v)<border?.71:1
          depth[index]=z
          pixels[index*4]=r*attenuation;pixels[index*4+1]=g*attenuation;pixels[index*4+2]=bl*.89+28
        }
      }
      ctx.putImageData(image,0,0)
      unveil(c)
    }
  }
  function waterCPU(c){
    const ctx=c.getContext('2d',{alpha:false})
    return (t,deg,lit)=>{
      fit(c,1060,1.35)
      const w=c.width,h=c.height,cols=76,rows=52
      const d=deg*Math.PI/180
      const field=[[.345,1.88,.182,0],[.345+d,2.46,.137,1.48],[.345-.44*d,3.21,.044,.321],[.345+.64*d,4.75,.032,2.05]].map(([angle,k,a,phase])=>[k*Math.sin(angle),k*Math.cos(angle),a,phase-Math.sqrt(9.81*k)*.7*t])
      ctx.fillStyle='#f4f9ff';ctx.fillRect(0,0,w,h)
      const row=idx=>{
        const pts=[]
        const z=(idx/rows-.53)*13
        for(let i=0;i<=cols;i++){
          const x=(i/cols-.5)*.202*cols
          let value=0,der=0
          for(const [a,b,amp,p] of field){
            const u=x*a+z*b+p
            value+=amp*(Math.sin(u)+.134*Math.sin(u*2))
            der+=amp*b*(Math.cos(u)+.268*Math.cos(2*u))
          }
          const factor=1/(1-z*.045)
          pts.push([w*(.5+x*factor*.093),h*(.5+(z*.13-value*.11)*factor),clamp(.5+value*.8-der*.44,.025,.98)])
        }
        return pts
      }
      let prev=row(0)
      for(let i=1;i<=rows;i++){
        const next=row(i)
        for(let j=0;j<cols;j++){
          const a=prev[j],b=prev[j+1],d=next[j],e=next[j+1],k=(a[2]+e[2])*.5
          ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(e[0],e[1]);ctx.lineTo(d[0],d[1]);ctx.closePath()
          const col=lit>.5?'hsl(202 56% '+(17+k*k*64)+'%)':'hsl(216 95% '+(50+50*k)+'%)'
          ctx.fillStyle=col;ctx.fill()
          ctx.lineWidth=1.15;ctx.strokeStyle=lit>.5?col:'#608ff3';ctx.stroke()
        }
        prev=next
      }
      unveil(c)
    }
  }


  function attach(c,shader,fallback,data){
    let gl,paint
    try{gl=viewCanvas(c);if(gl)paint=shader(c,gl,data)}catch(err){console.warn('Using a CPU renderer.',err.message)}
    if(!paint){
      const fresh=c.cloneNode(false)
      c.replaceWith(fresh);c=fresh
      paint=fallback(c,data)
    }
    return [c,paint,!!gl]
  }
  function initModel(){
    let c=id('sails'), draw=null, queued=false, yaw=-2.398, tilt=.347, drag=null
    const lift=id('lift'),reset=id('reset-model'),fallback=document.querySelector('.backup.up')
    const request=()=>{
      mark(lift)
      lift.setAttribute('aria-valuetext',lift.value+'%')
      if(!draw){fallback.style.opacity=String(lift.valueAsNumber*.01);return}
      if(queued)return
      queued=true
      requestAnimationFrame(()=>{queued=false;draw(yaw,lift.valueAsNumber*.01,tilt)})
    }
    function original(){
      lift.value='0';tilt=.347;yaw=-2.398;request()
    }
    reset.addEventListener('click',original)
    lift.addEventListener('input',request)
    document.querySelectorAll('[for="lift"]').forEach((label,index)=>label.addEventListener('click',()=>{
      lift.value=index?'100':'0';request()
    }))
    function bind(){
      c.addEventListener('pointerdown',e=>{
        if(e.button!==0)return
        drag={x:e.clientX,y:e.clientY,yaw,tilt,id:e.pointerId}
        c.setPointerCapture(e.pointerId)
      })
      c.addEventListener('pointermove',e=>{
        if(!drag || drag.id!==e.pointerId)return
        yaw=drag.yaw-(e.clientX-drag.x)*Math.PI*2/c.clientWidth
        if(e.pointerType!=='touch')tilt=clamp(drag.tilt+(e.clientY-drag.y)*1.15/c.clientHeight,.11,1.02)
        request()
      })
      const up=()=>{drag=null}
      for(const event of ['lostpointercapture','pointerup','pointercancel'])c.addEventListener(event,up)
      c.addEventListener('keydown',e=>{
        switch(e.key){
          case 'ArrowLeft': yaw+=.129;break
          case 'ArrowRight': yaw-=.129;break
          case 'ArrowUp': tilt=clamp(tilt+.07,.11,1.02);break
          case 'ArrowDown': tilt=clamp(tilt-.07,.11,1.02);break
          case 'Home': original();break
          default:return
        }
        e.preventDefault()
        request()
      })
      if('ResizeObserver' in window)new ResizeObserver(request).observe(c.parentNode)
      else window.addEventListener('resize',request)
    }
    request()
    awake(c,async()=>{
      try{
        const data=await geometry()
        ;[c,draw]=attach(c,operaGPU,operaCPU,data)
        c.addEventListener('webglcontextlost',e=>{
          e.preventDefault()
          const fresh=c.cloneNode(false)
          c.replaceWith(fresh);c=fresh
          draw=operaCPU(c,data);bind();request()
        },{once:true})
        bind();request()
      }catch(err){
        document.querySelector('.model-help').hidden=true
        c.removeAttribute('tabindex')
        lift.value=Number(lift.value)>50?'100':'0'
        request()
      }
    })
  }
  function initWaves(){
    let c=id('waveview'), draw=null, gpu=false, running=!lightMotion, visible=false
    let last=0,time=4.5,mode=0,mix=0,frame=null,dirty=true
    const control=id('angle'), value=id('degrees'), pause=id('wavepause')
    const modes=Array.from(document.querySelectorAll('[data-surface]'))
    const active=()=>running && !document.hidden && !id('cinema').open
    function tick(now){
      frame=null
      if(!draw || !visible || document.hidden || id('cinema').open){last=0;return}
      if(!last)last=now-16.7
      const delta=now-last
      if(delta>=(gpu?24:49) || dirty){
        last=now
        if(guide>=0)walk(delta)
        if(active())time+=Math.min(.075,delta*.001)
        if(mode!==mix){
          const step=lightMotion?1:clamp(delta*.00082,.005,.12)
          mix+=clamp(mode-mix,-step,step)
        }
        dirty=false
        draw(time,control.valueAsNumber,mix,active())
      }
      if((active() || mix!==mode) && frame===null)frame=requestAnimationFrame(tick)
      else last=0
    }
    const request=()=>{
      dirty=true
      if(frame===null)frame=requestAnimationFrame(tick)
    }
    const presets=Array.from(document.querySelectorAll('[data-preset]'))
    let tween=0
    const refresh=()=>{
      angleUI()
      pause.classList.toggle('stopped',!running)
      pause.setAttribute('aria-label',running?T('Pause waves','暂停波浪'):T('Animate waves','播放波浪'))
      request()
    }
    const edit=id('replay-edit')
    const title=edit.querySelector('span')
    const playLabel=title.textContent
    const guideSeconds=6.85
    let guide=-1, wasRunning=false
    function angleUI(){
      presets.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.preset===control.value)))
      value.textContent=control.value+'°'
      control.setAttribute('aria-valuetext',value.textContent)
      mark(control)
    }
    function surface(next){
      mode=next
      modes.forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.surface)===mode)))
    }
    function done(){
      if(guide<0)return
      guide=-1
      edit.removeAttribute('data-running')
      title.textContent=playLabel
      running=wasRunning
      refresh()
    }
    function walk(delta){
      guide+=Math.min(.08,delta*.001)
      const t=clamp((guide-1.42)/2.42,0,1)
      const a=Math.round(65*t*t*(3.-2.*t))
      if(a!==control.valueAsNumber){
        control.value=String(a)
        angleUI()
      }
      if(!lightMotion)edit.style.setProperty('--rot',String(Math.round(guide/guideSeconds*360))+'deg')
      if(guide>=4.45 && mode===0)surface(1)
      if(guide>=guideSeconds)done()
    }
    edit.hidden=false
    edit.addEventListener('click',()=>{
      if(guide>=0){done();return}
      cancelAnimationFrame(tween)
      guide=0
      wasRunning=running
      running=true
      edit.setAttribute('data-running','')
      title.textContent=T('Stop replay','停止演示')
      control.value='0'
      time=4.5
      surface(0)
      mix=0
      refresh()
      const top=edit.getBoundingClientRect().top
      const bottom=c.getBoundingClientRect().bottom
      if(top<0 || bottom>innerHeight-5){
        const offset=top-(Math.max(14,(innerHeight-(bottom-top))*.45))
        window.scrollBy({top:offset,behavior:lightMotion?'instant':'smooth'})
      }
    })
    pause.addEventListener('click',()=>{
      const before=running
      done()
      running=!before
      refresh()
    })
    control.addEventListener('input',()=>{done();cancelAnimationFrame(tween);refresh()})


    presets.forEach(b=>b.addEventListener('click',()=>{
      done()
      cancelAnimationFrame(tween)
      const from=control.valueAsNumber, to=Number(b.dataset.preset)
      const start=performance.now()
      const move=now=>{
        const t=lightMotion?1:clamp((now-start)/980,0,1)
        control.value=String(Math.round(from+(to-from)*t*t*(3-2*t)))
        refresh()
        if(t<1)tween=requestAnimationFrame(move)
      }
      tween=requestAnimationFrame(move)
    }))
    modes.forEach(b=>b.addEventListener('click',()=>{
      done()
      surface(Number(b.dataset.surface))
      request()
    }))
    document.addEventListener('visibilitychange',request)
    id('cinema').addEventListener('close',request)
    watch(c.parentNode,yes=>{visible=yes;last=0;request()},'18px 0px')
    refresh()
    awake(c,()=>{
      ;[c,draw,gpu]=attach(c,waterGPU,waterCPU)
      c.addEventListener("sea-ready",request)
      c.addEventListener('webglcontextlost',e=>{
        e.preventDefault()
        const fresh=c.cloneNode(false)
        c.replaceWith(fresh);c=fresh
        draw=waterCPU(c);gpu=false;request()
      },{once:true})
      if('ResizeObserver' in window)new ResizeObserver(request).observe(c.parentNode)
      else window.addEventListener('resize',request)
      request()
    })
  }
  initModel()
  initWaves()
})()
