export function TargetChangeNotice({title,stay,discard,description}:{title:string;stay:()=>void;discard:()=>void;description?:string}){
 return <div className="acs-alert" role="alert"><strong>{title}</strong><p>{description??"O texto não salvo foi preparado para a seleção anterior. Descarte-o para trocar, ou continue no registro atual."}</p><div className="ubs-actions"><button type="button" onClick={stay}>Continuar no registro atual</button><button type="button" onClick={discard}>Descartar e trocar</button></div></div>
}
