import React, { useCallback, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { acoesEmFalta, gastarAcoes } from '../../core/acoesTecnica';
import { nomeDoEstado, iconeDoEstado } from '../../core/condicoes';
import { SAVES, SKILLS, rotuloDoTeste } from '../../core/listaDeTestes';
import { ajudaDoInstinto, dicaDoInstinto, estadosQuePrendem, melhorTesteParaSeLivrar, rolarTentativa, tentativaPendente } from '../../core/livrar';
import { anunciarTentativa } from '../../services/livrar';

// 🔓 TENTAR SE LIVRAR (core/livrar.js): só aparece para quem está preso. Gasta 1 Ação, rola o teste e o Mestre decide.
export default function SeLivrar() {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const salvar = useCallSaveAtivo();
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [estado, setEstado] = useState('');
    const [teste, setTeste] = useState('');
    const ultimoClique = useRef(0);

    const presos = ficha && nome ? estadosQuePrendem(ficha) : [];
    const estadoAtual = presos.some(c => c.id === estado) ? estado : (presos[0] || {}).id;
    const instinto = presos.length > 0 ? ajudaDoInstinto(ficha) : 0;
    const melhor = instinto > 0 ? melhorTesteParaSeLivrar(ficha) : '';
    const testeAtual = teste || melhor || 'forca';

    const tentar = useCallback(() => {
        if (Date.now() - ultimoClique.current < 500) return; // clique duplo não gasta duas Ações
        ultimoClique.current = Date.now();
        const falta = acoesEmFalta(ficha, ['padrao']);
        if (falta.length > 0 && !window.confirm(`Sem ${falta.join(' e ')} disponível. Tentar se livrar mesmo assim?`)) return;
        const t = rolarTentativa(ficha, { estado: estadoAtual, teste: testeAtual });
        if (!t) return;
        updateFicha((f) => {
            gastarAcoes(f, ['padrao']);
            if (!f.combate) f.combate = {};
            f.combate.tentativaLivrar = t;
        });
        salvar();
        anunciarTentativa(nome, t.estado);
        adicionarAviso?.(`🔓 ${rotuloDoTeste(t.teste)}: ${t.total}. O Mestre decide se você se soltou.`, 'info');
    }, [nome, ficha, estadoAtual, testeAtual, updateFicha, salvar, adicionarAviso]);

    if (presos.length === 0) return null;
    const pendente = tentativaPendente(ficha);
    const dica = dicaDoInstinto(ficha);
    return (
        <div className="segurar-acao">
            <div className="segurar-acao-cabecalho">
                <strong className="segurar-acao-titulo">🔓 Tentar se livrar</strong>
                <span className="segurar-acao-contagem">Ação</span>
            </div>
            {dica && <p className="segurar-acao-gatilho">🌌 O seu Instinto avisa: {dica}</p>}
            {pendente ? (
                <p className="segurar-acao-gatilho" role="status">{rotuloDoTeste(pendente.teste)}: {pendente.total}. Esperando o Mestre.</p>
            ) : (
                <div className="segurar-acao-form">
                    {presos.length > 1 && (
                        <select className="input-neon segurar-acao-input" value={estadoAtual} onChange={e => setEstado(e.target.value)} aria-label="Do que você quer se livrar">
                            {presos.map(c => <option key={c.id} value={c.id}>{iconeDoEstado(c.id)} {nomeDoEstado(c.id)}</option>)}
                        </select>
                    )}
                    <select className="input-neon segurar-acao-input" value={testeAtual} onChange={e => setTeste(e.target.value)} aria-label="Teste para se livrar">
                        <optgroup label="Atributos">{SAVES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>
                        <optgroup label="Perícias">{SKILLS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>
                    </select>
                    <button type="button" className="btn-neon segurar-acao-botao" onClick={tentar}>🔓 Tentar</button>
                </div>
            )}
            <p className="segurar-acao-dica">
                {iconeDoEstado(estadoAtual)} {nomeDoEstado(estadoAtual)}.{instinto > 0 ? ` 🌌 O Instinto dá +${instinto} vantagem e aponta: ${rotuloDoTeste(melhor)}.` : ' O Mestre decide pelo resultado do teste.'}
            </p>
        </div>
    );
}
