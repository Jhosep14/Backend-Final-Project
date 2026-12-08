export const bookCovers = Object.fromEntries([
  ["ENG-A1-001", "gateway-a1", "Gateway to the World A1", 425, 600],
  ["ENG-A2-001", "voices-a2", "Voices Elementary A2", 480, 600],
  ["ENG-B1-001", "voices-b1", "Voices Intermediate Plus B1", 464, 600],
  ["ENG-B2-001", "ready-b2", "Ready for B2 First", 426, 600],
  ["ENG-C1-001", "voices-c1", "Voices Advanced C1", 640, 854],
  ["ENG-C2-001", "ready-c2", "Ready for C2 Proficiency", 640, 906],
].map(([code, filename, title, width, height]) => {
  const path = `/images/covers/${filename}`;
  return [code, {
    src: `${path}.webp`,
    srcset: `${path}-320.webp 320w, ${path}.webp ${width}w`,
    title,
    width,
    height,
  }];
}));
