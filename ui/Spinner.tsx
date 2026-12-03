import './spinner.css';

export function Spinner({label}:{label?:string}) {
  return <span className="minimal-spinner" role={label?'status':undefined} aria-label={label}
    aria-hidden={label?undefined:true}/>;
}
