// The crew of the Cinderkeel: six named officers with painted faces, roles that change how the ship
// fights and sails, morale that rises with prizes and sinks with blood, and wounds that take voyages to heal.
import { clamp } from './rng.js';

export const OFFICERS = [
  { id: 'odessa', name: 'Odessa Vane', role: 'Quartermaster', perk: 'prize shares +10%', skin: '#c58c63', hair: '#2b1b14', hat: 'tricorn', coat: '#3e5a6b', mark: 'earring' },
  { id: 'bramble', name: 'Bramble Okoro', role: 'Master Gunner', perk: 'reload 12% faster', skin: '#6b4430', hair: '#141010', hat: 'wrap', coat: '#8a3b22', mark: 'beard' },
  { id: 'pell', name: 'Pell Marrowind', role: 'Sailing Master', perk: 'helm 10% quicker', skin: '#e2b896', hair: '#b9b2a6', hat: 'cap', coat: '#2f4a3a', mark: 'whiskers' },
  { id: 'tamsin', name: 'Tamsin Gull', role: 'Bosun', perk: 'patches the hull at sea', skin: '#d9a07a', hair: '#a4462a', hat: 'bandana', coat: '#5b4a2a', mark: 'scar' },
  { id: 'ikaika', name: 'Ikaika Rook', role: 'Surgeon', perk: 'fewer hands lost', skin: '#9a6a48', hair: '#1d1612', hat: 'none', coat: '#3a3346', mark: 'specs' },
  { id: 'juno', name: 'Juno Flint', role: 'Cook', perk: 'morale holds longer', skin: '#f0c8a6', hair: '#e2c060', hat: 'scarf', coat: '#6a3a4c', mark: 'freckles' },
];

export function createCrew() {
  return { officers: OFFICERS.map((o) => ({ ...o, morale: 72, wound: 0 })), hands: 40 };
}

/** How the officers on their feet change the ship: wounded officers give half, downed ones nothing. */
export function crewModifiers(crew) {
  const fit = (id) => {
    const o = crew.officers.find((x) => x.id === id);
    return o ? (o.wound >= 2 ? 0 : o.wound === 1 ? 0.5 : 1) : 0;
  };
  return {
    reload: 1 - 0.12 * fit('bramble'),
    turn: 1 + 0.1 * fit('pell'),
    loot: 1 + 0.1 * fit('odessa'),
    repair: 0.35 * fit('tamsin'),
    surgeon: fit('ikaika'),
    moraleHold: 1 - 0.35 * fit('juno'),
  };
}

export function averageMorale(crew) {
  return crew.officers.reduce((s, o) => s + o.morale, 0) / crew.officers.length;
}

export function shiftMorale(crew, by) {
  for (const o of crew.officers) o.morale = clamp(o.morale + by, 5, 100);
}

export function moraleWord(m) {
  return m >= 80 ? 'ROARING' : m >= 60 ? 'STEADY' : m >= 40 ? 'UNEASY' : m >= 20 ? 'GRUMBLING' : 'MUTINOUS';
}

