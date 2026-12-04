export function ProductOptions({label,options,value,change}:{label:string;options:{value:string;label:string;color?:string}[];value:string;change:(value:string)=>void}){
  return <fieldset className="product-options"><legend>{label}</legend><div>{options.map(option=><button key={option.value} type="button" aria-pressed={option.value===value} onClick={()=>change(option.value)}>{option.color&&<i aria-hidden="true" style={{backgroundColor:option.color}}/>}{option.label}</button>)}</div></fieldset>;
}
