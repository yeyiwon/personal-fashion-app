// Nominal areal density (g/m²), compressed thickness (mm) and relative
// stiffness. These are visual presets, not measurements of the user's garment.
export function textile(label=''){
  const [gsm,mm,bend,roughness]=
    /데님|청바지|denim/i.test(label)?[380,.85,1.65,.88]:
    /가죽|레더|leather/i.test(label)?[650,1.4,2,.49]:
    /실크|새틴|silk|satin/i.test(label)?[75,.18,.23,.4]:
    /니트|울|모직|wool|knit/i.test(label)?[310,2.4,.68,.95]:
    /린넨|리넨|linen/i.test(label)?[155,.36,1.25,.89]:
    /면|코튼|cotton/i.test(label)?[170,.45,.85,.85]:[200,.55,1,.8];
  return {gsm,mm,bend,roughness};
}
