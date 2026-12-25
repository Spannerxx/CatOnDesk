import { readFile, writeFile } from 'node:fs/promises'
const root = new URL('../',import.meta.url)
const three = await readFile(new URL('vendor/three/three.min.js',root),'utf8')
const notices = (await readFile(new URL('vendor/7paws/LICENSE',root),'utf8'))+'\n'+(await readFile(new URL('vendor/three/LICENSE',root),'utf8'))
let cat = await readFile(new URL('vendor/7paws/renderer.js',root),'utf8')
const dockRigSource=(await readFile(new URL('src/ui/dock-rig.js',root),'utf8')).replace(/^export /gm,'')
const motionRigSource=await readFile(new URL('src/ui/motion-rig.js',root),'utf8')
const companionRigSource=(await readFile(new URL('src/ui/companion-rig.js',root),'utf8')).replace(/^export /gm,'')
cat = cat.replace('window.createCat = function','const createSevenCat = function')
cat = cat.replace("let dead = false", "let dockEdge = null, dockRig; let taskMood = 'idle';\nlet dead = false")
cat = cat.replace('const liveRig = {',motionRigSource+'\nconst motionRig=createMotionRig();\nconst liveRig = {')
cat = cat.replace('function beginHandoff(id, palette) {','function beginHandoff(id, palette) { motionRig.reset();')
cat = cat.replace('const liveRig = {', 'const companionRig = createCompanionRig(THREE,{actorRoot,head,torso,scene});\nconst liveRig = {')
cat = cat.replace("const pool = ['lookL', 'lookR', 'tilt', 'ear', 'ear', 'lick', 'lick', 'groom', 'groom', 'loaf', 'curl', 'stretch', 'yawn', 'tail'];",'const pool = companionRig.behavior.pool;')
cat = cat.replace('S.nextAct = t + rnd(7000, 15000);','S.nextAct = t + rnd(companionRig.behavior.min, companionRig.behavior.max);')
cat = cat.replace("const busy = !!handoff ||",'const busy = motionRig.busy(t) || (!reduceMotion && (S.act || S.loaf > .001 || S.curl > .001 || S.low > .001 || companionRig.transitioning())) || !!handoff ||')
cat = cat.replace('  renderer.render(scene, camera);','  companionRig.frame(dt,t,reduceMotion,P);\n  if (dockEdge) dockRig.render(renderer,dockEdge,w,h,t,reduceMotion); else motionRig.render(t,dt);\n  if (renderer.domElement.style.visibility) renderer.domElement.style.visibility = \'\';')
cat = cat.replace("if ('idleActions' in o) {", "if ('idleActions' in o && idleActions !== !!o.idleActions) {")
// Both pointerdown and the host's headSideAt use this path.
cat = cat.replace('petRay.setFromCamera(petAt, camera);', `if (renderer.domElement.style.visibility === 'hidden' || !r.width || !r.height) return 0;
  if (dockEdge) return dockRig.headSideAt(petAt, petRay);
  petRay.setFromCamera(petAt, camera);`)
// Scope pointer interactions to this cat; keep release global so dragging out releases petting.
cat = cat.replace("window.addEventListener(type, fn, opt); offs.push(() => window.removeEventListener(type, fn, opt));", "const target = type === 'pointermove' || type === 'pointerdown' || type === 'pointerout' ? host : window; target.addEventListener(type, fn, opt); offs.push(() => target.removeEventListener(type, fn, opt));")
cat = cat.replace('const act0 = S.act,', "const act0 = motionRig.action(t) || (taskMood === 'eating' ? 'lick' : S.act),")
cat = cat.replace('actLeft = S.actUntil - t', 'actLeft = motionRig.action(t) ? motionRig.remaining(t) : S.actUntil - t')
cat = cat.replace('const nodT = asleep ?', "const nodT = taskMood === 'error' ? 0.28 : asleep ?")
cat = cat.replace('const tiltT = asleep ?', "const tiltT = taskMood === 'dancing' ? (reduceMotion ? 0 : Math.sin(t / 350) * 0.16) : taskMood === 'thinking' || taskMood === 'waiting' ? 0.22 : taskMood === 'error' ? -0.14 : asleep ?")
cat = cat.replace('const budgetMs = busy ?', "const budgetMs = dockEdge === 'top' && !reduceMotion ? 33 : busy ?")
cat = dockRigSource+'\n'+companionRigSource+'\n'+cat
cat = cat.replace('  coats: COATS.map', `  setDock(edge) {
    if(!handoff)motionRig.reset();
    dockEdge = edge;
    renderer.domElement.style.visibility = 'hidden';
    if (edge && !dockRig) dockRig = createDockRig(THREE,{head,M,makeSausage,shapeSausage,AZ,ball,SEG,SIDES});
    resumeFrameLoop();
  },
  motion:motionRig.command,
  partAt:motionRig.partAt,
  releasePet: endPet,
  setCompanion(config) { companionRig.update(config); },
  setAppearance(value) {
    const palette={...COATS[coatIndex(value.base)],...value.colors};
    if(pendingHandoff) pendingHandoff.palette=palette;else applyCoat(palette);
    resumeFrameLoop();
  },
  performIdle(action) {
    const now=performance.now();
    if(taskMood!=='idle'||reduceMotion||!['stretch','loaf','lookL','tilt','pounce'].includes(action)||now-S.lastInput<3000)return;
    S.act=action;S.actUntil=now+4000;S.nextAct=now+8000;resumeFrameLoop();
  },
  setTaskMood(mood) {
    if (mood === taskMood) return;
    const previous = taskMood; taskMood = mood;
    if (mood === 'sleeping') { S.sleepAt = performance.now(); S.lastKey = S.lastMouse = -1e9; }
    else if (previous === 'sleeping') wake(performance.now());
    if (['happy','loved','eating'].includes(mood)) S.happyUntil = performance.now() + 3200;
  },
  coats: COATS.map`)
cat = cat.replace('renderer.dispose(); },', 'dockRig?.dispose(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const materials = Array.isArray(o.material) ? o.material : [o.material]; for (const m of materials) if (m) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose(); } }); renderer.dispose(); },')
await writeFile(new URL('src/ui/renderer-runtime.js',root),`/* Vendored 7paws (MIT) and Three.js (MIT). See vendor/ licenses and THIRD_PARTY.md.\nGenerated by scripts/vendor.mjs; local changes are made by the generator.\n\n${notices}\n*/\nexport const create3DRenderer = (() => {\nconst THREE = (() => { const exports = {}, module = { exports };\n${three}\nreturn exports; })();\n${cat}\nreturn createSevenCat;\n})();\n`)