/** A painted portrait: the face, hair and hat of one officer, drawn with canvas paths. */
export function drawPortrait(ctx, x, y, s, o, dim = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
  ctx.clip();
  const bg = ctx.createLinearGradient(0, 0, 0, s);
  bg.addColorStop(0, '#f4e2bc');
  bg.addColorStop(1, '#c9a46a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);
  const u = s / 48;
  // coat and collar
  ctx.fillStyle = o.coat;
  ctx.beginPath();
  ctx.ellipse(24 * u, 52 * u, 22 * u, 15 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e9dcc0';
  ctx.beginPath();
  ctx.moveTo(18 * u, 38 * u);
  ctx.lineTo(24 * u, 46 * u);
  ctx.lineTo(30 * u, 38 * u);
  ctx.fill();
  // neck and face
  ctx.fillStyle = o.skin;
  ctx.fillRect(20 * u, 31 * u, 8 * u, 8 * u);
  ctx.beginPath();
  ctx.ellipse(24 * u, 24 * u, 10 * u, 12 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  // hair behind the ears
  ctx.fillStyle = o.hair;
  if (o.hat !== 'wrap' && o.hat !== 'scarf') {
    ctx.beginPath();
    ctx.ellipse(24 * u, 17 * u, 11 * u, 7 * u, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(13 * u, 16 * u, 3 * u, 10 * u);
    ctx.fillRect(32 * u, 16 * u, 3 * u, 10 * u);
  }
  // eyes, brows, nose, mouth
  ctx.fillStyle = '#1b1411';
  ctx.fillRect(19 * u, 23 * u, 2.4 * u, 2.4 * u);
  ctx.fillRect(27 * u, 23 * u, 2.4 * u, 2.4 * u);
  ctx.fillRect(18 * u, 20.5 * u, 4.5 * u, 1.2 * u);
  ctx.fillRect(26 * u, 20.5 * u, 4.5 * u, 1.2 * u);
  ctx.strokeStyle = 'rgba(60,30,20,0.55)';
  ctx.lineWidth = 1.2 * u;
  ctx.beginPath();
  ctx.moveTo(24 * u, 24 * u);
  ctx.lineTo(23 * u, 28.5 * u);
  ctx.lineTo(25 * u, 28.5 * u);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(20.5 * u, 31.5 * u);
  ctx.quadraticCurveTo(24 * u, 33.5 * u, 27.5 * u, 31.5 * u);
  ctx.stroke();
  // distinguishing marks
  if (o.mark === 'beard') {
    ctx.fillStyle = o.hair;
    ctx.beginPath();
    ctx.moveTo(14.5 * u, 26 * u);
    ctx.quadraticCurveTo(24 * u, 44 * u, 33.5 * u, 26 * u);
    ctx.quadraticCurveTo(24 * u, 34 * u, 14.5 * u, 26 * u);
    ctx.fill();
  } else if (o.mark === 'whiskers') {
    ctx.fillStyle = o.hair;
    ctx.fillRect(14 * u, 22 * u, 3 * u, 9 * u);
    ctx.fillRect(31 * u, 22 * u, 3 * u, 9 * u);
    ctx.fillRect(19.5 * u, 29.5 * u, 9 * u, 1.6 * u);
  } else if (o.mark === 'scar') {
    ctx.strokeStyle = '#7a2b22';
    ctx.lineWidth = 1.3 * u;
    ctx.beginPath();
    ctx.moveTo(28 * u, 17 * u);
    ctx.lineTo(31 * u, 29 * u);
    ctx.stroke();
  } else if (o.mark === 'specs') {
    ctx.strokeStyle = '#c9b38a';
    ctx.lineWidth = 1.2 * u;
    ctx.strokeRect(17.5 * u, 21.5 * u, 5.5 * u, 4.6 * u);
    ctx.strokeRect(25.5 * u, 21.5 * u, 5.5 * u, 4.6 * u);
  } else if (o.mark === 'freckles') {
    ctx.fillStyle = 'rgba(150,80,40,0.6)';
    for (let i = 0; i < 6; i++) ctx.fillRect((18 + (i % 3) * 2 + (i > 2 ? 9 : 0)) * u, (27 + (i % 2)) * u, 1 * u, 1 * u);
  } else if (o.mark === 'earring') {
    ctx.strokeStyle = '#e0b83c';
    ctx.lineWidth = 1.3 * u;
    ctx.beginPath();
    ctx.arc(14 * u, 29 * u, 2 * u, 0, Math.PI * 2);
    ctx.stroke();
  }
  // headgear
  if (o.hat === 'tricorn') {
    ctx.fillStyle = '#1e1a1c';
    ctx.beginPath();
    ctx.moveTo(6 * u, 15 * u);
    ctx.quadraticCurveTo(24 * u, 4 * u, 42 * u, 15 * u);
    ctx.quadraticCurveTo(24 * u, 11 * u, 6 * u, 15 * u);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(24 * u, 11 * u, 10 * u, 6 * u, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a23c';
    ctx.lineWidth = 1 * u;
    ctx.beginPath();
    ctx.moveTo(8 * u, 14.5 * u);
    ctx.quadraticCurveTo(24 * u, 6 * u, 40 * u, 14.5 * u);
    ctx.stroke();
  } else if (o.hat === 'wrap' || o.hat === 'scarf') {
    ctx.fillStyle = o.hat === 'wrap' ? '#d9a441' : '#5f8a7a';
    ctx.beginPath();
    ctx.ellipse(24 * u, 15 * u, 12 * u, 8 * u, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(12 * u, 14 * u, 24 * u, 4 * u);
    if (o.hat === 'scarf') {
      ctx.fillStyle = o.hair;
      ctx.fillRect(13 * u, 18 * u, 3 * u, 8 * u);
      ctx.fillRect(32 * u, 18 * u, 3 * u, 8 * u);
    }
  } else if (o.hat === 'cap') {
    ctx.fillStyle = '#2d3a52';
    ctx.beginPath();
    ctx.ellipse(24 * u, 14 * u, 11 * u, 6 * u, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(13 * u, 13 * u, 22 * u, 3 * u);
    ctx.fillStyle = '#1a2233';
    ctx.fillRect(10 * u, 15 * u, 14 * u, 2 * u);
  } else if (o.hat === 'bandana') {
    ctx.fillStyle = '#b8352a';
    ctx.beginPath();
    ctx.ellipse(24 * u, 15 * u, 11.5 * u, 7 * u, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(12.5 * u, 14 * u, 23 * u, 3 * u);
    ctx.beginPath();
    ctx.moveTo(35 * u, 15 * u);
    ctx.lineTo(41 * u, 20 * u);
    ctx.lineTo(37 * u, 21 * u);
    ctx.fill();
  }
  if (o.wound >= 1) {
    ctx.fillStyle = '#f3efe6';
    ctx.fillRect(13 * u, 17 * u, 22 * u, 3.2 * u);
    ctx.fillStyle = '#b3261e';
    ctx.fillRect(27 * u, 17.4 * u, 3 * u, 2.4 * u);
  }
  if (dim || o.wound >= 2) {
    ctx.fillStyle = 'rgba(30,20,20,0.55)';
    ctx.fillRect(0, 0, s, s);
  }
  ctx.restore();
  ctx.strokeStyle = '#2a1d12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2);
  ctx.stroke();
}
