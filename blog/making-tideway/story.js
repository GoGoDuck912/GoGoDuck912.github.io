/* Making Tideway · Peike Li. The film loads from YouTube on demand. */
(() => {
  'use strict'
  const id = name => document.getElementById(name)
  const all = css => Array.from(document.querySelectorAll(css))
  const zh = document.documentElement.lang.startsWith('zh')
  const T = (en,cn) => zh ? cn : en
  const press = (button,active) => button.setAttribute('aria-pressed',String(active))
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const group = (name,selected) => all('[data-'+name+']').forEach(b=>press(b,b.dataset[name]===String(selected)))
  const next = () => new Promise(resolve => requestAnimationFrame(resolve))
  function initHero(){
    const slider = id('splitter'), hero = id('hero-image')
    const draft = hero.querySelector('.draft'), base = hero.querySelector('.base')
    const scenes = [
      ['frame','ride',base.alt],
      ['tracing','sydney',T('A wireframe view gives way to a ferry passing the Opera House at Circular Quay.','一艘轮渡驶过环形码头的悉尼歌剧院。')],
      ['ink','harbour',T('A harbour wireframe gives way to a sailboat and ferries in the evening light.','夕阳下，帆船和轮渡驶向悉尼海港大桥。')]
    ]
    let engaged = false, generation = 0
    function position(){
      hero.style.setProperty('--fraction', slider.value+'%')
      const pct = Math.round(slider.valueAsNumber)
      slider.setAttribute('aria-valuetext',T(pct+'% wireframe, '+(100-pct)+'% game','线框 '+pct+'%，游戏 '+(100-pct)+'%'))
    }
    hero.addEventListener('pointerdown',()=>engaged=true)
    slider.addEventListener('focus',()=>engaged=true)
    slider.addEventListener('input',()=>{engaged=true;position()})
    position()
    async function warm(src){
      const image = new Image()
      image.src='media/'+src+'.webp'
      if (image.decode) await image.decode()
      return image
    }
    all('[data-scene]').forEach(button=>{
      const index=Number(button.dataset.scene)
      button.addEventListener('click',async()=>{
        engaged=true
        const serial=++generation
        const [left,right,alt]=scenes[index]
        group('scene',index)
        hero.setAttribute('aria-busy','true')
        try{
          const [a,b]=await Promise.all([warm(left),warm(right)])
          if(generation!==serial)return
          draft.src=a.src
          base.src=b.src
          base.alt=alt
          if(slider.valueAsNumber<11 || slider.valueAsNumber>89){slider.value='49';position()}
        }finally{if(generation===serial)hero.removeAttribute('aria-busy')}
      })
    })
    if(!reduce && !location.hash){
      Promise.all([draft.decode(),base.decode()]).then(async()=>{
        await next()
        const start=performance.now()
        const animate=now=>{
          if(engaged || scrollY>250 || document.hidden)return
          const t=Math.min(1,Math.max(0,(now-start)/1950))
          slider.value=49+Math.pow(Math.sin(Math.PI*t),2)*26*Math.sin(1.65*Math.PI*t)
          position()
          if(t<1)requestAnimationFrame(animate)
        }
        requestAnimationFrame(animate)
      }).catch(()=>{})
    }
  }
  function initMap(){
    const lines = [
      T('Street lines and building footprints.','道路与建筑物的轮廓。'),
      T('The edge between land and water.','岸线将水面与陆地分开。'),
      T('The deeper the water, the darker the blue.','蓝色越深，海床越低。'),
      T('The same coast, with the city built up.','沿着同一条岸线，建筑拔地而起。')
    ]
    let request=0
    all('[data-layer]').forEach(pic=>pic.setAttribute('aria-hidden',String(!pic.classList.contains('current'))))
    all('[data-layerpick]').forEach(button=>button.addEventListener('click',async()=>{
      const i=button.dataset.layerpick
      group('layerpick',i)
      const image=document.querySelector('[data-layer="'+i+'"]')
      const serial=++request
      if(!image.complete){
        image.loading='eager'
        try{await image.decode()}catch{}
      }
      if(serial!==request)return
      all('[data-layer]').forEach(pic=>{pic.classList.toggle('current',pic===image);pic.setAttribute('aria-hidden',String(pic!==image))})
      document.querySelector('.layer-copy').textContent=lines[Number(i)]
    }))
  }
  function initFilm(){
    const modal = id('cinema'), screen = id('screen'), direct = id('direct'), trial = id('duet')
    const link = id('takefilm').href
    const canonical = document.querySelector('link[rel=canonical]').href
    const route = /^#(?:watch(?:-(\d{1,2}))?|ride)$/
    const ride = document.querySelector('.ride-jump')
    let returnTo = '', opener
    function play(at, user, source, realTime = false){
      const seconds = Math.max(0, Math.min(59, Math.floor(at)))
      direct.href = realTime ? ride.href : link + (seconds ? '&t=' + seconds + 's' : '')
      modal.classList.toggle('ride-show', realTime)
      const name = realTime ? 'Tideway · Real-time gameplay' : 'Making Tideway'
      id('cinema-title').textContent = name
      modal.setAttribute('aria-label', name)
      if (!modal.showModal) {
        location.assign(direct.href)
        return
      }
      if (!modal.open) {
        opener = source || (realTime ? ride : document.querySelector('.watch'))
        returnTo = route.test(location.hash) ? '' : location.hash
        trial.pause()
        modal.showModal()
        id('close').focus({preventScroll:true})
      }
      if (user) history.replaceState(null,'', realTime ? '#ride' : '#watch' + (seconds ? '-' + seconds : ''))
      // The player is created on demand. Reading the article sends no requests to YouTube.
      const player = document.createElement('iframe')
      player.title = realTime ? '12 seconds of real-time play on my MacBook Pro' : 'Making Tideway · A one-minute film by Peike Li'
      player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; web-share'
      player.allowFullscreen = true
      player.referrerPolicy = 'strict-origin-when-cross-origin'
      const url = new URL(realTime ? screen.dataset.realEmbed : screen.dataset.embed)
      url.search = new URLSearchParams({autoplay:1, playsinline:1, rel:0, start:seconds})
      player.src = url
      screen.replaceChildren(player)
    }
    all('[data-time], [data-real]').forEach(control => control.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      play(Number(control.dataset.time || 0), true, control, control.hasAttribute('data-real'))
    }))
    id('close').addEventListener('click', () => modal.close())
    modal.addEventListener('click', e => { if (e.target === modal) modal.close() })
    modal.addEventListener('close', () => {
      screen.replaceChildren()
      if (route.test(location.hash)) history.replaceState(null,'',location.pathname+location.search+returnTo)
      opener?.focus({preventScroll:true})
    })
    function fromLink(){
      const match = location.hash.match(route)
      if(match) play(Number(match[1] || 0), false, null, location.hash === '#ride')
      else if (modal.open) modal.close()
    }
    window.addEventListener('hashchange', fromLink)
    window.addEventListener('pagehide', () => { if (modal.open) modal.close(); trial.pause() })
    fromLink()

    const indicator = id('readProgress')
    function progress(){
      const total = document.documentElement.scrollHeight - innerHeight
      indicator.style.transform = 'scaleX(' + Math.min(1, Math.max(0, scrollY / Math.max(1,total))) + ')'
    }
    window.addEventListener('scroll',progress,{passive:true})
    window.addEventListener('resize',progress)
    window.addEventListener('load',progress)
    progress()
    if(navigator.clipboard && window.isSecureContext){
      const status = id('copyStatus')
      let timeout
      all('[data-copy]').forEach(button => {
        button.hidden = false
        button.addEventListener('click', async () => {
          const target = canonical + button.dataset.copy
          clearTimeout(timeout)
          try {
            await navigator.clipboard.writeText(target)
            status.textContent = button.dataset.copy === '#watch' ? 'Film link copied.' : button.dataset.copy === '#trial' ? 'Jump test link copied.' : button.dataset.copy === '#ride' ? 'Gameplay link copied.' : 'Story link copied.'
            timeout = setTimeout(() => {status.textContent = ''}, 3600)
          } catch {
            status.textContent = target
          }
        })
      })
    }
  }
  initHero()
  initMap()
  initFilm()


  function initRides(){
    const records=window.tidewayTrials
    if(!records)return
    const A=records.coast,B=records.jump
    const player=id('duet'), play=id('trialplay'), slider=id('sample'), frame=id('cursor')
    const display=[id('offread'),id('onread')], timeline=id('track')
    const N=B.length-1, fps=30, hz=60, svgNS='http://www.w3.org/2000/svg'
    const peaks=all('[data-peak]')
    const x = i => 900*i/N
    const y = h => 118-h*1.56
    function part(tag,attrs){
      const node=document.createElementNS(svgNS,tag)
      for(const key in attrs)node.setAttribute(key,attrs[key])
      timeline.appendChild(node)
      return node
    }
    for(let i=0;i<4;i++){
      const dy=y(i*20)
      part('path',{d:'M0 '+dy+'H900',stroke:'#dce5f0','stroke-width':1,'stroke-dasharray':i?'2 4':'0'})
    }
    for(let i=0;i<151;i+=10){
      part('path',{d:'M'+x(i)+' 120v'+(i%30?4:9),stroke:'#adbad3','stroke-width':1})
    }
    const first=B.findIndex(record=>record[2]===1)
    const last=B.findIndex((record,i)=>i>first && !record[2])
    part('rect',{x:x(first),y:0,width:x(last)-x(first),height:118,fill:'#1d63ff',opacity:'.047'})
    part('path',{d:'M'+x(first)+' 7v113',stroke:'#659bff','stroke-width':1,'stroke-dasharray':'2 4'})
    const line=ride=>ride.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v[0]).toFixed(2)).join('')
    part('polygon',{points:'0,118 '+B.map((v,i)=>x(i)+','+y(v[0]).toFixed(2)).join(' ')+' 900,118',fill:'#2462ff',opacity:'.12'})
    part('path',{d:line(A),stroke:'#203244','stroke-width':3.8})
    part('path',{d:line(B),stroke:'#1b61fb','stroke-width':2.6})
    const detail=id('probe'), overlay=id('spots'), rows=all('.probe tbody tr')
    const overlays=[A,B].map((data,side)=>{
      const elems=Array.from(rows[side].querySelectorAll('td'))
      const curve=document.createElementNS(svgNS,'path')
      curve.setAttribute('class','sample-join')
      overlay.appendChild(curve)
      const dots=Array.from({length:5},(_,i)=>{
        const dot=document.createElementNS(svgNS,'circle')
        dot.setAttribute('r',i===0?17:13)
        dot.setAttribute('class',side?'sample-key':'sample-coast')
        overlay.appendChild(dot)
        return dot
      })
      return n=>{
        const record=data[n],points=[]
        dots.forEach((dot,i)=>{
          const x=record[8+2*i]+side*1440,y=record[9+2*i]
          dot.setAttribute('cx',x);dot.setAttribute('cy',y)
          points.push(x+' '+y)
        })
        curve.setAttribute('d','M'+points[1]+'L'+points[0]+' '+points[2]+'M'+points[3]+'L'+points[0]+' '+points[4])
        ;[1,0,2,3,4].forEach((item,i)=>{
          const h=Math.round(record[3+item])
          elems[i].textContent=(h>0?'+':'')+h
        })
      }
    })
    let index=40, initial=true, queued=null, update=0
    detail.addEventListener('toggle',()=>{
      if(detail.open)overlays.forEach(set=>set(index))
      overlay.classList.toggle('active',detail.open)
    })
    function show(n,force=false){
      n=Math.max(0,Math.min(N,n))
      if(n===index && !force)return
      index=n
      if(force || detail.open)overlays.forEach(set=>set(n))
      const a=Math.round(A[n][0]), b=Math.round(B[n][0])
      const t=(n/hz).toFixed(2)
      id('readtime').textContent=t
      id('key').hidden=!B[n][2]
      display[0].textContent=a+' cm'
      display[1].textContent=b+' cm'
      slider.value=String(n)
      slider.setAttribute('aria-valuetext',T(t+' seconds. Left '+a+' cm. Right '+b+' cm.',t+' 秒，左侧 '+a+' 厘米，右侧 '+b+' 厘米。'))
      frame.style.left=(100*n/N)+'%'
      peaks.forEach(btn=>press(btn,n===Number(btn.dataset.peak)))
    }
    function icon(){
      const run=!player.paused && !player.ended
      play.classList.toggle('playing',run)
      play.setAttribute('aria-label',run?T('Pause comparison','暂停对照'):T('Play comparison at half speed','半速播放对照实验'))
    }
    const rvfc=typeof player.requestVideoFrameCallback==='function'
    function follow(){
      if(player.paused || player.ended)return
      if(rvfc){
        update=player.requestVideoFrameCallback((_,data)=>{
          if(!player.paused){show(Math.round(data.mediaTime*fps));follow()}
        })
      }else{
        show(Math.floor(player.currentTime*fps+.0001))
        update=requestAnimationFrame(follow)
      }
    }
    function stop(){
      if(update){
        rvfc?player.cancelVideoFrameCallback(update):cancelAnimationFrame(update)
        update=0
      }
      icon()
    }
    function seek(){
      if(queued===null || player.readyState<1)return
      const target=queued
      queued=null
      player.currentTime=target/fps+.0005
    }
    function scrub(n){
      initial=false
      player.pause()
      show(n)
      queued=n
      if(player.readyState>=1){seek();return}
      if(n===40 || n===105)player.poster='media/test-'+(n===40?'swell':'button')+'.jpg'
      if(player.networkState!==2)player.load()
    }
    function toggle(){
      if(!player.paused){player.pause();return}
      if(initial || index===N || player.ended){
        initial=false
        show(0)
        queued=0
        seek()
      }
      player.play().catch(icon)
    }
    player.addEventListener('loadedmetadata',seek)
    player.addEventListener('play',()=>{stop();icon();follow()})
    player.addEventListener('pause',stop)
    player.addEventListener('ended',()=>{show(N);stop()})
    player.addEventListener('click',toggle)
    play.addEventListener('click',toggle)
    peaks.forEach(btn=>btn.addEventListener('click',()=>scrub(Number(btn.dataset.peak))))
    slider.addEventListener('input',()=>scrub(slider.valueAsNumber))
    slider.addEventListener('pointerdown',()=>player.pause())
    slider.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();toggle()}})
    if('IntersectionObserver' in window){
      const observer=new IntersectionObserver(entries=>{
        if(!entries[0].isIntersecting && !player.paused)player.pause()
      })
      observer.observe(id('trial'))
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)player.pause()})
    show(40,true)
  }
  initRides()
})()
