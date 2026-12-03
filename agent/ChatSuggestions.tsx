export function ChatSuggestions({prompts,choose}:{prompts:string[];choose:(prompt:string)=>void}){
  return <div className="chat-prompts" role="group" aria-label="추천 질문">
    {prompts.map(prompt=><button type="button" key={prompt} onClick={()=>choose(prompt)}>{prompt}</button>)}
  </div>;
}
