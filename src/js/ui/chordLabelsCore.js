// Colocación de los nombres de acorde en la franja del espectro (sin DOM: se prueba en Node).

/**
 * Una fila sin solapes: marca label=true en los acordes cuyo nombre se escribe.
 * items: [{ x, tw, s:{s,e} }]. Primero los que más duran; un nombre se escribe si
 * no pisa a otro ya escrito (6 px de aire: el que suena lleva fondo).
 */
export function placeLabels(items) {
  const placed = [];
  const order = items.slice().sort((p, q) => ((q.s.e - q.s.s) - (p.s.e - p.s.s)) || (p.x - q.x));
  const free = (a, b) => placed.every(([pa, pb]) => b <= pa || a >= pb);
  order.forEach((it) => {
    const a = it.x, b = it.x + it.tw + 6;
    if (free(a, b)) { placed.push([a, b]); it.label = true; }
  });
  // Segunda pasada: los que no cupieron con aire, en versión compacta (letra algo menor y sin
  // relleno) si caben sin pisar a nadie. Antes quedaban como una raya y su nombre solo se
  // veía al sonar.
  order.forEach((it) => {
    if (it.label) return;
    const tw = it.tight || Math.max(6, it.tw - 9);
    const a = it.x, b = it.x + tw + 1;
    if (free(a, b)) { placed.push([a, b]); it.label = true; it.compact = true; }
  });
  return items;
}
