export const settings: Readonly<{spacing:number; mouthheight:number; lift:number; spread:number; duration:number}>;
export const duration: number;
export const gestureStart: number;
export function frame(ms:number, id?:string, ink?:string):string;
export function bindPlayer(svg:SVGSVGElement):(ms:number)=>void;
