// A chain of fixed-length segments swings from the bezel. The tip follows
// the root with a delay and curls back, without stretching the tail.
export function poseHangingTail(points, time, reduced) {
  const t = reduced ? 0 : time / 1000
  const step = 1.68 / (points.length - 1)
  let x = 0, y = .22
  points[0].set(x, y, 0)
  for (let i = 1; i < points.length; i++) {
    const u = i / (points.length - 1)
    const swing = reduced ? 0 : .39 * Math.sin(2.3*t - 1.55*u) + .09 * Math.sin(4.6*t - 2*u)
    const angle = swing * Math.sin(u * 2.1) + 1.95 * u**4 - .21
    x += step * Math.sin(angle)
    y -= step * Math.cos(angle)
    points[i].set(x, y, 0)
  }
}

// Use a separate orthographic view so desk props and idle body poses never
// enter the crop. All distances use the same scale on both axes.
export function createDockRig(THREE, {head, M, makeSausage, shapeSausage, AZ, ball, SEG, SIDES}) {
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20)
  camera.position.z = 5
  const tail = makeSausage(M.tail, 1)
  const curve = new THREE.CatmullRomCurve3(Array.from({length:13}, () => new THREE.Vector3()))
  // Bands follow the same curved mesh. Solid and pointed coats keep their own tip.
  const bands = [M.tail, M.stripe]
  const stride = SIDES * 6
  let start = 0
  for (const u of [.43, .62, .81]) {
    const ring = Math.round(SEG * u) * stride
    const length = Math.round(SEG * .075) * stride
    tail.geometry.addGroup(start, ring - start, 0)
    tail.geometry.addGroup(ring, length, 1)
    start = ring + length
  }
  tail.geometry.addGroup(start, tail.geometry.index.count - start, 0)
  scene.add(tail)
  const paws = new THREE.Group()
  scene.add(paws)
  for (const sign of [-1, 1]) {
    const paw = new THREE.Group()
    paw.position.set(.035, sign * .55, .86)
    paws.add(paw)
    paw.add(ball(1, M.line, .238, .178, .12))
    const pad = ball(1, M.patch, .216, .159, .12)
    pad.position.z = .025
    paw.add(pad)
    for (const toe of [-1, 1]) {
      const crease = ball(1, M.line, .046, .011, .015)
      crease.position.set(.178, toe * .052, .094)
      paw.add(crease)
    }
  }
  // Keep the last drawn face and ear transforms for picking after the live
  // head returns to the full scene. Share geometry without duplicating it.
  const surfaces = [], targets = []
  head.traverse(node => {
    if (node.isMesh && (node.material === M.head || node.material === M.ear)) {
      surfaces.push(node)
      targets.push(new THREE.Mesh(node.geometry, node.material))
    }
  })
  const center = new THREE.Vector3()
  const position = new THREE.Vector3(), rotation = new THREE.Euler()
  return {
    headSideAt(point, ray) {
      if (tail.visible || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return 0
      ray.setFromCamera(point, camera)
      const [hit] = ray.intersectObjects(targets, false)
      if (!hit) return 0
      if (paws.visible && ray.intersectObject(paws, true)[0]?.distance < hit.distance) return 0
      return point.x > center.x ? -1 : 1
    },
    render(renderer, edge, w, h, t, reduced) {
      const side = edge === 'left' ? 1 : edge === 'right' ? -1 : 0
      const span = edge === 'top' ? 1.83 : side ? 2.12 : 1.09
      const width = span * w / h
      camera.left = -width/2
      camera.right = width/2
      camera.top = span/2
      camera.bottom = -span/2
      camera.updateProjectionMatrix()
      tail.visible = edge === 'top'
      paws.visible = Boolean(side)
      if (tail.visible) {
        tail.material = M.tail.color.equals(M.fur.color) ? bands : M.tail
        tail.position.y = span/2
        poseHangingTail(curve.points, t, reduced)
        shapeSausage(tail, curve, u => .16 - .043*u, AZ)
        renderer.render(scene, camera)
        return
      }
      const peek = reduced ? 0 : Math.sin(t/930)
      paws.position.x = -side * width/2
      paws.rotation.z = side < 0 ? Math.PI : 0
      // Borrow the live face (including blinking, coat and hats) only during
      // this draw. Restore the original rig for hit testing and coat changes.
      const parent = head.parent
      position.copy(head.position)
      rotation.copy(head.rotation)
      scene.add(head)
      try {
        head.position.set(side * (.36 + .055*peek - width/2), side ? 0 : -span/2 + .026*peek, 0)
        head.rotation.set(.19, side*.09, -side*(1.12 + .055*peek), 'ZXY')
        renderer.render(scene, camera)
        center.setFromMatrixPosition(head.matrixWorld).project(camera)
        for (let i = 0; i < targets.length; i++) targets[i].matrixWorld.copy(surfaces[i].matrixWorld)
      } finally {
        parent.add(head)
        head.position.copy(position)
        head.rotation.copy(rotation)
        head.updateWorldMatrix(true, true)
      }
    },
    dispose() { scene.traverse(node => node.geometry?.dispose()) }
  }
}
