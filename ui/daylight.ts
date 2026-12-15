// Relative indoor lighting by local time, independent of the weather service.
export function daylight(hour:number){
  const phase=Math.max(0,Math.min(1,(hour-5.5)/14));
  const elevation=Math.sin(Math.PI*phase);
  const level=Math.min(1,Math.max(0,Math.min(hour-5.5,19.5-hour)/2.5));
  const sun=level*level*(3-2*level);
  const side=-Math.cos(Math.PI*phase)*sun;
  return {sun,side,heat:(1-elevation)*sun};
}
