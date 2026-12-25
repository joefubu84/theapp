/**
 * Classic CS:GO Style Circular Tactical Radar for Cartoon Dust II
 * Displays map geometry, A/B site labels, player facing cone,
 * teammates (when Hider), caught markers, and temporary whistle sound pings.
 */
export class Minimap {
  constructor(canvas, map) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.pings = []; // { x, z, ttl, maxTtl, color }
  }

  addPing(x, z, color = '#ffb830', duration = 3.2) {
    this.pings.push({ x, z, ttl: duration, maxTtl: duration, color });
  }

  _worldToMap(x, z, size) {
    // Map world bounds: X in [-48, 48], Z in [-56, 56]
    const pad = 12;
    const usable = size - pad * 2;
    const mx = pad + ((x + 48) / 96) * usable;
    const my = pad + ((z + 56) / 112) * usable;
    return [mx, my];
  }

  render(dt, { player, playerRole, bots, seeker }) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Warm dark tactical slate circular base
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#23282e';
    ctx.fillRect(0, 0, w, h);

    // Draw Dust II playable sandstone ground footprint
    const [gx1, gy1] = this._worldToMap(-46, -54, w);
    const [gx2, gy2] = this._worldToMap(46, 54, w);
    ctx.fillStyle = '#474239';
    ctx.fillRect(gx1, gy1, gx2 - gx1, gy2 - gy1);

    // Draw elevated platforms & colliders cleanly
    for (const c of this.map.colliders) {
      if (c.minY > 3.5) continue; // skip high roof slabs so tunnels stay readable
      const [x1, y1] = this._worldToMap(c.minX, c.minZ, w);
      const [x2, y2] = this._worldToMap(c.maxX, c.maxZ, w);
      if (c.tag === 'platform') {
        ctx.fillStyle = '#63594a';
      } else if (c.tag === 'crate' || c.tag === 'car') {
        ctx.fillStyle = '#9c7344';
      } else if (c.tag === 'door') {
        ctx.fillStyle = '#4e8a83';
      } else {
        ctx.fillStyle = '#1b1f24';
      }
      ctx.fillRect(x1, y1, Math.max(2, x2 - x1), Math.max(2, y2 - y1));
    }

    // Iconic Dust II callout badges
    const labels = [
      { text: 'A', x: 31, z: -44, color: '#e65545', bold: true },
      { text: 'B', x: -32, z: -38, color: '#e65545', bold: true },
      { text: 'MID', x: 0, z: 4, color: 'rgba(244,232,209,0.55)', bold: false },
      { text: 'LONG', x: 33, z: -4, color: 'rgba(244,232,209,0.55)', bold: false },
      { text: 'TUN', x: -31, z: 4, color: 'rgba(244,232,209,0.55)', bold: false },
      { text: 'T', x: 0, z: 46, color: '#f0b84c', bold: true },
      { text: 'CT', x: 2, z: -40, color: '#61b3e8', bold: true },
    ];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of labels) {
      const [lx, ly] = this._worldToMap(l.x, l.z, w);
      ctx.fillStyle = l.color;
      ctx.font = l.bold ? '800 11px "Plus Jakarta Sans", sans-serif' : '700 8px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(l.text, lx, ly);
    }

    // Update & render whistle / noise radar pings!
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i];
      p.ttl -= dt;
      if (p.ttl <= 0) {
        this.pings.splice(i, 1);
        continue;
      }
      const prog = 1 - p.ttl / p.maxTtl;
      const [px, py] = this._worldToMap(p.x, p.z, w);
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = 1 - prog;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 4 + prog * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Draw Bots based on Player's role
    for (const bot of bots) {
      const [bx, by] = this._worldToMap(bot.position.x, bot.position.z, w);
      if (bot.role === 'seeker') {
        const dist = player.position.distanceTo(bot.position);
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
        // Always show pulsing red Seeker blip on radar so Hiders can track & dodge strategically!
        ctx.strokeStyle = 'rgba(255, 68, 56, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bx, by, 5.5 + pulse * 4.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = dist < 24 ? '#ff2d20' : '#ff5a4f';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, by, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Fellow Hiders are visible if player is Hider, OR if the bot is already caught
        if (playerRole === 'hider' || bot.caught) {
          ctx.fillStyle = bot.caught ? '#7f8a96' : '#4cc3f7';
          ctx.beginPath();
          ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Draw Player dot + directional vision cone!
    if (player) {
      const [px, py] = this._worldToMap(player.position.x, player.position.z, w);
      // Note: yaw=0 -> +Z (down on radar), yaw=PI -> -Z (up on radar), sin(yaw) -> +X (right)
      const angle = Math.atan2(Math.cos(player.yaw), Math.sin(player.yaw));

      ctx.fillStyle = playerRole === 'seeker' ? 'rgba(255, 84, 66, 0.28)' : 'rgba(116, 224, 152, 0.28)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 20, angle - 0.55, angle + 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = playerRole === 'seeker' ? '#ff5544' : '#5de88a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // Clean warm sand outer bezel ring
    ctx.strokeStyle = 'rgba(235, 204, 156, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}
