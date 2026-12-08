import * as THREE from 'three';
import { loadCustomAvatar, avatarArm, poseAvatarArm } from '../lobby/avatar.js';

// Casino staff built from the same customizable avatar rigs as the player:
// a croupier behind each card and dice table and a bartender. Staff turn toward
// a guest who sits at their table and present the layout with an open hand.
const DEALER_LOOKS = [
  { gender: 'female', outfit: 'smart', hairStyle: 'ponytail', skinColor: '#9c6446', hairColor: '#17110e', eyeColor: '#4a3022', clothingColor: '#1f2a44', pantsColor: '#1a2033', shoesColor: '#121214', jewelry: 'earrings' },
  { gender: 'male', outfit: 'smart', hairStyle: 'default', skinColor: '#e6b998', hairColor: '#5c3f2b', eyeColor: '#2f5d86', clothingColor: '#111317', pantsColor: '#111317', shoesColor: '#121214', jewelry: 'watch' },
  { gender: 'female', outfit: 'smart', hairStyle: 'bob', skinColor: '#573423', hairColor: '#17110e', eyeColor: '#4a3022', clothingColor: '#6e1f36', pantsColor: '#111317', shoesColor: '#121214', jewelry: 'chain' },
  { gender: 'male', outfit: 'smart', hairStyle: 'short', skinColor: '#d39f7c', hairColor: '#17110e', eyeColor: '#7a5a33', clothingColor: '#1f2a44', pantsColor: '#1a2033', shoesColor: '#121214', glasses: 'round' },
];
const BARTENDER = { gender: 'male', outfit: 'longsleeve', hairStyle: 'default', skinColor: '#7a4a33', hairColor: '#17110e', eyeColor: '#4a3022', clothingColor: '#f3efe7', pantsColor: '#111317', shoesColor: '#121214' };

const _dir = new THREE.Vector3(), _target = new THREE.Vector3(), _pole = new THREE.Vector3();

export function createCasinoStaff(scene, stations, { maxStaff = 5 } = {}) {
  const members = [];
  const colliders = [];
  const posts = [];
  for (const item of stations) {
    if (item.dealerPost) {
      // Observatory tables: the dealer stands on the far side of the felt (local -z).
      const { dx, dz } = item.dealerPost, p = item.group.position, r = item.group.rotation.y;
      const x = p.x + dx * Math.cos(r) + dz * Math.sin(r), z = p.z - dx * Math.sin(r) + dz * Math.cos(r);
      posts.push({ item, x, z, facing: r, look: DEALER_LOOKS[posts.length % DEALER_LOOKS.length] });
      colliders.push([x, z, .36, .36]);
      continue;
    }
    if (!['draw', 'blackjack', 'sicbo', 'roulette'].includes(item.kind)) continue;
    // Tables face -x; the croupier stands on the far (+x) side of the felt.
    const p = item.group.position;
    posts.push({ item, x: p.x + 1.12, z: p.z, facing: -Math.PI / 2, look: DEALER_LOOKS[posts.length % DEALER_LOOKS.length] });
    colliders.push([p.x + 1.12, p.z, .36, .36]);
  }
  posts.push({ item: null, x: 0, z: -11.1, facing: 0, look: BARTENDER });
  const priority = ['roulette', 'blackjack', null, 'holdem', 'sicbo', 'craps', 'draw'];
  posts.sort((a, b) => priority.indexOf(a.item?.kind ?? null) - priority.indexOf(b.item?.kind ?? null));
  const active = posts.slice(0, maxStaff);
  for (const post of active) {
    loadCustomAvatar(post.look).then(({ root, animator }) => {
      const holder = new THREE.Group();
      holder.name = post.item ? 'Croupier:' + post.item.station.id : 'Bartender';
      holder.position.set(post.x, 0, post.z);
      holder.rotation.y = post.facing;
      holder.add(root);
      scene.add(holder);
      members.push({ ...post, holder, root, animator, arm: avatarArm(root, 'Right'), greet: 0, phase: Math.random() * 6 });
    }).catch(() => {});
  }
  return {
    colliders,
    members,
    // Called when a guest takes a seat: the matching croupier greets them.
    greet(item) {
      const member = members.find(m => m.item === item);
      if (member) member.greet = 1.6;
    },
    update(dt, seated, guest) {
      for (const m of members) {
        m.animator.update(dt);
        let desired = m.facing;
        if (m.item && seated === m.item && guest) {
          desired = Math.atan2(guest.x - m.x, guest.z - m.z);
        } else if (!m.item) {
          desired = m.facing + Math.sin(performance.now() / 2600 + m.phase) * .35;
        }
        const delta = Math.atan2(Math.sin(desired - m.holder.rotation.y), Math.cos(desired - m.holder.rotation.y));
        m.holder.rotation.y += delta * Math.min(1, dt * 4);
        if (m.greet > 0 && m.arm) {
          m.greet = Math.max(0, m.greet - dt);
          const k = Math.sin(Math.min(1, m.greet / 1.6) * Math.PI);
          _dir.set(Math.sin(m.holder.rotation.y), 0, Math.cos(m.holder.rotation.y));
          _target.set(m.x, 1.05 + k * .12, m.z).addScaledVector(_dir, .35 + k * .3);
          _target.x -= _dir.z * .28; _target.z += _dir.x * .28;
          m.root.updateWorldMatrix(true, true);
          poseAvatarArm(m.arm, _target, _pole.set(.2, -1, -.2));
        }
      }
    },
  };
}
