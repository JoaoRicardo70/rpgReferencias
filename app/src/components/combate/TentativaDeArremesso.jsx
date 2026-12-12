// ==========================================
// 💨 TENTATIVA DE RESISTIR — num caso difícil o voo espera: o jogador descreve o que faz e o Mestre decide quanto isso ajuda.
// Vai ao servidor só a descrição (`cenario.empurroes[id].tentativa`); a decisão e o teste ficam no app do Mestre.
// ==========================================
import React, { useEffect, useState } from 'react';
import useStore from '../../stores/useStore';
import { gravarNoCenario, removerEmpurrao } from '../../services/empurrao';
import { processarPedido } from '../../services/arremesso';
import { reivindicarEmpurrao } from '../../services/firebase-sync';

export const LIMITE_TEXTO = 400;
// Identifica este aparelho: o mesmo Mestre em dois aparelhos (ou dois Mestres) não pode resolver o mesmo voo duas vezes.
const APARELHO = `ap_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;

async function resolver(id, decisao) {
    const pendente = () => useStore.getState().cenario?.empurroes?.[id];
    if (!pendente()) return true;
    if (!(await reivindicarEmpurrao(id, APARELHO, 'resolvendo'))) return false;
    const atual = pendente();
    if (atual) processarPedido(atual, { decisao });
    return true;
}

const escrever = (id, tentativa) => {
    // Se o pedido já foi resolvido, não recria um pedaço dele no servidor.
    if (useStore.getState().cenario?.empurroes?.[id]) gravarNoCenario({ [`empurroes/${id}/tentativa`]: tentativa });
};

function CartaoDoJogador({ pedido }) {
    const [texto, setTexto] = useState('');
    const verbo = pedido.tec?.puxa ? 'puxar' : 'arremessar';
    return (
        <div className="tentativa-cartao" role="dialog" aria-label="Tentar resistir">
            <strong>💨 {pedido.atacante} está prestes a te {verbo} ({pedido.fonte}). Como você tenta resistir?</strong>
            <textarea className="input-neon" maxLength={LIMITE_TEXTO} aria-label="Como você tenta resistir" placeholder="Descreva o que seu personagem faz. O Mestre decide quanto isso ajuda." value={texto} onChange={e => setTexto(e.target.value)} />
            <div className="tentativa-botoes">
                <button type="button" className="btn-neon btn-green" disabled={!texto.trim()} onClick={() => escrever(pedido.id, { estado: 'descrita', texto: texto.trim().slice(0, LIMITE_TEXTO) })}>Enviar</button>
                <button type="button" className="btn-neon btn-red" onClick={() => escrever(pedido.id, { estado: 'desistiu' })}>Não tentar</button>
            </div>
        </div>
    );
}

const DECISOES = [
    ['recusar', 'Recusar (segue as regras)', 'btn-red'],
    ['vantagem', 'Dar vantagem', ''],
    ['facil', 'Facilitar muito', ''],
    ['sucesso', 'Sucesso automático', 'btn-green'],
];

// `dono` = foi o meu app que reservou o pedido: só ele resolve sozinho quando o jogador desiste.
function CartaoDoMestre({ pedido, dono }) {
    const { estado, texto } = pedido.tentativa;
    const desistiu = estado === 'desistiu';
    const [falhou, setFalhou] = useState(false); // não consegui reservar: o cartão volta para o Mestre resolver à mão
    useEffect(() => { if (desistiu && dono) resolver(pedido.id, 'recusar').then(ok => { if (!ok) setFalhou(true); }); }, [desistiu, dono]); // eslint-disable-line react-hooks/exhaustive-deps
    if (desistiu && dono && !falhou) return null;
    const decidir = (decisao) => { resolver(pedido.id, decisao); };
    return (
        <div className="tentativa-cartao" role="region" aria-label={`Tentativa de ${pedido.alvo}`}>
            <strong>💨 {pedido.atacante} → {pedido.alvo} ({pedido.fonte}): o voo está esperando.</strong>
            {estado === 'descrita' && <span>“{texto}”</span>}
            {estado === 'aguardando' && <span>Esperando {pedido.alvo} descrever como resiste…</span>}
            {desistiu && <span>{pedido.alvo} não vai tentar.</span>}
            <div className="tentativa-botoes">
                {estado === 'descrita'
                    ? DECISOES.map(([id, rotulo, cor]) => <button key={id} type="button" className={`btn-neon ${cor}`} onClick={() => decidir(id)}>{rotulo}</button>)
                    : <button type="button" className="btn-neon" onClick={() => decidir('recusar')}>Resolver sem esperar</button>}
                <button type="button" className="btn-neon btn-red" onClick={() => removerEmpurrao(pedido.id)}>Cancelar o arremesso</button>
            </div>
        </div>
    );
}

export default function TentativaDeArremesso() {
    const empurroes = useStore(s => s.cenario?.empurroes);
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const esperando = Object.values(empurroes || {}).filter(p => p?.id && p.alvo && p.tentativa && !p.manual);
    // Qualquer Mestre conectado pode decidir (o registro fica no aparelho de quem decidiu).
    const doMestre = isMestre ? esperando.filter(p => p.alvo !== meuNome) : []; // ninguém decide a própria tentativa
    const meus = esperando.filter(p => p.alvo === meuNome && p.tentativa.estado === 'aguardando');
    if (doMestre.length === 0 && meus.length === 0) return null;
    return (
        <div className="tentativa-arremesso">
            {meus.map(p => <CartaoDoJogador key={p.id} pedido={p} />)}
            {doMestre.map(p => <CartaoDoMestre key={p.id} pedido={p} dono={p.executor === meuNome} />)}
        </div>
    );
}
