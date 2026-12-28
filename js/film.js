// Real-time "film" behind the page heroes. Raw WebGL2: no library, no video file.
// Shots: 0 = night flight over a valley, 1 = server hall, 2 = two zones being corrected.
// Plays by itself, or follows the scroll when the canvas has data-scrub.
document.querySelectorAll('canvas.film').forEach(canvas => {
  'use strict';
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
  if (!gl) return; // The CSS background stays in place.

  const LENGTH = [12, 9, 11];
  const STILL = [5, 3, 5.6]; // Frame shown for each shot when motion is off.
  const single = canvas.dataset.shot !== undefined;
  const scrub = canvas.dataset.scrub !== undefined;
  const stage = canvas.closest('.incident'); // Incident section: loops and drives its three steps.
  const host = canvas.parentElement;
  const controls = scrub ? null : host.querySelector('.film-controls');
  const shotButtons = controls ? [...controls.querySelectorAll('[data-cut]')] : [];
  const pauseButton = controls && controls.querySelector('.film-pause');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const COMMON = `#version 300 es
  precision highp float;
  float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  `;
  const FINISH = `
  uniform float uFade,uTime; out vec4 frag;
  void finish(vec3 c){
    c=c/(c+.62)*1.6;
    c+=(hash(gl_FragCoord.xy*.37+fract(uTime)*61.)-.5)*.035;
    frag=vec4(c*uFade,1.);
  }`;

  const TERRAIN_VS = COMMON + `
  in vec2 aGrid; uniform mat4 uView; uniform float uCam; out vec3 vP; out vec3 vN;
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float height(vec2 p){
    float d=abs(p.x-sin(p.y*.045)*6.);
    float slope=smoothstep(3.,30.,d);
    float r=0.,a=.55;vec2 q=p*.062+7.;
    for(int i=0;i<5;i++){float n=1.-abs(2.*noise(q)-1.);r+=a*n*n;q=mat2(1.6,1.2,-1.2,1.6)*q;a*=.47;}
    return slope*(3.+17.*r)+.5*noise(p*.35);
  }
  void main(){
    vec2 p=vec2(aGrid.x,aGrid.y+floor(uCam/.5)*.5);
    float h=height(p),e=.3;
    vN=normalize(vec3(h-height(p+vec2(e,0)),e,h-height(p+vec2(0,e))));
    vP=vec3(p.x,h,p.y); gl_Position=uView*vec4(vP,1.);
  }`;
  const TERRAIN_FS = COMMON + FINISH + `
  in vec3 vP,vN; uniform float uCam,uScan;
  void main(){
    float dist=vP.z-uCam;
    vec3 n=normalize(vN);
    float key=max(dot(n,normalize(vec3(-.75,.45,.35))),0.);
    vec3 c=vec3(.012,.014,.017)+vec3(.30,.33,.37)*pow(key,1.6);
    // City lights: dense on the valley floor, thinning as they climb the slopes.
    float density=.62*(1.-smoothstep(.4,6.5,vP.y));
    vec2 uv=vP.xz*2.1,id=floor(uv),f=fract(uv)-.5;
    float w=max(fwidth(uv.x),fwidth(uv.y)),r=hash(id);
    f+=(vec2(hash(id+3.1),hash(id+9.7))-.5)*.4;
    float dotLight=smoothstep(.17+w*.4,.0,length(f))*step(1.-density,r)*(.5+1.8*hash(id+5.));
    float light=mix(dotLight,density*.16,smoothstep(.45,1.2,w));
    c+=vec3(1.,.83,.62)*light*1.5;
    // Survey sweep: contour lines appear behind a line travelling up the valley.
    float k=vP.y*1.1,line=1.-smoothstep(0.,1.4,abs(fract(k-.5)-.5)/fwidth(k));
    float behind=uScan-dist;
    float trail=smoothstep(34.,0.,behind)*step(0.,behind);
    c+=line*trail*.42*smoothstep(1.2,2.5,vP.y);
    c+=smoothstep(1.6,0.,abs(behind)/fwidth(dist))*.5*smoothstep(4.,14.,dist);
    float fog=1.-exp(-pow(max(dist,0.)*.0165,2.));
    c=mix(c,vec3(.105,.118,.135),fog);
    finish(c);
  }`;
  const SKY_VS = COMMON + `out vec2 vUv; void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;gl_Position=vec4(p,1.,1.);}`;
  const SKY_FS = COMMON + FINISH + `in vec2 vUv; uniform float uSky;
  void main(){finish(mix(vec3(.105,.118,.135),vec3(.012,.014,.018),smoothstep(.55,1.,vUv.y))*uSky);}`;

  const BOX_VS = COMMON + `
  in vec3 aPos,aNormal,aOffset,aScale; in vec3 aId;
  uniform mat4 uView; uniform float uMirror,uCam,uStep,uShift; uniform vec2 uCenter;
  out vec3 vL,vN,vW; flat out vec3 vId;
  void main(){
    vec3 w=aPos*aScale+aOffset; vId=aId;
    if(uStep>0.){w.z-=mod(uCam,uStep);vId.x+=floor(uCam/uStep);}
    w.y*=uMirror; vL=aPos; vN=aNormal; vW=w;
    gl_Position=uView*vec4(w,1.); gl_Position.xy+=uCenter*gl_Position.w;
  }`;
  const HALL_FS = COMMON + FINISH + `
  in vec3 vL,vN,vW; flat in vec3 vId; uniform float uMirror;
  void main(){
    float dist=vW.z; vec3 c;
    if(vId.z>.5){c=vec3(1.5,1.6,1.7);}
    else if(abs(vN.x)>.5){
      float y=(vL.y+.5)*22.,u=(vL.z+.5)*12.,unit=floor(y);
      float wy=fwidth(y),wu=fwidth(u);
      float seam=smoothstep(.1+wy,.1,abs(fract(y)-.5)*-1.+.5);
      float frame=step(.455,abs(vL.z));
      float r=hash(vec2(vId.x*7.3+vId.y*31.,unit));
      c=vec3(.15,.162,.185)*(1.+r*1.6)*(1.-seam*.7)*(.45+1.3*(vL.y+.5));
      c=mix(c,vec3(.2,.21,.23)*(vL.y+.9),frame);
      vec2 cell=vec2(floor(u),unit);
      float on=hash(cell+vId.xy*vec2(13.,57.));
      float blink=.35+.65*step(.35,fract(uTime*(.4+on*2.2)+on*17.));
      vec2 f=vec2(fract(u)-.5,(fract(y)-.5)*.75);
      float led=smoothstep(.16+max(wu,wy)*.5,.04,length(f))*step(.7,on)*step(.25,r)*(1.-frame);
      c+=vec3(.86,.94,1.)*led*blink*2.6*smoothstep(1.3,.3,max(wu,wy));
    } else c=vec3(.02,.022,.026)*(.5+vL.y);
    c*=uMirror<0.?.2*smoothstep(-2.8,0.,vW.y):1.;
    finish(mix(c,vec3(.05,.056,.065),1.-exp(-dist*dist*.0016)));
  }`;
  const ZONES_FS = COMMON + FINISH + `
  in vec3 vL,vN,vW; flat in vec3 vId; uniform float uMirror,uWave;
  void main(){
    float wave=uWave-vId.x, fixedUp=smoothstep(0.,.35,wave), flash=exp(-pow((wave-.2)*3.,2.));
    vec3 a=abs(vL); float second=a.x+a.y+a.z-max(a.x,max(a.y,a.z))-min(a.x,min(a.y,a.z));
    float w=fwidth(second), edge=smoothstep(.475-w,.485,second);
    float light=.10+.55*max(vN.y,0.)+.28*max(dot(vN,normalize(vec3(-.6,0.,-.8))),0.);
    float pulse=.75+.25*sin(uTime*4.+vId.y*6.3);
    vec3 bad=vec3(.9,.09,.05)*(light*.9*pulse+edge*.9);
    vec3 good=vec3(.62,.66,.70)*light*.75+vec3(.9)*edge*.5;
    vec3 c=mix(bad,good,fixedUp)+flash*vec3(1.1);
    c*=uMirror<0.?.16*smoothstep(-1.8,0.,vW.y):1.;
    finish(c);
  }`;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  function buffer(prog, data, layout, stride, divisor) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (const [name, size, offset] of layout) {
      const loc = gl.getAttribLocation(prog.p, name);
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
      if (divisor) gl.vertexAttribDivisor(loc, 1);
    }
  }

  // Column-major matrices.
  function camera(eye, target, fov, aspect, near, far) {
    const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = norm(eye.map((v, i) => v - target[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    const f = 1 / Math.tan(fov / 2), a = (far + near) / (near - far), b = 2 * far * near / (near - far);
    const tx = -dot(x, eye), ty = -dot(y, eye), tz = -dot(z, eye), sx = f / aspect;
    return new Float32Array([
      x[0] * sx, y[0] * f, z[0] * a, -z[0], x[1] * sx, y[1] * f, z[1] * a, -z[1],
      x[2] * sx, y[2] * f, z[2] * a, -z[2], tx * sx, ty * f, tz * a + b, -tz]);
  }

  const drift = { x: 0, y: 0, toX: 0, toY: 0 };
  const small = innerWidth < 720;
  let terrain, sky, hall, zones;

  function buildTerrain() {
    const prog = program(TERRAIN_VS, TERRAIN_FS), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const cols = small ? 150 : 260, rows = small ? 170 : 240, verts = [], index = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      verts.push((c / (cols - 1) - .5) * 130, r * (small ? .75 : .5) - 2);
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const i = r * cols + c;
      index.push(i, i + 1, i + cols, i + 1, i + cols + 1, i + cols);
    }
    buffer(prog, verts, [['aGrid', 2, 0]], 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
    return { ...prog, vao, count: index.length };
  }
  function buildBoxes(fs, instances) {
    const prog = program(BOX_VS, fs), vao = gl.createVertexArray(), cube = [];
    gl.bindVertexArray(vao);
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 0, 0], n = [0, 0, 0];
        p[axis] = side / 2; p[(axis + 1) % 3] = u / 2; p[(axis + 2) % 3] = v / 2; n[axis] = side;
        cube.push(...p, ...n);
      }
    }
    buffer(prog, cube, [['aPos', 3, 0], ['aNormal', 3, 3]], 6);
    buffer(prog, instances, [['aOffset', 3, 0], ['aScale', 3, 3], ['aId', 3, 6]], 9, true);
    return { ...prog, vao, count: instances.length / 9 };
  }
  function buildHall() {
    const boxes = [];
    for (let i = -2; i < 34; i++) {
      for (const side of [-1, 1]) boxes.push(side * 2.1, 1.35, i * 1.3, 1.1, 2.7, 1.22, i, side, 0);
      if (i % 2 === 0) boxes.push(0, 3.5, i * 1.3, .16, .04, 1.7, i, 0, 1);
    }
    return buildBoxes(HALL_FS, boxes);
  }
  function buildZones() {
    const boxes = [];
    for (const zone of [0, 1]) for (let i = 0; i < 42; i++) {
      const col = i % 6, row = Math.floor(i / 6), jitter = Math.abs(Math.sin(i * 12.9898 + zone * 78.233) * 43758.5453) % 1;
      const h = .45 + jitter * 1.15;
      boxes.push((zone ? 1 : -1) * 4.5 + (col - 2.5) * 1.18, h / 2, (row - 3) * 1.18, .86, h, .86,
        zone * 2.4 + row * .28 + col * .06, jitter, 0);
    }
    return buildBoxes(ZONES_FS, boxes);
  }

  function setup() {
    terrain = sky = hall = zones = null;
    gl.enable(gl.DEPTH_TEST);
    sky = { ...program(SKY_VS, SKY_FS), vao: gl.createVertexArray() };
  }
  function use(s, fade, time) {
    gl.useProgram(s.p); gl.bindVertexArray(s.vao);
    gl.uniform1f(s.u.uFade, fade); gl.uniform1f(s.u.uTime, time);
  }

  function draw(shot, t) {
    const width = canvas.width, h = canvas.height, aspect = width / h, wide = aspect > 1.15;
    const fade = Math.min(1, t / .7, single && !stage ? 1 : (LENGTH[shot] - t) / .6);
    gl.viewport(0, 0, width, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (shot === 0) {
      gl.depthMask(false);
      use(sky, fade, t); gl.uniform1f(sky.u.uSky, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);
      terrain = terrain || buildTerrain();
      const z = 14 + t * 1.7, x = Math.sin(z * .045) * 6;
      use(terrain, fade, t);
      gl.uniform1f(terrain.u.uCam, z);
      gl.uniform1f(terrain.u.uScan, (t * 13 + 6) % 120);
      const look = z + 34;
      gl.uniformMatrix4fv(terrain.u.uView, false,
        camera([x + 1.5 + drift.x * 1.6, 11.5 - t * .12 - drift.y * .9, z], [Math.sin(look * .045) * 6 + (wide ? 5 : 0), wide ? 5.5 : 3, look], .9, aspect, .3, 200));
      gl.drawElements(gl.TRIANGLES, terrain.count, gl.UNSIGNED_INT, 0);
      return;
    }
    const s = shot === 1 ? (hall = hall || buildHall()) : (zones = zones || buildZones());
    use(s, fade, t);
    let view;
    if (shot === 1) {
      gl.uniform1f(s.u.uCam, t * 1.5); gl.uniform1f(s.u.uStep, 2.6);
      gl.uniform2f(s.u.uCenter, wide ? .3 : 0, wide ? .05 : .2);
      view = camera([Math.sin(t * .3) * .25 + drift.x * .35, 1.35 - drift.y * .2, 0], [0, 1.42, 12], 1, aspect, .1, 80);
    } else {
      gl.uniform1f(s.u.uStep, 0); gl.uniform1f(s.u.uWave, (t - 2.6) * .95);
      gl.uniform2f(s.u.uCenter, wide ? (stage ? .36 : .24) : 0, wide ? (stage ? .06 : .14) : stage && innerWidth > 720 ? -.2 : .4);
      const angle = -.55 + t * (stage ? .085 : .05) + drift.x * .07, d = (stage && wide ? 20.5 : 17.5) * Math.max(1, 1.45 / aspect);
      view = camera([Math.sin(angle) * d, d * (.52 - drift.y * .04), -Math.cos(angle) * d], [0, 0, 0], .72, aspect, .5, 120);
    }
    gl.uniformMatrix4fv(s.u.uView, false, view);
    for (const mirror of [-1, 1]) {
      gl.uniform1f(s.u.uMirror, mirror);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, s.count);
    }
  }

  let shot = single ? Number(canvas.dataset.shot) : 0;
  let time = 0, last = 0, raf = 0, slow = 0, scale = Math.min(devicePixelRatio || 1, 1.5);
  let playing = !reduced.matches, visible = !stage, lost = false, started = false;
  if (!playing) time = STILL[shot];

  function resize() {
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function paint() {
    if (lost || !started) return;
    resize(); draw(shot, time);
    if (stage) stage.dataset.step = time < 1.3 ? 1 : time < 2.6 ? 2 : 3;
    shotButtons.forEach((b, i) => b.style.setProperty('--played', i === shot ? time / LENGTH[shot] : 0));
  }
  function frame(now) {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    // Lower the resolution on devices that cannot keep up.
    slow = dt > .036 && dt < .25 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 30 && scale > .6) { scale *= .75; slow = 0; }
    time += Math.min(dt, .1);
    drift.x += (drift.toX - drift.x) * Math.min(1, dt * 2.5);
    drift.y += (drift.toY - drift.y) * Math.min(1, dt * 2.5);
    if (time >= LENGTH[shot]) {
      time = 0;
      if (!single) cut((shot + 1) % LENGTH.length);
    }
    paint();
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    const run = playing && visible && !document.hidden && !lost;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (pauseButton) {
      pauseButton.classList.toggle('paused', !playing);
      pauseButton.setAttribute('aria-label', document.documentElement.lang === 'es'
        ? (playing ? 'Pausar la animación de fondo' : 'Reproducir la animación de fondo')
        : (playing ? 'Pause background film' : 'Play background film'));
    }
  }
  // Scroll position -> film time.
  let goal = 0;
  function measure() {
    const box = host.getBoundingClientRect();
    goal = 1 + 7 * Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight + box.height)));
  }
  function follow(now) {
    const dt = last ? Math.min((now - last) / 1000, .1) : .016;
    last = now;
    time = reduced.matches ? goal : time + (goal - time) * (1 - Math.exp(-dt * 9));
    if (Math.abs(goal - time) < .002) time = goal;
    paint();
    if (time !== goal && visible) raf = requestAnimationFrame(follow);
    else { raf = 0; last = 0; }
  }
  function onScroll() {
    if (!visible || lost) return;
    measure();
    if (!raf) raf = requestAnimationFrame(follow);
  }

  function cut(n) {
    shot = n;
    shotButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)));
  }

  shotButtons.forEach((b, i) => b.addEventListener('click', () => { cut(i); time = playing ? 0 : STILL[i]; paint(); }));
  if (pauseButton) pauseButton.addEventListener('click', () => { playing = !playing; sync(); });
  if (scrub) {
    visible = false;
    addEventListener('scroll', onScroll, { passive: true });
  } else {
    reduced.addEventListener('change', e => { playing = !e.matches; if (!playing) time = STILL[shot]; paint(); sync(); });
    document.addEventListener('visibilitychange', sync);
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      host.addEventListener('pointermove', e => {
        drift.toX = e.clientX / innerWidth * 2 - 1;
        drift.toY = e.clientY / innerHeight * 2 - 1;
      }, { passive: true });
    }
  }
  const start = () => { if (started) return; started = true; setup(); paint(); canvas.classList.add('ready'); };
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    try {
      if (visible && !started) { if (scrub) { measure(); time = goal; } start(); }
      if (scrub) onScroll(); else sync();
    }
    catch (error) { lost = true; console.warn('Background film unavailable:', error); }
  }, { rootMargin: scrub ? '25% 0px' : stage ? '-25% 0px' : '0px' });
  const sized = new ResizeObserver(() => { if (started && !raf) paint(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (!scrub) sync(); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; setup(); paint(); if (!scrub) sync(); });

  try {
    if (!scrub && !stage) start();
    if (controls) controls.hidden = false;
    seen.observe(canvas); sized.observe(canvas);
    if (!scrub) { cut(shot); sync(); }
  } catch (error) {
    console.warn('Background film unavailable:', error);
  }
});
