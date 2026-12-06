// New Reverse icon: two thick white curved arrows chasing in a circle, dark outline, optional holly / candy stripe.
function _revArrows(c, x, y, R, o) {
  o = o || {};
  const lw = R * (o.small ? 0.42 : 0.36), out = Math.max(3, R * (o.small ? 0.16 : 0.11)), span = 2.05, head = lw * 1.05;
  c.save(); c.translate(x, y); c.rotate(-0.5); c.lineCap = 'butt'; c.lineJoin = 'round';
  const arrow = (a0, pass) => {
    const a1 = a0 + span, hx = Math.cos(a1) * R, hy = Math.sin(a1) * R, tx = -Math.sin(a1), ty = Math.cos(a1), nx = Math.cos(a1), ny = Math.sin(a1);
    const tri = () => { c.beginPath(); c.moveTo(hx + nx * head, hy + ny * head); c.lineTo(hx + tx * head * 1.35, hy + ty * head * 1.35); c.lineTo(hx - nx * head, hy - ny * head); c.closePath(); };
    if (pass === 0) { c.strokeStyle = o.ink || '#111'; c.lineWidth = lw + out * 2; c.beginPath(); c.arc(0, 0, R, a0 - out / R, a1); c.stroke(); tri(); c.lineWidth = out * 2; c.stroke(); c.fillStyle = o.ink || '#111'; c.fill(); }
    else if (pass === 1) { c.strokeStyle = '#fff'; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, R, a0, a1 + 0.02); c.stroke(); tri(); c.fillStyle = '#fff'; c.fill(); }
    else if (pass === 2 && o.stripe) { c.save(); c.strokeStyle = '#e3222b'; c.lineWidth = lw * 0.28; c.setLineDash([lw * 0.55, lw * 0.55]); c.beginPath(); c.arc(0, 0, R, a0 + 0.12, a1 - 0.05); c.stroke(); c.restore(); }
  };
  for (let pass = 0; pass < 3; pass++) { arrow(0, pass); arrow(Math.PI, pass); }
  c.restore();
  if (o.holly) {
    const s = R * 0.42; c.save(); c.translate(x, y);
    const leaf = (rot) => { c.save(); c.rotate(rot); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.5, -s * 0.55, s * 1.25, -s * 0.12); c.quadraticCurveTo(s * 0.55, s * 0.35, 0, 0); c.closePath(); c.fillStyle = '#1f9e3f'; c.strokeStyle = '#0a3d18'; c.lineWidth = Math.max(1.5, s * 0.12); c.fill(); c.stroke(); c.restore(); };
    leaf(-0.35); leaf(Math.PI + 0.35);
    [[-s * 0.22, -s * 0.1], [s * 0.22, -s * 0.1], [0, s * 0.22]].forEach(([bx, by]) => { c.beginPath(); c.arc(bx, by, s * 0.24, 0, 7); c.fillStyle = '#e3222b'; c.fill(); c.lineWidth = Math.max(1.2, s * 0.08); c.strokeStyle = '#5c0008'; c.stroke(); });
    c.restore();
  }
}
