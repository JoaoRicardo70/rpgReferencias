import React, { useCallback, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import useVisiveisNoMapa from '../shared/useVisiveisNoMapa';
import { useNomeNaTela } from '../shared/useCegueira';
import { relacaoEntre } from '../../core/lados';
import { nomeAlvoPersonagem } from '../../core/alvoCombate';
import { gastarAcoes } from '../../core/acoesTecnica';
import { ajudasDaFicha, mesmoPersonagem, textoAjudaRecebida } from '../../core/ajudar';
import { ajudarAliado, configDeAjudar } from '../../services/ajudar';

// 🤝 AJUDAR (core/ajudar.js): gasta uma Ação para dar +1 vantagem ao próximo ataque de um aliado contra o inimigo mirado no Mapa.
export default function AjudarAliado() {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const salvar = useCallSaveAtivo();
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const visivel = useVisiveisNoMapa();
    const nomeNaTela = useNomeNaTela();
    const [aliado, setAliado] = useState('');

    const alvo = alvoSelecionado ? nomeAlvoPersonagem(alvoSelecionado) : '';
    const ultimoClique = useRef(0);
    const ajudar = useCallback(() => {
        if (Date.now() - ultimoClique.current < 500) return; // clique duplo não gasta duas Ações
        ultimoClique.current = Date.now();
        const r = ajudarAliado({ nome, ficha, aliado, alvo, gastar: (tipo) => { updateFicha(f => { gastarAcoes(f, [tipo]); }); salvar(); } });
        if (r.erro) adicionarAviso?.(r.erro, 'alerta');
        if (r.ok) setAliado('');
    }, [nome, ficha, aliado, alvo, updateFicha, salvar, adicionarAviso]);

    if (!ficha || !nome) return null;
    const cfg = configDeAjudar(ficha);
    const recebidas = ajudasDaFicha(ficha);
    const aliados = Object.keys(personagens || {})
        .filter(n => personagens[n] && !mesmoPersonagem(n, nome) && !mesmoPersonagem(n, alvo) && visivel(n, personagens[n]) && relacaoEntre(cenario, ficha, personagens[n]) === 'aliada')
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const escolhido = aliados.includes(aliado) ? aliado : '';

    return (
        <div className="segurar-acao">
            <div className="segurar-acao-cabecalho">
                <strong className="segurar-acao-titulo">🤝 Ajudar um aliado</strong>
                <span className="segurar-acao-contagem">{cfg.tipo === 'bonus' ? 'Ação Bônus' : 'Ação'}</span>
            </div>
            {recebidas.map(a => <p key={`${a.de}|${a.alvo}`} className="segurar-acao-gatilho">{textoAjudaRecebida({ de: nomeNaTela(a.de), alvo: nomeNaTela(a.alvo) })}</p>)}
            <div className="segurar-acao-form">
                <select className="input-neon segurar-acao-input" value={escolhido} onChange={e => setAliado(e.target.value)} aria-label="Aliado que você vai ajudar">
                    <option value="">Quem você ajuda?</option>
                    {aliados.map(n => <option key={n} value={n}>{nomeNaTela(n)}</option>)}
                </select>
                <button type="button" className="btn-neon segurar-acao-botao" onClick={ajudar} disabled={!escolhido || !alvo}>🤝 Ajudar{alvo ? ` contra ${nomeNaTela(alvo)}` : ''}</button>
            </div>
            <p className="segurar-acao-dica">{alvo ? `O próximo ataque do aliado contra ${nomeNaTela(alvo)} rola com +1 vantagem.` : 'Mire no Mapa o inimigo que o aliado vai atacar.'} Você precisa estar a até {cfg.alcance} quadrado(s) do inimigo.</p>
        </div>
    );
}
