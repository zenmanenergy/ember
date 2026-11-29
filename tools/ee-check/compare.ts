import { unitKind, unitType } from '../../Shared/src/data/units';
import { canHitUnit } from '../../Shared/src/sim/air';
import { damageAgainst } from '../../Shared/src/sim/systems/combat-system';
import { EE_IDS, EE_STATS, MATRICES } from './data';
const mode = process.argv[2] ?? 'dmg';
if (mode === 'stats') {
  for (const [name, s] of Object.entries(EE_STATS)) {
    const t = unitType(unitKind(EE_IDS[name]));
    const exp = [s[0] * 0.5, s[1] * 0.75, s[2] * 0.75, s[3] * 0.75, s[4] * 0.75, (s[8] ?? 0) * 0.75];
    const got = [t.hp, t.attack?.damage ?? 0, t.armor.shock, t.armor.arrow, t.armor.pierce, t.armor.gun ?? 0];
    const bad = exp.some((v, i) => Math.abs(v - got[i]) > (i === 0 ? 0.5 : 0.01));
    console.log(`${bad ? 'XX' : 'ok'} ${name.padEnd(16)} exp hp/atk/sh/ar/pi/gun ${exp.join('/')}  got ${got.join('/')}  dmgType ${t.attack?.damageType}`);
  }
} else {
  let bad = 0, n = 0;
  for (const m of MATRICES) for (const [att, row] of Object.entries(m.rows)) {
    const at = unitType(unitKind(EE_IDS[att]));
    if (!at.attack || at.attack.buildingsOnly) continue;
    row.forEach((ee, i) => {
      const tk = unitKind(EE_IDS[m.cols[i]]);
      // Planes: a target in the air. EE's 0 means it can't be hit at all.
      const target = { kind: tk, armorUntil: 0, armorBonus: 0, air: unitType(tk).air ? { mode: 'sortie' } : null } as never;
      const hits = canHitUnit(at.attack!, target);
      n++;
      if (ee === 0 || !hits) {
        if ((ee === 0) !== !hits) { bad++; console.log(`${att.padEnd(16)} -> ${m.cols[i].padEnd(16)} EE ${ee} but ours ${hits ? 'hits' : "can't hit"}`); }
        return;
      }
      const got = damageAgainst(at.attack!, target, 1);
      const exp = Math.max(0.75, ee * 0.75);
      if (Math.abs(got - exp) / exp > 0.2 && Math.abs(got - exp) > 1) { bad++; console.log(`${att.padEnd(16)} -> ${m.cols[i].padEnd(16)} EE ${String(ee).padStart(4)} (x.75=${exp.toFixed(1)})  ours ${got.toFixed(1)}`); }
    });
  }
  console.log(`${bad}/${n} off by >20%`);
}
