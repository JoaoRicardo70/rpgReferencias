import React from 'react';
import {
    definirOrigemAdaptacao, motivoAdaptacaoParada, normalizarOrigemAdaptacao, opcoesDeOrigem, origemDaAdaptacao,
    LIMITE_COMO_ORIGEM, LIMITE_NOME_ORIGEM,
} from '../../core/origemAdaptacao';

const LIVRE = '__livre__';
const NOME_LIVRE_PADRAO = 'Outra origem';

// Campo de texto que só grava ao sair dele (não a cada letra: evita uma gravação por tecla).
// `padrao`: o que fica quando a pessoa apaga tudo.
function CampoTexto({ rotulo, valor, max, aoSalvar, linhas = 0, placeholder, padrao = '' }) {
    const props = {
        className: 'input-neon', defaultValue: valor, maxLength: max, placeholder,
        onBlur: (e) => { const v = e.target.value.trim() || padrao; e.target.value = v; if (v !== valor) aoSalvar(v); },
    };
    return (
        <label className="adaptacao-origem-campo">
            <span>{rotulo}</span>
            {linhas > 0 ? <textarea key={valor} rows={linhas} {...props} /> : <input key={valor} type="text" {...props} />}
        </label>
    );
}

// 🧬 De onde vem a Adaptação deste personagem (core/origemAdaptacao.js).
export default function AdaptacaoOrigem({ ficha, updateFicha, salvar }) {
    const gravada = normalizarOrigemAdaptacao(ficha?.combate?.adaptacaoOrigem);
    const emVigor = origemDaAdaptacao(ficha);
    const parada = motivoAdaptacaoParada(ficha);
    const grupos = opcoesDeOrigem(ficha);
    const idNaFicha = emVigor?.item ? String(emVigor.item.id) : '';
    const valor = !gravada ? '' : (gravada.tipo === 'livre' ? LIVRE : (idNaFicha || gravada.id || '__falta__'));

    const gravar = (origem) => { updateFicha((f) => { definirOrigemAdaptacao(f, origem); }); salvar(); };
    const escolher = (v) => {
        const como = gravada?.como;
        if (!v) { gravar(null); return; }
        if (v === LIVRE) { gravar({ tipo: 'livre', nome: gravada?.tipo === 'livre' ? gravada.nome : NOME_LIVRE_PADRAO, como }); return; }
        const item = grupos.flatMap(g => g.itens).find(i => i.id === v);
        if (item) gravar({ tipo: 'poder', id: item.id, nome: item.nome, exige: gravada?.exige, como });
    };

    return (
        <div className="adaptacao-origem">
            <label className="adaptacao-origem-campo">
                <span>De onde vem esta Adaptação</span>
                <select className="input-neon" value={valor} onChange={(e) => escolher(e.target.value)}>
                    <option value="">Não definida</option>
                    {emVigor?.falta && <option value={gravada?.id || '__falta__'}>{gravada?.nome || 'Item'} (não está mais na ficha)</option>}
                    {grupos.map(g => (
                        <optgroup key={g.categoria} label={g.rotulo}>
                            {g.itens.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                        </optgroup>
                    ))}
                    <option value={LIVRE}>Outra (escrever)</option>
                </select>
            </label>
            {gravada?.tipo === 'livre' && (
                <CampoTexto rotulo="Nome da origem (aparece no Feed para todos)" valor={gravada.nome} max={LIMITE_NOME_ORIGEM} padrao={NOME_LIVRE_PADRAO} aoSalvar={(nome) => gravar({ ...gravada, nome })} />
            )}
            {gravada?.tipo === 'poder' && emVigor?.podeExigir && (
                <label className="adaptacao-origem-campo">
                    <span>Quando ela age</span>
                    <select className="input-neon" value={gravada.exige ? 'ativa' : 'passiva'} onChange={(e) => gravar({ ...gravada, exige: e.target.value === 'ativa' })}>
                        <option value="passiva">Passiva: sempre</option>
                        <option value="ativa">Ativa: só com a origem ligada</option>
                    </select>
                </label>
            )}
            {gravada && (
                <CampoTexto rotulo="Como ela funciona neste personagem (opcional)" valor={gravada.como || ''} max={LIMITE_COMO_ORIGEM} linhas={2}
                    placeholder="Ex.: converte o dano recebido em Poder" aoSalvar={(como) => gravar({ ...gravada, como })} />
            )}
            {emVigor && emVigor.nome && (
                <p className="adaptacao-origem-selo">
                    {emVigor.icone} Vem de <strong>{emVigor.nome}</strong>{emVigor.categoria ? ` (${emVigor.categoria})` : ''}{emVigor.automatica ? ', o modelo que a ligou' : ''}
                </p>
            )}
            {parada && <p className="adaptacao-origem-parada" role="status">⏸️ Sem ganho agora: {parada}.</p>}
        </div>
    );
}
