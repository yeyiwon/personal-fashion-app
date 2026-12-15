import './spinner.css';

/** Three dots while bello is writing. Replaced in place by the answer's first words. */
export function TypingDots({label='답변 작성 중'}:{label?:string}) {
  return <span className="typing-dots" role="status" aria-label={label}><i/><i/><i/></span>;
}
