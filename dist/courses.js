// Course registry. Each course keeps its own Firestore document and imagery.
window.GVIK_COURSES = [
  { id: 'gustavsvik', name: 'Gustavsviksbanan', holes: 18, imagery: 'orthophoto', terrain: 'local-terrain', ready: true },
  { id: 'mosjobanan', name: 'Mosjöbanan', holes: 18, imagery: 'orthophoto/mosjo-crop', terrain: 'local-terrain', terrainPath: 'terrain-mosjo-crop', dataRevision: 1, ready: true },
  { id: 'pay-and-play', name: 'Pay & Play', holes: 9, imagery: 'orthophoto', terrain: 'local-terrain', dataRevision: 1, ready: true }
];
window.GVIK_DEFAULT_COURSE = 'gustavsvik';
