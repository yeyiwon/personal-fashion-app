interface Option {
  value: string;
  label: string;
  color?: string;
}

interface Props {
  label: string;
  options: Option[];
  value: string;
  change: (value: string) => void;
}

export function ProductOptions({label, options, value, change}: Props) {
  const choices = <div className="product-option-list">{options.map(option =>
    <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => change(option.value)}>
      {option.color && <i aria-hidden="true" style={{backgroundColor: option.color}}/>}
      {option.label}
    </button>
  )}</div>;

  return <fieldset className="product-options">
    <legend>{label}</legend>
    {options.length > 12 ? <details>
      <summary>{options.find(option => option.value === value)?.label || '선택하기'}</summary>
      {choices}
    </details> : choices}
  </fieldset>;
}
